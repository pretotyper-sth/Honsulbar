import {DRINKS} from '../model.js';
import {SECRET_TRAVEL_MS,secretDrinkPrice} from '../secret-room-model.js';
const randomUUID=()=>crypto.randomUUID();
// Local multi-window demo only. Production uses the transactional SQL API.
export function createSecretRoomLab(people,{clock=Date.now}={}){
 let session=null;const declines=new Map();
 people.forEach(p=>{p.balance=10000;p.secretId=null;});
 function end(reason){if(!session||session.phase==='ended')return;const s=session;s.ended_reason=reason;
  people.find(p=>p.id===s.sender).balance+=s.hold;
  if(reason==='connection'){
   const left=Math.max(0,s.remaining-(clock()-s.clock_at)/1000),used=s.total_seconds-left;
   for(const payment of s.payments||[])people.find(p=>p.id===payment.member).balance+=Math.ceil(payment.amount*Math.max(0,Math.min(payment.seconds,payment.start+payment.seconds-used))/payment.seconds);
  }
  s.endedAt=clock();
  for(const p of people)if([s.sender,s.receiver].includes(p.id)){p.secretId=null;p.seat=s.seats[p.id];}
  s.phase='ended';s.hold=0;
 }
 function tick(){const s=session,now=clock();if(!s||s.phase==='ended')return;
  if(s.phase==='invited'&&now>=s.deadline){declines.set(`${s.receiver}:${s.sender}`,now+1200000);end('cancel');}
  else if(s.phase==='greeting'&&now>=s.deadline){s.phase='departing';s.doorAt=now;s.deadline=now+SECRET_TRAVEL_MS;}
  else if(s.phase==='departing'&&now>=s.deadline){s.phase='connecting';s.deadline=now+15000;for(const [i,id] of [s.sender,s.receiver].entries()){const p=people.find(p=>p.id===id);p.secretId=s.id;p.seat=i;}}
  else if(s.phase==='connecting'&&now>=s.deadline)end('connection');
  else if(s.phase==='active'&&s.remaining-(now-s.clock_at)/1000<=0)end('timeout');
  if(s.extensionUntil&&now>=s.extensionUntil){people.find(p=>p.id===s.sender).balance+=3000;s.extensionUntil=null;}
 }
 function action(actor,data){tick();const {op,id}=data,s=session,self=people.find(p=>p.id===actor),now=clock();
  if(op==='unblock'){declines.delete(`${actor}:${data.targetId}`);return;}
  if(op==='invite'){
   const other=people.find(p=>p.id===data.targetId),until=declines.get(`${data.targetId}:${actor}`);
   if(!other||other.id===actor||s&&s.phase!=='ended'||until===Infinity||until>now)throw Error('지금은 이 손님에게 초대할 수 없어요.');
   if(self.balance<3000)throw Error('3,000P가 필요해요.');
   self.balance-=3000;session={id:randomUUID(),sender:actor,receiver:other.id,senderName:self.nickname,receiverName:other.nickname,phase:'invited',deadline:now+30000,remaining:1200,hold:3000,paid:0,ready:[],parentRegion:'서울',parentNumber:17,seats:Object.fromEntries([self,other].map(p=>[p.id,p.seat]))};return;
  }
  if(!s||s.id!==id||![s.sender,s.receiver].includes(actor))throw Error('초대를 찾을 수 없어요.');
  if(s.phase==='ended'||op==='ready'&&s.phase==='active')return;
  if(['decline','cancel'].includes(op)&&['invited','greeting'].includes(s.phase)){if(op==='decline')declines.set(`${s.receiver}:${s.sender}`,data.permanent?Infinity:now+1200000);end('cancel');}
  else if(op==='accept'&&s.phase==='invited'&&actor===s.receiver){s.phase='greeting';s.deadline=now+10000;}
  else if(op==='ready'&&s.phase==='connecting'){
   s.ready=[...new Set([...s.ready,actor])];if(s.ready.length===2){s.phase='active';s.hold=0;s.paid=3000;s.total_seconds=1200;s.payments=[{id:s.id,member:s.sender,amount:3000,seconds:1200,start:0}];s.clock_at=now;}
  }else if(op==='order'&&s.phase==='active'){
   const drink=DRINKS.find(d=>d.id===data.drinkId);if(!drink)throw Error('음료를 확인해 주세요.');
   const cost=secretDrinkPrice(drink);
   if((s.payments||[]).some(p=>p.id===data.requestId))return;
   if(!data.requestId||data.expectedMinutes!==drink.minutes||data.expectedPrice!==cost)throw Error('음료 가격과 이용시간을 다시 확인해 주세요.');
   if(self.balance<cost)throw Error('포인트가 부족해요.');
   self.balance-=cost;self.drinkId=drink.id;s.payments.push({id:data.requestId,member:actor,amount:cost,seconds:drink.minutes*60,start:s.total_seconds});s.total_seconds+=drink.minutes*60;s.remaining+=drink.minutes*60;s.paid+=cost;
  }else if(op==='leave')end(s.phase==='active'?'leave':'connection');
  else if(op==='extend'&&actor===s.sender&&s.phase==='active'&&!s.extensionOffered){if(self.balance<3000)throw Error('3,000P가 필요해요.');self.balance-=3000;s.extensionUntil=now+30000;s.extensionOffered=true;}
  else if(op==='extend-respond'&&actor===s.receiver&&s.extensionUntil){if(data.accept){s.remaining+=1200;s.paid+=3000;s.extensionOffered=false;}else people.find(p=>p.id===s.sender).balance+=3000;s.extensionUntil=null;}
  else throw Error('이미 처리된 요청이에요.');
 }
 function snapshot(actor){tick();const s=session,p=people.find(p=>p.id===actor),live=s&&s.phase!=='ended';
  return {secretRoomEnabled:true,secretRoom:live&&[s.sender,s.receiver].includes(actor)?{...s,deadline:new Date(s.deadline).toISOString(),extensionUntil:s.extensionUntil?new Date(s.extensionUntil).toISOString():null,remaining:s.phase==='active'?Math.max(0,Math.ceil(s.remaining-(clock()-s.clock_at)/1000)):1200}:null,
   secretArrivals:s?.phase==='ended'&&s.paid&&clock()<s.endedAt+SECRET_TRAVEL_MS+200?[{id:s.id,players:[s.sender,s.receiver],startedAt:s.endedAt,deadline:new Date(s.endedAt+SECRET_TRAVEL_MS).toISOString()}]:[],
   secretDepartures:s?.doorAt&&clock()<s.doorAt+SECRET_TRAVEL_MS+200&&!p.secretId?[{id:s.id,players:[s.sender,s.receiver],startedAt:s.doorAt,deadline:new Date(s.doorAt+SECRET_TRAVEL_MS).toISOString()}]:[],
   secretDeclines:[...declines].filter(([key,value])=>key.startsWith(actor+':')&&value>clock()).map(([key,value])=>({id:key.slice(actor.length+1),nickname:people.find(p=>p.id===key.slice(actor.length+1))?.nickname,permanent:value===Infinity}))};
 }
 return {action,snapshot,tick,get:()=>session,end,shorten(seconds=110){if(session?.phase==='active'){session.remaining=seconds;session.clock_at=clock();}}};
}
