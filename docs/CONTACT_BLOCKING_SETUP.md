# 지인 차단 연결 및 확인

SDK 3.5의 Device.getContacts는 연락처 이름·번호와 검색·페이지 조회를 제공하며 기기의 가족/회사 그룹 구분은 제공하지 않는다. 앱 권한은 contacts/read이며 주소록 조회는 설정에서 이용자가 누를 때에만 실행한다. 권한 거부 시 직접 입력으로 진행할 수 있다. 로컬 테스트 메뉴는 앱 화면에 제공하지 않는다.

운영 활성화 순서:

1. 공개 개인정보처리방침·이용약관을 최초 출시 기준으로 반영한다. 본인 전화번호의 HMAC 대조 목적, 선택 등록한 지인 정보·보유 기간·선택적 주소록 권한을 설명한다.
2. 20261128_contact_blocks.sql을 운영 DB에 적용한다. 초기 활성화 값은 false다. HB_IDENTITY_HASH_KEY는 기존 서버 비밀키를 유지하며 브라우저에 공개하지 않는다.
3. 토스 로그인 설정에서 기존 USER_NAME·USER_BIRTHDAY와 약관·콜백을 보존하며 USER_PHONE을 제공·필수 동의 범위에 추가한다. 토스 login-me 응답의 암호화된 phone만 서버에서 복호화·정규화하고 HMAC 대조값을 생성한다. 클라이언트가 보내는 본인 번호는 신뢰하지 않는다.
4. contacts/read 권한이 포함된 앱 빌드를 업로드한다. 토스 실기기에서 전화번호 동의와 주소록 권한 허용·거부, 검색·선택·직접 입력을 확인한다.
기존 동의 항목에 전화번호가 없으면 새 앱의 로그인 요청(refreshConsent=true)에 한해 검증된 토스 userKey의 로그인 연결을 remove-by-user-key API로 갱신하고 consentRefreshRequired를 반환한다. 앱은 새로운 인가 코드로 실제 토스 동의를 한 번 더 요청한다. 이 공식 API 호출은 연결 해제 콜백을 발생시키지 않으며 앱 계정·프로필·포인트·쿠폰을 삭제하지 않는다. 재시도 요청은 refreshConsent=false로 보내 추가 연결 해제와 반복을 막는다. 전화번호가 확인되기 전에는 앱 세션을 발급하지 않는다.

5. 확인한 뒤 hb_contact_config의 id=1에 enabled=true를 설정한다. 활성화 전에는 설정 메뉴를 숨긴다. 활성화 후 기존 세션도 전화번호 동의를 갱신해야 입장·미리보기·음성 연결이 가능하며, 확인되지 않은 계정은 빠른 매칭에서 제외된다.
6. 두 시험 계정으로 한쪽만 상대 번호를 등록한 경우 양방향 입장·매칭·미리보기·음성 차단을 확인한다. 차단 해제, 나중에 가입한 계정, 전화번호 변경, 토스 연결 해제도 확인한다. 상대의 가입 여부를 응답으로 노출하지 않는다.

로컬은 HB_LOCAL_CONTACT_BLOCKS=1일 때 활성화된다. 로컬 시험 계정의 번호는 010 + 시험 키의 마지막 8자리(앞은 0 채움)이며 실제 토스 검증으로 취급하지 않는다. 예: 922222 → 01000922222. 저장은 계정당 최대 5,000명, 등록은 요청당 100명·분당 60회다. 번호 원문은 저장하지 않고 번호 끝 네 자리와 암호화한 표시 이름을 보관한다.

공식 문서:
- https://developers-apps-in-toss.toss.im/guide/authentication/intro
- https://developers-apps-in-toss.toss.im/documentation/common/authentication/toss-login
- https://developers-apps-in-toss.toss.im/documentation/sdk/domains-api/device/device.getcontacts
