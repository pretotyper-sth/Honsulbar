-- Server-only state. One row per public bar serializes the shared table event.
create table if not exists public.hb_table_magic (
 room_id uuid primary key references public.hb_rooms(id) on delete cascade,
 state jsonb not null,
 revision integer not null default 0,
 updated_at timestamptz not null default now()
);
alter table public.hb_table_magic enable row level security;
revoke all on public.hb_table_magic from public,anon,authenticated;
grant all on public.hb_table_magic to service_role;

create or replace function public.hb_magic_rounds(p_state jsonb) returns setof jsonb language sql immutable as $$
 select value->'round' from jsonb_each(coalesce(p_state->'sessions','{}'::jsonb))
 union all select p_state->'round' where p_state ? 'round' and not p_state ? 'sessions';
$$;
create or replace function public.hb_end_member_magic(p_state jsonb,p_member uuid) returns jsonb language plpgsql as $$
declare result jsonb:=p_state;item record;r jsonb;stamp numeric:=floor(extract(epoch from now())*1000);
begin
 if p_state ? 'sessions' then
  for item in select * from jsonb_each(p_state->'sessions') loop
   r:=item.value->'round';
   if r->'players' ? p_member::text and r->>'phase'<>'ended' then
    result:=jsonb_set(result,array['sessions',item.key],item.value||jsonb_build_object('lastEnd',stamp,'round',r||jsonb_build_object('phase','ended','expiresAt',stamp)));
   end if;
  end loop;
 elsif p_state->'round'->'players' ? p_member::text then result:=p_state||jsonb_build_object('lastEnd',stamp,'round',(p_state->'round')||jsonb_build_object('phase','ended','expiresAt',stamp));end if;
 return result;
end $$;

create or replace function public.hb_validate_table_magic() returns trigger
language plpgsql security definer set search_path=public as $$
declare r jsonb; v hb_visits; i integer; person uuid;seen uuid[]:='{}';
begin
 perform pg_advisory_xact_lock(73124);
 new.updated_at:=now();
 for r in select * from hb_magic_rounds(new.state) loop
 if r is null or r='null'::jsonb or r->>'phase'='ended' or (r->>'expiresAt')::numeric<=extract(epoch from now())*1000 then continue; end if;
 if hb_safety_paused() then raise exception '안전 점검 중이에요.'; end if;
 if exists(select 1 from hb_pair_shell_games where room_id=new.room_id and expires_at>now()) then
  raise exception '테이블 게임이 끝나면 해볼 수 있어요.';
 end if;
 for i in 0..jsonb_array_length(r->'players')-1 loop
  person:=(r->'players'->>i)::uuid;
  if person=any(seen) then raise exception '이미 진행 중인 마술이 있어요.';end if;seen:=seen||person;
  if not exists(select 1 from hb_members where id=person and adult and photo_checked and (banned_until is null or banned_until<=now())) then raise exception '이용할 수 없는 손님이에요.'; end if;
  select * into v from hb_visits where member_id=person for share;
  if v.member_id is null or v.away or v.room_id<>new.room_id
   or v.id::text<>(r->'visits'->>i) or v.seat<>(r->'seats'->>i)::integer
   or (v.seat<>11 and hb_seconds(v)<=0) then raise exception '손님이 자리를 옮겼어요.'; end if;
  if r->>'receiver' is not null then
   if not exists(select 1 from hb_focus where member_id=person and partner_id=((case when person=(r->>'sender')::uuid then r->>'receiver' else r->>'sender' end)::uuid)) then
    raise exception '1:1 대화가 끝났어요.';
   end if;
   if hb_pair_blocked((r->>'sender')::uuid,(r->>'receiver')::uuid) then raise exception '이용자 보호로 연결할 수 없어요.'; end if;
  elsif not coalesce((r->>'personal')::boolean,false) and exists(select 1 from hb_focus where member_id=person) then raise exception '대화 상태가 바뀌었어요.';
  end if;
 end loop;
 end loop;
 return new;
end $$;
create or replace trigger hb_magic_validate before insert or update on public.hb_table_magic
 for each row execute function public.hb_validate_table_magic();

create or replace function public.hb_cancel_table_magic() returns trigger
language plpgsql security definer set search_path=public as $$
declare person uuid;
begin
 person:=case when tg_op='INSERT' then new.member_id else old.member_id end;
 update hb_table_magic set state=hb_end_member_magic(state,person),revision=revision+1
 where exists(select 1 from hb_magic_rounds(state) r where r->'players' ? person::text and r->>'phase'<>'ended');
 if tg_op='DELETE' then return old; end if;return new;
end $$;
create or replace trigger hb_magic_focus_change after insert or delete or update on public.hb_focus
 for each row execute function public.hb_cancel_table_magic();
create or replace trigger hb_magic_visit_end after delete on public.hb_visits
 for each row execute function public.hb_cancel_table_magic();
create or replace trigger hb_magic_visit_move after update of seat,room_id,away on public.hb_visits
 for each row when(old.seat is distinct from new.seat or old.room_id is distinct from new.room_id or old.away is distinct from new.away)
 execute function public.hb_cancel_table_magic();

-- The existing cup validator is preserved; this second guard shares the same table lock.
create or replace function public.hb_shell_magic_guard() returns trigger
language plpgsql security definer set search_path=public as $$
begin
 perform pg_advisory_xact_lock(73124);
 if exists(select 1 from hb_table_magic g cross join lateral hb_magic_rounds(g.state) r where g.room_id=new.room_id
  and r->>'phase'<>'ended' and (r->>'expiresAt')::numeric>extract(epoch from now())*1000) then
  raise exception '테이블 마술이 끝나면 해볼 수 있어요.';
 end if;
 return new;
end $$;
create or replace trigger hb_shell_magic_guard before insert or update on public.hb_pair_shell_games
 for each row execute function public.hb_shell_magic_guard();
revoke all on function public.hb_validate_table_magic(),public.hb_cancel_table_magic(),public.hb_shell_magic_guard() from public;

-- Extend the existing allowlist without changing session validation.
do $migration$
declare source text;
begin
 source:=pg_get_functiondef('public.hb_ubl_ingest(uuid,uuid,uuid,boolean,jsonb)'::regprocedure);
 if strpos(source,'''magic_offer''')=0 then
  if strpos(source,'''review_request_error'')')=0 then raise exception 'Expected UBL client allowlist'; end if;
  execute replace(source,'''review_request_error'')','''review_request_error'',''magic_offer'',''magic_start'',''magic_invite'',''magic_accept'',''magic_decline'',''magic_step'',''magic_finish'',''magic_cancel'',''magic_inspect'',''magic_fold'')');
 end if;
end $migration$;

do $retention$
begin
 if to_regprocedure('public.hb_retention_before_table_magic()') is null then
  alter function public.hb_retention() rename to hb_retention_before_table_magic;
 end if;
end $retention$;
create or replace function public.hb_retention() returns void language plpgsql security definer set search_path=public as $$
begin
 perform hb_retention_before_table_magic();
 delete from hb_table_magic where updated_at<now()-interval '1 day';
end $$;
revoke all on function public.hb_retention(),public.hb_retention_before_table_magic() from public,anon,authenticated;
grant execute on function public.hb_retention() to service_role;

revoke all on function hb_magic_rounds(jsonb),hb_end_member_magic(jsonb,uuid) from public,anon,authenticated;
grant execute on function hb_magic_rounds(jsonb) to service_role;
