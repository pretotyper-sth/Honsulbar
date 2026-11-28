begin;

-- A zero charge is an eligible free first visit; NULL means no solo credit eligibility.
create or replace function public.hb_sync_solo_room(p_room uuid) returns void
language plpgsql security definer set search_path=public as $$
declare solo boolean;
begin
 select count(*)=1 into solo from hb_visits where room_id=p_room and not away;
 if solo then
  update hb_visits set first_guest_shared_time=first_guest_shared_time+(now()-first_guest_shared_since),
   first_guest_shared_since=null
   where room_id=p_room and not away and first_guest_shared_since is not null;
  update hb_visits set solo_since=now()
   where room_id=p_room and not away and seat<>11 and solo_since is null and expires_at>now();
 else
  update hb_visits set first_guest_shared_since=now()
   where room_id=p_room and not away and first_guest_charge>=0 and first_guest_shared_since is null;
  update hb_visits set expires_at=expires_at+(now()-solo_since),solo_since=null
   where room_id=p_room and solo_since is not null;
 end if;
end $$;

create or replace function public.hb_departure_credit(v public.hb_visits)
returns integer language sql stable set search_path=public as $$
 select case when v.first_guest_charge>=0 and not v.away
  and v.heartbeat_at>=now()-interval '90 seconds'
  and v.first_guest_shared_time+coalesce(now()-v.first_guest_shared_since,interval '0')<interval '1 minute'
  and ((v.first_guest_shared_since is null and v.first_guest_shared_time=interval '0')
   or (v.first_guest_charge>0 and v.first_guest_order_charge=0 and
    (select count(*) from hb_ledger l where l.member_id=v.member_id and l.label='첫 손님 입장 포인트 반환'
     and l.created_at>=date_trunc('day',now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')<3))
 then v.first_guest_charge+v.first_guest_order_charge end;
$$;

create or replace function public.hb_action_before_bar_orientation(p_member uuid,p_action text,p_data jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public as $$
declare prior hb_visits; entered hb_visits; balance_before integer; charged integer;
 credit integer; result jsonb; credit_reference text; first_region text; first_number integer;
begin
 if p_action not in ('enter','leave','order') then
  return hb_action_before_first_guest_credit(p_member,p_action,p_data);
 end if;
 perform pg_advisory_xact_lock(73124);
 perform hb_cleanup();
 select * into prior from hb_visits where member_id=p_member;
 if p_action='enter' and p_data->'firstGuest'='true'::jsonb then
  first_region:=p_data->>'region';
  if first_region is null or first_region not in ('서울','경기','인천','부산','대구') then
   raise exception '선호 지역을 다시 선택해 주세요.';
  end if;
  select r.number into first_number from hb_rooms r where r.region=first_region
   and not exists(select 1 from hb_visits v where v.room_id=r.id and not v.away)
   and not hb_room_blocked(p_member,r.id)
   order by r.number limit 1;
  if first_number is null then
   select coalesce(max(number),0)+1 into first_number from hb_rooms where region=first_region;
   insert into hb_rooms(region,number) values(first_region,first_number);
  end if;
  p_data:=p_data||jsonb_build_object('number',first_number);
 end if;
 if p_action in ('enter','order') then
  select balance into balance_before from hb_members where id=p_member for update;
 end if;
 if p_action='leave' then credit:=hb_departure_credit(prior); end if;
 result:=hb_action_before_first_guest_credit(p_member,p_action,p_data);
 if p_action='enter' then
  select * into entered from hb_visits where member_id=p_member;
  select balance_before-balance into charged from hb_members where id=p_member;
  if entered.id is distinct from prior.id and entered.solo_since is not null and charged>=0 then
   update hb_visits set first_guest_charge=charged,first_guest_entered_at=now() where id=entered.id;
  end if;
 elsif p_action='order' and prior.first_guest_charge>=0 then
  if prior.first_guest_shared_since is null and prior.first_guest_shared_time=interval '0' then
   select balance_before-balance into charged from hb_members where id=p_member;
   update hb_visits set first_guest_order_charge=first_guest_order_charge+charged where id=prior.id;
  else
   update hb_visits set first_guest_charge=null,first_guest_shared_since=null,first_guest_order_charge=0 where id=prior.id;
  end if;
 elsif p_action='leave' and prior.first_guest_charge>=0 and not prior.away then
  -- Only the first explicit departure can qualify, even if the user later rejoins.
  update hb_visits set first_guest_charge=null,first_guest_shared_since=null,first_guest_order_charge=0 where id=prior.id;
  if credit is not null then
   if credit>0 then
    credit_reference:='first-guest-credit:'||prior.id;
    insert into hb_ledger(member_id,label,amount,reference)
     values(p_member,'첫 손님 입장 포인트 반환',credit,credit_reference)
     on conflict(reference) do nothing;
    if found then update hb_members set balance=balance+credit where id=p_member; end if;
   end if;
   -- Free visits end too; their zero charge must not leave a reentry pass behind.
   delete from hb_visits where id=prior.id;
   if prior.refund_previous_visit_id is not null and prior.refund_previous_expires_at>now()
    and exists(select 1 from hb_visits where room_id=prior.refund_previous_room_id and not away) then
    insert into hb_visits(member_id,id,room_id,drink_id,expires_at,away)
     values(p_member,prior.refund_previous_visit_id,prior.refund_previous_room_id,
            prior.refund_previous_drink_id,prior.refund_previous_expires_at,true);
   end if;
   result:=result||jsonb_build_object('firstGuestCredit',credit,'visitEnded',true);
  end if;
 end if;
 if p_action='leave' and prior.refund_previous_visit_id is not null then
  update hb_visits set refund_previous_visit_id=null,refund_previous_room_id=null,
   refund_previous_drink_id=null,refund_previous_expires_at=null
   where member_id=p_member and id=prior.id;
 end if;
 return result;
end $$;

create or replace function public.hb_snapshot_before_bar_orientation(p_member uuid,p_after bigint default 0,p_limit integer default 10)
returns jsonb language plpgsql security definer set search_path=public as $$
declare output jsonb; current_visit hb_visits; credit integer;
begin
 output:=hb_snapshot_before_departure_credit(p_member,p_after,p_limit);
 select * into current_visit from hb_visits where member_id=p_member;
 credit:=hb_departure_credit(current_visit);
 if credit is not null then
  output:=jsonb_set(output,'{visit}',(output->'visit')||jsonb_build_object(
   'departureCredit',credit,
   'departureEndsVisit',true,
   'departureOrderCredit',current_visit.first_guest_order_charge,
   'departureMetGuest',current_visit.first_guest_shared_since is not null
    or current_visit.first_guest_shared_time>interval '0'
  ));
 end if;
 return output;
end $$;

commit;
