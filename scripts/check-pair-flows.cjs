// Run sequentially against an isolated QA server; every case resets its shared room.
const assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
let chromium;
for(const entry of [process.env.PLAYWRIGHT_PATH,'playwright',path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright')].filter(Boolean)){try{({chromium}=require(entry));break;}catch{}}
if(!chromium)throw Error('Set PLAYWRIGHT_PATH to an installed Playwright package.');
const root=process.env.QA_URL||'http://127.0.0.1:5192';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':undefined)});
 try{
 const ctx=await browser.newContext({viewport:{width:320,height:740}}),pages=await Promise.all([ctx.newPage(),ctx.newPage(),ctx.newPage()]),[a,b,c]=pages,errors=[];
 for(const p of pages)p.on('pageerror',e=>errors.push(e.message));
 const api=async(action,data={},role='a')=>{const r=await ctx.request.post(root+'/__pair-qa?role='+role,{data:{action,data}});assert.ok(r.ok(),await r.text());return r.json();};
 const state=async role=>(await api('state',{},role)).state;
 const load=async(id,view='third')=>{await api('lab-reset',{scenario:id});await Promise.all(pages.map((p,i)=>p.goto(root+'/?qa='+id+'&qaRole='+['a','b','c'][i]+'&qaView='+view)));await Promise.all(pages.map(p=>p.getByRole('button',{name:'QA 테스트',exact:true}).waitFor()));};
 const wait=async(predicate,label,timeout=10000)=>{const end=Date.now()+timeout;while(Date.now()<end){if(await predicate())return;await a.waitForTimeout(120);}throw Error('Timed out: '+label);};
 const restored=async(p,view)=>{await wait(async()=>await p.locator('.magic-play:not([hidden])').count()===0,'magic removed');await wait(async()=>await p.locator('[data-bar-view]').getAttribute('data-bar-view')===view,'original view');assert.equal(await p.evaluate(()=>document.documentElement.classList.contains('sheet-open')),false);};
 const picker=async(p,title)=>{await p.getByRole('button',{name:'커플 게임 선택',exact:true}).click();await p.getByRole('dialog').locator('.couple-game-option').filter({has:p.getByText(title,{exact:true})}).click();};
 for(const scenario of ['bar-pair-magic-couple','bar-pair-magic-room']){
  await load(scenario);
  if(scenario.endsWith('room')){
   const photos=async p=>p.locator('.secret-portrait img').evaluateAll(list=>list.map(e=>e.src));
   assert.deepEqual(await photos(a),await photos(b));
   for(const p of[a,b]){assert.equal(await p.locator('.secret-portrait:visible').count(),2);assert.equal(await p.locator('[data-bar-view]').getAttribute('data-bar-view'),'third');assert.equal(await p.locator('.secret-room-sign').innerText(),'SECRET ROOM');}
  }
  await b.getByRole('button',{name:'정했어요',exact:true}).click();
  for(let step=0;step<3;step++){
   for(const p of[a,b])await p.getByRole('button',{name:'1번 줄 고르기',exact:true}).waitFor();
   await a.getByRole('button',{name:`${((2>>step)&1)+1}번 줄 고르기`,exact:true}).click();
   await b.getByRole('button',{name:`${((5>>step)&1)+1}번 줄 고르기`,exact:true}).click();
   const actor=step%2?a:b;await actor.getByRole('button',{name:'선택 완료',exact:true}).waitFor();
   await wait(async()=>await actor.getByRole('button',{name:'선택 완료',exact:true}).isEnabled(),'both independent selections ready');
   await actor.getByRole('button',{name:'선택 완료',exact:true}).click();
   if(step<2)for(const p of[a,b])await p.locator('.magic-notice small').filter({hasText:`${step+2}/3`}).waitFor();
  }
  await a.getByRole('button',{name:'맞았어요',exact:true}).waitFor();const result=(await state()).tableMagic;assert.deepEqual(result.answers,{'pair-qa-a':2,'pair-qa-b':5});
  for(const p of[a,b]){await p.getByRole('button',{name:'맞았어요',exact:true}).waitFor();assert.equal(await p.locator('.magic-result-label').count(),2);assert.equal(await p.locator('.shell-live').count(),0);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
  await a.getByRole('button',{name:'맞았어요',exact:true}).click();await a.locator('.magic-confetti i').first().waitFor();assert.equal(await a.locator('.magic-confetti i').count(),12);await b.getByRole('button',{name:'아니에요',exact:true}).click();
  for(const p of[a,b])await restored(p,'third');
  console.log('PASS '+scenario+': either ready/confirm, different cards, dual reveal, separate verdicts, restore');
 }
 await load('bar-pair-magic-flat-return','third');await a.getByRole('button',{name:'정했어요',exact:true}).waitFor();assert.equal(await a.locator('[data-bar-view]').getAttribute('data-bar-view'),'first');await a.getByRole('button',{name:'마술 끝내기',exact:true}).click();await restored(a,'third');
 console.log('PASS magic cancellation restores original third-person view');
 await load('bar-pair-magic-parallel');assert.equal((await state()).tableMagics.length,2);await a.getByRole('button',{name:'마술 끝내기',exact:true}).click();await restored(a,'third');assert.equal((await state()).tableMagics.length,1);await b.getByRole('button',{name:'정했어요',exact:true}).waitFor();
 console.log('PASS independent parallel magic, one cancellation preserves the other');
 for(const scenario of ['bar-pair-ending','bar-pair-room-picker']){
  await load(scenario,'third');
  if((await state()).shellGames.length)await picker(a,'야바위 그만하기');
  await picker(b,'야바위');await a.getByRole('button',{name:'1번 컵 고르기',exact:true}).waitFor();
  assert.equal(await a.locator('.table-magic').count(),0);assert.equal(await b.locator('.table-magic').count(),0);
  await picker(a,'야바위 그만하기');await wait(async()=>!(await state()).shellGames.length,'shell cancel');
  await picker(a,'카드 마술');await b.getByRole('button',{name:'정했어요',exact:true}).waitFor();await b.getByRole('button',{name:'마술 끝내기',exact:true}).click();
  console.log('PASS '+scenario+': either starts, cancellation, exclusivity, switching games');
 }
 await load('bar-pair-ready','third');await b.getByRole('button',{name:'이 컵으로 확정',exact:true}).click();await a.locator('.shell-live.is-revealed').waitFor();await wait(async()=>await a.locator('[data-bar-view]').getAttribute('data-bar-view')==='third','shell result restores third-person');await picker(a,'야바위 결과 닫기');await wait(async()=>!(await state()).shellGames.length,'shell dismiss');
 console.log('PASS cup single confirmation, result restoration and dismissal');
 await load('bar-pair-secret-greeting');await a.getByRole('button',{name:'취소',exact:true}).click();await wait(async()=>!(await state()).secretRoom,'greeting cancelled');assert.equal((await state()).member.balance,10000);await restored(a,'third');
 console.log('PASS secret greeting cancellation, full refund, no remaining overlay');
 await load('bar-pair-secret-invite');await a.getByRole('button',{name:'3,000P로 초대',exact:true}).click();
 await b.getByRole('button',{name:'확인',exact:true}).click();await b.getByRole('button',{name:'함께 가기',exact:true}).click();
 for(const p of[a,b])await p.getByRole('heading',{name:'시크릿 룸',exact:true}).waitFor({timeout:35000});
 await wait(async()=>(await state()).secretRoom?.phase==='active','both connected');assert.equal((await state()).member.balance,7000);
 assert.equal((await state('c')).secretRoom,null);assert.equal((await state('c')).guests.length,0);
 const before=(await state()).secretRoom.remaining;
 await b.getByRole('button',{name:'메뉴판 열고 시간 연장',exact:true}).click();await b.getByRole('button',{name:/^3,000P로 주문/}).click();
 await wait(async()=>(await state()).secretRoom?.remaining>before+1100,'shared extension');assert.equal((await state('b')).member.balance,7000);
 assert.ok(Math.abs((await state()).secretRoom.remaining-(await state('b')).secretRoom.remaining)<=1);
 await a.getByRole('button',{name:'바로 돌아가기',exact:true}).click();await a.locator('.secret-sheet-actions').getByRole('button',{name:'바로 돌아가기',exact:true}).click();
 for(const p of[a,b])await p.getByRole('heading',{name:'서울 17호점',exact:true}).waitFor();
 await wait(async()=>!(await state()).secretArrivals.length,'return animation ended');
 for(const p of[a,b]){await restored(p,'third');assert.equal(await p.locator('.secret-canvas,.secret-space-fade').count(),0);}
 assert.equal((await state()).member.balance,7000);
 console.log('PASS invite, accept, 10-second greeting, doors, shared order from partner, return and no refund after use');
 await load('bar-pair-secret-timeout');for(const p of[a,b])await p.getByRole('heading',{name:'서울 17호점',exact:true}).waitFor({timeout:20000});await wait(async()=>!(await state()).secretArrivals.length,'timeout return');
 console.log('PASS secret automatic timeout and cleanup');
 await load('bar-pair-magic-public');await api('move',{seat:6});await restored(a,'third');assert.equal((await state()).tableMagics.length,0);
 console.log('PASS moving to empty seat removes magic and restores view');
 await load('bar-pair-magic-result');await a.getByRole('button',{name:'맞았어요',exact:true}).waitFor();await a.waitForTimeout(5500);assert.equal(await a.getByRole('button',{name:'맞았어요',exact:true}).isVisible(),true);assert.ok((await state()).tableMagic.expiresAt-Date.now()>60000);await a.getByRole('button',{name:'마술 닫기',exact:true}).click();await restored(a,'third');
 console.log('PASS solo result remains for a verdict and explicit closing restores the view');
 await load('bar-pair-magic-offer');const offer=a.getByRole('button',{name:'테이블 카드 마술 해보기',exact:true});await offer.waitFor();assert.equal(await a.getByText('잠깐, 카드 마술?',{exact:true}).count(),0);await offer.click();await a.getByRole('button',{name:'다음에',exact:true}).click();await offer.waitFor();assert.equal(await a.locator('.table-magic.is-offer .magic-card').first().evaluate(e=>getComputedStyle(e,'::after').animationName),'magic-offer-glow');await offer.waitFor({state:'hidden',timeout:14000});
 console.log('PASS silent animated offer survives modal close and expires without restarting');
 await a.getByRole('button',{name:'View · 바 시점 변경',exact:true}).click();assert.equal(await a.locator('.bar-view-options button').count(),2);assert.equal(await a.getByText('내 자리에 앉아 바라보는 시점이에요.',{exact:true}).count(),1);await a.getByRole('button',{name:/3D 1인칭/}).click();assert.equal(await a.locator('[data-bar-view]').getAttribute('data-bar-view'),'first');
 await load('bar-pair-secret-blocked');await a.getByRole('button',{name:'설정',exact:true}).click();assert.equal(await a.getByText('시크릿 룸 초대 제한',{exact:true}).count(),0);assert.equal((await state()).secretDeclines[0].permanent,true);
 console.log('PASS two 3D views only; settings hide invitation unlock controls while retaining refusal');
 await a.goto(root+'/__pair-lab?scenario=bar-pair-all');assert.equal(await a.locator('body>header,body>button,[data-case]').count(),0);const frame=a.frameLocator('.qa-phone iframe').first();await frame.getByRole('button',{name:'QA 테스트',exact:true}).click();await frame.locator('[data-qa-case="bar-pair-secret-active"]').click();
 for(const f of a.frames().filter(f=>f.url().includes('qaRole=')&&!f.url().includes('qaRole=c')))await f.getByRole('heading',{name:'시크릿 룸',exact:true}).waitFor();
 console.log('PASS QA button only and scenario selection synchronizes both screens');
 assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
