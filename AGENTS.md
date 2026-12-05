# 혼술바 작업 지침

마케터용 웹 데모의 공식 공유 주소는 `https://honsulbar-demo.vercel.app`이다. `scripts/build-web-demo.js`로 만든 `../honsulbar-web-demo/dist`를 Vercel의 `honsulbar-demo` 프로젝트에 업데이트한다. 회사명이 포함된 이전 Sites 주소는 새 주소로 보내는 리다이렉트 전용이다. 해당 Sites에 앱을 다시 배포하거나 공식 공유 링크로 안내하지 않는다.

모든 개발 작업은 시작 시 스크롤 영향 범위를 확인하고 완료 전에 [.agents/skills/honsulbar-scroll-qa/SKILL.md](.agents/skills/honsulbar-scroll-qa/SKILL.md)를 따른다. 로컬 QA와 웹 데모에서 혼술바 영역 위 양방향 스크롤, 모달 닫기 후 복귀를 검사한다. 화면과 무관한 변경은 비해당 근거를 남긴다.

앱 화면·입력폼·토스 SDK 수정과 앱 빌드·업로드 작업은 먼저 [.agents/skills/honsulbar-native-navigation/SKILL.md](.agents/skills/honsulbar-native-navigation/SKILL.md)를 읽고 화면 복귀·종료 동작을 점검한다. 네이티브 상단 X는 뒤로가기와 별도로 확인하며, 지원되지 않는 제어를 구현됐다고 안내하지 않는다.

약관·정책 수정은 [.agents/skills/honsulbar-launch-policies/SKILL.md](.agents/skills/honsulbar-launch-policies/SKILL.md)를 따른다.

앱 빌드·업로드·재업로드 요청은 먼저 [.agents/skills/honsulbar-release-ubl/SKILL.md](.agents/skills/honsulbar-release-ubl/SKILL.md)를 읽는다. 최근 업로드 이후 변경 기능의 UBL 누락·기존 이벤트·어드민 로그·구독 goal 퍼널을 점검하고, 필요한 추가·수정과 운영 반영·검증까지 마친 뒤 빌드를 업로드한다.
