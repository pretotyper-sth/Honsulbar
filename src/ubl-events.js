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
