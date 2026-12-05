import {randomUUID,randomInt} from 'node:crypto';
import {newShellRound,shellAction,shellPublic,shellError} from '../src/shell-game.js';

export const pairShellEnabled=()=>process.env.HB_PAIR_GAMES_ENABLED==='1';
const privateHeaders={Prefer:'return=representation'};
// CAS protects simultaneous picks and double-clicked starts across stateless workers.
export async function changePairShell({member,data,state,database,now=Date.now()}) {
  if(state.secretRoom&&state.secretRoom.phase!=='active')throw shellError('이동을 마친 뒤 게임을 시작해 주세요.');
  const personal=data.personal===true;
  const partner=state.partners?.[member];
  if(!state.visit||state.visit.away||state.safetyPaused||(state.visit.seat!==11&&state.visit.seconds<=0))throw shellError('바에 입장한 뒤 다시 시작해 주세요.');
  if(!personal&&(!partner||state.partners?.[partner]!==member))throw shellError('1:1 대화 중에만 함께할 수 있어요.');
  const visits=await database(`hb_visits?${personal?`member_id=eq.${member}`:`member_id=in.(${member},${partner})`}&select=id,member_id,room_id,seat,away`);
  const own=visits.find(v=>v.member_id===member),other=visits.find(v=>v.member_id===partner);
  if(!own||own.away)throw shellError('바에 입장한 뒤 다시 시작해 주세요.');
  if(!personal&&(!other||other.away||own.room_id!==other.room_id||Math.abs(own.seat-other.seat)!==1||own.seat===11||other.seat===11))throw shellError('옆자리와 대화 중일 때 다시 시작해 주세요.');
  if(data.op==='start')await database(`hb_pair_shell_games?expires_at=lt.${encodeURIComponent(new Date(now).toISOString())}`,{method:'DELETE'});
  const pair=(personal?[own]:visits).sort((a,b)=>a.member_id.localeCompare(b.member_id));
  const key=(personal?'solo:':'')+pair.map(v=>`${v.member_id}:${v.id}`).join(':');
  for(let attempt=0;attempt<4;attempt++) {
    const [row]=await database(`hb_pair_shell_games?pair_key=eq.${key}&select=round,revision`);
    if(data.op==='dismiss'||data.op==='cancel'){
      shellAction(row?.round,member,data,now);
      if(!row)return null;
      const removed=await database(`hb_pair_shell_games?pair_key=eq.${key}&revision=eq.${row.revision}`,{method:'DELETE',headers:privateHeaders});
      if(removed?.length)return null;
      continue;
    }
    let round;
    if(data.op==='start') {
      if(row && shellPublic(row.round,now) && shellPublic(row.round,now).phase!=='revealed')return shellPublic(row.round,now);
      const kind=data.kind||'cups';
      round={...newShellRound({id:randomUUID(),personal,kind,players:pair.map(v=>v.member_id),seats:pair.map(v=>v.seat),seed:randomInt(2147483647),ball:kind==='dice'?randomInt(6)+1:randomInt(3),now:now+(kind==='dice'?0:1600)}),visits:pair.map(v=>v.id)};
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
  const rows=await database(`hb_pair_shell_games?room_id=eq.${visit.room_id}&expires_at=gt.${encodeURIComponent(new Date(now).toISOString())}&select=round&limit=12`);
  const activePeople=[{id:state.member.id,seat:state.visit.seat},...(state.guests||[])];
  state.shellGames=rows.map(({round})=>{
    const [a,b]=round.players;
    if(!round.personal&&(state.partners?.[a]!==b||state.partners?.[b]!==a)||round.players.some((id,i)=>!activePeople.some(p=>p.id===id&&p.seat===round.seats[i])))return null;
    return shellPublic(round,now);
  }).filter(Boolean);
  return state;
}
