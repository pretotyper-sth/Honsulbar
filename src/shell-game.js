// Shared, deterministic round rules; only the authority retains the answer.
export const SHELL_SHUFFLE_MS = 4800;
export const SHELL_TTL_MS = 120000;
export const SHELL_RESULT_TTL_MS = 60000;
export function shellError(message) { return Object.assign(new Error(message), {status:409}); }
export function shellSwaps(seed) {
  let value=seed >>> 0;
  return Array.from({length:8},()=>{
    value=(Math.imul(value,1664525)+1013904223)>>>0;
    const a=value%3;
    value=(Math.imul(value,1664525)+1013904223)>>>0;
    return [a,(a+1+value%2)%3];
  });
}
export function shellPositions(seed, elapsed) {
  const slots=[0,1,2], swaps=shellSwaps(seed);
  const progress=Math.max(0,Math.min(8,(elapsed-900)/450));
  swaps.forEach(([a,b],i)=>{
    const t=Math.max(0,Math.min(1,progress-i));
    const cupA=slots.indexOf(a),cupB=slots.indexOf(b);
    if(t===1) [slots[cupA],slots[cupB]]=[b,a];
  });
  const i=Math.floor(progress), pair=swaps[i];
  const phase=progress-i;
  return slots.map((slot,cup)=>{
    if(!pair || phase===0 || !pair.includes(slot))return {cup,x:slot,y:0};
    const [a,b]=pair;
    const t=phase*phase*(3-2*phase);
    return {cup,x:slot+(slot===a?b-a:a-b)*t,y:Math.sin(phase*Math.PI)*(slot===a?-.24:.24)};
  });
}
export function newShellRound({id,players,seats,seed,ball,now=Date.now()}) {
  if(new Set(players).size!==2 || !players.every(Boolean))throw shellError('1:1 대화 중에만 시작할 수 있어요.');
  const initialBall=ball;
  for(const [a,b] of shellSwaps(seed))if(ball===a)ball=b;else if(ball===b)ball=a;
  return {id,players,seats,seed,ball,initialBall,startedAt:now,expiresAt:now+SHELL_TTL_MS,picks:{},confirmed:[],phase:'playing',revision:0};
}
export function shellPublic(round, now=Date.now()) {
  if(!round || now>=round.expiresAt)return null;
  const {ball,initialBall,...view}=round;
  if(now-round.startedAt<900)view.previewCup=initialBall;
  if(round.phase==='revealed')view.answer=ball;
  return view;
}
export function shellAction(round,actor,{op,cup,roundId},now=Date.now()) {
  if(op==='dismiss'){
    if(!round)return null;
    if(round.id!==roundId)throw shellError('다른 판이 시작됐어요. 다시 확인해 주세요.');
    if(!round.players.includes(actor))throw shellError('구경 중에는 게임을 닫을 수 없어요.');
    if(round.phase!=='revealed')throw shellError('이번 판을 마친 뒤 닫을 수 있어요.');
    return null;
  }
  if(!round || round.id!==roundId || now>=round.expiresAt)throw shellError('게임이 끝났어요. 다시 시작해 주세요.');
  if(!round.players.includes(actor))throw shellError('구경 중에는 선택할 수 없어요.');
  if(round.phase==='revealed')throw shellError('이번 판은 끝났어요.');
  if(now-round.startedAt<SHELL_SHUFFLE_MS)throw shellError('컵을 섞고 있어요. 잠시만요.');
  const next=structuredClone(round);
  if(op==='pick') {
    if(!Number.isInteger(cup)||cup<0||cup>2)throw shellError('세 컵 중 하나를 골라 주세요.');
    next.picks[actor]=cup;
    // A changed vote invalidates any previous submission.
    if(round.picks[actor]!==cup)next.confirmed=[];
  } else if(op==='confirm') {
    const [a,b]=next.players;
    if(next.picks[a]===undefined||next.picks[a]!==next.picks[b])throw shellError('같은 컵을 고른 뒤 확정해 주세요.');
    if(cup!==next.picks[actor])throw shellError('선택이 바뀌었어요. 다시 확인해 주세요.');
    next.confirmed=[actor];
    next.phase='revealed';next.correct=cup===next.ball;
    next.endedAt=now;next.expiresAt=now+SHELL_RESULT_TTL_MS;
  } else throw shellError('게임 동작을 확인해 주세요.');
  next.revision++;
  return next;
}
