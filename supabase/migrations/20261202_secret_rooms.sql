begin;
create sequence if not exists public.hb_secret_room_number;
create table if not exists public.hb_secret_sessions(
 id uuid primary key default gen_random_uuid(),sender uuid not null references hb_members(id) on delete cascade,receiver uuid not null references hb_members(id) on delete cascade,
 parent_room uuid not null references hb_rooms(id),private_room uuid references hb_rooms(id),
 phase text not null default 'invited',deadline timestamptz not null default now()+interval '30 seconds',
 original jsonb not null default '{}',ready uuid[] not null default '{}',
 paid integer not null default 0,hold integer not null default 3000,total_seconds integer not null default 0,
 remaining integer not null default 1200,lost_by uuid[] not null default '{}',clock_at timestamptz,disconnected_at timestamptz,pause_used integer not null default 0,
 extension_until timestamptz,extension_offered boolean not null default false,
 ended_reason text,ended_at timestamptz,created_at timestamptz not null default now(),
 check(sender<>receiver),check(phase in('invited','greeting','departing','connecting','active','ended'))
);
alter table hb_secret_sessions add column if not exists door_at timestamptz;
alter table hb_secret_sessions add column if not exists lost_by uuid[] not null default '{}';
create index if not exists hb_secret_session_live on hb_secret_sessions(phase,deadline);
create table if not exists public.hb_secret_declines(
 owner uuid not null references hb_members on delete cascade,sender uuid not null references hb_members on delete cascade,
 until_at timestamptz,primary key(owner,sender)
);
create table if not exists public.hb_secret_payments(
 session_id uuid not null references hb_secret_sessions(id) on delete cascade,
 request_id uuid not null,member_id uuid not null references hb_members(id) on delete cascade,
 amount integer not null check(amount>0),seconds integer not null check(seconds>0),starts_at integer not null,
 primary key(session_id,request_id)
);
alter table hb_secret_payments enable row level security;
revoke all on hb_secret_payments from public,anon,authenticated;
grant all on hb_secret_payments to service_role;
alter table hb_visits add column if not exists secret_session uuid,add column if not exists secret_remaining integer;
alter table hb_secret_sessions enable row level security;alter table hb_secret_declines enable row level security;
revoke all on hb_secret_sessions,hb_secret_declines from public,anon,authenticated;
grant all on hb_secret_sessions,hb_secret_declines to service_role;grant usage on sequence hb_secret_room_number to service_role;
do $$begin
 if to_regprocedure('hb_seconds_before_secret(hb_visits)') is null then alter function hb_seconds(hb_visits) rename to hb_seconds_before_secret;end if;
end$$;
create or replace function hb_seconds(v hb_visits) returns integer language sql stable as $$
 select coalesce(v.secret_remaining,hb_seconds_before_secret(v));
$$;

do $$begin
 if to_regprocedure('hb_sync_solo_before_secret(uuid)') is null then alter function hb_sync_solo_room(uuid) rename to hb_sync_solo_before_secret;end if;
