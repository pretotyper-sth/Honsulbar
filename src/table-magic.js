export const MAGIC_INPUT_MS = 30_000;
export const MAGIC_INVITE_MS = 30_000;
export const MAGIC_RESULT_MS = 4_000;
export const MAGIC_REVEAL_WAIT_MS = 90_000;
export const MAGIC_OFFER_MS = 12_000;
export const MAGIC_GAP_MS = 30_000;
export const MAGIC_REPEAT_MS = 60_000;
export const magicError = message => Object.assign(new Error(message), {status:409});
export const magicInviteKey = (a,b) => `${a.visitId}:${b.visitId}`;
export function magicLive(round,now=Date.now()) { return !!round && now<round.expiresAt; }
export function magicRows(cards,step) {
  return [0,1].map(bit=>cards.filter(card=>((card>>step)&1)===bit));
}
export function magicPublic(record,now=Date.now()) {
  const round=record?.round;
  if(!magicLive(round,now))return null;
  return {...round,visits:undefined,answer:round.phase==='revealed'?round.candidates[0]:undefined,answers:round.phase==='revealed'?round.answers:undefined,candidates:undefined,candidatesByPlayer:undefined};
}
// One authority owns transitions; browser clocks and spectator input never advance a round.
export function changeMagic(record={},actor,data,context,now=Date.now()) {
  const next=structuredClone(record), current=next.round;
  const self=context.people.find(p=>p.id===actor);
  if(!self || self.away || context.paused)throw magicError('바에 입장한 뒤 다시 해주세요.');
  const partner=context.partners[actor];
  const finish=()=>{next.lastEnd=now;next.lastController=current.controller;next.round={...current,phase:'ended',expiresAt:now};return next;};
  if(data.op==='start') {
    if(magicLive(current,now)&&current.players.includes(actor))return next;
    if(magicLive(current,now)||context.shellBusy)throw magicError('테이블 게임이 끝나면 해볼 수 있어요.');
    const lastEnd=current?Math.max(next.lastEnd||0,current.expiresAt):next.lastEnd||0;
    if(!context.privateRoom&&lastEnd&&now<lastEnd+MAGIC_GAP_MS)throw magicError('잠시 대화한 뒤 다시 해볼까요?');
    if(!context.privateRoom&&(next.lastController||current?.controller)===actor&&lastEnd&&now<lastEnd+MAGIC_REPEAT_MS)throw magicError('잠시 이야기한 뒤 다시 해볼까요?');
    const other=!context.personal&&partner&&context.people.find(p=>p.id===partner);
    if(!context.personal&&partner&&(!other||context.partners[partner]!==actor||Math.abs(self.seat-other.seat)!==1||self.seat===11||other.seat===11))throw magicError('1:1 대화를 다시 확인해 주세요.');
    const players=other?[self,other]:[self];
    next.round={id:context.id,personal:!!context.personal,sender:actor,receiver:other?.id||null,controller:actor,players:players.map(p=>p.id),visits:players.map(p=>p.visitId),seats:players.map(p=>p.seat),anchorSeats:players.map(p=>p.seat),phase:'ready',step:0,cards:context.cards||[0,1,2,3,4,5,6,7],candidates:[0,1,2,3,4,5,6,7],startedAt:now,changedAt:now,expiresAt:now+MAGIC_INPUT_MS,version:0};
    return next;
  }
  const together=!!current?.receiver&&current.players.length===2;
  if(together&&current.players.includes(actor)&&magicLive(current,now)&&data.roundId===current.id&&data.op==='ready'&&data.phase==='ready'&&current.phase==='choosing'&&current.step===0&&Number.isInteger(data.version)&&data.version>=0&&data.version<current.version)return next;
  const simultaneous=together&&['ready','choose','confirm'].includes(data.op)&&data.phase===current.phase&&data.step===current.step&&Number.isInteger(data.version)&&data.version>=0&&data.version<=current.version;
  if(!magicLive(current,now)||data.roundId!==current.id||(data.version!==current.version&&!simultaneous))throw magicError('마술이 바뀌었어요. 다시 확인해 주세요.');
  if(data.op==='cancel') {
    if(!current.players.includes(actor))throw magicError('다른 손님의 마술은 끝낼 수 없어요.');
    if(current.phase==='invited'&&actor===current.receiver)next.declined=[...new Set([...(next.declined||[]),`${current.visits[0]}:${current.visits[1]}`])];
    return finish();
  }
  if(current.phase==='invited') {
    if(data.op!=='respond'||actor!==current.receiver||typeof data.accept!=='boolean')throw magicError('받은 마술 제안을 확인해 주세요.');
    if(!data.accept){next.declined=[...new Set([...(next.declined||[]),magicInviteKey(context.people.find(p=>p.id===current.sender),self)])];return finish();}
    Object.assign(current,{phase:'ready',version:current.version+1,changedAt:now,expiresAt:now+MAGIC_INPUT_MS});return next;
  }
  if(together){
    if(!current.players.includes(actor))throw magicError('지금은 다른 손님이 조작하고 있어요.');
    const acknowledge=()=>{current.version++;current.expiresAt=now+MAGIC_INPUT_MS;return next;};
    if(current.phase==='ready'&&data.op==='ready'){
      current.picks={};
    }else if(current.phase==='choosing'){
      if(now-current.changedAt<650)throw magicError('카드를 펼치고 있어요.');
      if(data.op==='choose'){
        if(![0,1].includes(data.row))throw magicError('카드가 있는 줄을 골라 주세요.');
        current.picks={...current.picks,[actor]:data.row};
        return acknowledge();
      }
      if(data.op!=='confirm-row')throw magicError('함께 고른 줄을 확정해 주세요.');
      if(!current.players.every(id=>[0,1].includes(current.picks?.[id])))throw magicError('두 사람 모두 카드가 있는 줄을 골라 주세요.');
      current.candidatesByPlayer||=Object.fromEntries(current.players.map(id=>[id,[...current.candidates]]));
      for(const id of current.players)current.candidatesByPlayer[id]=current.candidatesByPlayer[id].filter(card=>((card>>current.step)&1)===current.picks[id]);
      current.candidates=current.candidatesByPlayer[current.controller];
      current.step++;current.picks={};
      if(current.step===3){current.phase='revealed';current.answers=Object.fromEntries(current.players.map(id=>[id,current.candidatesByPlayer[id][0]]));}
      current.version++;current.changedAt=now;current.expiresAt=now+(current.phase==='revealed'?MAGIC_REVEAL_WAIT_MS:MAGIC_INPUT_MS);
      if(current.phase==='revealed'){next.lastEnd=current.expiresAt;next.lastController=current.controller;}
      return next;
    }else if(current.phase==='revealed'&&data.op==='confirm'&&typeof data.correct==='boolean'){
      current.verdicts={...current.verdicts,[actor]:data.correct};
      current.version++;
      current.expiresAt=now+MAGIC_REVEAL_WAIT_MS;
      if(current.players.every(id=>typeof current.verdicts[id]==='boolean')){
        current.correct=current.players.every(id=>current.verdicts[id]);current.expiresAt=now+MAGIC_RESULT_MS;
        next.lastEnd=current.expiresAt;next.lastController=current.controller;
      }
      return next;
    }else throw magicError('마술 동작을 다시 확인해 주세요.');
  }else if(actor!==current.controller)throw magicError('지금은 다른 손님이 조작하고 있어요.');
  if(current.phase==='ready'&&data.op==='ready') current.phase='choosing';
  else if(current.phase==='choosing'&&data.op==='choose') {
    if(now-current.changedAt<650)throw magicError('카드를 펼치고 있어요.');
    if(![0,1].includes(data.row))throw magicError('카드가 있는 줄을 골라 주세요.');
    current.candidates=current.candidates.filter(card=>((card>>current.step)&1)===data.row);
    current.step++;
    if(current.step===3)current.phase='revealed';
  } else if(current.phase==='revealed'&&data.op==='confirm'&&typeof data.correct==='boolean') {current.correct=data.correct;}
  else throw magicError('마술 동작을 다시 확인해 주세요.');
  current.version++;current.changedAt=now;
  current.expiresAt=now+(current.phase==='revealed'?(typeof current.correct==='boolean'?MAGIC_RESULT_MS:MAGIC_REVEAL_WAIT_MS):MAGIC_INPUT_MS);
  if(current.phase==='revealed'){next.lastEnd=current.expiresAt;next.lastController=current.controller;}
  return next;
}
export function magicContextValid(round,people,partners) {
  if(!round)return false;
  if(!round.players.every((id,i)=>people.some(p=>p.id===id&&p.visitId===round.visits[i]&&p.seat===round.seats[i]&&!p.away)))return false;
  return round.receiver?partners[round.sender]===round.receiver&&partners[round.receiver]===round.sender:round.personal||!partners[round.controller];
}
export function shouldOfferMagic({soloMs,idleMs,hasAvailableGuest,audibleSpeech,blocked,offered}) {
  return !offered&&!blocked&&!audibleSpeech&&(soloMs>=30_000||idleMs>=60_000);
}

export const magicSessions=state=>state?.sessions|| (state?.round?{[state.round.sender]:state}:{});
export const magicAnchorSeats=seat=>[seat];
