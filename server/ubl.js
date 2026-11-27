import {UBL_CLIENT_EVENTS} from '../src/ubl-events.js';
import {AppError,rpc} from './platform.js';
export const isUblTest=(env=process.env)=>env.VERCEL_ENV?env.VERCEL_ENV!=='production':env.NODE_ENV!=='production';
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export function validUblContext(value){return value&&uuid(value.sid)&&uuid(value.visitor);}
export async function ingestUbl(context,events,member){
 if(!validUblContext(context)||!Array.isArray(events)||!events.length||events.length>20||events.some(e=>!uuid(e.id)||!UBL_CLIENT_EVENTS.has(e.name)||!Number.isFinite(Date.parse(e.at))))throw new AppError('잘못된 행동 로그예요.');
 return rpc('hb_ubl_ingest',{p_sid:context.sid,p_visitor:context.visitor,p_member:member,p_test:isUblTest(),p_events:events.map(({id,name,at})=>({id,name,at}))});
}
export async function serverUbl(context,name,member){
 if(!validUblContext(context))return;
 try{await rpc('hb_ubl_server',{p_sid:context.sid,p_visitor:context.visitor,p_member:member,p_test:isUblTest(),p_name:name});}catch{console.error('ubl-server-write-failed');}
}
