begin;
alter table public.hb_members add column if not exists coupon_expires_at timestamptz;
create table if not exists public.hb_coupons (
 code text primary key check(code ~ '^[A-Z0-9-]{4,32}$'),
 name text not null check(length(name) between 1 and 60),
 max_uses integer not null check(max_uses between 1 and 100000),
 expires_at timestamptz not null, disabled boolean not null default false,
 created_by text not null, created_at timestamptz not null default now()
);
create table if not exists public.hb_coupon_claims (
 code text references hb_coupons(code), member_id uuid references hb_members(id) on delete cascade,
 created_at timestamptz not null default now(), expires_at timestamptz not null,
 primary key(code,member_id)
);
alter table public.hb_coupons add column if not exists benefit_days integer not null default 7 check(benefit_days between 1 and 365);
alter table public.hb_coupons add column if not exists redeemed_count integer not null default 0 check(redeemed_count>=0);
alter table public.hb_coupons add column if not exists disabled_at timestamptz;
alter table public.hb_coupons add column if not exists disabled_by text;
-- Aggregate usage survives account deletion; personal claim rows still follow account cleanup.
update public.hb_coupons c set redeemed_count=greatest(redeemed_count,(select count(*)::integer from hb_coupon_claims u where u.code=c.code));
create table if not exists public.hb_coupon_attempts (
 member_id uuid primary key references hb_members(id) on delete cascade,
 window_started_at timestamptz not null default now(), attempts integer not null default 0
);
alter table public.hb_coupon_attempts enable row level security;
revoke all on public.hb_coupon_attempts from anon,authenticated;
create or replace function public.hb_allow_coupon_attempt(p_member uuid) returns boolean
language plpgsql security definer set search_path=public as $$
declare n integer;
begin
 insert into hb_coupon_attempts(member_id,window_started_at,attempts) values(p_member,now(),1)
 on conflict(member_id) do update set
  attempts=case when hb_coupon_attempts.window_started_at<=now()-interval '1 minute' then 1 else least(hb_coupon_attempts.attempts+1,11) end,
  window_started_at=case when hb_coupon_attempts.window_started_at<=now()-interval '1 minute' then now() else hb_coupon_attempts.window_started_at end
 returning attempts into n;
 return n<=10;
end $$;
revoke all on function public.hb_allow_coupon_attempt(uuid) from public,anon,authenticated;
grant execute on function public.hb_allow_coupon_attempt(uuid) to service_role;
alter table public.hb_coupons enable row level security;
alter table public.hb_coupon_claims enable row level security;
revoke all on public.hb_coupons,public.hb_coupon_claims from anon,authenticated;
create or replace function public.hb_admin_coupons(p_op text,p_data jsonb,p_email text) returns jsonb
language plpgsql security definer set search_path=public as $$
declare c hb_coupons; result jsonb;
begin
 if p_op='create' then
  if (p_data->>'expiresAt')::timestamptz<=now() then raise exception '등록 기한을 미래로 선택해 주세요.'; end if;
  insert into hb_coupons(code,name,max_uses,expires_at,created_by,benefit_days)
   values(p_data->>'code',p_data->>'name',(p_data->>'maxUses')::integer,(p_data->>'expiresAt')::timestamptz,p_email,coalesce((p_data->>'benefitDays')::integer,7))
   on conflict(code) do nothing returning * into c;
  if c.code is null then raise exception '이미 발급한 코드예요. 다른 코드를 입력해 주세요.'; end if;
 elsif p_op='disable' then
  update hb_coupons set disabled=true,disabled_at=now(),disabled_by=p_email where code=p_data->>'code' and not disabled;
  if not found and not exists(select 1 from hb_coupons where code=p_data->>'code') then raise exception '쿠폰을 찾을 수 없어요.'; end if;
 elsif p_op<>'list' then raise exception '지원하지 않는 요청이에요.';
 end if;
 select coalesce(jsonb_agg(to_jsonb(t)),'[]') into result from (
  select cp.*,cp.redeemed_count as used
  from hb_coupons cp order by created_at desc limit 100
 ) t;
 return result;
