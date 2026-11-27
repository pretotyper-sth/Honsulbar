-- Next release only; service-role access, no client can read the hidden answer.
create table if not exists public.hb_pair_shell_games (
 pair_key text primary key,
 room_id uuid not null references public.hb_rooms(id) on delete cascade,
 round jsonb not null,
 revision integer not null default 0,
 expires_at timestamptz not null
);
create index if not exists hb_pair_shell_room_expiry on public.hb_pair_shell_games(room_id,expires_at);
alter table public.hb_pair_shell_games enable row level security;
revoke all on public.hb_pair_shell_games from anon, authenticated;
grant all on public.hb_pair_shell_games to service_role;

-- Ending a conversation or changing seats cannot resurrect its old round.
create or replace function public.hb_cancel_pair_shell() returns trigger language plpgsql security definer set search_path=public as $$
begin
 delete from hb_pair_shell_games where round->'players' ? old.member_id::text;
 return old;
end $$;
create or replace trigger hb_shell_focus_end after delete or update on public.hb_focus for each row execute function public.hb_cancel_pair_shell();
create or replace trigger hb_shell_visit_end after delete on public.hb_visits for each row execute function public.hb_cancel_pair_shell();
create or replace trigger hb_shell_visit_move after update of seat,room_id,away on public.hb_visits for each row
 when (old.seat is distinct from new.seat or old.room_id is distinct from new.room_id or old.away is distinct from new.away)
 execute function public.hb_cancel_pair_shell();

create or replace function public.hb_validate_pair_shell() returns trigger language plpgsql security definer set search_path=public as $$
declare a uuid:=(new.round->'players'->>0)::uuid; b uuid:=(new.round->'players'->>1)::uuid; va hb_visits; vb hb_visits;
begin
 select * into va from hb_visits where member_id=a for share;
 select * into vb from hb_visits where member_id=b for share;
 perform 1 from hb_focus where member_id in(a,b) order by member_id for share;
 if va.member_id is null or vb.member_id is null or va.away or vb.away
 or va.room_id<>new.room_id or vb.room_id<>new.room_id
 or va.seat<>(new.round->'seats'->>0)::integer or vb.seat<>(new.round->'seats'->>1)::integer
 or abs(va.seat-vb.seat)<>1 or va.seat=11 or vb.seat=11
 or not exists(select 1 from hb_focus where member_id=a and partner_id=b)
 or not exists(select 1 from hb_focus where member_id=b and partner_id=a) then
 raise exception '1:1 대화가 끝났어요. 다시 시작해 주세요.';
 end if;
 return new;
end $$;
create or replace trigger hb_shell_validate before insert or update on public.hb_pair_shell_games for each row execute function public.hb_validate_pair_shell();
revoke all on function public.hb_cancel_pair_shell(), public.hb_validate_pair_shell() from public;
create index if not exists hb_pair_shell_expiry on public.hb_pair_shell_games(expires_at);