end$$;
create or replace function hb_sync_solo_room(p_room uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 if exists(select 1 from hb_rooms where id=p_room and region='__secret__') then return;end if;
 perform hb_sync_solo_before_secret(p_room);
 update hb_visits set first_guest_shared_since=null where room_id=p_room and secret_remaining is not null;
end$$;

create or replace function hb_secret_restore(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare s hb_secret_sessions;person uuid;v hb_visits;slot integer;seconds integer;
begin
 select * into s from hb_secret_sessions where id=p_id;
 foreach person in array array[s.sender,s.receiver] loop
  select * into v from hb_visits where member_id=person and secret_session=p_id;
  if v.member_id is null then continue;end if;
  seconds:=coalesce((s.original->person::text->>'seconds')::int,0);
  if v.room_id=s.parent_room then
   update hb_visits set secret_session=null,secret_remaining=null,expires_at=now()+make_interval(secs=>seconds),solo_since=null,held=case when seat=11 then seconds else held end where member_id=person;
  else
   select i into slot from generate_series(0,10) i where not exists(select 1 from hb_visits where room_id=s.parent_room and seat=i) order by i limit 1;
   if slot is not null and not hb_room_blocked(person,s.parent_room) and seconds>0 and v.heartbeat_at>=now()-interval '6 seconds' then
    update hb_visits set room_id=s.parent_room,seat=slot,away=false,secret_session=null,secret_remaining=null,expires_at=now()+make_interval(secs=>seconds),solo_since=null,heartbeat_at=now(),held=null where member_id=person;
   else
    update hb_visits set away=true,expires_at=coalesce(s.ended_at,now())+interval '30 minutes',secret_remaining=seconds where member_id=person;
   end if;
  end if;
 end loop;
 perform hb_sync_solo_room(s.parent_room);
end$$;
create or replace function hb_secret_finish(p_id uuid,p_reason text) returns void language plpgsql security definer set search_path=public as $$
declare s hb_secret_sessions;refund integer;left_seconds integer;payment hb_secret_payments;used integer;
begin
 perform pg_advisory_xact_lock(73124);
 select * into s from hb_secret_sessions where id=p_id for update;
 if s.id is null or s.phase='ended' then return;end if;
 left_seconds:=greatest(0,s.remaining-case when s.phase='active' and s.disconnected_at is null then ceil(extract(epoch from now()-s.clock_at))::int else 0 end);
 refund:=s.hold;
 if refund>0 then
  update hb_members set balance=balance+refund where id=s.sender;
  insert into hb_ledger(member_id,label,amount,reference) values(s.sender,'시크릿 룸 포인트 반환',refund,'secret-refund:'||s.id) on conflict(reference) do nothing;
 end if;
 if p_reason in('connection','safety','failure') then
  used:=greatest(0,s.total_seconds-left_seconds);
  for payment in select * from hb_secret_payments where session_id=s.id loop
   refund:=ceil(payment.amount::numeric*greatest(0,least(payment.seconds,payment.starts_at+payment.seconds-used))/payment.seconds)::integer;
   if refund>0 then
    update hb_members set balance=balance+refund where id=payment.member_id;
    insert into hb_ledger(member_id,label,amount,reference) values(payment.member_id,'시크릿 룸 미사용 시간 반환',refund,'secret-payment-refund:'||s.id||':'||payment.request_id) on conflict(reference) do nothing;
   end if;
  end loop;
 end if;
 update hb_secret_sessions set phase='ended',hold=0,remaining=left_seconds,ended_reason=p_reason,ended_at=now() where id=s.id;
 delete from hb_focus where member_id in(s.sender,s.receiver);
 perform hb_secret_restore(s.id);
end$$;
create or replace function hb_secret_tick() returns void language plpgsql security definer set search_path=public as $$
declare s hb_secret_sessions;r record;rid uuid;lost boolean;v_remaining integer;elapsed integer;lost_start timestamptz;
begin
 perform pg_advisory_xact_lock(73124);
 for s in select * from hb_secret_sessions where phase<>'ended' order by created_at for update loop
  if s.phase='invited' then
   if s.deadline<=now() then
    insert into hb_secret_declines(owner,sender,until_at) values(s.receiver,s.sender,now()+interval '20 minutes') on conflict(owner,sender) do update set until_at=case when hb_secret_declines.until_at is null then null else excluded.until_at end;
    perform hb_secret_finish(s.id,'expired');
   elsif not exists(select 1 from hb_visits where member_id=s.sender and room_id=s.parent_room and not away) or not exists(select 1 from hb_visits where member_id=s.receiver and room_id=s.parent_room and not away) then perform hb_secret_finish(s.id,'cancel');end if;
   continue;
  end if;
  if hb_safety_paused() or hb_pair_blocked(s.sender,s.receiver) then perform hb_secret_finish(s.id,'safety');continue;end if;
  if exists(select 1 from hb_members where id in(s.sender,s.receiver) and (banned_until>now() or not adult or not photo_checked)) then perform hb_secret_finish(s.id,'safety');continue;end if;
  if (select count(*) from hb_visits where member_id in(s.sender,s.receiver) and secret_session=s.id)<>2 then perform hb_secret_finish(s.id,'connection');continue;end if;
  if s.phase='greeting' and s.deadline<=now() then
   update hb_secret_sessions set phase='departing',door_at=now(),deadline=now()+interval '6 seconds' where id=s.id;
  elsif s.phase='departing' and s.deadline<=now() then
   insert into hb_rooms(region,number) values('__secret__',nextval('hb_secret_room_number')) returning id into rid;
   delete from hb_focus where member_id in(s.sender,s.receiver);
   update hb_requests set status='cancelled' where status='pending' and (sender in(s.sender,s.receiver) or receiver in(s.sender,s.receiver));
   update hb_visits set room_id=rid,seat=case when member_id=s.sender then 0 else 1 end,expires_at='infinity',away=false,solo_since=null,heartbeat_at=now() where member_id in(s.sender,s.receiver);
   insert into hb_focus(member_id,partner_id) values(s.sender,s.receiver),(s.receiver,s.sender);
   update hb_secret_sessions set phase='connecting',private_room=rid,deadline=now()+interval '15 seconds' where id=s.id;
   perform hb_sync_solo_room(s.parent_room);
  elsif s.phase='connecting' and s.deadline<=now() then perform hb_secret_finish(s.id,'connection');
  elsif s.phase='active' then
   lost:=cardinality(s.lost_by)>0 or exists(select 1 from hb_visits where member_id in(s.sender,s.receiver) and heartbeat_at<now()-interval '6 seconds');
   if lost and s.disconnected_at is null then
    select least(now(),min(heartbeat_at)+interval '6 seconds') into lost_start from hb_visits where member_id in(s.sender,s.receiver);
    lost_start:=greatest(s.clock_at,lost_start);
    v_remaining:=greatest(0,s.remaining-ceil(extract(epoch from lost_start-s.clock_at))::int);
    update hb_secret_sessions set remaining=v_remaining,disconnected_at=lost_start,clock_at=lost_start where id=s.id;
    if extract(epoch from now()-lost_start)+s.pause_used>=30 then perform hb_secret_finish(s.id,'connection');end if;
   elsif lost and extract(epoch from now()-s.disconnected_at)+s.pause_used>=30 then perform hb_secret_finish(s.id,'connection');
   elsif not lost and s.disconnected_at is not null then
    if extract(epoch from now()-s.disconnected_at)+s.pause_used>=30 then perform hb_secret_finish(s.id,'connection');continue;end if;
    elapsed:=ceil(extract(epoch from now()-s.disconnected_at))::int;
    update hb_secret_sessions set disconnected_at=null,pause_used=pause_used+elapsed,clock_at=now() where id=s.id;
   elsif not lost and s.disconnected_at is null and s.remaining<=extract(epoch from now()-s.clock_at) then perform hb_secret_finish(s.id,'timeout');end if;
   if s.extension_until is not null and s.extension_until<=now() and s.hold>0 and exists(select 1 from hb_secret_sessions where id=s.id and phase='active') then
    update hb_members set balance=balance+s.hold where id=s.sender;
    insert into hb_ledger(member_id,label,amount,reference) values(s.sender,'시크릿 룸 연장 취소',s.hold,'secret-extension-release:'||s.id||':'||s.total_seconds) on conflict(reference) do nothing;
    update hb_secret_sessions set hold=0,extension_until=null where id=s.id;
   end if;
  end if;
 end loop;
 for s in select * from hb_secret_sessions where phase='ended' and ended_at>now()-interval '30 minutes' and exists(select 1 from hb_visits where secret_session=hb_secret_sessions.id and away) loop perform hb_secret_restore(s.id);end loop;
end$$;
create or replace function hb_secret_action(p_member uuid,p_data jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare s hb_secret_sessions;v hb_visits;other hb_visits;target uuid;cost integer:=3000;left_seconds integer;op text:=p_data->>'op';name text;drink text;minutes integer;request_key uuid;item hb_visits;orig jsonb:='{}';
begin
 perform pg_advisory_xact_lock(73124);
 perform hb_secret_tick();
 if op='unblock' then delete from hb_secret_declines where owner=p_member and sender=(p_data->>'targetId')::uuid;return '{}';end if;
 if op='invite' then
  target:=(p_data->>'targetId')::uuid;
  if target is null or target=p_member or hb_pair_blocked(p_member,target) or hb_safety_paused() then raise exception '지금은 초대할 수 없어요.';end if;
  if exists(select 1 from hb_secret_sessions where phase<>'ended' and (sender in(p_member,target) or receiver in(p_member,target))) then raise exception '진행 중인 초대를 먼저 확인해 주세요.';end if;
  if exists(select 1 from hb_secret_declines where owner=target and sender=p_member and (until_at is null or until_at>now())) then raise exception '지금은 이 손님에게 초대할 수 없어요.';end if;
  select * into v from hb_visits where member_id=p_member and not away for update;
  select * into other from hb_visits where member_id=target and not away for update;
  if v.id is null or other.id is null or v.room_id<>other.room_id or v.secret_session is not null or other.secret_session is not null or (select region from hb_rooms where id=v.room_id)='__secret__' then raise exception '같은 호점의 손님에게 초대해 주세요.';end if;
  if exists(select 1 from hb_focus where member_id in(p_member,target) and partner_id not in(p_member,target)) then raise exception '지금은 이 손님에게 초대할 수 없어요.';end if;
  if exists(select 1 from hb_members where id in(p_member,target) and (not adult or not photo_checked or banned_until>now())) then raise exception '이용할 수 없는 손님이에요.';end if;
  if (v.seat<>11 and hb_seconds(v)<=0) or (other.seat<>11 and hb_seconds(other)<=0) then raise exception '이용시간을 먼저 확인해 주세요.';end if;
  if exists(select 1 from hb_pair_shell_games g where g.room_id=v.room_id and g.expires_at>now() and (g.round->'players') ?| array[p_member::text,target::text])
   or exists(select 1 from hb_table_magic g cross join lateral hb_magic_rounds(g.state) r where g.room_id=v.room_id and (r->'players') ?| array[p_member::text,target::text] and r->>'phase'<>'ended' and (r->>'expiresAt')::numeric>extract(epoch from now())*1000) then raise exception '진행 중인 게임을 마친 뒤 초대해 주세요.';end if;
  update hb_members set balance=balance-cost where id=p_member and balance>=cost;
  if not found then raise exception '3,000P가 필요해요.';end if;
  insert into hb_secret_sessions(sender,receiver,parent_room) values(p_member,target,v.room_id) returning * into s;
  insert into hb_ledger(member_id,label,amount,reference) values(p_member,'시크릿 룸 포인트 임시 확보',-cost,'secret-hold:'||s.id);
  return jsonb_build_object('id',s.id);
 end if;
 select * into s from hb_secret_sessions where id=(p_data->>'id')::uuid and p_member in(sender,receiver) for update;
 if s.id is null then raise exception '초대를 찾을 수 없어요.';end if;
 if op='ready' and s.phase='active' then return '{}';end if;
 if s.phase='ended' then
  if op='order' and not exists(select 1 from hb_secret_payments where session_id=s.id and request_id=(p_data->>'requestId')::uuid) then raise exception '둘만의 시간이 끝났어요.';end if;
  return jsonb_build_object('ended',true);
 end if;
 if op in('decline','cancel') and s.phase in('invited','greeting') then
  if op='decline' and p_member<>s.receiver then raise exception '받은 초대를 확인해 주세요.';end if;
  if p_member=s.receiver then
   insert into hb_secret_declines(owner,sender,until_at) values(p_member,s.sender,case when p_data->'permanent'='true'::jsonb then null else now()+interval '20 minutes' end)
   on conflict(owner,sender) do update set until_at=case when hb_secret_declines.until_at is null then null else excluded.until_at end;
  else
   insert into hb_secret_declines(owner,sender,until_at) values(s.receiver,s.sender,now()+interval '20 minutes') on conflict(owner,sender) do nothing;
  end if;
  perform hb_secret_finish(s.id,'cancel');return '{}';
 elsif op='accept' and s.phase='invited' and p_member=s.receiver then
  for item in select * from hb_visits where member_id in(s.sender,s.receiver) for update loop
   if item.room_id<>s.parent_room or item.away or hb_seconds(item)<=0 and item.seat<>11 then raise exception '손님의 이용 상태가 바뀌었어요.';end if;
   orig:=orig||jsonb_build_object(item.member_id::text,jsonb_build_object('seconds',hb_seconds(item),'seat',item.seat,'visitId',item.id));
  end loop;
  if (select count(*) from hb_visits where member_id in(s.sender,s.receiver) and room_id=s.parent_room and not away)<>2 then raise exception '손님의 이용 상태가 바뀌었어요.';end if;
  update hb_secret_sessions set phase='greeting',original=orig,deadline=now()+interval '10 seconds' where id=s.id;
  update hb_visits set secret_session=s.id,secret_remaining=(orig->member_id::text->>'seconds')::int,first_guest_shared_time=first_guest_shared_time+coalesce(now()-first_guest_shared_since,interval '0'),first_guest_shared_since=null where member_id in(s.sender,s.receiver);
 elsif op='ready' and s.phase='connecting' then
  update hb_secret_sessions set ready=array(select distinct x from unnest(ready||p_member) x) where id=s.id returning * into s;
  if cardinality(s.ready)=2 then
   update hb_secret_sessions set phase='active',paid=paid+hold,hold=0,total_seconds=1200,clock_at=now(),remaining=1200,deadline=now()+interval '20 minutes' where id=s.id;
   insert into hb_secret_payments values(s.id,s.id,s.sender,3000,1200,0) on conflict do nothing;
   insert into hb_ledger(member_id,label,amount,reference) values(s.sender,'시크릿 룸 · 20분 이용',0,'secret-paid:'||s.id);
  end if;
 elsif op='order' and s.phase='active' then
  drink:=p_data->>'drinkId';request_key:=(p_data->>'requestId')::uuid;
  if request_key is null then raise exception '주문을 다시 확인해 주세요.';end if;
  if exists(select 1 from hb_secret_payments where session_id=s.id and request_id=request_key) then return '{}';end if;
  if s.disconnected_at is not null or s.hold>0 then raise exception '연결과 진행 중인 연장 요청을 먼저 확인해 주세요.';end if;
  if drink not in('highball','wine','wine-hour','beer','whiskey','cocktail','citrus') or drink is null then raise exception '음료를 확인해 주세요.';end if;
  minutes:=coalesce(hb_operating_drink_minutes(drink),case when drink='wine-hour' then 40 else 20 end);
  cost:=greatest(case when drink='wine-hour' then 1000 else 500 end,minutes*150);
  if (p_data->>'expectedMinutes')::int is distinct from minutes or (p_data->>'expectedPrice')::int is distinct from cost then raise exception '음료 가격과 이용시간을 다시 확인해 주세요.';end if;
  update hb_members set balance=balance-cost where id=p_member and balance>=cost;
  if not found then raise exception '포인트가 부족해요.';end if;
  insert into hb_secret_payments values(s.id,request_key,p_member,cost,minutes*60,s.total_seconds);
  update hb_secret_sessions set paid=paid+cost,total_seconds=total_seconds+minutes*60,remaining=remaining+minutes*60 where id=s.id;
  update hb_visits set drink_id=drink where member_id=p_member and secret_session=s.id;
  insert into hb_ledger(member_id,label,amount,reference) values(p_member,'시크릿 룸 음료 · 함께 '||minutes||'분 연장',-cost,'secret-order:'||s.id||':'||request_key);
 elsif op='connection-state' and s.phase='active' and jsonb_typeof(p_data->'connected')='boolean' then
  update hb_secret_sessions set lost_by=case when (p_data->>'connected')::boolean then array_remove(lost_by,p_member) else array(select distinct x from unnest(lost_by||p_member) x) end where id=s.id;
  perform hb_secret_tick();
 elsif op='extend' and s.phase='active' and p_member=s.sender and not s.extension_offered and s.hold=0 then
  left_seconds:=s.remaining-case when s.disconnected_at is null then ceil(extract(epoch from now()-s.clock_at))::int else 0 end;
  if left_seconds>120 or left_seconds<=0 then raise exception '남은 시간이 2분일 때 연장할 수 있어요.';end if;
  update hb_members set balance=balance-cost where id=p_member and balance>=cost;if not found then raise exception '3,000P가 필요해요.';end if;
  update hb_secret_sessions set hold=cost,extension_offered=true,extension_until=least(now()+interval '30 seconds',now()+make_interval(secs=>left_seconds)) where id=s.id;
  insert into hb_ledger(member_id,label,amount,reference) values(p_member,'시크릿 룸 연장 임시 확보',-cost,'secret-extension-hold:'||s.id||':'||s.total_seconds);
 elsif op='extend-respond' and s.phase='active' and p_member=s.receiver and s.hold>0 and s.extension_until>now() then
  if p_data->'accept'='true'::jsonb then
   insert into hb_secret_payments values(s.id,gen_random_uuid(),s.sender,s.hold,1200,s.total_seconds);
   update hb_secret_sessions set paid=paid+hold,hold=0,total_seconds=total_seconds+1200,remaining=remaining+1200,extension_until=null,extension_offered=false where id=s.id;
   insert into hb_ledger(member_id,label,amount,reference) values(s.sender,'시크릿 룸 · 20분 연장',0,'secret-extension-paid:'||s.id||':'||s.total_seconds);
  else
   update hb_members set balance=balance+s.hold where id=s.sender;
   insert into hb_ledger(member_id,label,amount,reference) values(s.sender,'시크릿 룸 연장 취소',s.hold,'secret-extension-release:'||s.id||':'||s.total_seconds) on conflict(reference) do nothing;
   update hb_secret_sessions set hold=0,extension_until=null where id=s.id;
  end if;
 elsif op='leave' and s.phase in('departing','connecting','active') then perform hb_secret_finish(s.id,case when s.phase='active' then 'leave' else 'connection' end);
 else raise exception '이미 처리된 요청이에요. 다시 확인해 주세요.';
 end if;
 return '{}';
end$$;
create or replace function hb_secret_view(p_member uuid) returns jsonb language sql stable security definer set search_path=public as $$
 select jsonb_build_object('id',s.id,'sender',s.sender,'receiver',s.receiver,'phase',s.phase,'deadline',s.deadline,'remaining',greatest(0,s.remaining-case when s.phase='active' and s.disconnected_at is null then ceil(extract(epoch from now()-s.clock_at))::int else 0 end),
 'paused',s.disconnected_at is not null,'extensionUntil',s.extension_until,'extensionOffered',s.extension_offered,'parentRegion',r.region,'parentNumber',r.number,
 'senderName',(select nickname from hb_members where id=s.sender),'receiverName',(select nickname from hb_members where id=s.receiver))
 from hb_secret_sessions s join hb_rooms r on r.id=s.parent_room where p_member in(s.sender,s.receiver) and s.phase<>'ended' order by s.created_at desc limit 1;
$$;
do $$begin
 if to_regprocedure('hb_snapshot_before_secret(uuid,bigint,integer)') is null then alter function hb_snapshot(uuid,bigint,integer) rename to hb_snapshot_before_secret;end if;
 if to_regprocedure('hb_action_before_secret(uuid,text,jsonb)') is null then alter function hb_action(uuid,text,jsonb) rename to hb_action_before_secret;end if;
end$$;
create or replace function hb_snapshot(p_member uuid,p_after bigint default 0,p_limit integer default 10) returns jsonb language plpgsql security definer set search_path=public as $$
declare output jsonb;secret jsonb;v hb_visits;parent uuid;
begin
 perform hb_secret_tick();
 output:=hb_snapshot_before_secret(p_member,p_after,p_limit);secret:=hb_secret_view(p_member);
 output:=jsonb_set(output,'{rooms}',coalesce((select jsonb_agg(item) from jsonb_array_elements(output->'rooms') item where item->>'region'<>'__secret__'),'[]'));
 select * into v from hb_visits where member_id=p_member;
 if secret is not null and secret->>'phase' in('connecting','active') then
  output:=jsonb_set(output,'{visit,seconds}',to_jsonb(greatest(1,(secret->>'remaining')::int)));
  output:=jsonb_set(output,'{visit,soloPaused}',to_jsonb(secret->>'phase'='connecting' or (secret->>'paused')::boolean));
  output:=jsonb_set(output,'{visit,clockEndMs}',to_jsonb(floor(extract(epoch from now())*1000)+(secret->>'remaining')::int*1000));
 end if;
 if v.away and v.secret_session is not null then
  select parent_room into parent from hb_secret_sessions where id=v.secret_session;
  output:=jsonb_set(output,'{visit}',(output->'visit')||jsonb_build_object('region',(select region from hb_rooms where id=parent),'number',(select number from hb_rooms where id=parent),'seconds',v.secret_remaining,'clockEndMs',null));
  output:=output||jsonb_build_object('secretReturn',true);
 end if;
 return output||jsonb_build_object('secretRoom',secret,'secretRoomEnabled',true,'secretDepartures',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'players',jsonb_build_array(s.sender,s.receiver),'startedAt',floor(extract(epoch from s.door_at)*1000),'deadline',s.door_at+interval '6 seconds')) from hb_secret_sessions s where s.parent_room=v.room_id and s.door_at>now()-interval '6.2 seconds'),'[]'),
 'secretArrivals',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'players',jsonb_build_array(s.sender,s.receiver),'startedAt',floor(extract(epoch from s.ended_at)*1000),'deadline',s.ended_at+interval '6 seconds')) from hb_secret_sessions s where s.parent_room=v.room_id and s.phase='ended' and s.private_room is not null and s.ended_at>now()-interval '6.2 seconds'),'[]'),
 'secretDeclines',coalesce((select jsonb_agg(jsonb_build_object('id',d.sender,'nickname',m.nickname,'permanent',d.until_at is null,'until',d.until_at)) from hb_secret_declines d join hb_members m on m.id=d.sender where d.owner=p_member and (d.until_at is null or d.until_at>now())),'[]'));
