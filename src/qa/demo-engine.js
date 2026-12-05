import {createPairGameLab} from './pair-lab.js';
export function createDemoEngine(options={}){
 const lab=createPairGameLab(options),clock=options.clock||Date.now;
 let automatic=true;
 const waiting=new Map();
 const ready=(key,delay=1400)=>{if(!waiting.has(key)){waiting.set(key,clock());return false;}return clock()-waiting.get(key)>=delay;};
 function request(role,body,method='POST'){
  if(body?.action==='demo-auto'){automatic=body.data.enabled===true;return {enabled:automatic};}
  if(body?.action==='lab-reset')waiting.clear();
  return lab.request(role,body,method);
 }
 function tick(){
  if(!automatic)return;
  const state=lab.snapshot('a'),secret=state.secretRoom;
  const act=(action,data,role='b')=>lab.request(role,{action,data});
  try{
   for(const offer of state.requests||[])if(offer.receiver!=='pair-qa-a'&&ready(offer.id))act('respond',{id:offer.id,accept:true},offer.receiver.endsWith('c')?'c':'b');
   if(secret?.phase==='invited'&&secret.receiver!=='pair-qa-a'&&ready(secret.id))act('secret-room',{op:'accept',id:secret.id},secret.receiver.endsWith('c')?'c':'b');
   if(secret?.phase==='connecting')for(const role of ['a','b'])act('secret-room',{op:'ready',id:secret.id},role);
   const magic=state.tableMagics?.find(r=>r.players.includes('pair-qa-b')&&r.players.includes('pair-qa-a'));
   if(magic){
    const data={roundId:magic.id,version:magic.version,phase:magic.phase,step:magic.step};
    if(magic.phase==='choosing'&&magic.picks?.['pair-qa-b']===undefined&&ready(`${magic.id}:${magic.step}`))act('table-magic',{...data,op:'choose',row:(5>>magic.step)&1});
    if(magic.phase==='revealed'&&magic.verdicts?.['pair-qa-b']===undefined&&ready(`${magic.id}:result`))act('table-magic',{...data,op:'confirm',correct:true});
   }
   const cups=state.shellGames?.find(r=>r.players.includes('pair-qa-b')&&r.phase==='playing');
   if(cups&&clock()-cups.startedAt>(cups.kind==='dice'?0:5000)){
    const mine=cups.picks['pair-qa-a'];
    const dice=cups.kind==='dice',pick=dice?cups.seed%2:mine;
    if(mine!==undefined&&(dice?cups.picks['pair-qa-b']===undefined:cups.picks['pair-qa-b']!==mine)&&ready(`${cups.id}:cup:${dice?'independent':mine}`))act('shell-game',{op:'pick',roundId:cups.id,cup:pick});
   }
  }catch{/* A guest may cancel or leave while the scripted response is due. */}
 }
 return {request,tick};
}
