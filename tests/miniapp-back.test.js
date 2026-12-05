import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMiniappBack, subscribeMiniappBack, navigationBarOptions } from '../src/miniapp-back.js';

test('back dismisses dialog, exit modal, nested sheet, and bar before requesting app exit', () => {
  const calls = [];
  const state = { dismissDialog: () => false, closeSheet: () => calls.push('sheet'), leaveBar: () => calls.push('leave'), showExit: () => calls.push('exit'), cancelExit: () => calls.push('cancel'), screen: 'lobby' };
  handleMiniappBack({ ...state, dismissDialog: () => true, sheet: 'profile' });
  assert.deepEqual(calls, []);
  handleMiniappBack({ ...state, exitOpen: true });
  handleMiniappBack({ ...state, sheet: 'legal', screen: 'bar' });
  handleMiniappBack({ ...state, screen: 'bar' });
  for (const screen of ['lobby', 'onboarding', 'loading']) handleMiniappBack({ ...state, screen });
  assert.deepEqual(calls, ['cancel', 'sheet', 'leave', 'exit', 'exit', 'exit']);
});

test('Toss back stays subscribed from first home through sheet navigation and returns to the exit modal', () => {
 const calls=[];let native,removed=0,subscriptions=0,sheet=null,exitOpen=false;
 const state=()=>({dismissDialog:()=>false,sheet,screen:'lobby',closeSheet:()=>{calls.push('sheet');sheet=null;},showExit:()=>{calls.push('exit');exitOpen=true;},exitOpen,cancelExit:()=>{calls.push('cancel');exitOpen=false;}});
 const forbidden=()=>{throw new Error('native back must not add browser history');};
 const off=subscribeMiniappBack({window:{history:{pushState:forbidden},addEventListener:forbidden},insideToss:true,graniteEvent:{addEventListener(name,{onEvent}){assert.equal(name,'backEvent');subscriptions++;native=onEvent;return()=>removed++;}},onBack:()=>handleMiniappBack(state())});
 native();assert.equal(exitOpen,true);native();assert.equal(exitOpen,false);
 sheet='settings';native();assert.equal(sheet,null);native();assert.equal(exitOpen,true);
 assert.deepEqual(calls,['exit','cancel','sheet','exit']);assert.equal(subscriptions,1);assert.equal(removed,0);
 off();assert.equal(removed,1);
});

test('browser fallback preserves its guard across repeated subscriptions', () => {
  let pop, pushes=0, count=0;
  const window={history:{state:null,pushState(state){this.state=state;pushes++;}},addEventListener(_,cb){pop=cb;},removeEventListener(_,cb){assert.equal(cb,pop);}};
  const subscribe=()=>subscribeMiniappBack({window,insideToss:false,onBack:()=>count++});
  let off=subscribe();pop();off();off=subscribe();off();
  assert.equal(count,1);assert.equal(pushes,2);
});

test('native layout stays transparent and uses the bar theme only inside the bar', () => {
  assert.deepEqual(navigationBarOptions(true), { transparentBackground: true, backgroundColor: null, theme: 'dark' });
  assert.deepEqual(navigationBarOptions(false), { transparentBackground: true, backgroundColor: null, theme: 'light' });
});

test('room exit and invitation cancellation dismiss stale context while unrelated dialogs remain',async()=>{
 const {contextualBarSheet}=await import('../src/miniapp-back.js');
 for(const sheet of ['menu','guest','couple-games','secret-leave'])assert.equal(contextualBarSheet({sheet,previousPrivate:true,inPrivate:false,inside:true,paired:false}),null);
 assert.equal(contextualBarSheet({sheet:'secret-receive',secretPhase:null}),null);
 assert.equal(contextualBarSheet({sheet:'guest',secretPhase:'greeting'}),null);
 assert.equal(contextualBarSheet({sheet:'menu',inPrivate:true,secretPhase:'active'}),'menu');
 assert.equal(contextualBarSheet({sheet:'report',previousPrivate:true,inPrivate:false}),'report');
});
