import {PAIR_QA_GROUPS} from './pair-scenarios.js';
import {demoRequest} from './demo-client.js';
import './demo-portal.css';
const params=new URLSearchParams(location.search),manual=params.has('manual');
const cards=[['bar-pair-all','혼술바 둘러보기','손님 프로필, 자리 이동과 1:1 대화'],['bar-pair-secret-invite','시크릿 룸','초대부터 비밀문 이동, 음료 주문과 복귀'],['bar-pair-magic-couple','둘이 하는 카드 마술','각자 기억한 카드를 동시에 찾아요'],['bar-pair-ready','3D 야바위','컵 선택과 결과, 함께 한 판 더']];
const cases=PAIR_QA_GROUPS.flatMap(([,cases])=>cases),known=new Set(cases.map(([id])=>id));
let scenario=known.has(params.get('scenario'))?params.get('scenario'):'bar-pair-all';
document.querySelector('#demo-root').innerHTML=`<header><a class="brand" href="/demo.html"><img src="/honsulbar-logo.png" alt="혼술바"></a><div><span class="eyebrow">혼술바 v1.1</span><h1>혼자서도 전부 체험해 보세요</h1><p>가상 손님과 포인트로 즐기는 웹 데모예요. 실제 결제와 다른 이용자 연결은 없어요.</p></div></header><main><aside><div class="mode"><a class="${manual?'':'selected'}" href="/demo.html">혼자 체험</a><a class="${manual?'selected':''}" href="/demo.html?manual=1">두 화면 직접 조작</a></div><div class="features">${cards.map(([id,title,desc])=>`<button data-case="${id}"><strong>${title}</strong><span>${desc}</span></button>`).join('')}</div><label class="all-cases">더 많은 장면<select id="scenario">${PAIR_QA_GROUPS.map(([title,entries])=>`<optgroup label="${title.replace('v1.1 · ','')}">${entries.map(([id,label])=>`<option value="${id}">${label}</option>`).join('')}</optgroup>`).join('')}</select></label><div class="utilities"><button id="restart">처음부터 다시</button><button id="topup">가상 50,000P 받기</button></div><p id="demo-status" role="status">체험을 준비하고 있어요.</p><p class="note">${manual?'두 사람의 화면을 각각 눌러 보세요. 선택과 결과는 함께 바뀌어요.':'가상 손님이 초대를 수락하고 게임에 참여해요. 카드 마술에서는 가상 손님이 자기 카드를 따로 기억해요.'}</p></aside><section class="screens ${manual?'manual':''}">${(manual?['a','b','c']:['a']).map((role,i)=>`<div class="device"><h2>${['내 화면','상대 화면','주변 손님'][i]}</h2><iframe title="${['내 화면','상대 화면','주변 손님'][i]}" allow="autoplay"></iframe></div>`).join('')}</section></main><footer>체험 데이터는 브라우저 안에서만 사용돼요. 음성 통화·실제 결제·프로필 인증은 토스 앱에서 이용해 주세요.</footer>`;
const status=document.querySelector('#demo-status'),select=document.querySelector('#scenario');
async function launch(id){
 document.querySelectorAll('aside button,select').forEach(b=>b.disabled=true);
 try{
  await demoRequest('a',{action:'demo-auto',data:{enabled:!manual}});
  await demoRequest('a',{action:'lab-reset',data:{scenario:id}});scenario=id;select.value=id;
  document.querySelectorAll('[data-case]').forEach(b=>b.classList.toggle('active',b.dataset.case===id));
  document.querySelectorAll('.screens iframe').forEach((frame,i)=>{frame.src=`/?qa=${id}&qaRole=${['a','b','c'][i]}&qaView=third${manual?'&manual=1':''}&reset=${Date.now()}`;});
  status.textContent=cases.find(([key])=>key===id)?.[1]+' · 준비됐어요';
  const url=new URL(location.href);url.searchParams.set('scenario',id);history.replaceState(null,'',url);
 }catch(error){status.textContent=error.message;}finally{document.querySelectorAll('aside button,select').forEach(b=>b.disabled=false);}
}
document.querySelectorAll('[data-case]').forEach(b=>b.onclick=()=>launch(b.dataset.case));select.onchange=()=>launch(select.value);
document.querySelector('#restart').onclick=()=>launch(scenario);
document.querySelector('#topup').onclick=async()=>{try{await demoRequest('a',{action:'lab-topup'});status.textContent='가상 포인트 50,000P를 더했어요.';}catch(error){status.textContent=error.message;}};
launch(scenario);
window.addEventListener('message',event=>{
 if(event.origin!==location.origin||![...document.querySelectorAll('.screens iframe')].some(frame=>frame.contentWindow===event.source)||event.data?.type!=='honsulbar-qa-scroll'||!Number.isFinite(event.data.delta))return;
 scrollBy({top:Math.max(-2400,Math.min(2400,event.data.delta)),behavior:'instant'});
});
