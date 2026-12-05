// Shared, deterministic round rules; only the authority retains the answer.
export const SHELL_SHUFFLE_MS = 4800;
export const SHELL_TTL_MS = 120000;
export const SHELL_RESULT_TTL_MS = 60000;
export const DICE_ROLL_MS=2000;
// Visit cleanup ends the result; a one-day TTL bounds abandoned database rows.
export const DICE_RESULT_TTL_MS=86400000;
export function diceHit(game,member){
 if(game?.kind!=='dice'||game.phase!=='revealed'||!Number.isInteger(game.answer)||game.picks[member]===undefined)return undefined;
 return game.picks[member]===(game.answer%2?0:1);
}
export const tableGameAnimating=(game,now)=>game.kind==='dice'?(game.phase==='rolling'||game.phase==='revealed'&&now<game.endedAt+350):game.phase!=='revealed'&&now<game.startedAt+SHELL_SHUFFLE_MS;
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
export function newShellRound({id,players,seats,seed,ball,personal=false,kind='cups',now=Date.now()}) {
  if(!['cups','dice'].includes(kind))throw shellError('게임을 다시 선택해 주세요.');
  if(players.length!==(personal?1:2)||new Set(players).size!==players.length||!players.every(Boolean)||seats.length!==players.length)throw shellError('게임 참여자를 다시 확인해 주세요.');
  const initialBall=ball;
  if(kind==='cups')for(const [a,b] of shellSwaps(seed))if(ball===a)ball=b;else if(ball===b)ball=a;
  return {id,players,seats,...(personal?{personal:true}:{}),...(kind==='dice'?{kind}:{}),seed,ball,initialBall,startedAt:now,expiresAt:now+SHELL_TTL_MS,picks:{},confirmed:[],phase:'playing',revision:0};
}
export function shellPublic(round, now=Date.now()) {
  if(!round || now>=round.expiresAt)return null;
  const {ball,initialBall,visits,...view}=round;
  if(round.kind!=='dice'&&now-round.startedAt<900)view.previewCup=initialBall;
  if(round.phase==='revealed'&&round.revealAt>now){view.phase='rolling';delete view.correct;}
  else if(round.phase==='revealed')view.answer=ball;
  return view;
}
export function shellAction(round,actor,{op,cup,roundId},now=Date.now()) {
  if(op==='dismiss'||op==='cancel'){
    if(!round)return null;
    if(round.id!==roundId)throw shellError('다른 판이 시작됐어요. 다시 확인해 주세요.');
    if(!round.players.includes(actor))throw shellError('구경 중에는 게임을 닫을 수 없어요.');
    if(op==='dismiss'&&round.phase!=='revealed')throw shellError('이번 판을 마친 뒤 닫을 수 있어요.');
    return null;
  }
  if(!round || round.id!==roundId || now>=round.expiresAt)throw shellError('게임이 끝났어요. 다시 시작해 주세요.');
  if(!round.players.includes(actor))throw shellError('구경 중에는 선택할 수 없어요.');
  if(round.phase==='revealed')throw shellError('이번 판은 끝났어요.');
  const dice=round.kind==='dice';
  if(!dice&&now-round.startedAt<SHELL_SHUFFLE_MS)throw shellError('컵을 섞고 있어요. 잠시만요.');
  const next=structuredClone(round);
  if(op==='pick') {
    if(!Number.isInteger(cup)||cup<0||cup>(dice?1:2))throw shellError(dice?'홀수 또는 짝수를 골라 주세요.':'세 컵 중 하나를 골라 주세요.');
    next.picks[actor]=cup;
    // A changed vote invalidates any previous submission.
    if(round.picks[actor]!==cup)next.confirmed=[];
  } else if(op==='confirm') {
    if(next.players.some(id=>next.picks[id]===undefined||!dice&&next.picks[id]!==next.picks[actor]))throw shellError(dice?'두 사람 모두 고른 뒤 굴려 주세요.':'같은 컵을 고른 뒤 확정해 주세요.');
    if(cup!==next.picks[actor])throw shellError('선택이 바뀌었어요. 다시 확인해 주세요.');
    next.confirmed=[actor];
    next.phase='revealed';
    if(dice){delete next.correct;next.revealAt=now+DICE_ROLL_MS;}else next.correct=cup===next.ball;
    next.endedAt=next.revealAt||now;next.expiresAt=next.endedAt+(dice?DICE_RESULT_TTL_MS:SHELL_RESULT_TTL_MS);
  } else throw shellError('게임 동작을 확인해 주세요.');
  next.revision++;
  return next;
}
