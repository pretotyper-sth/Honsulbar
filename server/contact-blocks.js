import {createHmac,createHash,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {AppError,rpc,isProduction} from './platform.js';
import {normalizeContactPhone} from '../src/contact-phone.js';

function secret(){
 const value=process.env.HB_IDENTITY_HASH_KEY;
 if(value?.length>=32)return value;
 if(!isProduction()&&process.env.HB_LOCAL_DB==='1')return 'local-only-contact-identity-key-20261128';
 throw new AppError('지인 차단 설정을 확인하고 있어요.',503);
}
export function contactHash(phone){
 const normalized=normalizeContactPhone(phone);
 if(!normalized)throw new AppError('휴대전화 번호를 확인해 주세요.');
 return createHmac('sha256',secret()).update('contact-phone-v1:'+normalized).digest('hex');
}
const labelKey=()=>createHash('sha256').update('contact-label-v1:'+secret()).digest();
function encryptLabel(label){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',labelKey(),iv);
 return Buffer.concat([iv,cipher.update(label,'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64');
}
function decryptLabel(value){
 const bytes=Buffer.from(value,'base64'),decipher=createDecipheriv('aes-256-gcm',labelKey(),bytes.subarray(0,12));
 decipher.setAuthTag(bytes.subarray(-16));
 return Buffer.concat([decipher.update(bytes.subarray(12,-16)),decipher.final()]).toString('utf8');
}
export function contactEntries(entries,source='manual'){
 if(!['contacts','manual'].includes(source))throw new AppError('등록 방식을 확인해 주세요.');
 if(!Array.isArray(entries)||entries.length<1||entries.length>100)throw new AppError('한 번에 100명까지 등록할 수 있어요.');
 const unique=new Map();
 for(const entry of entries){
  const phone=normalizeContactPhone(entry?.phoneNumber);
  if(!phone||typeof entry.name!=='string'||entry.name.trim().length>40)throw new AppError('연락처 이름과 번호를 확인해 주세요.');
  const phoneHash=contactHash(phone);
  unique.set(phoneHash,{phoneHash,source,suffix:phone.slice(-4),label:encryptLabel(entry.name.trim()||'직접 등록')});
 }
 return [...unique.values()];
}
export async function contactState(member){
 const state=await rpc('hb_contact_state',{p_member:member});
 return {...state,contacts:state.contacts.map(({label,...row})=>({...row,name:decryptLabel(label)}))};
}
export const contactsEnabled=()=>rpc('hb_contacts_enabled',{});