end$$;
create or replace function hb_action(p_member uuid,p_action text,p_data jsonb default '{}') returns jsonb language plpgsql security definer set search_path=public as $$
declare s hb_secret_sessions;v hb_visits;rid uuid;slot integer;
begin
 perform pg_advisory_xact_lock(73124);perform hb_secret_tick();
 select * into s from hb_secret_sessions where p_member in(sender,receiver) and phase<>'ended' limit 1;
 if p_action='enter' and p_data->>'region'='__secret__' then raise exception '초대를 수락하고 입장해 주세요.';end if;
 if s.id is not null and s.phase<>'invited' then
  if p_action='order' and s.phase='active' then return hb_secret_action(p_member,p_data||jsonb_build_object('op','order','id',s.id));end if;
  if p_action='leave' then perform hb_secret_finish(s.id,case when s.phase='active' then 'leave' else 'cancel' end);return '{}';end if;
  if p_action in('enter','order','move','request','respond','focus-end','preview') then raise exception '시크릿 룸 이동을 마친 뒤 이용해 주세요.';end if;
 end if;
 if p_action='enter' then
  select * into v from hb_visits where member_id=p_member and secret_session is not null and away;
  if v.id is not null and v.secret_remaining>0 and v.expires_at>now() then
   select id into rid from hb_rooms where region=p_data->>'region' and number=(p_data->>'number')::int and region<>'__secret__';
   if rid is null or hb_room_blocked(p_member,rid) then raise exception '입장할 호점을 확인해 주세요.';end if;
   select i into slot from generate_series(0,10) i where not exists(select 1 from hb_visits where room_id=rid and seat=i) order by i limit 1;
   if slot is null then raise exception '빈자리가 없어요.';end if;
   update hb_visits set room_id=rid,seat=slot,away=false,expires_at=now()+make_interval(secs=>v.secret_remaining),secret_remaining=null,secret_session=null,solo_since=null,heartbeat_at=now() where member_id=p_member;return '{}';
  end if;
 end if;
 return hb_action_before_secret(p_member,p_action,p_data);
