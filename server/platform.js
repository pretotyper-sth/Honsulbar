import {adminSessionExpiresAt} from '../src/admin-session.js';
import {emailReady as notificationEmailReady, sendNotificationEmail} from './notification-email.js';
import https from 'node:https';
import { createHash, createHmac, createDecipheriv, randomBytes, timingSafeEqual } from 'node:crypto';
export class AppError extends Error { constructor(message,status=400){super(message);this.status=status;} }
export const hash = value => createHash('sha256').update(value).digest('hex');
export const isProduction = () => process.env.VERCEL_ENV==='production'||process.env.NODE_ENV==='production';
export const signPhoto = (id,v,viewer,expires) => createHmac('sha256',`photo:${process.env.SUPABASE_SERVICE_ROLE_KEY||''}`).update(`${id}.${v}.${viewer}.${expires}`).digest('base64url').slice(0,22);
export const photoMatches = (id,v,viewer,expires,s,now=Date.now()) => /^\d{10}$/.test(String(expires||''))&&Number(expires)>Math.floor(now/1000)&&Number(expires)<=Math.floor(now/1000)+360&&typeof s==='string'&&s.length===22&&timingSafeEqual(Buffer.from(s),Buffer.from(signPhoto(id,v,viewer,expires)));
export function identityKey(userKey) {
 const secret=process.env.HB_IDENTITY_HASH_KEY;
 if(!secret||secret.length<32)throw new AppError('안전한 로그인 설정을 준비 중이에요.',503);
 return createHmac('sha256',secret).update(`toss-user-key:${userKey}`).digest('hex');
}
const PRODUCT_ALIASES = {
  honsulbar_p1000: 'ait.0000078228.10e9c057.abb16a92b7.0232936136',
  honsulbar_p3300: 'ait.0000078228.6ec058de.36dbc34bc4.0233037038',
  honsulbar_p6000: 'ait.0000078228.f9cd1a54.c3649ea495.0233080906',
  honsulbar_p10000: 'ait.0000078228.fd822515.cc48bf218d.0233160336',
  honsulbar_p20000: 'ait.0000078228.8b1b9cbd.8529f22c7a.0233188045',
};
const DEFAULT_PRODUCTS = {
  'ait.0000078228.10e9c057.abb16a92b7.0232936136': {points:1000,won:1100},
  'ait.0000078228.6ec058de.36dbc34bc4.0233037038': {points:3300,won:3300},
  'ait.0000078228.f9cd1a54.c3649ea495.0233080906': {points:6000,won:5500},
  'ait.0000078228.fd822515.cc48bf218d.0233160336': {points:10000,won:8800},
  'ait.0000078228.8b1b9cbd.8529f22c7a.0233188045': {points:20000,won:16500},
};
export const SUBSCRIPTION_SKU = 'sub.1od0.muf71ewh.de9ba197b4';
export const SUBSCRIPTION_WON = 13200;
function officialSku(sku) {
  return PRODUCT_ALIASES[sku] || sku;
}
export function skuPoints() {
 let raw = DEFAULT_PRODUCTS;
 try {
  const value = JSON.parse(process.env.TOSS_IAP_PRODUCTS || '{}');
  if (value && typeof value === 'object' && Object.keys(value).length) raw = value;
 } catch {}
 const products = {};
 for (const [key, value] of Object.entries(raw)) products[officialSku(key)] = value;
 for (const [sku, value] of Object.entries(DEFAULT_PRODUCTS)) if (!products[sku]) products[sku] = value;
 return products;
}
export function findProduct(sku) {
  if (!sku) return null;
  const products = skuPoints();
  return products[sku] || products[officialSku(sku)] || null;
}
export function subscriptionSku() {
 const env = process.env.TOSS_SUBSCRIPTION_SKU;
 if (typeof env === 'string' && env.startsWith('sub.')) return env;
 return SUBSCRIPTION_SKU;
}
export function isSubscriptionSku(sku) {
 return sku === subscriptionSku() || sku === SUBSCRIPTION_SKU || sku === 'honsulbar_sub_monthly';
}
export function parseTossTime(value) {
 if(!value) return null;
 const text=String(value);
 return /Z$|[+-]\d{2}:\d{2}$/.test(text) ? text : `${text}Z`;
}
export function pushAvailableTemplate() {
 return process.env.TOSS_PUSH_AVAILABLE_TEMPLATE || 'honsulbar-seat-open';
}
export function pushReplyTemplate() {
 return process.env.TOSS_PUSH_REPLY_TEMPLATE || 'honsulbar-inquiry-reply';
}
export const TEST_REWARDED_AD_GROUP_ID = 'ait-ad-test-rewarded-id';
export const LIVE_REWARDED_AD_GROUP_ID = 'ait.v2.live.2b2d1c7fbd1a451b';
export function rewardedAdGroupId() {
 const value=process.env.TOSS_REWARDED_AD_GROUP_ID;
 if(typeof value==='string'&&/^ait[.-]/.test(value)&&value.length>12)return value;
 return LIVE_REWARDED_AD_GROUP_ID;
}
export const newToken = () => randomBytes(32).toString('base64url');
export const sbUrl = () => (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').replace(/\/$/,'');
function useLocalDb() {
 return process.env.HB_LOCAL_DB === '1' && !isProduction();
}
export async function database(path,{method='GET',body,headers={}}={}) {
 if (useLocalDb()) {
  const { rest } = await import('./local-db.js');
  try { return await rest(path, { method, body, headers }); }
  catch (error) { throw new AppError(error.message, error.status || 503); }
 }
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!sbUrl()||!key) throw new AppError('서비스 연결을 준비 중이에요. 잠시 후 다시 시도해 주세요.',503);
 let response;
 try{response=await fetch(`${sbUrl()}/rest/v1/${path}`,{method,headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000)});}
 catch{throw new AppError('서비스 연결을 준비 중이에요. 잠시 후 다시 시도해 주세요.',503);}
 const text=await response.text(); let data; try{data=text?JSON.parse(text):null;}catch{data=null;}
 if(!response.ok) {
  const error=new AppError(data?.code==='P0001'?data.message:'요청을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.',data?.code==='P0001'?400:503);
  error.databaseStatus=response.status;
  error.databaseCode=/^[A-Z0-9]{5,12}$/.test(data?.code||'')?data.code:'unknown';
  throw error;
 }
 return data;
}
export const rpc = (name,body) => database(`rpc/${name}`,{method:'POST',body});
export async function authenticate(req) {
 const token=(req.headers.authorization||'').replace(/^Bearer /,'');
 if(!/^[\w-]{43}$/.test(token)) throw new AppError('로그인이 필요해요.',401);
 const sessions=await database(`hb_sessions?token_hash=eq.${hash(token)}&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=member_id&limit=1`);
 if(!sessions?.length) throw new AppError('다시 로그인해 주세요.',401);
 return sessions[0].member_id;
}
const localAdminSessions=new Map();
export const localAdminReady=()=>useLocalDb()&&process.env.HB_DEV_LOGIN==='1'&&process.env.HB_LOCAL_ADMIN==='1';
export function createLocalAdminSession(){
 if(!localAdminReady())throw new AppError('지원하지 않는 요청이에요.',404);
 const iat=Math.floor(Date.now()/1000),exp=iat+1800;
 for(const [token,until] of localAdminSessions)if(until<=Date.now())localAdminSessions.delete(token);
 const token='local.'+Buffer.from(JSON.stringify({iat,exp})).toString('base64url')+'.'+newToken();
 localAdminSessions.set(token,exp*1000);return token;
}
export async function admin(req) {
 const token=(req.headers.authorization||'').replace(/^Bearer /,'');
 if(!token||adminSessionExpiresAt(token)<=Date.now()) throw new AppError('로그인한 지 30분이 지났어요. 다시 로그인해 주세요.',401);
 if(localAdminReady()&&localAdminSessions.get(token)>Date.now())return 'local-admin@example.test';
 if(token.startsWith('local.'))throw new AppError('로컬 서버가 다시 시작됐어요. 다시 로그인해 주세요.',401);
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const r=await fetch(`${sbUrl()}/auth/v1/user`,{headers:{apikey:key,Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(10000)});
 const user=await r.json();
 const allowed=(process.env.ADMIN_EMAILS||'pretotyper.sth@gmail.com').split(',').map(v=>v.trim().toLowerCase());
 if(!r.ok||!user.email_confirmed_at||!allowed.includes(user.email?.toLowerCase())) throw new AppError('관리자 권한이 없어요.',403);
 return user.email;
}
function envValue(name) {
 return String(process.env[name]||'').trim().replace(/^['"]|['"]$/g,'');
}
export function decryptField(value) {
 const key=Buffer.from(envValue('TOSS_DECRYPTION_KEY').replace(/\s+/g,''),'base64');
 const aad=envValue('TOSS_AAD');
 if(key.length!==32||!aad) throw new AppError('로그인 정보 복호화 설정이 필요해요.',503);
 const text=String(value||'').trim();
 const plain=text.replace(/-/g,'');
 if(/^\d{8}$/.test(plain)) return plain;
 try {
  const buf=Buffer.from(text,'base64');
  if(buf.length<29) throw new Error('short');
  const decipher=createDecipheriv('aes-256-gcm',key,buf.subarray(0,12));
  decipher.setAuthTag(buf.subarray(-16));decipher.setAAD(Buffer.from(aad,'utf8'));
  return Buffer.concat([decipher.update(buf.subarray(12,-16)),decipher.final()]).toString('utf8');
 } catch {
  throw new AppError('생년월일을 확인하지 못했어요. 다시 로그인해 주세요.',401);
 }
}
export function isAdult(birthday,now=new Date()) {
 const clean=String(birthday).replace(/-/g,'');
 if(!/^\d{8}$/.test(clean)) return false;
 const y=Number(clean.slice(0,4)),m=Number(clean.slice(4,6)),d=Number(clean.slice(6));
 const birth=new Date(Date.UTC(y,m-1,d));
 if(birth.getUTCFullYear()!==y||birth.getUTCMonth()!==m-1||birth.getUTCDate()!==d)return false;
 const today=new Date(now.getTime()+9*3600000);
 const age=today.getUTCFullYear()-y-((today.getUTCMonth()+1<m||(today.getUTCMonth()+1===m&&today.getUTCDate()<d))?1:0);
 return age>=19&&age<130;
}
export function pemFromEnv(name) {
 const raw=String(process.env[name]||'').trim().replace(/^['"]|['"]$/g,'');
 if(!raw) throw new AppError('토스 연결 설정이 아직 완료되지 않았어요.',503);
 let text=raw.includes('-----BEGIN')?raw:Buffer.from(raw.replace(/\s+/g,''),'base64').toString('utf8');
 text=text.replace(/\\r\\n/g,'\n').replace(/\\n/g,'\n').replace(/\r\n/g,'\n').replace(/\r/g,'\n');
 const blocks=[];
 const re=/-----BEGIN ([A-Z0-9 ]+)-----([A-Za-z0-9+/=\s]+)-----END \1-----/g;
 let match;
 while((match=re.exec(text))){
  const body=match[2].replace(/\s+/g,'');
  const wrapped=(body.match(/.{1,64}/g)||[body]).join('\n');
  blocks.push(`-----BEGIN ${match[1]}-----\n${wrapped}\n-----END ${match[1]}-----\n`);
 }
 if(!blocks.length) throw new AppError('토스 연결 설정이 아직 완료되지 않았어요.',503);
 return blocks.join('');
}
export async function toss(path,body,headers={}) {
 const cert=pemFromEnv('TOSS_CLIENT_CERT_BASE64');
 const key=pemFromEnv('TOSS_CLIENT_KEY_BASE64');
 return new Promise((resolve,reject)=>{
 let request;
 try{
  request=https.request(`https://apps-in-toss-api.toss.im${path}`,{method:body===undefined?'GET':'POST',cert,key,headers:{'Content-Type':'application/json',...headers},timeout:10000},response=>{
   let text='';response.on('data',chunk=>{text+=chunk;if(text.length>1000000)request.destroy();});response.on('end',()=>{
    try{const data=JSON.parse(text);if(response.statusCode>=400||data.resultType!=='SUCCESS')throw new Error();resolve(data.success);}catch{reject(new AppError('토스 요청을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.',502));}
   });
  });
 }catch{reject(new AppError('토스 연결을 확인해 주세요.',502));return;}
 request.on('timeout',()=>request.destroy());request.on('error',()=>reject(new AppError('토스 연결을 확인해 주세요.',502)));if(body!==undefined)request.write(JSON.stringify(body));request.end();
 });
}
export async function dispatchOutbox() {
 const jobs=await rpc('hb_claim_outbox',{});
 for(const job of jobs||[]) {
  const emailReady=notificationEmailReady();
  const template=job.data.kind==='available'?pushAvailableTemplate():pushReplyTemplate();
  if(job.kind==='email'&&!emailReady) {
   await database(`hb_outbox?id=eq.${job.id}`,{method:'PATCH',body:{attempts:job.attempts-1,locked_until:null,next_attempt_at:new Date(Date.now()+3600000).toISOString(),last_error:'configuration_required'}}); continue;
  }
  try{
   if(job.kind==='email') {
    await sendNotificationEmail(job);
   }else{
    const [m]=await database(`hb_members?id=eq.${job.data.memberId}&select=toss_key`);
    if(m){
     const {sendAndroidPush}=await import('./android-push.js');
     const android=await sendAndroidPush(job);
     const tossAccount=/^\d+$/.test(m.toss_key||'');
     const tossReady=!!(template&&process.env.TOSS_CLIENT_CERT_BASE64);
     if(tossAccount&&tossReady)await toss('/api-partner/v1/apps-in-toss/messenger/send-message',{templateSetCode:template,context:{}},{'x-toss-user-key':m.toss_key});
     if((tossAccount&&!tossReady&&!android.delivered)||(!tossAccount&&!android.available)){
      await database(`hb_outbox?id=eq.${job.id}`,{method:'PATCH',body:{attempts:job.attempts-1,locked_until:null,next_attempt_at:new Date(Date.now()+3600000).toISOString(),last_error:'configuration_required'}});continue;
     }
    }
   }
   await database(`hb_outbox?id=eq.${job.id}`,{method:'PATCH',body:{sent_at:new Date().toISOString(),locked_until:null,last_error:null}});
  }catch{
   await database(`hb_outbox?id=eq.${job.id}`,{method:'PATCH',body:{locked_until:null,last_error:'delivery_failed',next_attempt_at:new Date(Date.now()+Math.min(86400000,60000*2**job.attempts)).toISOString()}});
  }
 }
}
