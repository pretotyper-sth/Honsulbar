-- Keep the existing pair checks and add a visit-bound single-player round.
create or replace function public.hb_validate_pair_shell() returns trigger language plpgsql security definer set search_path=public as $$
declare a uuid:=(new.round->'players'->>0)::uuid; b uuid:=(new.round->'players'->>1)::uuid; va hb_visits; vb hb_visits;
begin
 perform pg_advisory_xact_lock(73124);
 select * into va from hb_visits where member_id=a for share;
 if new.round->>'personal'='true' then
  if jsonb_array_length(new.round->'players')<>1 or jsonb_array_length(new.round->'seats')<>1
   or va.member_id is null or va.away or va.room_id<>new.room_id
   or va.seat<>(new.round->'seats'->>0)::integer
   or (new.round->'visits'->>0 is not null and to_jsonb(va)->>'id' is distinct from new.round->'visits'->>0) then
   raise exception '손님이 자리를 옮겼어요. 다시 시작해 주세요.';
  end if;
 else
  select * into vb from hb_visits where member_id=b for share;
  perform 1 from hb_focus where member_id in(a,b) order by member_id for share;
  if jsonb_array_length(new.round->'players')<>2 or va.member_id is null or vb.member_id is null or va.away or vb.away
   or va.room_id<>new.room_id or vb.room_id<>new.room_id
   or va.seat<>(new.round->'seats'->>0)::integer or vb.seat<>(new.round->'seats'->>1)::integer
   or abs(va.seat-vb.seat)<>1 or va.seat=11 or vb.seat=11
   or not exists(select 1 from hb_focus where member_id=a and partner_id=b)
   or not exists(select 1 from hb_focus where member_id=b and partner_id=a) then
   raise exception '1:1 대화가 끝났어요. 다시 시작해 주세요.';
  end if;
 end if;
 if exists(select 1 from hb_pair_shell_games g where g.pair_key<>new.pair_key and g.room_id=new.room_id and g.expires_at>now()
  and (g.round->'players') ?| array[a::text,b::text]) then raise exception '진행 중인 게임을 마친 뒤 시작해 주세요.';end if;
 return new;
end $$;
revoke all on function public.hb_validate_pair_shell() from public,anon,authenticated;

do $$
declare source text;
begin
 if to_regprocedure('public.hb_ubl_ingest(uuid,uuid,uuid,boolean,jsonb)') is not null then
  source:=pg_get_functiondef('public.hb_ubl_ingest(uuid,uuid,uuid,boolean,jsonb)'::regprocedure);
  if strpos(source,'''cups_offer''')=0 then execute replace(source,'''magic_offer''','''cups_offer'',''cups_start'',''magic_offer''');end if;
  source:=pg_get_functiondef('public.hb_ubl_ingest(uuid,uuid,uuid,boolean,jsonb)'::regprocedure);
  if strpos(source,'''dice_offer''')=0 then execute replace(source,'''cups_offer''','''dice_offer'',''dice_start'',''cups_offer''');end if;
 end if;
end $$;
