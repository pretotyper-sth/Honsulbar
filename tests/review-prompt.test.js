import test from 'node:test';
import assert from 'node:assert/strict';
import {createReviewPrompt, REVIEW_SHARED_MS, REVIEW_COOLDOWN_MS} from '../src/review-prompt.js';

function setup(options={}) {
 const values=options.values||new Map(),events=[],calls=[];
 let time=1_800_000_000_000;
 const prompt=createReviewPrompt({isNative:()=>true,isSupported:()=>true,
  request:async()=>{calls.push('native');}, storage:()=>({getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)}),
  track:event=>events.push(event), now:()=>time,...options});
 return {prompt,values,events,calls,advance:ms=>{time+=ms;}};
}

test('review eligibility counts only foreground time with another guest in the same visit',()=>{
 const {prompt}=setup();
 const sample={memberId:'a',visitId:'visit1',active:true,hasGuests:false,visible:true};
 for(let at=0;at<=REVIEW_SHARED_MS;at+=1000)prompt.observe({...sample,at});
 assert.equal(prompt.departure('a'),null,'solo waiting never qualifies');
 for(let at=0;at<=REVIEW_SHARED_MS;at+=1000)prompt.observe({...sample,hasGuests:true,at});
 assert.equal(prompt.departure('a'),'a');
 assert.equal(prompt.departure('b'),null);
 prompt.observe({...sample,visitId:'visit2',hasGuests:true,at:REVIEW_SHARED_MS+1000});
 assert.equal(prompt.departure('a'),null,'a new visit must not inherit old minutes');
});

test('hidden time, inactivity, long tick gaps and account changes do not qualify',()=>{
 const {prompt}=setup();
 const sample={memberId:'a',visitId:'v',active:true,hasGuests:true,visible:true};
 prompt.observe({...sample,at:0});
 prompt.observe({...sample,at:REVIEW_SHARED_MS*2});
 assert.equal(prompt.departure('a'),null,'one late heartbeat cannot count several minutes');
 prompt.observe({...sample,visible:false,at:REVIEW_SHARED_MS*3});
 prompt.observe({...sample,active:false,at:REVIEW_SHARED_MS*4});
 prompt.observe({...sample,memberId:'b',at:REVIEW_SHARED_MS*5});
 assert.equal(prompt.departure('a'),null);
 assert.equal(prompt.departure('b'),null);
});

test('native review requests are nonduplicated, persist cooldown, and log no invented completion',async()=>{
 const {prompt,events,calls,values,advance}=setup();
 await Promise.all([prompt.requestFor('a'),prompt.requestFor('a')]);
 assert.deepEqual(calls,['native']);
 assert.deepEqual(events,['review_request','review_request_resolved']);
 const second=setup({values});
 await second.prompt.requestFor('a');
 assert.equal(second.calls.length,0,'reloads must preserve the 30-day cooldown');
 await second.prompt.requestFor('b');
 assert.equal(second.calls.length,1,'cooldown belongs to the account');
 advance(REVIEW_COOLDOWN_MS+1);
 await prompt.requestFor('a');
 assert.equal(calls.length,1,'same app session still requests at most once');
 const third=setup({values,now:()=>1_800_000_000_000+REVIEW_COOLDOWN_MS+1});
 await third.prompt.requestFor('a');
 assert.equal(third.calls.length,1);
});

test('web, unsupported versions, inaccessible storage and SDK errors never block app flow',async()=>{
 for(const options of [{isNative:()=>false},{isSupported:()=>false},{isSupported:()=>{throw new Error('bridge');}},{storage:()=>{throw new Error('storage');}}]) {
  const {prompt,calls,events}=setup(options);
  await prompt.requestFor('a');
  assert.deepEqual(calls,[]);assert.deepEqual(events,[]);
 }
 const {prompt,events}=setup({request:async()=>{throw new Error('native error');}});
 await assert.doesNotReject(prompt.requestFor('a'));
 assert.deepEqual(events,['review_request','review_request_error']);
});
