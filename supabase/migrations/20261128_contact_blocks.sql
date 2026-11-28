begin;
create table if not exists hb_contact_config(id integer primary key check(id=1),enabled boolean not null default false);
insert into hb_contact_config(id) values(1) on conflict do nothing;
create table if not exists hb_contact_phones(
 member_id uuid primary key references hb_members on delete cascade,
 phone_hash text not null check(phone_hash ~ '^[a-f0-9]{64}$'),verified_at timestamptz not null default now()
);
create index if not exists hb_contact_phones_hash on hb_contact_phones(phone_hash);
create table if not exists hb_contact_blocks(
 id uuid primary key default gen_random_uuid(),member_id uuid not null references hb_members on delete cascade,
 phone_hash text not null check(phone_hash ~ '^[a-f0-9]{64}$'),suffix text not null check(suffix ~ '^\d{4}$'),
 label text not null check(length(label) between 40 and 512),created_at timestamptz not null default now(),unique(member_id,phone_hash)
);
alter table hb_contact_blocks add column if not exists source text not null default 'manual' check(source in ('contacts','manual'));
create table if not exists hb_contact_attempts(member_id uuid primary key references hb_members on delete cascade,window_started_at timestamptz not null default now(),attempts integer not null default 0);
create or replace function hb_contact_allow_attempt(p_member uuid) returns boolean language plpgsql security definer set search_path=public as $$declare n integer;begin
 insert into hb_contact_attempts(member_id,attempts) values(p_member,1) on conflict(member_id) do update set
 attempts=case when hb_contact_attempts.window_started_at<=now()-interval '1 minute' then 1 else least(hb_contact_attempts.attempts+1,61) end,
 window_started_at=case when hb_contact_attempts.window_started_at<=now()-interval '1 minute' then now() else hb_contact_attempts.window_started_at end returning attempts into n;
 return n<=60;
end $$;
create index if not exists hb_contact_blocks_hash on hb_contact_blocks(phone_hash,member_id);
create or replace function hb_contacts_enabled() returns boolean language sql stable security definer set search_path=public as $$select enabled from hb_contact_config where id=1$$;
create or replace function hb_contact_gate(p_member uuid) returns jsonb language sql stable security definer set search_path=public as $$
 select jsonb_build_object('enabled',hb_contacts_enabled(),'verified',exists(select 1 from hb_contact_phones where member_id=p_member))
$$;
create or replace function hb_contact_state(p_member uuid) returns jsonb language sql stable security definer set search_path=public as $$
 select hb_contact_gate(p_member)||jsonb_build_object('contacts',coalesce((select jsonb_agg(to_jsonb(t)) from
 (select id,suffix,label,source,created_at as "createdAt" from hb_contact_blocks where member_id=p_member order by created_at desc,id) t),'[]'))
$$;
create or replace function hb_pair_blocked(a uuid,b uuid) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from hb_blocks where (member_id=a and target_id=b) or (member_id=b and target_id=a))
 or exists(select 1 from hb_tickets where kind='report' and ((member_id=a and target_id=b) or (member_id=b and target_id=a)))
 or exists(select 1 from hb_contact_blocks c join hb_contact_phones p on p.phone_hash=c.phone_hash
 where (c.member_id=a and p.member_id=b) or (c.member_id=b and p.member_id=a))
$$;
create or replace function hb_contact_cleanup(p_member uuid) returns void language plpgsql security definer set search_path=public as $$
begin
 delete from hb_quick_offers where hb_pair_blocked(first_member,second_member);
 delete from hb_focus where (member_id=p_member or partner_id=p_member) and hb_pair_blocked(member_id,partner_id);
 update hb_requests set status='cancelled' where status='pending' and (sender=p_member or receiver=p_member) and hb_pair_blocked(sender,receiver);
 delete from hb_signals where (sender=p_member or receiver=p_member) and hb_pair_blocked(sender,receiver);
 delete from hb_photo_access where (member_id=p_member or target_id=p_member) and hb_pair_blocked(member_id,target_id);
 if exists(select 1 from hb_visits a join hb_visits b on a.room_id=b.room_id where a.member_id=p_member and not a.away and not b.away and b.member_id<>p_member and hb_pair_blocked(p_member,b.member_id)) then perform hb_action(p_member,'leave','{}');end if;
end $$;
create or replace function hb_contact_verify(p_member uuid,p_hash text) returns void language plpgsql security definer set search_path=public as $$
begin
 perform pg_advisory_xact_lock(73124);
 insert into hb_contact_phones(member_id,phone_hash) values(p_member,p_hash) on conflict(member_id) do update set phone_hash=excluded.phone_hash,verified_at=now();
 perform hb_contact_cleanup(p_member);
