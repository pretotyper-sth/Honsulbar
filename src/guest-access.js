const privateSheets=new Set(['profile','notifications','inquiry','charge','subscription-confirm','subscription-cancel-guide','withdraw','withdraw-subscription','account-transfer','contact-blocks']);
export const sheetNeedsLogin=sheet=>privateSheets.has(sheet);
export const loginIntentLabel=intent=>({entry:'혼술바에 입장하려면',search:'대화할 자리를 찾으려면',profile:'프로필을 등록하려면',preview:'손님을 미리 보려면',waitlist:'빈자리 알림을 받으려면',alerts:'빈자리 알림을 설정하려면',action:'쿠폰을 등록하려면'})[intent?.kind]||'내 계정 기능을 이용하려면';
