import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const request=main.slice(main.indexOf('  function requestLogin(intent)'),main.indexOf('  function open(value)')).replaceAll('import.meta.env.DEV','dev');
test('every protected native login opens Toss immediately, including phone consent renewal',()=>{
 for(const dev of [true,false])for(const kind of ['entry','search','profile','preview','waitlist','alerts','action','sheet']){
  const calls=[],intent={kind,sheet:'contact-blocks'};
  const env={dev,busy:false,config:{devLogin:true},insideToss:()=>true,setLoginIntent:v=>calls.push(['intent',v]),setError:()=>{},open:()=>calls.push(['preview']),completeLogin:()=>calls.push(['native'])};
  vm.createContext(env);vm.runInContext(request,env);env.requestLogin(intent);
  assert.deepEqual(calls,[['intent',intent],['native']]);
 }
});
test('only a local development login may open the simulated screen; an in-flight login is not repeated',()=>{
 for(const [dev,local,busy,expected] of [[true,true,false,'preview'],[false,true,false,'login'],[true,false,false,'login'],[true,true,true,null]]){
  const calls=[],env={dev,busy,config:{devLogin:local},insideToss:()=>false,setLoginIntent:()=>{},setError:()=>{},open:()=>calls.push('preview'),completeLogin:()=>calls.push('login')};
  vm.createContext(env);vm.runInContext(request,env);env.requestLogin({kind:'sheet'});
  assert.deepEqual(calls,expected?[expected]:[]);
 }
});
test('the native login SDK supplies the authorization code; local mock credentials are never sent',async()=>{
 const api=readFileSync(new URL('../src/api.js',import.meta.url),'utf8');
 const source=api.slice(api.indexOf('export async function login('),api.indexOf('export async function logout(')).replace('export async','async').replaceAll('import.meta.env.VITE_QUICK_SEARCH_QA','qa');
 const calls=[];let session;
 const env={qa:'0',insideToss:()=>true,appLogin:async()=>{calls.push('sdk');return {authorizationCode:'toss-native-code',referrer:'DEFAULT'};},ublContext:()=>({}),request:async payload=>{calls.push(payload);return {token:'verified-session',state:{member:{id:'member'}}};},setToken:value=>session=value,webPreviewToken:()=>{throw new Error('native login must not use a preview');},ApiError:Error};
 vm.createContext(env);vm.runInContext(source,env);const state=await env.login({devLogin:true});
 assert.equal(calls[0],'sdk');assert.equal(calls[1].action,'login');assert.equal(calls[1].authorizationCode,'toss-native-code');assert.equal(session,'verified-session');assert.equal(state.member.id,'member');
});

function nativeFixture(responses,{cancelSecond=false}={}){
 const api=readFileSync(new URL('../src/api.js',import.meta.url),'utf8');
 const source=api.slice(api.indexOf('export async function login('),api.indexOf('export async function logout(')).replace('export async','async').replaceAll('import.meta.env.VITE_QUICK_SEARCH_QA','qa');
 const calls=[],events=[];let opens=0,session;
 const env={qa:'0',track:name=>events.push(name),insideToss:()=>true,appLogin:async()=>{opens++;if(cancelSecond&&opens===2)throw new Error('LOGIN_CODE_NOT_EXIST');return {authorizationCode:`native-code-${opens}`,referrer:'DEFAULT'};},ublContext:()=>({}),request:async payload=>{calls.push(payload);return responses[calls.length-1];},setToken:value=>session=value,ApiError:Error};
 vm.createContext(env);vm.runInContext(source,env);return {env,calls,events,get opens(){return opens;},get session(){return session;}};
}
test('an old provider consent automatically opens the real consent screen again and resumes login',async()=>{
 const f=nativeFixture([{consentRefreshRequired:true},{token:'renewed-session',state:{member:{id:'existing-member'}}}]);
 const state=await f.env.login({});assert.equal(f.opens,2);assert.equal(state.member.id,'existing-member');assert.equal(f.session,'renewed-session');assert.deepEqual(f.events,['phone_consent_refresh']);
 assert.deepEqual(f.calls.map(c=>c.authorizationCode),['native-code-1','native-code-2']);assert.deepEqual(f.calls.map(c=>c.refreshConsent),[true,false]);
});
test('failed or canceled re-consent cannot issue an app session or repeatedly request consent',async()=>{
 const repeated=nativeFixture([{consentRefreshRequired:true},{consentRefreshRequired:true}]);
 await assert.rejects(repeated.env.login({}),/갱신/);assert.equal(repeated.opens,2);assert.equal(repeated.session,undefined);
 const canceled=nativeFixture([{consentRefreshRequired:true}],{cancelSecond:true});
 await assert.rejects(canceled.env.login({}),/취소/);assert.equal(canceled.opens,2);assert.equal(canceled.calls.length,1);assert.equal(canceled.session,undefined);
});
