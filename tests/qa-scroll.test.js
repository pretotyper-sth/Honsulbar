import test from 'node:test';import assert from 'node:assert/strict';
import {forwardQaWheel} from '../src/qa/scroll-bridge.js';
test('QA forwards boundary wheels once, preserving inner scrolling, dialogs and horizontal input',()=>{
 const messages=[],app={scrollTop:0,clientHeight:400,scrollHeight:800},context={locked:false,parent:{postMessage:(...args)=>messages.push(args)},origin:'http://localhost',height:800};
 const event=(dy,extra={})=>({deltaX:0,deltaY:dy,deltaMode:0,target:{closest:()=>false},preventDefault(){this.defaultPrevented=true;},...extra});
 let e=event(-200);forwardQaWheel(e,app,context);assert.equal(e.defaultPrevented,true);assert.deepEqual(messages[0],[{type:'honsulbar-qa-scroll',delta:-200},context.origin]);
 forwardQaWheel(e,app,context);assert.equal(messages.length,1);
 for(const change of [{locked:true},{locked:false}]){const e=event(200);forwardQaWheel(e,app,{...context,...change});assert.equal(e.defaultPrevented,undefined);}
 for(const extra of [{target:{closest:()=>true}},{deltaX:300},{defaultPrevented:true}]){const e=event(-100,extra);forwardQaWheel(e,app,context);assert.equal(messages.length,1);}
 app.scrollTop=400;e=event(2,{deltaMode:1});forwardQaWheel(e,app,context);assert.equal(messages[1][0].delta,32);
 app.scrollTop=100;e=event(-100);forwardQaWheel(e,app,context);assert.equal(e.defaultPrevented,undefined);
});
