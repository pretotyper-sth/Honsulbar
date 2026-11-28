import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {isAdult,AppError} from '../server/platform.js';
const source=readFileSync(new URL('../api/service.js',import.meta.url),'utf8');
const block=source.slice(source.indexOf("  if(action==='login'){"),source.indexOf("  if(action==='social-login'){"));
function fixture(info){
 const writes=[];
 const env={contactsEnabled:async()=>false,contactHash:value=>`verified-phone:${value}`,AppError,isAdult,body:{authorizationCode:'valid-code',referrer:'DEFAULT',adult:true},action:'login',isProduction:()=>true,process:{env:{}},toss:async path=>path.endsWith('login-me')?info:{accessToken:'verified-token'},decryptField:value=>value,identityKey:()=> 'verified-identity',hash:()=>'',database:async(path,options)=>{if(options)writes.push({path,...options});return [];},rpc:async()=> 'existing-member',res:{},startSession:async()=>({ok:true})};
 vm.createContext(env);vm.runInContext('async function execute(){'+block+'}',env);
 return {env,writes};
}
test('Toss-confirmed adult login refreshes a legacy member flag without storing identity source values',async()=>{
 const {env,writes}=fixture({userKey:'123456',birthday:'19900101',name:'시험 이름'});
 await env.execute();const update=writes.find(x=>x.path.startsWith('hb_members?'));
 assert.equal(update.method,'PATCH');assert.equal(update.body.adult,true);
 assert.equal(update.body.identity_key,'verified-identity');assert.ok(!('birthday' in update.body));assert.ok(!('name' in update.body));
});
test('client adult flags cannot refresh adulthood for an underage or incomplete Toss identity',async()=>{
 for(const info of [{userKey:'123',birthday:'20200101',name:'시험'},{userKey:'123',name:'시험'},{userKey:'123',birthday:'19900101'}]){
  const {env,writes}=fixture(info);await assert.rejects(env.execute());assert.equal(writes.length,0);
 }
});

test('verified Toss phone is required when contact blocking is active; client numbers are ignored',async()=>{
 const {env,writes}=fixture({userKey:'123456',birthday:'19900101',name:'시험 이름',phone:'01012345678'});
 env.contactsEnabled=async()=>true;env.body.phone='01099999999';const calls=[];env.rpc=async(name,args)=>{calls.push({name,args});return 'existing-member';};
 await env.execute();assert.equal(calls.find(x=>x.name==='hb_contact_verify').args.p_hash,'verified-phone:01012345678');
 assert.equal(JSON.stringify(writes).includes('01012345678'),false);
 const missing=fixture({userKey:'123456',birthday:'19900101',name:'시험 이름'});missing.env.contactsEnabled=async()=>true;
 await assert.rejects(missing.env.execute(),/전화번호/);assert.equal(missing.writes.length,0);
});

test('a legacy Toss consent is renewed before creating an app session, without deleting app data',async()=>{
 const {env,writes}=fixture({userKey:'123456',birthday:'19900101',name:'시험 이름'});
 env.contactsEnabled=async()=>true;env.body.refreshConsent=true;
 const calls=[];env.toss=async(path,body)=>{calls.push({path,body});return path.endsWith('login-me')?{userKey:'123456',birthday:'19900101',name:'시험 이름'}:{accessToken:'verified-token'};};
 env.res={json:value=>value};env.rpc=async()=>{throw new Error('app accounts must remain untouched during consent renewal');};
 env.startSession=async()=>{throw new Error('no app session before verified phone consent');};
 const result=await env.execute();assert.equal(result.consentRefreshRequired,true);
 assert.equal(calls.length,3);assert.equal(calls[2].path,'/api-partner/v1/apps-in-toss/user/oauth2/access/remove-by-user-key');
 assert.equal(calls[2].body.userKey,'123456');assert.equal(writes.length,0);
});
test('an unsuccessful renewal never loops or revokes consent a second time',async()=>{
 const {env}=fixture({userKey:'123456',birthday:'19900101',name:'시험 이름'});env.contactsEnabled=async()=>true;env.body.refreshConsent=false;
 let revokes=0;const original=env.toss;env.toss=async(path,...args)=>{if(path.includes('remove-by'))revokes++;return original(path,...args);};
 await assert.rejects(env.execute(),/전화번호/);assert.equal(revokes,0);
});
