-- Keep the existing session, identity, test-data and goal protections.
do $$
declare source text;
begin
 source:=pg_get_functiondef('public.hb_ubl_ingest(uuid,uuid,uuid,boolean,jsonb)'::regprocedure);
 if strpos(source,'''dice_roll''')=0 then
  if strpos(source,'''dice_offer''')=0 then raise exception 'Apply solo shell UBL migration first';end if;
  execute replace(source,'''dice_offer''','''dice_pick'',''dice_roll'',''dice_end'',''dice_error'',''cups_pick'',''cups_confirm'',''cups_end'',''cups_error'',''magic_error'',''secret_invite'',''secret_accept'',''secret_decline'',''secret_cancel'',''secret_enter'',''secret_leave'',''secret_extend'',''secret_error'',''dice_offer''');
 end if;
end $$;