end $$;
create or replace function hb_contact_add(p_member uuid,p_entries jsonb) returns void language plpgsql security definer set search_path=public as $$
begin
 perform pg_advisory_xact_lock(73124);
 if not hb_contacts_enabled() or not exists(select 1 from hb_contact_phones where member_id=p_member) then raise exception '전화번호 제공에 동의한 뒤 다시 로그인해 주세요.';end if;
 if jsonb_typeof(p_entries)<>'array' or jsonb_array_length(p_entries) not between 1 and 100 then raise exception '한 번에 100명까지 등록할 수 있어요.';end if;
 if (select count(*) from hb_contact_blocks where member_id=p_member)+(select count(distinct e->>'phoneHash') from jsonb_array_elements(p_entries) e where not exists(select 1 from hb_contact_blocks c where c.member_id=p_member and c.phone_hash=e->>'phoneHash'))>5000 then raise exception '지인은 최대 5,000명까지 등록할 수 있어요.';end if;
 insert into hb_contact_blocks(member_id,phone_hash,suffix,label,source)
 select p_member,e->>'phoneHash',e->>'suffix',e->>'label',coalesce(e->>'source','manual') from jsonb_array_elements(p_entries) e
 on conflict(member_id,phone_hash) do update set
 source=case when hb_contact_blocks.source='manual' or excluded.source='manual' then 'manual' else 'contacts' end,
 label=case when excluded.source='manual' then excluded.label else hb_contact_blocks.label end;
 perform hb_contact_cleanup(p_member);
end $$;
create or replace function hb_contact_remove(p_member uuid,p_id uuid) returns void language sql security definer set search_path=public as $$
 delete from hb_contact_blocks where member_id=p_member and id=p_id
$$;
-- Existing sessions cannot remain in a shared room without a verified matching identity.
create or replace function hb_contact_activation() returns trigger language plpgsql security definer set search_path=public as $$declare person uuid;begin
 if new.enabled and not old.enabled then
  perform pg_advisory_xact_lock(73124);
  for person in select member_id from hb_visits where not exists(select 1 from hb_contact_phones p where p.member_id=hb_visits.member_id) loop
   perform hb_action(person,'leave','{}');
  end loop;
  delete from hb_quick_waiting w where not exists(select 1 from hb_contact_phones p where p.member_id=w.member_id);
  delete from hb_quick_offers where not exists(select 1 from hb_contact_phones p where p.member_id=first_member) or not exists(select 1 from hb_contact_phones p where p.member_id=second_member);
 end if;
 return new;
end $$;
drop trigger if exists hb_contact_activation on hb_contact_config;
create trigger hb_contact_activation after update of enabled on hb_contact_config for each row execute function hb_contact_activation();
-- A contact permission change must not be bypassed by older app builds or direct calls.
create or replace function hb_quick_eligible(p_member uuid) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from hb_members where id=p_member and adult and photo_checked and photo is not null and (banned_until is null or banned_until<=now()))
 and (not hb_contacts_enabled() or exists(select 1 from hb_contact_phones where member_id=p_member))
$$;
do $migration$ declare source text;begin
 source:=pg_get_functiondef('hb_action_before_triage(uuid,text,jsonb)'::regprocedure);
 if strpos(source,'hb_contacts_enabled()')=0 then
  if strpos(source,'perform pg_advisory_xact_lock(73124);')=0 then raise exception 'Expected action locking rule';end if;
  execute replace(source,'perform pg_advisory_xact_lock(73124);','perform pg_advisory_xact_lock(73124);
  if p_action in (''enter'',''preview'',''signal'',''request'',''respond'',''move'') and hb_contacts_enabled() and not exists(select 1 from hb_contact_phones where member_id=p_member) then raise exception ''전화번호 제공에 동의한 뒤 다시 로그인해 주세요.'';end if;');
 end if;
 source:=pg_get_functiondef('apply_toss_login_disconnect(text,text)'::regprocedure);
 if strpos(source,'hb_contact_phones')=0 then
  if strpos(source,'delete from hb_sessions')=0 then raise exception 'Expected unlink session cleanup';end if;
  execute replace(source,'delete from hb_sessions','delete from hb_contact_blocks where member_id in(select id from hb_members where toss_key=p_user_key);
  delete from hb_contact_phones where member_id in(select id from hb_members where toss_key=p_user_key);
  delete from hb_sessions');
 end if;
end $migration$;
do $$declare t text;f record;begin
 foreach t in array array['hb_contact_config','hb_contact_phones','hb_contact_blocks','hb_contact_attempts'] loop
 execute format('alter table %I enable row level security',t);
 execute format('revoke all on %I from public,anon,authenticated',t);
 end loop;
 for f in select oid::regprocedure as signature from pg_proc where pronamespace='public'::regnamespace and (proname like 'hb_contact%' or proname in ('hb_pair_blocked','hb_quick_eligible')) loop
 execute format('revoke all on function %s from public,anon,authenticated',f.signature);
 execute format('grant execute on function %s to service_role',f.signature);
 end loop;
end $$;
commit;
