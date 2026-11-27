begin;
create table if not exists public.hb_ubl_config(id integer primary key check(id=1),is_test boolean not null default false);
insert into hb_ubl_config(id) values(1) on conflict do nothing;
create table if not exists public.hb_ubl_sessions(
 id uuid primary key,visitor uuid not null,member_id uuid references hb_members(id) on delete set null,
 is_test boolean not null,created_at timestamptz not null default now(),last_at timestamptz not null default now(),event_count integer not null default 0
);
create table if not exists public.hb_ubl_events(
 id uuid primary key default gen_random_uuid(),session_id uuid references hb_ubl_sessions(id) on delete cascade,
 member_id uuid references hb_members(id) on delete set null,name text not null,source text not null check(source in('client','server')),
 is_test boolean not null,created_at timestamptz not null default now(),goal_ref text unique
);
alter table hb_ubl_events add column if not exists event_order bigint generated always as identity;
create index if not exists hb_ubl_events_time on hb_ubl_events(is_test,created_at desc);
create index if not exists hb_ubl_events_session on hb_ubl_events(session_id,created_at);
create index if not exists hb_ubl_sessions_member on hb_ubl_sessions(member_id,last_at desc);
alter table hb_ubl_config enable row level security;
alter table hb_ubl_sessions enable row level security;
alter table hb_ubl_events enable row level security;
revoke all on hb_ubl_config,hb_ubl_sessions,hb_ubl_events from anon,authenticated;
create or replace function public.hb_ubl_ingest(p_sid uuid,p_visitor uuid,p_member uuid,p_test boolean,p_events jsonb) returns integer
language plpgsql security definer set search_path=public as $$
declare s hb_ubl_sessions;e jsonb;n integer:=0;r integer;
begin
 if jsonb_typeof(p_events)<>'array' or jsonb_array_length(p_events)>20 then raise exception 'Invalid UBL batch';end if;
 insert into hb_ubl_sessions(id,visitor,member_id,is_test) values(p_sid,p_visitor,p_member,p_test) on conflict do nothing;
 select * into s from hb_ubl_sessions where id=p_sid for update;
 if s.visitor<>p_visitor or s.is_test<>p_test or (s.member_id is not null and p_member is not null and s.member_id<>p_member) then raise exception 'Invalid UBL session';end if;
 if s.event_count>=500 then return 0;end if;
 for e in select * from jsonb_array_elements(p_events) loop
  if e->>'name' not in ('app_open','welcome_open','login_start','login_error','subscription_error','subscription_cancel','subscription_mock','entry_intent','shop_view','subscription_view','subscription_start','subscription_confirm','coupon_submit') then raise exception 'Invalid UBL event';end if;
  insert into hb_ubl_events(id,session_id,member_id,name,source,is_test,created_at)
   values((e->>'id')::uuid,p_sid,p_member,e->>'name','client',p_test,least(now(),greatest(now()-interval '10 minutes',(e->>'at')::timestamptz))) on conflict(id) do nothing;
  get diagnostics r=row_count;n:=n+r;
 end loop;
 update hb_ubl_sessions set member_id=coalesce(member_id,p_member),last_at=now(),event_count=event_count+n where id=p_sid;
 return n;
end $$;
create or replace function public.hb_ubl_server(p_sid uuid,p_visitor uuid,p_member uuid,p_test boolean,p_name text) returns void
language plpgsql security definer set search_path=public as $$
declare s hb_ubl_sessions;
begin
 if p_name not in ('authenticated','enter_success','coupon_success') or p_member is null then raise exception 'Invalid server event';end if;
 insert into hb_ubl_sessions(id,visitor,member_id,is_test) values(p_sid,p_visitor,p_member,p_test) on conflict do nothing;
 select * into s from hb_ubl_sessions where id=p_sid for update;
 if s.visitor<>p_visitor or s.is_test<>p_test or (s.member_id is not null and s.member_id<>p_member) then raise exception 'Invalid UBL session';end if;
 update hb_ubl_sessions set member_id=p_member,last_at=now() where id=p_sid;
 insert into hb_ubl_events(id,session_id,member_id,name,source,is_test) values(md5(p_sid::text||p_name)::uuid,p_sid,p_member,p_name,'server',p_test) on conflict(id) do nothing;
