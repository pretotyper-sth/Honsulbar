export const UBL_EVENTS={app_open:'앱 방문',welcome_open:'소개 시트',login_start:'로그인 시작',login_error:'로그인 실패·취소',subscription_error:'구독 결제 오류',subscription_cancel:'구독 결제 취소',subscription_mock:'모의 구독(집계 제외)',authenticated:'로그인 확인',entry_intent:'입장 클릭',enter_success:'입장 완료',shop_view:'포인트 화면',subscription_view:'구독 영역 조회',subscription_start:'구독 시작 클릭',subscription_confirm:'구독 결제 확인',subscription_success:'첫 유료구독 완료',coupon_submit:'쿠폰 등록 시도',coupon_success:'쿠폰 등록 완료',coupon_error:'쿠폰 등록 실패',settings_view:'설정 조회',profile_view:'프로필 조회',contact_blocking_view:'지인 차단 조회',contact_import_start:'주소록 불러오기 시작',contact_import_success:'주소록 불러오기 완료',contact_import_error:'주소록 불러오기 실패',contact_manual_open:'번호 직접 등록 열기',contact_registration_start:'지인 등록 시도',contact_registration_error:'지인 등록 실패',contact_registered:'지인 등록 서버 확인',contact_unblock_start:'지인 차단 해제 시도',contact_unblock_error:'지인 차단 해제 실패',contact_unblocked:'지인 차단 해제 서버 확인',waiting_game_open:'혼자 게임 열기',waiting_game_close:'혼자 게임 닫기',bgm_open:'BGM 조절 열기',bgm_volume_change:'BGM 음량 변경',bar_view_first:'1인칭 선택',bar_view_third:'3인칭 선택',bar_view_flat:'2D 선택',exit_prompt:'종료 확인창 조회',exit_cancel:'종료 취소',exit_confirm:'종료 확인',phone_consent_refresh:'전화번호 재동의 시작',lobby_wait_start:'로비 대기 시작',lobby_game_offer:'로비 게임 안내 표시',lobby_game_open:'로비 게임 열기',lobby_game_close:'로비 게임 닫기',lobby_match_found:'로비 자리 검색 결과',lobby_first_guest:'첫 손님으로 기다리기 클릭',lobby_wait_cancel:'로비 대기 취소'};
export const UBL_CLIENT_EVENTS=new Set(Object.keys(UBL_EVENTS).filter(name=>!['authenticated','enter_success','subscription_success','coupon_success','contact_registered','contact_unblocked'].includes(name)));

for (const [context, place] of [['lobby','로비'],['bar','혼술바']]) {
 for (const [game, label] of [['coaster','잔 놓기'],['memory','코스터 기억하기'],['count','잔 수 맞히기']]) {
  for (const [action, verb] of [['select','선택'],['start','시작'],['finish','한 판 완료']]) {
   const name = `${context}_game_${game}_${action}`;
   UBL_EVENTS[name] = `${place} ${label} ${verb}`;
   UBL_CLIENT_EVENTS.add(name);
  }
 }
}
for (const [name, label] of Object.entries({review_request:'토스 리뷰 요청',review_request_resolved:'토스 리뷰 요청 처리(노출·작성 여부 미제공)',review_request_error:'토스 리뷰 요청 오류'})) {
 UBL_EVENTS[name] = label;
 UBL_CLIENT_EVENTS.add(name);
}

for(const [name,label] of Object.entries({magic_offer:'마술 제안 노출',magic_start:'카드 마술 시작',magic_invite:'1:1 마술 제안',magic_accept:'마술 제안 수락',magic_decline:'마술 제안 거절',magic_step:'마술 단계 진행',magic_finish:'마술 결과 확인',magic_cancel:'마술 종료',magic_inspect:'마술 관람 펼치기',magic_fold:'마술 관람 접기'})){UBL_EVENTS[name]=label;UBL_CLIENT_EVENTS.add(name);}
for(const [name,label] of Object.entries({dice_offer:'럭키 주사위 제안 노출',dice_start:'럭키 주사위 시작',cups_offer:'야바위 제안 노출',cups_start:'야바위 시작'})){UBL_EVENTS[name]=label;UBL_CLIENT_EVENTS.add(name);}

for(const [name,label] of Object.entries({dice_pick:'주사위 홀짝 선택',dice_roll:'주사위 굴리기',dice_end:'주사위 종료',dice_error:'주사위 동작 오류',cups_pick:'야바위 컵 선택',cups_confirm:'야바위 확정',cups_end:'야바위 종료',cups_error:'야바위 동작 오류',magic_error:'마술 동작 오류',secret_invite:'시크릿 룸 초대',secret_accept:'시크릿 룸 초대 수락',secret_decline:'시크릿 룸 초대 거절',secret_cancel:'시크릿 룸 이동 취소',secret_enter:'시크릿 룸 입장',secret_leave:'시크릿 룸 종료',secret_extend:'시크릿 룸 시간 연장',secret_error:'시크릿 룸 동작 오류'})){UBL_EVENTS[name]=label;UBL_CLIENT_EVENTS.add(name);}
export function barActionEvent(action,data={},success=true,inSecret=false){
 let event,prefix;
 if(action==='shell-game'){
  prefix=data.kind==='dice'?'dice':'cups';const verb={start:'start',pick:'pick',confirm:prefix==='dice'?'roll':'confirm',cancel:'end',dismiss:'end'}[data.op];if(verb)event=`${prefix}_${verb}`;
 }else if(action==='table-magic'){
  prefix='magic';event=({start:'magic_start',ready:'magic_step',choose:'magic_step','confirm-row':'magic_step',confirm:'magic_finish',cancel:'magic_cancel',respond:data.accept?'magic_accept':'magic_decline'})[data.op];
 }else if(action==='secret-room'){
  prefix='secret';event=({invite:'secret_invite',accept:'secret_accept',decline:'secret_decline',cancel:'secret_cancel',leave:'secret_leave'})[data.op];
 }else if(action==='order'&&inSecret){prefix='secret';event='secret_extend';}
 return event?(success?event:`${prefix}_error`):undefined;
}
