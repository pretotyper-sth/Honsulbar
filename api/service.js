import {tableMagicEnabled,changeTableMagic,addTableMagic} from '../server/table-magic.js';
import {contactsEnabled,contactHash,contactEntries,contactState} from '../server/contact-blocks.js';
import {ingestUbl,serverUbl} from '../server/ubl.js';
import {UBL_EVENTS} from '../src/ubl-events.js';
import {pairShellEnabled,changePairShell,addPairShellGames} from '../server/pair-shell-game.js';
import { BAR_OPERATIONS_DEFAULTS, validateBarOperations } from '../src/bar-operations.js';
import {fullVoiceReady,FULL_VOICE_VERSION,encryptRecording,decryptRecording} from '../server/full-voice.js';
import {playReviewReady,playReviewMember} from '../server/play-review.js';
import {newPhotoChallenge} from '../server/photo-test-window.js';
import {androidVoiceServers} from '../server/android-voice.js';
import {tossVoiceIce,tossVoiceRelayReady} from '../server/toss-voice.js';
import {tossSfuPilot,tossSfuReady,tossSfuSession} from '../server/toss-sfu.js';
import {safetySnapshot} from '../server/safety-queue.js';
import {ageTestReady,startAgeTest,completeAgeTest,ageTestHealth} from '../server/age-verification.js';
import {playBillingConfiguration,processPlayPurchase,processPlaySubscription} from '../server/play-billing.js';
import {androidPushReady,registerAndroidPush,unregisterAndroidPush} from '../server/android-push.js';
import {voiceEvidenceReady,VOICE_CONSENT_VERSION,validateVoiceEvidence,encryptEvidence,decryptEvidence} from '../server/voice-evidence.js';
import {emailReady,sendNotificationEmail} from '../server/notification-email.js';
import {verifySocialIdentity,socialAuthMember} from '../server/social-auth.js';
import {androidAdsConfiguration,startAndroidAd,finishAndroidAd} from '../server/android-ads.js';
import {randomUUID,randomBytes} from 'node:crypto';
import {checkProfilePhoto,verifyPhoto,warmPhotoVerifier} from '../server/photo-verification.js';
import {localAdminReady,createLocalAdminSession,AppError,authenticate,admin,database,rpc,toss,decryptField,isAdult,newToken,hash,dispatchOutbox,sbUrl,signPhoto,photoMatches,skuPoints,findProduct,rewardedAdGroupId,subscriptionSku,isSubscriptionSku,parseTossTime,pushAvailableTemplate,pushReplyTemplate,isProduction,identityKey} from '../server/platform.js';
const snapshot = async args => {
 const state=await addTableMagic(await addPairShellGames(await safetySnapshot(args,{database,rpc}),{database}),{database});
 state.secretRoomEnabled=process.env.HB_SECRET_ROOMS_ENABLED==='1';
 const gate=await rpc('hb_contact_gate',{p_member:args.p_member}).catch(()=>({enabled:false}));
 if(state.member)state.member.contactPhoneRequired=gate.enabled&&!gate.verified;
 return state;
};
async function readBarOperations() {
 const [row]=await database('hb_bar_operations?id=eq.1&select=settings,revision');
 if(!row)throw new AppError('운영 설정을 불러오지 못했어요.',503);
 return {settings:validateBarOperations({...BAR_OPERATIONS_DEFAULTS,...row.settings}),revision:row.revision};
}

