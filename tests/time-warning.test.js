import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const conditions=source.slice(source.indexOf('  const timeWarningKey ='),source.indexOf('  const canShowViewGuide ='));
const start=source.indexOf("  useEffect(() => {\n    if (screen !== 'bar' || !inside || !warningClockActive");
const warningEffect=source.slice(start,source.indexOf('  useEffect(() => {',start+20));

test('public and private time warnings stay separate through entry and return',()=>{
 const state={inSecret:false,secret:null,visit:{id:'same-visit'},screen:'bar',inside:true,soloPaused:false,unlimitedSeat:false,server:{},seconds:50,sheet:null,timeWarningOpen:false,warnedVisit:{current:null}};
 const render=()=>{
  const env={...state,useEffect:callback=>callback(),setTimeWarningOpen:key=>{state.timeWarningOpen=key;}};
  vm.createContext(env);vm.runInContext(conditions+warningEffect,env);
  return vm.runInContext('showTimeWarning',env);
 };
 assert.equal(render(),false);
 assert.equal(render(),true);
 Object.assign(state,{inSecret:true,secret:{id:'room',phase:'active'},seconds:1200});
 assert.equal(render(),false,'a public warning must not follow the guest into the private room');
 state.seconds=50;render();assert.equal(render(),true,'the private room still gets its own warning');
 Object.assign(state,{inSecret:false,secret:null,seconds:1200});
 assert.equal(render(),false,'a private warning must not follow the guest back to the bar');
 Object.assign(state,{seconds:50,secret:{id:'next',phase:'departing'}});
 assert.equal(render(),false,'the paused public clock must not prompt during departure');
});
