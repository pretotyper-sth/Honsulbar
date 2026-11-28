begin;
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
  if e->>'name' not in ('app_open','welcome_open','login_start','login_error','subscription_error','subscription_cancel','subscription_mock','entry_intent','shop_view','subscription_view','subscription_start','subscription_confirm','coupon_submit','coupon_error','settings_view','profile_view','contact_blocking_view','contact_import_start','contact_import_success','contact_import_error','contact_manual_open','contact_registration_start','contact_registration_error','contact_unblock_start','contact_unblock_error','waiting_game_open','waiting_game_close','bgm_open','bgm_volume_change','bar_view_first','bar_view_third','bar_view_flat','exit_prompt','exit_cancel','exit_confirm','phone_consent_refresh') then raise exception 'Invalid UBL event';end if;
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
 if p_name not in ('authenticated','enter_success','coupon_success','contact_registered','contact_unblocked') or p_member is null then raise exception 'Invalid server event';end if;
 insert into hb_ubl_sessions(id,visitor,member_id,is_test) values(p_sid,p_visitor,p_member,p_test) on conflict do nothing;
 select * into s from hb_ubl_sessions where id=p_sid for update;
 if s.visitor<>p_visitor or s.is_test<>p_test or (s.member_id is not null and s.member_id<>p_member) then raise exception 'Invalid UBL session';end if;
 update hb_ubl_sessions set member_id=p_member,last_at=now() where id=p_sid;
 insert into hb_ubl_events(id,session_id,member_id,name,source,is_test) values(md5(p_sid::text||p_name)::uuid,p_sid,p_member,p_name,'server',p_test) on conflict(id) do nothing;
end $$;
revoke all on function hb_ubl_ingest(uuid,uuid,uuid,boolean,jsonb),hb_ubl_server(uuid,uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function hb_ubl_ingest(uuid,uuid,uuid,boolean,jsonb),hb_ubl_server(uuid,uuid,uuid,boolean,text) to service_role;
create or replace function public.hb_monitor_snapshot() returns jsonb
language plpgsql security definer set search_path=public as $$
begin
 return jsonb_build_object(
  'databaseBytes',pg_database_size(current_database()),
  'connections',(select count(*) from pg_stat_activity where datname=current_database()),
  'maxConnections',current_setting('max_connections')::integer,
  'activeVisits',(select count(*) from hb_visits where not away),
  'ublEvents24h',(select count(*) from hb_ubl_events where is_test=false and created_at>now()-interval '24 hours')
 );
end $$;
revoke all on function hb_monitor_snapshot() from public,anon,authenticated;
grant execute on function hb_monitor_snapshot() to service_role;
commit;