end $$;
create or replace function public.hb_ubl_subscription_goal() returns trigger language plpgsql security definer set search_path=public as $$
declare s hb_ubl_sessions;
begin
 if new.label<>'월간 구독' or new.reference not like 'sub:%' then return new;end if;
 if exists(select 1 from hb_ledger where member_id=new.member_id and label='월간 구독' and id<>new.id) then return new;end if;
 select * into s from hb_ubl_sessions where member_id=new.member_id and last_at>now()-interval '24 hours' order by exists(select 1 from hb_ubl_events e where e.session_id=hb_ubl_sessions.id and e.name='subscription_start' and e.created_at>now()-interval '24 hours') desc,last_at desc limit 1;
 insert into hb_ubl_events(session_id,member_id,name,source,is_test,goal_ref) values(s.id,new.member_id,'subscription_success','server',coalesce(s.is_test,(select is_test from hb_ubl_config where id=1)),new.reference) on conflict(goal_ref) do nothing;
 return new;
end $$;
create or replace trigger hb_ubl_subscription_goal after insert on hb_ledger for each row execute function hb_ubl_subscription_goal();
create or replace function public.hb_ubl_dashboard(p_from date,p_to date,p_test boolean,p_event text default '') returns jsonb
language plpgsql security definer set search_path=public as $$
declare result jsonb;
begin
 if p_to<p_from or p_to-p_from>89 then raise exception '조회 기간은 1~90일로 선택해 주세요.';end if;
 with events as not materialized (
  select * from hb_ubl_events where is_test=p_test and created_at>=p_from::timestamp at time zone 'Asia/Seoul' and created_at<(p_to+1)::timestamp at time zone 'Asia/Seoul'
 ), cohort as (
  select distinct on(session_id) session_id,created_at as opened,event_order as opened_order from events where name='app_open' order by session_id,created_at,event_order
 ), paths as (
  select c.*,v.at as viewed,b.at as clicked,g.at as goal,i.at as intended,x.at as entered
  from cohort c
  left join lateral(select created_at as at,event_order as seq from events where session_id=c.session_id and name='subscription_view' and (created_at,event_order)>(c.opened,c.opened_order) order by created_at,event_order limit 1)v on true
  left join lateral(select created_at as at,event_order as seq from events where session_id=c.session_id and name='subscription_start' and (created_at,event_order)>(v.at,v.seq) order by created_at,event_order limit 1)b on true
  left join lateral(select created_at as at,event_order as seq from events where session_id=c.session_id and name='subscription_success' and (created_at,event_order)>(b.at,b.seq) order by created_at,event_order limit 1)g on true
  left join lateral(select created_at as at,event_order as seq from events where session_id=c.session_id and name='entry_intent' and (created_at,event_order)>(c.opened,c.opened_order) order by created_at,event_order limit 1)i on true
  left join lateral(select created_at as at,event_order as seq from events where session_id=c.session_id and name='enter_success' and (created_at,event_order)>(i.at,i.seq) order by created_at,event_order limit 1)x on true
 )
 select jsonb_build_object(
  'funnel',(select jsonb_build_object('app_open',count(*),'subscription_view',count(viewed),'subscription_start',count(clicked),'subscription_success',count(goal),'entry_intent',count(intended),'enter_success',count(entered)) from paths),
  'counts',coalesce((select jsonb_object_agg(name,n) from(select name,count(*) n from events group by name)t),'{}'),
  'goals',(select count(*) from events where name='subscription_success'),
  'unattributedGoals',(select count(*) from events where name='subscription_success' and session_id is null),
  'logs',coalesce((select jsonb_agg(to_jsonb(t)) from(select created_at,name,source,session_id,member_id from events where p_event='' or name=p_event order by created_at desc,event_order desc limit 100)t),'[]')
 ) into result;
 return result;
end $$;
-- UBL follows the existing 90-day event retention policy.
do $migration$
declare f regprocedure;source text;
begin
 select p.oid::regprocedure into f from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'hb_retention%' and strpos(pg_get_functiondef(p.oid),'delete from hb_events where')>0 limit 1;
 if f is not null then
  source:=pg_get_functiondef(f);
  if strpos(source,'delete from hb_ubl_events')=0 then
   execute replace(source,'delete from hb_events where', 'delete from hb_ubl_events where created_at<now()-interval ''90 days''; delete from hb_ubl_sessions where last_at<now()-interval ''90 days''; delete from hb_events where');
  end if;
 end if;
end $migration$;
revoke all on function hb_ubl_ingest(uuid,uuid,uuid,boolean,jsonb),hb_ubl_server(uuid,uuid,uuid,boolean,text),hb_ubl_subscription_goal(),hb_ubl_dashboard(date,date,boolean,text) from public,anon,authenticated;
grant execute on function hb_ubl_ingest(uuid,uuid,uuid,boolean,jsonb),hb_ubl_server(uuid,uuid,uuid,boolean,text),hb_ubl_dashboard(date,date,boolean,text) to service_role;
commit;