end $$;
create or replace function public.hb_claim_coupon(p_member uuid,p_code text) returns timestamptz
language plpgsql security definer set search_path=public as $$
declare c hb_coupons; m hb_members; until_at timestamptz;
begin
 select * into m from hb_members where id=p_member for update;
 if m.id is null or m.banned_until>now() then raise exception '쿠폰을 등록할 수 없는 계정이에요.'; end if;
 select * into c from hb_coupons where code=upper(trim(p_code)) for update;
 if c.code is null then raise exception '쿠폰 코드를 확인해 주세요.'; end if;
 if exists(select 1 from hb_coupon_claims where code=c.code and member_id=p_member) then raise exception '이미 사용한 쿠폰이에요.'; end if;
 if c.disabled or c.expires_at<=now() then raise exception '등록이 종료된 쿠폰이에요.'; end if;
 if c.redeemed_count>=c.max_uses then raise exception '쿠폰이 모두 소진됐어요.'; end if;
 if m.coupon_expires_at>now() then raise exception '무료 이용 기간이 끝난 뒤 등록해 주세요.'; end if;
 if m.sub_access and (m.sub_expires_at is null or m.sub_expires_at>now()) then raise exception '구독 이용 기간이 끝난 뒤 등록해 주세요.'; end if;
 until_at:=now()+make_interval(days=>c.benefit_days);
 insert into hb_coupon_claims(code,member_id,expires_at) values(c.code,p_member,until_at);
 update hb_members set coupon_expires_at=until_at where id=p_member;
 update hb_coupons set redeemed_count=redeemed_count+1 where code=c.code;
 return until_at;
end $$;
create or replace function public.hb_admin_coupon_claims(p_code text,p_page integer default 0) returns jsonb
language sql stable security definer set search_path=public as $$
 select jsonb_build_object('claims',coalesce((select jsonb_agg(to_jsonb(t)) from (
  select u.member_id as "memberId",m.nickname,u.created_at as "registeredAt",u.expires_at as "expiresAt"
  from hb_coupon_claims u left join hb_members m on m.id=u.member_id where u.code=p_code
  order by u.created_at desc,u.member_id limit 20 offset greatest(p_page,0)*20
 ) t),'[]'),'total',(select count(*) from hb_coupon_claims where code=p_code),'page',p_page)
$$;
revoke all on function public.hb_admin_coupon_claims(text,integer) from public,anon,authenticated;
grant execute on function public.hb_admin_coupon_claims(text,integer) to service_role;
create index if not exists hb_coupon_claims_member_created on public.hb_coupon_claims(member_id,created_at desc);
create or replace function public.hb_coupon_history(p_member uuid) returns jsonb
language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (
  select c.code,c.name,u.created_at as "registeredAt",u.created_at as "startsAt",u.expires_at as "expiresAt"
  from hb_coupon_claims u join hb_coupons c on c.code=u.code
  where u.member_id=p_member order by u.created_at desc,c.code limit 10
 ) t
$$;
revoke all on function public.hb_coupon_history(uuid) from public,anon,authenticated;
grant execute on function public.hb_coupon_history(uuid) to service_role;
-- Keep coupon access separate from billing; apply it to the shared charging rule.
do $migration$
declare source text; snapshot_signature regprocedure;
begin
 source:=pg_get_functiondef('public.hb_action_before_safety(uuid,text,jsonb)'::regprocedure);
 if strpos(source,'m.coupon_expires_at')=0 then
  if strpos(source,'subscribed=coalesce(m.sub_access,false) and (m.sub_expires_at is null or m.sub_expires_at>now());')=0 then raise exception 'Expected subscription charging rule'; end if;
  execute replace(source,'subscribed=coalesce(m.sub_access,false) and (m.sub_expires_at is null or m.sub_expires_at>now());',
   'subscribed=(coalesce(m.sub_access,false) and (m.sub_expires_at is null or m.sub_expires_at>now())) or coalesce(m.coupon_expires_at>now(),false);');
 end if;
 select p.oid::regprocedure into snapshot_signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'hb_snapshot%' and strpos(pg_get_functiondef(p.oid),'''subOrderId'',sub_order_id')>0 limit 1;
 source:=pg_get_functiondef(snapshot_signature);
 if strpos(source,'''couponExpiresAt''')=0 then
  if strpos(source,'''subOrderId'',sub_order_id')=0 then raise exception 'Expected member snapshot'; end if;
  execute replace(source,'''subOrderId'',sub_order_id','''subOrderId'',sub_order_id,''couponExpiresAt'',coupon_expires_at');
 end if;
end $migration$;
revoke all on function public.hb_admin_coupons(text,jsonb,text),public.hb_claim_coupon(uuid,text) from public,anon,authenticated;
grant execute on function public.hb_admin_coupons(text,jsonb,text),public.hb_claim_coupon(uuid,text) to service_role;
commit;
