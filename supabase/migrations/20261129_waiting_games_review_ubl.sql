begin;
-- Preserve all existing ingestion validation and ownership checks.
do $migration$
declare source text;
begin
 source:=pg_get_functiondef('public.hb_ubl_ingest(uuid,uuid,uuid,boolean,jsonb)'::regprocedure);
 if strpos(source,'''review_request''')=0 then
  if strpos(source,'''phone_consent_refresh'')')=0 then raise exception 'Expected UBL client allowlist'; end if;
  execute replace(source,'''phone_consent_refresh'')','''phone_consent_refresh'',''lobby_wait_start'',''lobby_game_offer'',''lobby_game_open'',''lobby_game_close'',''lobby_match_found'',''lobby_first_guest'',''lobby_wait_cancel'',''lobby_game_coaster_select'',''lobby_game_coaster_start'',''lobby_game_coaster_finish'',''lobby_game_memory_select'',''lobby_game_memory_start'',''lobby_game_memory_finish'',''lobby_game_count_select'',''lobby_game_count_start'',''lobby_game_count_finish'',''bar_game_coaster_select'',''bar_game_coaster_start'',''bar_game_coaster_finish'',''bar_game_memory_select'',''bar_game_memory_start'',''bar_game_memory_finish'',''bar_game_count_select'',''bar_game_count_start'',''bar_game_count_finish'',''review_request'',''review_request_resolved'',''review_request_error'')');
 end if;
end $migration$;
commit;