end$$;
revoke all on function hb_secret_action(uuid,jsonb),hb_secret_finish(uuid,text),hb_secret_restore(uuid),hb_secret_tick(),hb_secret_view(uuid),hb_snapshot(uuid,bigint,integer),hb_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function hb_secret_action(uuid,jsonb),hb_secret_tick(),hb_snapshot(uuid,bigint,integer),hb_action(uuid,text,jsonb) to service_role;

create or replace function hb_secret_game_guard() returns trigger language plpgsql security definer set search_path=public as $$
declare players jsonb;r jsonb;
begin
 perform pg_advisory_xact_lock(73124);
 if tg_table_name='hb_table_magic' then
  for r in select * from hb_magic_rounds(new.state) loop
   if r->>'phase'='ended' or (r->>'expiresAt')::numeric<=extract(epoch from now())*1000 then continue;end if;
   if exists(select 1 from hb_secret_sessions s where s.phase in('invited','greeting','departing','connecting') and r->'players' ?| array[s.sender::text,s.receiver::text]) then raise exception '초대와 이동을 마친 뒤 게임을 시작해 주세요.';end if;
  end loop;
 else
  players:=new.round->'players';
  if exists(select 1 from hb_secret_sessions s where s.phase in('invited','greeting','departing','connecting') and players ?| array[s.sender::text,s.receiver::text]) then raise exception '초대와 이동을 마친 뒤 게임을 시작해 주세요.';end if;
 end if;
 return new;
end$$;
create or replace trigger hb_secret_magic_guard before insert or update on hb_table_magic for each row execute function hb_secret_game_guard();
create or replace trigger hb_secret_cups_guard before insert or update on hb_pair_shell_games for each row execute function hb_secret_game_guard();
revoke all on function hb_secret_game_guard() from public,anon,authenticated;

create or replace function hb_secret_member_remove() returns trigger language plpgsql security definer set search_path=public as $$
declare sid uuid;
begin
 for sid in select id from hb_secret_sessions where old.id in(sender,receiver) and phase<>'ended' loop perform hb_secret_finish(sid,'connection');end loop;
 return old;
end$$;
create or replace trigger hb_secret_member_remove before delete on hb_members for each row execute function hb_secret_member_remove();
revoke all on function hb_secret_member_remove() from public,anon,authenticated;
commit;
