import {randomUUID,randomInt} from 'node:crypto';
import {changeMagic,magicPublic,magicContextValid,magicError,magicSessions} from '../src/table-magic.js';
export const tableMagicEnabled=()=>process.env.HB_TABLE_MAGIC_ENABLED==='1';
const headers={Prefer:'return=representation'};
const peopleFrom=visits=>visits.map(v=>({id:v.member_id,visitId:v.id,seat:v.seat,away:v.away}));
export async function addTableMagic(state,{database,now=Date.now()}){
 if(!tableMagicEnabled())return state;
 state={...state,tableMagicEnabled:true,tableMagic:null,tableMagics:[]};
 if(state.secretRoom&&state.secretRoom.phase!=='active'||!state.visit||state.visit.away||state.safetyPaused)return state;
 const [visit]=await database(`hb_visits?member_id=eq.${state.member.id}&select=room_id`);if(!visit)return state;
 const [row]=await database(`hb_table_magic?room_id=eq.${visit.room_id}&select=state`);
 const visible=new Set([state.member.id,...(state.guests||[]).map(p=>p.id)]);
 state.tableMagics=Object.values(magicSessions(row?.state)).map(record=>magicPublic(record,now)).filter(round=>round&&round.players.every(id=>visible.has(id)&&!(state.reportedIds||[]).includes(id))&&(round.phase!=='invited'||round.players.includes(state.member.id)));
 state.tableMagic=state.tableMagics.find(r=>r.players.includes(state.member.id))||state.tableMagics[0]||null;
 return state;
}
export async function changeTableMagic({member,data,state,database,now=Date.now()}){
 if(state.secretRoom&&state.secretRoom.phase!=='active')throw magicError('이동을 마친 뒤 게임을 시작해 주세요.');
 if(!state.visit||state.visit.away||state.safetyPaused||(state.visit.seconds<=0&&!(state.visit.seat===11&&!state.seatNeutralClock)))throw magicError('바에 입장한 뒤 다시 해주세요.');
 const [own]=await database(`hb_visits?member_id=eq.${member}&select=room_id`);if(!own)throw magicError('바에 입장한 뒤 다시 해주세요.');
 const room=own.room_id;
 for(let attempt=0;attempt<8;attempt++){
  const [row]=await database(`hb_table_magic?room_id=eq.${room}&select=state,revision`);
  const visits=await database(`hb_visits?room_id=eq.${room}&away=eq.false&select=id,member_id,seat,away`),people=peopleFrom(visits);
  const self=people.find(p=>p.id===member);if(!self)throw magicError('바에 입장한 뒤 다시 해주세요.');
  const focuses=await database(`hb_focus?member_id=in.(${people.map(p=>p.id).join(',')})&select=member_id,partner_id`),partners=Object.fromEntries(focuses.map(f=>[f.member_id,f.partner_id]));
  const sessions=Object.fromEntries(Object.entries(structuredClone(magicSessions(row?.state))).filter(([owner,r])=>people.some(p=>p.id===owner&&(!r.round||p.visitId===r.round.visits?.[0]))));
  for(const record of Object.values(sessions))if(magicPublic(record,now)&&!magicContextValid(record.round,people,partners)){record.lastEnd=now;record.round={...record.round,phase:'ended',expiresAt:now};}
  const active=Object.values(sessions).map(r=>magicPublic(r,now)).filter(Boolean);
  if(data.op==='start'){
   const existing=active.find(r=>r.players.includes(member));if(existing)return existing;
   if(!data.personal&&partners[member]&&active.some(r=>r.players.includes(partners[member])))throw magicError('상대의 마술이 끝난 뒤 함께할 수 있어요.');
  }
  const owner=data.op==='start'?member:Object.keys(sessions).find(owner=>sessions[owner].round?.id===data.roundId);
  if(!owner)throw magicError('마술이 끝났어요. 다시 확인해 주세요.');
  const shells=await database(`hb_pair_shell_games?room_id=eq.${room}&expires_at=gt.${encodeURIComponent(new Date(now).toISOString())}&select=pair_key&limit=1`);
  const cards=[0,1,2,3,4,5,6,7];for(let i=7;i>0;i--){const j=randomInt(i+1);[cards[i],cards[j]]=[cards[j],cards[i]];}
  const personal=data.personal===true;
  const next=changeMagic(sessions[owner],member,data,{people,partners,personal,privateRoom:state.secretRoom?.phase==='active',shellBusy:!!shells.length,id:randomUUID(),cards},now);
  sessions[owner]=next;
  const body={room_id:room,state:{sessions},revision:(row?.revision??-1)+1};
  try{
   const saved=row?await database(`hb_table_magic?room_id=eq.${room}&revision=eq.${row.revision}`,{method:'PATCH',headers,body}):await database('hb_table_magic',{method:'POST',headers,body});
   if(saved?.length)return magicPublic(next,now);
  }catch(error){if(error.databaseCode!=='23505')throw error;}
 }
 throw magicError('마술이 바뀌었어요. 한 번 더 눌러 주세요.');
}