const allowedActions=new Set(['state','profile','ticket','read','region','waitlist','enter','order','leave','heartbeat','move','request','respond','cancel','focus-end','preview','signal','secret-room','table-magic','shell-game','ad-start','ad-claim','block']);
const origins=new Set(['https://honsulbar-app.vercel.app','https://honsulbar.apps.tossmini.com','https://honsulbar.private-apps.tossmini.com','https://honsulbar.web.tossmini.com','https://honsulbar.private-web.tossmini.com']);
function withPhotos(value,viewer,quick=false){
 const expires=Math.floor(Date.now()/60000)*60+300;
 if(Array.isArray(value))return value.map(item=>withPhotos(item,viewer,quick));
 if(!value||typeof value!=='object')return value;
 const out={};
 for(const [k,v] of Object.entries(value))out[k]=k==='photo'&&typeof v==='number'&&value.id?`/api/service?photo=${value.id}&v=${v}&viewer=${viewer}&expires=${expires}&s=${signPhoto(value.id,v,viewer,expires)}${quick?'&quick=1':''}`:withPhotos(v,viewer,quick);
 return out;
}
async function sendPhoto(req,res){
 const {photo:id,v,viewer,expires,s}=req.query||{};
 if(!/^[\da-f-]{36}$/.test(id||'')||!/^\d{1,16}$/.test(v||'')||!/^([\da-f-]{36})$/.test(viewer||'')||!photoMatches(id,v,viewer,expires,s))return res.status(404).end();
 if(!await rpc(req.query?.quick==='1'?'hb_can_view_quick_photo':'hb_can_view_photo',{p_viewer:viewer,p_target:id,p_version:Number(v)}))return res.status(404).end();
 const [m]=await database(`hb_members?id=eq.${id}&select=photo`);
 const match=/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(m?.photo||'');
 if(!match)return res.status(404).end();
 res.setHeader('Content-Type',match[1]);res.setHeader('Cache-Control','private, no-store');res.setHeader('Referrer-Policy','no-referrer');
 return res.status(200).send(Buffer.from(match[2],'base64'));
}
async function startSession(res,memberId,platform='toss',analytics){
 const session=newToken();await database('hb_sessions',{method:'POST',body:{token_hash:hash(session),member_id:memberId,platform}});
 await serverUbl(analytics,'authenticated',memberId);
 return res.json({token:session,state:withPhotos(await snapshot({p_member:memberId}),memberId)});
}
export default async function handler(req,res) {
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 const origin=req.headers.origin;
 const allowed=origins.has(origin)||(process.env.HB_ANDROID_AUTH_ENABLED==='1'&&origin==='https://localhost')||(process.env.VERCEL_ENV!=='production'&&/^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+):\d+$/.test(origin||''));
 if(origin&&allowed){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');}
 if(req.method==='OPTIONS')return res.status(204).end();
 if(!['GET','POST'].includes(req.method))return res.status(405).end();
 try{
  if(req.method==='GET'&&req.query?.ageTestHealth==='1')return res.json(await ageTestHealth());
  if(req.method==='GET'&&req.query?.photo)return await sendPhoto(req,res);
  if(req.method==='GET'&&req.query?.barOperations==='1'){
   const {settings}=await readBarOperations();
   return res.json({settings});
  }
  let body=req.body||{};if(typeof body==='string')body=JSON.parse(body);
  if(JSON.stringify(body).length>1500000)throw new AppError('요청이 너무 커요.',413);
  const action=req.method==='GET'?'config':body.action;
  if(action==='dev-admin-login')return res.json({token:createLocalAdminSession()});
  if(action==='ubl'){const member=req.headers.authorization?await authenticate(req):null;return res.json({accepted:await ingestUbl(body.analytics,body.events,member)});}
  if(action==='config')return res.json({contactBlockingReady:await contactsEnabled().catch(()=>false),localAdminReady:localAdminReady(),tableMagicReady:tableMagicEnabled(),shellGamesReady:pairShellEnabled(),tossSfuReady:!fullVoiceReady()&&!voiceEvidenceReady()&&tossSfuReady(),tossSfuPilot:!fullVoiceReady()&&!voiceEvidenceReady()?tossSfuPilot():null,tossVoiceRelayReady:tossVoiceRelayReady(),playReviewReady:playReviewReady(),accountTransferReady:process.env.HB_ACCOUNT_TRANSFER_ENABLED==='1',ageTestReady:ageTestReady(),androidPushReady:androidPushReady(),androidAuthReady:process.env.HB_ANDROID_AUTH_ENABLED==='1',voiceEvidenceReady:voiceEvidenceReady()&&!fullVoiceReady(),signupConsentReady:true,fullVoiceReady:fullVoiceReady(),voiceConsentVersion:VOICE_CONSENT_VERSION,apiReady:!!(sbUrl()&&process.env.SUPABASE_SERVICE_ROLE_KEY),loginReady:!!(process.env.TOSS_CLIENT_CERT_BASE64&&process.env.TOSS_CLIENT_KEY_BASE64&&process.env.TOSS_DECRYPTION_KEY&&process.env.TOSS_AAD),devLogin:!isProduction()&&process.env.HB_DEV_LOGIN==='1',supabaseUrl:sbUrl(),supabaseKey:process.env.SUPABASE_PUBLISHABLE_KEY||process.env.VITE_SUPABASE_PUBLISHABLE_KEY||process.env.VITE_SUPABASE_ANON_KEY||'',adGroupId:rewardedAdGroupId(),products:skuPoints(),subscriptionSku:subscriptionSku(),pushAvailableTemplate:pushAvailableTemplate(),pushReplyTemplate:pushReplyTemplate(),iceServers:process.env.WEBRTC_ICE_SERVERS?JSON.parse(process.env.WEBRTC_ICE_SERVERS):[{urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']}]});
  if(action==='login'){
   const code=typeof body.authorizationCode==='string'?body.authorizationCode.trim():'';
   const referrer=String(body.referrer||'').trim().toUpperCase();
   if(!code||code.length>8192||!['DEFAULT','SANDBOX'].includes(referrer))throw new AppError('로그인 정보를 확인해 주세요.');
   if(isProduction()&&referrer==='SANDBOX')throw new AppError('운영 환경에서는 토스 계정으로 로그인해 주세요.',403);
   const token=await toss('/api-partner/v1/apps-in-toss/user/oauth2/generate-token',{authorizationCode:code,referrer});
   const info=await toss('/api-partner/v1/apps-in-toss/user/oauth2/login-me',undefined,{Authorization:`Bearer ${token?.accessToken||token?.access_token||''}`});
   if(!info||!/^\d{1,30}$/.test(String(info.userKey||''))||!info.birthday)throw new AppError('생년월일 동의 후 다시 로그인해 주세요.',403);
   if(!isAdult(decryptField(info.birthday)))throw new AppError('혼술바는 만 19세 이상만 이용할 수 있어요.',403);
   if(!info.name||!decryptField(info.name).trim())throw new AppError('이름 정보 제공에 동의한 뒤 다시 로그인해 주세요.',403);
   const contactBlockingEnabled=await contactsEnabled().catch(()=>false);
   const contactPhoneHash=contactBlockingEnabled?(info.phone?contactHash(decryptField(info.phone)):null):null;
   if(contactBlockingEnabled&&!contactPhoneHash){
    if(body.refreshConsent===true){
     await toss('/api-partner/v1/apps-in-toss/user/oauth2/access/remove-by-user-key',{userKey:info.userKey});
     return res.json({consentRefreshRequired:true});
    }
    throw new AppError('전화번호 동의 정보를 갱신하지 못했어요. 잠시 후 다시 로그인해 주세요.',409);
   }
   const identity=identityKey(String(info.userKey));
   const [restriction]=await database(`hb_restrictions?identity_key=eq.${identity}&blocked_until=gt.${encodeURIComponent(new Date().toISOString())}&delete_after=gt.${encodeURIComponent(new Date().toISOString())}&select=identity_key&limit=1`);
   if(restriction)throw new AppError('이용이 제한된 계정이에요.',403);
   let memberId;
   if(body.accountTransferCode!==undefined){
    if(process.env.HB_ACCOUNT_TRANSFER_ENABLED!=='1')throw new AppError('계정 연결을 준비 중이에요.',503);
    if(typeof body.accountTransferCode!=='string'||!/^[A-Za-z0-9_-]{22}$/.test(body.accountTransferCode))throw new AppError('연결 코드를 확인해 주세요.',400);
    memberId=await rpc('hb_claim_account_transfer',{p_code_hash:hash(body.accountTransferCode),p_provider:'toss',p_subject_hash:identity,p_toss_key:String(info.userKey)});
   }else memberId=await rpc('hb_login',{p_key:String(info.userKey)});
   await database(`hb_members?id=eq.${memberId}`,{method:'PATCH',body:{identity_key:identity,adult:true}});
   const [member]=await database(`hb_members?id=eq.${memberId}&select=banned_until`);
   if(member?.banned_until&&new Date(member.banned_until)>new Date())throw new AppError('이용이 제한된 계정이에요.',403);
   if(contactPhoneHash)await rpc('hb_contact_verify',{p_member:memberId,p_hash:contactPhoneHash});
   await database('toss_login_links?on_conflict=user_key',{method:'POST',headers:{Prefer:'resolution=merge-duplicates'},body:{user_key:String(info.userKey),is_connected:true,disconnected_at:null}}).catch(()=>{});
   return await startSession(res,memberId,'toss',body.analytics);
  }
  if(action==='play-review-login'){
   if(process.env.HB_ANDROID_AUTH_ENABLED!=='1')throw new AppError('Review access is unavailable.',503);
   return await startSession(res,await playReviewMember(body.accessToken),'android',body.analytics);
  }
  if(action==='social-login'){
   if(process.env.HB_ANDROID_AUTH_ENABLED!=='1')throw new AppError('로그인 설정을 준비 중이에요.',503);
   const identity=await verifySocialIdentity(body.accessToken,body.provider,body.providerToken);
   let memberId;
   if(body.accountTransferCode!==undefined){
    if(process.env.HB_ACCOUNT_TRANSFER_ENABLED!=='1')throw new AppError('계정 연결을 준비 중이에요.',503);
    if(typeof body.accountTransferCode!=='string'||!/^[A-Za-z0-9_-]{22}$/.test(body.accountTransferCode))throw new AppError('연결 코드를 확인해 주세요.',400);
    memberId=await socialAuthMember(identity,'claim',null,hash(body.accountTransferCode));
   }else memberId=await socialAuthMember(identity,'login');
   return await startSession(res,memberId,'android',body.analytics);
  }
  if(action==='dev-login'){
   const preview=typeof body.preview==='string'?body.preview:'';
   const previewOk=!isProduction()&&!!process.env.HB_WEB_PREVIEW&&preview===process.env.HB_WEB_PREVIEW;
   const localOk=!isProduction()&&process.env.HB_DEV_LOGIN==='1';
   if(!localOk&&!previewOk)throw new AppError('지원하지 않는 요청이에요.',404);
   if(!/^9\d{1,8}$/.test(String(body.key||'')))throw new AppError('테스트 계정을 확인해 주세요.');
   const memberId=await rpc('hb_login',{p_key:String(body.key)});
   if(process.env.HB_LOCAL_DB==='1'&&await contactsEnabled())await rpc('hb_contact_verify',{p_member:memberId,p_hash:contactHash('010'+String(body.key).padStart(8,'0').slice(-8))});
   return await startSession(res,memberId,'toss',body.analytics);
  }
  if(action?.startsWith('admin-')){
   const email=await admin(req);
   if(action==='admin-coupons'){
    const {op='list',code,name,maxUses,expiresAt,benefitDays=7,page=0}=body;
    if(!['list','create','disable','claims'].includes(op))throw new AppError('요청을 확인해 주세요.');
    if(op!=='list'&&(typeof code!=='string'||!/^[A-Z0-9-]{4,32}$/.test(code)))throw new AppError('코드는 영문 대문자·숫자·하이픈 4~32자로 입력해 주세요.');
    if(op==='claims'){
     if(!Number.isInteger(page)||page<0||page>100000)throw new AppError('페이지를 확인해 주세요.');
     return res.json(await rpc('hb_admin_coupon_claims',{p_code:code,p_page:page}));
    }
    if(op==='create'&&(!Number.isInteger(benefitDays)||benefitDays<1||benefitDays>365||typeof name!=='string'||!name.trim()||name.trim().length>60||!Number.isInteger(maxUses)||maxUses<1||maxUses>100000||!Number.isFinite(Date.parse(expiresAt))||Date.parse(expiresAt)<=Date.now()))throw new AppError('쿠폰명, 이용 기간, 한도와 등록 기한을 확인해 주세요.');
    return res.json({coupons:await rpc('hb_admin_coupons',{p_op:op,p_data:{code,name:name?.trim(),maxUses,expiresAt,benefitDays},p_email:email})});
   }
   if(action==='admin-analytics'){
    if(typeof body.from!=='string'||typeof body.to!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.from)||!/^\d{4}-\d{2}-\d{2}$/.test(body.to)||typeof body.test!=='boolean'||(body.event&&(typeof body.event!=='string'||!Object.hasOwn(UBL_EVENTS,body.event))))throw new AppError('조회 조건을 확인해 주세요.');
    return res.json({result:await rpc('hb_ubl_dashboard',{p_from:body.from,p_to:body.to,p_test:body.test,p_event:body.event||''})});
   }
   if(action==='admin-session')return res.json({email});
   if(action==='admin-bar-operations')return res.json(await readBarOperations());
   if(action==='admin-save-bar-operations'){
    const {revision}=body;
    if(!Number.isInteger(revision)||revision<0||revision>=2147483647)throw new AppError('운영 설정을 새로고침해 주세요.');
    let settings;
    try{settings=validateBarOperations(body.settings);}catch(error){throw new AppError(error.message);}
    const defaults=BAR_OPERATIONS_DEFAULTS;
    const sameDrinkMinutes=Object.keys(settings.drinkMinutes).length===Object.keys(defaults.drinkMinutes).length &&
     Object.entries(settings.drinkMinutes).every(([id,minutes])=>defaults.drinkMinutes[id]===minutes);
    if(settings.defaultDrinkMinutes!==defaults.defaultDrinkMinutes || !sameDrinkMinutes){
     try{await rpc('hb_operating_drink_minutes',{p_drink:'highball'});}
     catch(error){
      if(error.databaseCode==='PGRST202')throw new AppError('음료 시간 운영 설정을 준비 중이에요.',503);
      throw error;
     }
    }
    const rows=await database(`hb_bar_operations?id=eq.1&revision=eq.${revision}&select=revision`,{
     method:'PATCH',headers:{Prefer:'return=representation'},
     body:{settings,revision:revision+1,updated_by:email,updated_at:new Date().toISOString()},
    });
    if(!rows?.length)throw new AppError('다른 곳에서 설정이 바뀌었어요. 새로고침해 주세요.',409);
    return res.json({settings,revision:rows[0].revision});
   }
   if(action==='admin-alert-state'){
    await dispatchOutbox().catch(()=>{});
    return res.json({result:await rpc('hb_admin_stats')});
   }
   if(action==='admin-health'){
    let evidenceSchema=false;
    try{await database('hb_voice_evidence?select=ticket_id&limit=1');evidenceSchema=true;}catch{}
    return res.json({result:{evidenceSchema,evidenceEnabled:voiceEvidenceReady(),emailConfigured:emailReady(),loginConfigured:!!(process.env.TOSS_CLIENT_CERT_BASE64&&process.env.TOSS_CLIENT_KEY_BASE64&&process.env.TOSS_DECRYPTION_KEY&&process.env.TOSS_AAD),checkedAt:new Date().toISOString()}});
   }
   if(action==='admin-test-alert'){
    // Claim a bounded daily test allowance before contacting the email provider.
    await rpc('hb_admin_alert_test',{p_email:email});
    await sendNotificationEmail({id:randomUUID(),data:{test:true,urgent:true,ticketId:'운영자 연결 시험'}});
    await rpc('hb_log',{p_name:'alert-test-sent',p_data:{operator:email}});
    return res.json({result:{providerAccepted:true}});
   }
   if(action==='admin-retry-alerts'){
    await dispatchOutbox();return res.json({ok:true});
   }
   if(action==='admin-recordings'||action==='admin-recording-chunk'){
    if(!/^[\da-f-]{36}$/.test(body.id||''))throw new AppError('신고 번호를 확인해 주세요.');
    const [link]=await database('hb_recording_reports?ticket_id=eq.'+body.id+'&select=session_id');
    if(!link)throw new AppError('보관 중인 신고 음성이 없어요.',404);
    const prefix='hb_recording_chunks?session_id=eq.'+link.session_id+'&uploaded=eq.true&expires_at=gt.'+encodeURIComponent(new Date().toISOString());
    if(action==='admin-recordings'){
     const rows=await database(prefix+'&select=id,mime,sequence,created_at,expires_at&order=sequence.asc');
     await rpc('hb_log',{p_name:'recording-list-view',p_data:{operator:email,ticketId:body.id}});
     return res.json({result:rows});
    }
    if(!/^[\da-f-]{36}$/.test(body.chunkId||''))throw new AppError('녹음 번호를 확인해 주세요.');
    const [row]=await database(prefix+'&id=eq.'+body.chunkId+'&select=*');
    if(!row)throw new AppError('보관 기간이 끝났어요.',404);
    await rpc('hb_log',{p_name:'recording-chunk-view',p_data:{operator:email,ticketId:body.id,chunkId:row.id}});
    return res.json({result:{audio:decryptRecording(row),mime:row.mime,expiresAt:row.expires_at}});
   }
   if(action==='admin-evidence'){
    if(!/^[\da-f-]{36}$/.test(body.id||''))throw new AppError('신고 번호를 확인해 주세요.');
    const [row]=await database(`hb_voice_evidence?ticket_id=eq.${body.id}&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=*`);
    if(!row)throw new AppError('음성 증거가 없거나 보관 기간이 끝났어요.',404);
    const audio=decryptEvidence(row);
    await rpc('hb_log',{p_name:'evidence-view',p_data:{operator:email,ticketId:body.id}});
    return res.json({result:{audio:audio.toString('base64'),expiresAt:row.expires_at}});
   }
   if(action==='admin-list'){
    await rpc('hb_ops_ping',{p_email:email});
    await dispatchOutbox().catch(()=>{});
    const page=Math.max(0,Math.min(10000,Number(body.page)||0));
    const status=['pending','reviewing','answered','closed'].includes(body.status)?`&status=eq.${body.status}`:'';
    const [tickets,outbox,stats]=await Promise.all([
     database(`hb_tickets?select=*&order=created_at.desc&limit=21&offset=${page*20}${status}`),
     database('hb_outbox?sent_at=is.null&select=id,kind,attempts,last_error,created_at&limit=30'),
     rpc('hb_admin_stats').catch(()=>({}))
    ]);
    const ids=[...new Set(tickets.flatMap(t=>[t.member_id,t.target_id]).filter(Boolean))];
    const rows=ids.length?await database(`hb_members?id=in.(${ids.join(',')})&select=id,nickname,gender,banned_until`):[];
    const members=Object.fromEntries((rows||[]).map(m=>[m.id,{id:m.id,nickname:m.nickname,gender:m.gender,banned_until:m.banned_until}]));
    const summaries=ids.length?await rpc('hb_report_summary',{p_targets:ids}):{};
    return res.json({tickets:tickets.slice(0,20),hasMore:tickets.length>20,outbox,email,members,stats,summaries});
   }
   if(action==='admin-reply'){
    if(!/^[\da-f-]{36}$/.test(body.id)||typeof body.answer!=='string'||!body.answer.trim()||body.answer.length>5000)throw new AppError('답변 내용을 확인해 주세요.');
    const rows=await database(`hb_tickets?id=eq.${body.id}`,{method:'PATCH',headers:{Prefer:'return=representation'},body:{answer:body.answer.trim(),answered_by:email,updated_at:new Date().toISOString()}});
    if(!rows.length)throw new AppError('문의를 찾을 수 없어요.',404);
    await dispatchOutbox().catch(()=>{});return res.json({ok:true});
   }
   if(action==='admin-status'){
    if(!/^[\da-f-]{36}$/.test(body.id)||!['pending','reviewing','closed'].includes(body.status))throw new AppError('상태를 확인해 주세요.');
    await database(`hb_tickets?id=eq.${body.id}`,{method:'PATCH',body:{status:body.status,updated_at:new Date().toISOString()}});
    return res.json({ok:true});
   }
   if(action==='admin-restrict'){
    if(!/^[\da-f-]{36}$/.test(body.memberId))throw new AppError('회원을 확인해 주세요.');
    if(!['24h','7d','perm','clear','kick'].includes(body.until))throw new AppError('제한 기간을 확인해 주세요.');
    const reason=typeof body.reason==='string'?body.reason.trim().slice(0,80):'';
    if(body.until!=='clear'&&reason.length<8)throw new AppError('조치 근거를 8자 이상 입력해 주세요.');
    const until={
     '24h':new Date(Date.now()+24*3600*1000).toISOString(),
     '7d':new Date(Date.now()+7*24*3600*1000).toISOString(),
     perm:'9999-12-31T00:00:00.000Z',
     clear:null,
     kick:null
    }[body.until];
    await rpc('hb_restrict',{p_member:body.memberId,p_until:until,p_kick:body.until!=='clear',p_reason:reason,p_set_ban:body.until!=='kick'});
    return res.json({ok:true});
   }
   throw new AppError('지원하지 않는 관리자 요청이에요.');
  }
  const member=await authenticate(req);
  if(action==='contacts'){
   if(!await contactsEnabled())throw new AppError('지인 차단을 준비 중이에요.',503);
   const {op='list',entries,id,source='manual'}=body.data||{};
   if(!['list','add','remove'].includes(op))throw new AppError('요청을 확인해 주세요.');
   if(op!=='list'&&!await rpc('hb_contact_allow_attempt',{p_member:member}))throw new AppError('잠시 후 다시 등록해 주세요.',429);
   if(op==='add')await rpc('hb_contact_add',{p_member:member,p_entries:contactEntries(entries,source)});
   if(op==='remove'){
    if(typeof id!=='string'||! /^[a-f0-9-]{36}$/.test(id))throw new AppError('연락처를 확인해 주세요.');
    await rpc('hb_contact_remove',{p_member:member,p_id:id});
   }
   if(op==='add'||op==='remove')await serverUbl(body.analytics,op==='add'?'contact_registered':'contact_unblocked',member);
   return res.json({result:await contactState(member),...(op==='list'?{}:{state:withPhotos(await snapshot({p_member:member}),member)})});
  }
  if(action==='coupon-history')return res.json({result:await rpc('hb_coupon_history',{p_member:member})});
  if(action==='coupon-claim'){
   const code=typeof body.data?.code==='string'?body.data.code.trim().toUpperCase():'';
   if(!/^[A-Z0-9-]{4,32}$/.test(code))throw new AppError('쿠폰 코드를 확인해 주세요.');
   if(!await rpc('hb_allow_coupon_attempt',{p_member:member}))throw new AppError('쿠폰 입력 횟수를 초과했어요. 1분 후 다시 시도해 주세요.',429);
   const expiresAt=await rpc('hb_claim_coupon',{p_member:member,p_code:code});
   await serverUbl(body.analytics,'coupon_success',member);
   return res.json({result:{expiresAt},state:withPhotos(await snapshot({p_member:member}),member)});
  }
  if(action==='voice-sfu'){
   if(!tossSfuReady()||fullVoiceReady()||voiceEvidenceReady())throw new AppError('음성 연결을 준비 중이에요.',503);
   const [session]=await database(`hb_sessions?token_hash=eq.${hash(req.headers.authorization.slice(7))}&select=platform`);
   if(session?.platform!=='toss')throw new AppError('토스 로그인 후 이용해 주세요.',403);
   const state=await snapshot({p_member:member});
   return res.json({result:tossSfuSession(member,state,body.data)});
  }
  if(action==='voice-ice'){
   const sessionHash=hash(req.headers.authorization.slice(7));
   const [session]=await database(`hb_sessions?token_hash=eq.${sessionHash}&select=platform`);
   if(session?.platform!=='toss')throw new AppError('토스 로그인 후 이용해 주세요.',403);
   const [visit]=await database(`hb_visits?member_id=eq.${member}&away=eq.false&select=id`);
   if(!visit)throw new AppError('혼술바에 입장해 주세요.',403);
   return res.json({result:await tossVoiceIce(member)});
  }
  if(action==='android-voice-config'){
   const [session]=await database(`hb_sessions?token_hash=eq.${hash(req.headers.authorization.slice(7))}&select=platform`);
   if(session?.platform!=='android')throw new AppError('Android 로그인 후 이용해 주세요.',403);
   return res.json({result:{iceServers:androidVoiceServers()}});
  }
  if(action==='account-transfer-create'){
   if(process.env.HB_ACCOUNT_TRANSFER_ENABLED!=='1')throw new AppError('계정 연결을 준비 중이에요.',503);
   const sessionHash=hash(req.headers.authorization.slice(7));
   const [sourceSession]=await database(`hb_sessions?token_hash=eq.${sessionHash}&select=platform`);
   const proof=sourceSession?.platform==='android'?await verifySocialIdentity(body.accessToken,body.provider,body.providerToken):null;
   const code=randomBytes(16).toString('base64url');
   const expires=await rpc('hb_new_account_transfer',{p_member:member,p_session:sessionHash,p_code_hash:hash(code),p_provider:proof?.provider||null,p_subject_hash:proof?.subjectHash||null});
   return res.json({result:{code,expires}});
  }
  if(action==='age-test-start')return res.json({result:startAgeTest(member)});
  if(action==='age-test-complete')return res.json({result:await completeAgeTest(member,body.data?.id)});
  if(['ad-start','ad-claim'].includes(action)){
   const [session]=await database(`hb_sessions?token_hash=eq.${hash(req.headers.authorization.slice(7))}&select=platform`);
   if(session?.platform==='android')throw new AppError('Android 광고 시청 경로를 이용해 주세요.',403);
  }
  if(action==='android-ad-config'){
   const {enabled,isTesting}=androidAdsConfiguration(member);
   return res.json({result:{enabled,isTesting:!!isTesting}});
  }
  if(action==='android-ad-start')return res.json({result:await startAndroidAd(member)});
  if(action==='android-ad-finish'){
   const result=await finishAndroidAd(member,body.data?.id);
   return res.json({result,state:withPhotos(await snapshot({p_member:member}),member)});
  }
  if(action==='android-push-config')return res.json({result:{enabled:androidPushReady()}});
  if(action==='android-push-register'){
   if(!androidPushReady())throw new AppError('알림 설정을 준비 중이에요.',503);
   await registerAndroidPush(member,body.data?.token,{sessionHash:hash(req.headers.authorization.slice(7))});return res.json({ok:true});
  }
  if(action==='android-push-unregister'){
   await unregisterAndroidPush(member,body.data?.token);return res.json({ok:true});
  }
  if(action==='play-billing-config')return res.json({result:{...playBillingConfiguration(member),checkoutAllowed:!await rpc('hb_safety_paused')}});
  if(action==='play-purchase'){
   const result=await processPlayPurchase(member,body.data);
   return res.json({result,state:withPhotos(await snapshot({p_member:member}),member)});
  }
  if(action==='play-subscription'){
   const result=await processPlaySubscription(member,body.data);
   return res.json({result,state:withPhotos(await snapshot({p_member:member}),member)});
  }

  if(action==='link-social'){
   if(process.env.HB_ANDROID_AUTH_ENABLED!=='1')throw new AppError('로그인 설정을 준비 중이에요.',503);
   const [session]=await database(`hb_sessions?token_hash=eq.${hash(req.headers.authorization.slice(7))}&select=expires_at`);
   if(!session||new Date(session.expires_at).getTime()<Date.now()+7*24*3600000-10*60000)throw new AppError('계정을 연결하려면 다시 로그인해 주세요.',401);
   const identity=await verifySocialIdentity(body.accessToken,body.provider,body.providerToken);
   await socialAuthMember(identity,'link',member);
   return res.json({ok:true});
  }

  if(action==='voice-consent-revoke'){
   await rpc('hb_revoke_voice_consent',{p_member:member});
   return res.json({result:{revoked:true},state:withPhotos(await snapshot({p_member:member}),member)});
  }
  if(action==='signup-consent'){
   if(body.data?.version!==FULL_VOICE_VERSION||body.data?.agreed!==true)throw new AppError('약관과 음성 처리 동의를 확인해 주세요.');
   await rpc('hb_accept_service_consent',{p_member:member,p_version:body.data.version});
   return res.json({result:{version:body.data.version},state:withPhotos(await snapshot({p_member:member}),member)});
  }
  if(action==='recording-allocate'){
   if(!fullVoiceReady())throw new AppError('음성 안전 보관 설정을 준비 중이에요.',503);
   return res.json({result:await rpc('hb_recording_allocate',{p_member:member,p_visit:body.data?.visitId,p_sequence:body.data?.sequence})});
  }
  if(action==='recording-upload'){
   const encrypted=encryptRecording(body.data);
   await rpc('hb_recording_upload',{p_member:member,p_id:body.data?.id,p_mime:body.data.mime,p_evidence:encrypted});
   return res.json({result:{stored:true}});
  }
  if(action==='ticket'&&body.data?.includeRecording===true){
   if(!fullVoiceReady())throw new AppError('음성 안전 보관을 확인해 주세요.',503);
   const result=await rpc('hb_recording_report',{p_member:member,p_data:body.data});
   await dispatchOutbox().catch(()=>{});
   return res.json({result,state:withPhotos(await snapshot({p_member:member}),member)});
  }
  if(action==='voice-consent'){
   if(!voiceEvidenceReady()||body.data?.version!==VOICE_CONSENT_VERSION||body.data?.agreed!==true)throw new AppError('안내를 확인하고 동의해 주세요.');
   await database('hb_voice_consents?on_conflict=member_id',{method:'POST',headers:{Prefer:'resolution=merge-duplicates'},body:{member_id:member,version:VOICE_CONSENT_VERSION,agreed_at:new Date().toISOString()}});
   return res.json({result:{version:VOICE_CONSENT_VERSION}});
  }
  if((voiceEvidenceReady()||fullVoiceReady())&&['enter','signal'].includes(action)){
   const ids=[member];if(action==='signal'&&body.data?.targetId)ids.push(body.data.targetId);
   if(ids.some(id=>!/^[\da-f-]{36}$/.test(id)))throw new AppError('연결 대상을 확인해 주세요.');
   const consents=await database(`hb_voice_consents?member_id=in.(${ids.join(',')})&version=eq.${fullVoiceReady()?FULL_VOICE_VERSION:VOICE_CONSENT_VERSION}&select=member_id`);
   if(new Set(consents.map(row=>row.member_id)).size!==new Set(ids).size)throw new AppError('입장 전 음성 안전 처리 안내에 동의해 주세요.',403);
   if(action==='signal'&&!await rpc('hb_voice_pair_allowed',{p_member:member,p_target:body.data.targetId}))throw new AppError('참여 가능한 대화 상대가 아니에요.',403);
  }
  if(action==='ticket'&&body.data?.audioEvidence){
   if(!voiceEvidenceReady()||body.data.kind!=='report'||!/^[\da-f-]{36}$/.test(body.data.targetId||''))throw new AppError('음성 신고를 확인해 주세요.');
   const {audioEvidence,...data}=body.data;
   const encrypted=encryptEvidence(validateVoiceEvidence(audioEvidence));
   const result=await rpc('hb_submit_voice_report',{p_member:member,p_data:data,p_evidence:encrypted});
   await dispatchOutbox().catch(()=>{});
   return res.json({result,state:withPhotos(await snapshot({p_member:member}),member)});
  }
  if(action==='photo-prepare'){await warmPhotoVerifier();return res.json({result:{ready:true}});}
  if(action==='photo-screen'){
   const [account]=await database(`hb_members?id=eq.${member}&select=adult,banned_until`);
   if(!account?.adult||(account.banned_until&&Date.parse(account.banned_until)>Date.now()))throw new AppError('이용 자격을 확인해 주세요.',403);
   await checkProfilePhoto(body.data?.photo);
   return res.json({result:{accepted:true}});
  }
  if(action==='photo-challenge'){
   await warmPhotoVerifier();
   const [session]=await database(`hb_sessions?token_hash=eq.${hash(req.headers.authorization.slice(7))}&select=platform`);
   // Toss retries remain available after the camera sheet offers a break.
   return res.json({result:await newPhotoChallenge(member,{database,rpc,unlimited:session?.platform==='toss'})});
  }
  if(action==='photo-verify'){
   const data=body.data||{};
   if(data.consent!==true||!Array.isArray(data.frames)||data.frames.length!==2||typeof data.photo!=='string'||data.frames.some(frame=>typeof frame!=='string'))throw new AppError('얼굴 비교 처리에 동의한 뒤 다시 촬영해 주세요.');
   if(!/^[\da-f-]{36}$/.test(data.challengeId||''))throw new AppError('얼굴 확인을 다시 시작해 주세요.');
   const motion=await rpc('hb_use_photo_challenge',{p_member:member,p_id:data.challengeId});
   const verified=await verifyPhoto(data.photo,data.frames,motion);
   const proof=newToken();
   await database('hb_photo_checks',{method:'POST',body:{token_hash:hash(proof),member_id:member,photo_digest:verified.photoDigest}});
   await rpc('hb_log',{p_name:'photo-check',p_member:member,p_data:{model:verified.model,consentVersion:'2026-10-16'}});
   return res.json({result:{proof}});
  }
  if(action==='logout'){await database(`hb_sessions?token_hash=eq.${hash(req.headers.authorization.slice(7))}`,{method:'DELETE'});return res.json({ok:true});}
  if(action==='withdraw'){
   const [m]=await database(`hb_members?id=eq.${member}&select=toss_key,sub_access,sub_auto_renew,sub_expires_at`);
   const live=!!m.sub_access&&(!m.sub_expires_at||new Date(m.sub_expires_at)>new Date());
   if(live&&m.sub_auto_renew!==false)throw new AppError('정기 구독을 먼저 해지해 주세요.');
   if(/^\d+$/.test(m.toss_key)&&(!m.toss_key.startsWith('9')||process.env.HB_DEV_LOGIN!=='1'))await toss('/api-partner/v1/apps-in-toss/user/oauth2/access/remove-by-user-key',{userKey:Number(m.toss_key)}).catch(()=>{});
   if (/^social:(google|kakao):[a-f0-9]{64}$/.test(m.toss_key)) {
    await database(`hb_members?id=eq.${member}`,{method:'DELETE'});
   } else {
    await rpc('apply_toss_login_disconnect',{p_user_key:m.toss_key,p_action:'withdraw'});
   }
   return res.json({ok:true});
  }
  if(action==='waitlist-off'){
   const region=typeof body.data?.region==='string'?body.data.region:'';
   const number=Number(body.data?.number);
   if(region&&number>0){
    const [room]=await database(`hb_rooms?region=eq.${encodeURIComponent(region)}&number=eq.${number}&select=id&limit=1`);
    if(room?.id)await database(`hb_waitlist?member_id=eq.${member}&room_id=eq.${room.id}`,{method:'DELETE'});
   }else await database(`hb_waitlist?member_id=eq.${member}`,{method:'DELETE'});
   return res.json({result:{},state:withPhotos(await snapshot({p_member:member,p_after:Math.max(0,Number(body.after)||0),p_limit:Math.min(100,Math.max(10,Number(body.limit)||10))}),member)});
  }
  if(action==='purchase'){
   if(typeof body.orderId!=='string'||!/^[\w-]{8,80}$/.test(body.orderId))throw new AppError('주문 정보를 확인해 주세요.');
   const [m]=await database(`hb_members?id=eq.${member}&select=toss_key`);
   const order=await toss('/api-partner/v1/apps-in-toss/order/get-order-status',{orderId:body.orderId},{'x-toss-user-key':m.toss_key});
   if(isSubscriptionSku(order?.sku)){
    if(!['PAYMENT_COMPLETED','PURCHASED','ACTIVE'].includes(order.status))throw new AppError('결제가 완료되지 않았어요.',409);
    await rpc('hb_apply_subscription',{p_member:member,p_order:body.orderId,p_sku:order.sku,p_access:true,p_auto_renew:true,p_expires:parseTossTime(order.expiresAt||order.expires_at)});
    return res.json({ok:true,state:withPhotos(await snapshot({p_member:member}),member)});
   }
   const product=findProduct(order?.sku);
   if(!product)throw new AppError('등록되지 않은 상품이에요. 고객센터에 문의해 주세요.',400);
   if(!['PAYMENT_COMPLETED','PURCHASED'].includes(order.status))throw new AppError('결제가 완료되지 않았어요.',409);
   await rpc('hb_credit_order',{p_member:member,p_order:body.orderId,p_sku:order.sku,p_points:product.points,p_amount:product.won});
   return res.json({ok:true,state:withPhotos(await snapshot({p_member:member}),member)});
  }
  if(action==='quick-search'){
   const {command,region}=body.data||{};
   if(!['start','poll','cancel'].includes(command)||!['서울','경기','인천','부산','대구'].includes(region))throw new AppError('검색 조건을 확인해 주세요.');
   return res.json({result:withPhotos(await rpc('hb_quick_search',{p_member:member,p_command:command,p_region:region}),member,true)});
  }
  if(!allowedActions.has(action))throw new AppError('지원하지 않는 요청이에요.');
  let profileUpdate;
  if(action==='profile'){
   const data=body.data||{};
   if('photo' in data&&(typeof data.photo!=='string'||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(data.photo)||data.photo.length>400000))throw new AppError('프로필 사진을 다시 선택해 주세요.');
   if(data.photo&&!data.photoProof){
    const sessionHash=hash(req.headers.authorization.slice(7));
    const [session]=await database(`hb_sessions?token_hash=eq.${sessionHash}&select=platform`);
    if(session?.platform==='toss'){
     const [account]=await database(`hb_members?id=eq.${member}&select=banned_until`);
     if(account?.banned_until&&Date.parse(account.banned_until)>Date.now())throw new AppError('이용이 제한된 계정이에요.',403);
     await checkProfilePhoto(data.photo);
     profileUpdate={p_member:member,p_session_hash:sessionHash,p_data:data};
    }
   }
  }
  if(action==='table-magic') {
   if(!tableMagicEnabled())throw new AppError('마술을 준비 중이에요.',409);
   const state=await snapshot({p_member:member});
   let result;
   try {result=await changeTableMagic({member,data:body.data||{},state,database});}
   catch(error){if(error.status===409)throw new AppError(error.message,409);throw error;}
   return res.json({result,state:withPhotos(await snapshot({p_member:member}),member)});
  }
  if(action==='secret-room') {
   if(body.data?.op==='invite'&&process.env.HB_SECRET_ROOMS_ENABLED!=='1')throw new AppError('시크릿 룸을 준비 중이에요.',409);
   const result=await rpc('hb_secret_action',{p_member:member,p_data:body.data||{}});
   return res.json({result,state:withPhotos(await snapshot({p_member:member}),member)});
  }
  if(action==='shell-game') {
   if(!pairShellEnabled())throw new AppError('게임을 준비 중이에요.',409);
   const state=await snapshot({p_member:member});
   const result=await changePairShell({member,data:body.data||{},state,database});
   return res.json({result,state:withPhotos(await snapshot({p_member:member}),member)});
  }
  if (action === 'enter') {
   const [eligibility] = await database(`hb_members?id=eq.${member}&select=adult,photo_checked`);
   if (eligibility?.adult !== true) throw new AppError('성인 확인을 갱신하려면 토스 로그인을 다시 진행해 주세요.',403);
   if (eligibility.photo_checked !== true) throw new AppError('프로필 사진을 먼저 등록해 주세요.',403);
  }
  const callExistingAction=()=>action==='enter' && body.data?.quickOfferId
   ? rpc('hb_quick_enter',{p_member:member,p_data:body.data||{}})
   : rpc('hb_action',{p_member:member,p_action:action,p_data:body.data||{}});
  const tossTiming=['enter','order'].includes(action)&&body.data?.durationVersion==='20-40';
  const result=profileUpdate
   ? await rpc('hb_update_toss_profile_photo',profileUpdate)
   : tossTiming
   ? await rpc('hb_toss_timed_action',{p_member:member,p_session_hash:hash(req.headers.authorization.slice(7)),p_action:action,p_data:body.data})
     .catch(error=>{
      if(error.databaseCode!=='PGRST202')throw error;
      if(body.data?.expectedMinutes!==undefined)throw new AppError('음료 이용시간을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.',503);
      return callExistingAction();
     })
   : await callExistingAction();
  if(action==='enter')await serverUbl(body.analytics,'enter_success',member);
  if(action==='state')await serverUbl(body.analytics,'authenticated',member);
  if(action==='heartbeat'&&typeof (body.data||{}).mic==='boolean')await rpc('hb_set_mic',{p_member:member,p_mic:!!body.data.mic}).catch(()=>{});
  if(action==='leave')await rpc('hb_quick_search',{p_member:member,p_command:'cancel',p_region:'서울'}).catch(()=>{});
  if(action==='ticket')await dispatchOutbox().catch(()=>{});
  if(action==='signal')return res.json({ok:true});
  let state=await snapshot({p_member:member,p_after:Math.max(0,Number(body.after)||0),p_limit:Math.min(100,Math.max(10,Number(body.limit)||10))});
  if(action!=='heartbeat')state=await rpc('hb_quick_visible_rooms',{p_state:state}).catch(error=>{
   if(error.databaseCode!=='PGRST202')throw error;
   return state;
  });
  return res.json({result:withPhotos(result,member),state:withPhotos(state,member)});
 }catch(error){console.error(error);return res.status(error.status||500).json({error:error instanceof AppError?error.message:'요청을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.'});}
}
