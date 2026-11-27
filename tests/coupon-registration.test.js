import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {build} from 'esbuild';
import {createRequire} from 'node:module';

const compiled=await build({entryPoints:[new URL('../src/AdminCoupons.jsx',import.meta.url).pathname],bundle:true,platform:'node',format:'cjs',write:false,external:['react'],loader:{'.css':'empty'}});
const module={exports:{}};
new Function('require','module','exports',compiled.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
const {CouponRegistration}=module.exports;

test('coupon input remains available with active, expired and non-period coupon history',()=>{
 const registeredAt='2026-11-27T10:00:00+09:00';
 for(const expiresAt of [null,new Date(Date.now()+86400000).toISOString(),'2020-01-01']){
  const history=[{code:'TEST7',name:'홍보 쿠폰',registeredAt,startsAt:registeredAt,expiresAt}];
  const html=renderToStaticMarkup(React.createElement(CouponRegistration,{history,onClaim:async()=>{}}));
  assert.match(html,/<form/);
  assert.match(html,/<input[^>]+id="coupon-code"/);
  assert.match(html,/등록하기/);
  assert.match(html,/point-history coupon-history/);
  assert.match(html,/홍보 쿠폰/);
  assert.match(html,/TEST7/);
  assert.doesNotMatch(html,/1주일 무료 이용 중|등록 시점부터 7일/);
  assert.ok(html.indexOf('홍보 쿠폰')>html.indexOf('</form>'));
  if(expiresAt)assert.match(html,/사용 기간/);
  else {assert.doesNotMatch(html,/사용 기간/);assert.match(html,/등록 완료/);}
 }
});
test('empty coupon history preserves the input and shows a plain empty state',()=>{
 const html=renderToStaticMarkup(React.createElement(CouponRegistration,{onClaim:async()=>{}}));
 assert.match(html,/id="coupon-code"/);
 assert.match(html,/등록한 쿠폰이 없어요/);
});
