import {randomUUID,randomInt} from 'node:crypto';
import {newShellRound,shellAction,shellPublic,shellError} from '../src/shell-game.js';

export const pairShellEnabled=()=>process.env.HB_PAIR_GAMES_ENABLED==='1';
const privateHeaders={Prefer:'return=representation'};
// CAS protects simultaneous picks and double-clicked starts across stateless workers.
export async function changePairShell({member,data,state,database,now=Date.now()}) {
  const partner=state.partners?.[member];
  if(!partner||state.partners?.[partner]!==member||!state.visit||state.visit.away||state.safetyPaused||state.visit.seconds<=0)throw shellError('1:1 대화 중에만 함께할 수 있어요.');
  const visits=await database(`hb_visits?member_id=in.(${member},${partner})&select=id,member_id,room_id,seat,away`);
  const own=visits.find(v=>v.member_id===member),other=visits.find(v=>v.member_id===partner);
  if(!own||!other||own.away||other.away||own.room_id!==other.room_id||Math.abs(own.seat-other.seat)!==1||own.seat===11||other.seat===11)throw shellError('옆자리와 대화 중일 때 다시 시작해 주세요.');
  if(data.op==='start')await database(`hb_pair_shell_games?expires_at=lt.${encodeURIComponent(new Date(now).toISOString())}`,{method:'DELETE'});
  const pair=visits.sort((a,b)=>a.member_id.localeCompare(b.member_id));
  const key=pair.map(v=>`${v.member_id}:${v.id}`).join(':');
  for(let attempt=0;attempt<4;attempt++) {
    const [row]=await database(`hb_pair_shell_games?pair_key=eq.${key}&select=round,revision`);
    if(data.op==='dismiss'){
      shellAction(row?.round,member,data,now);
      if(!row)return null;
      const removed=await database(`hb_pair_shell_games?pair_key=eq.${key}&revision=eq.${row.revision}`,{method:'DELETE',headers:privateHeaders});
      if(removed?.length)return null;
      continue;
    }
    let round;
    if(data.op==='start') {
      if(row && shellPublic(row.round,now) && row.round.phase!=='revealed')throw shellError('진행 중인 판을 먼저 마쳐 주세요.');
      round=newShellRound({id:randomUUID(),players:pair.map(v=>v.member_id),seats:pair.map(v=>v.seat),seed:randomInt(2147483647),ball:randomInt(3),now:now+1600});
    }else round=shellAction(row?.round,member,data,now);
    const record={round,revision:(row?.revision??-1)+1,room_id:own.room_id,expires_at:new Date(round.expiresAt).toISOString()};
    if(!row) {
      try {await database('hb_pair_shell_games',{method:'POST',body:{pair_key:key,...record}});return shellPublic(round,now);}
      catch(error){if(error.databaseCode!=='23505')throw error;}
    } else {
      const changed=await database(`hb_pair_shell_games?pair_key=eq.${key}&revision=eq.${row.revision}`,{method:'PATCH',body:record,headers:privateHeaders});
      if(changed?.length)return shellPublic(round,now);
    }
  }
  throw shellError('상대의 선택이 바뀌었어요. 한 번 더 눌러 주세요.');
}

export async function addPairShellGames(state,{database,now=Date.now()}) {
  if(!pairShellEnabled())return state;
  state={...state,shellGamesEnabled:true,shellGames:[]};
  if(!state.visit||state.visit.away||state.safetyPaused)return state;
  const [visit]=await database(`hb_visits?member_id=eq.${state.member.id}&select=room_id`);
  if(!visit)return state;
  const rows=await database(`hb_pair_shell_games?room_id=eq.${visit.room_id}&expires_at=gt.${encodeURIComponent(new Date(now).toISOString())}&select=round&limit=6`);
  const activePeople=[{id:state.member.id,seat:state.visit.seat},...(state.guests||[])];
  state.shellGames=rows.map(({round})=>{
    const [a,b]=round.players;
    if(state.partners?.[a]!==b||state.partners?.[b]!==a||round.players.some((id,i)=>!activePeople.some(p=>p.id===id&&p.seat===round.seats[i])))return null;
    return shellPublic(round,now);
  }).filter(Boolean);
  return state;
}
