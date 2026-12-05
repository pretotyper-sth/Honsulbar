import {GameConfetti} from './GameConfetti';
import React,{useEffect,useState,useRef} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {magicRows} from './table-magic';
import './table-magic.css';
const suits=['♠','♥','♣','♦'];
function Card({value,back=false}) {
  return <span className={`magic-card${value%2?' is-red':''}${back?' is-back':''}`} aria-label={back?'뒷면':`${value<4?'A':'K'} ${suits[value%4]}`}><b>{back?'✧':value<4?'A':'K'}</b><span>{back?'':suits[value%4]}</span></span>;
}
export function TableMagic({round,me,guests,expanded,onExpand,onAction,onOpen,now,offer,disabled,portalTarget,scene3d,style}) {
  const dock=useRef(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{setError('');},[round?.id,round?.version]);
  const actor=round?.controller===me,participant=round?.players.includes(me);
  const invited=round?.phase==='invited',receiver=round?.receiver===me;
  const together=!!round?.receiver&&round.players.length===2;
  const other=round?.players.find(id=>id!==me);
  const mine=round?.picks?.[me],peer=round?.picks?.[other];
  const agreed=[0,1].includes(mine)&&[0,1].includes(peer);
  const canInput=participant&&(together||actor);
  const awaitingReady=canInput&&round?.phase==='ready';
  const awaitingChoice=canInput&&round?.phase==='choosing';
  const [needsAttention,setNeedsAttention]=useState(false);
  useEffect(()=>{
    setNeedsAttention(false);
    if(!expanded||!(awaitingReady||awaitingChoice||receiver&&round?.phase==='invited'))return;
    const timer=setTimeout(()=>setNeedsAttention(true),5000);return()=>clearTimeout(timer);
  },[round?.id,round?.version,expanded,awaitingReady,awaitingChoice,receiver]);

  const name=id=>guests.find(p=>p.id===id)?.nickname||'손님';
  async function act(data){if(busy)return;setBusy(true);setNeedsAttention(false);setError('');try{await onAction({...data,roundId:round.id,version:round.version,phase:round.phase,step:round.step});}catch(e){setError(e.message);}finally{setBusy(false);}}
  const outcome=together&&typeof round?.verdicts?.[me]==='boolean'?round.verdicts[me]:round?.correct;
  const caption=!round?'':invited?(receiver?'함께 카드 마술을 할까요?':'마술 제안에 답을 기다려요'):round.phase==='revealed'?(round.correct===undefined?(together?'내가 고른 카드가 맞나요?':'고른 카드가 맞나요?'):outcome?'맞혔어요!':'다른 카드였군요.'):together?(round.phase==='ready'?'각자 카드 한 장을 기억해요':agreed?'두 사람의 선택을 모았어요':'각자 카드가 있는 줄을 골라요'):actor?(round.phase==='ready'?'카드 한 장을 기억해 주세요':'카드가 있는 줄을 골라요'):`${name(round.controller)} · 카드 고르는 중`;
  const rows=round?magicRows(round.cards,Math.min(round.step,2)):[];
  const controls=round&&expanded?<div ref={dock} data-round-id={round.id} className={`magic-play${!scene3d?' is-flat':''}${needsAttention?' is-awaiting-action':''}`} role="group" aria-label="테이블 카드 마술" onPointerDown={event=>event.stopPropagation()} onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();onExpand(false);}}}>
    <div className="magic-notice">
      <p role="status">{error||caption}{!error&&round.phase==='choosing'&&<small> · {round.step+1}/3</small>}</p>
      {participant&&(!invited||!receiver)&&<button className="magic-stop" disabled={busy} aria-label={invited?'제안 취소':round.phase==='revealed'?'마술 닫기':'마술 끝내기'} onClick={()=>act({op:'cancel'})}><X size={13}/></button>}
    </div>
    {!invited&&!scene3d&&<div className={`magic-flat-cards phase-${round.phase}`}>
      {round.phase==='revealed'?<div className="magic-result-cards">{(round.answers?round.players:[round.controller]).map(id=><div key={id}><small>{id===me?'나':name(id)}</small><Card value={round.answers?.[id]??round.answer}/></div>)}</div>:round.phase==='choosing'?rows.map((cards,i)=><div key={i} className="magic-row-cards">{cards.map(value=><Card key={value} value={value}/>)}</div>):<div className="magic-ready-cards">{round.cards.map(value=><Card key={value} value={value}/>)}</div>}
    </div>}
    {canInput&&round.phase==='choosing'&&rows.map((_,i)=><button className={`magic-choice${mine===i?' is-mine':''}${peer===i?' is-peer':''}`} data-magic-row={i} key={i} aria-label={`${i+1}번 줄 고르기`} aria-pressed={mine===i} disabled={busy||now-round.changedAt<650} onClick={()=>act({op:'choose',row:i})}>{i+1}{together&&(mine===i||peer===i)&&<small>{[mine===i?'나':null,peer===i?'상대':null].filter(Boolean).join(' · ')}</small>}</button>)}
    {scene3d&&round.answers&&round.players.map((id,i)=><span className="magic-result-label" data-magic-result={i} key={id}>{id===me?'나':name(id)}</span>)}
    {round.phase==='revealed'&&outcome===true&&<GameConfetti key={`${round.id}-success`}/>}
    <div className="magic-action">
      {invited&&receiver?<><button disabled={busy} onClick={()=>act({op:'respond',accept:false})}>괜찮아요</button><button className="magic-next-action" disabled={busy} onClick={()=>act({op:'respond',accept:true})}>함께 해보기</button></>:invited?null:canInput&&round.phase==='ready'?<button className="magic-next-action" disabled={busy} onClick={()=>act({op:'ready'})}>정했어요</button>:canInput&&round.phase==='choosing'?(together&&<button className={agreed?'magic-next-action':''} disabled={busy||!agreed} onClick={()=>act({op:'confirm-row'})}>선택 완료</button>):canInput&&round.phase==='revealed'&&round.correct===undefined?(together&&typeof round.verdicts?.[me]==='boolean'?<span>상대의 답을 기다려요</span>:<><button disabled={busy} onClick={()=>act({op:'confirm',correct:false})}>아니에요</button><button disabled={busy} onClick={()=>act({op:'confirm',correct:true})}>맞았어요</button></>):null}
    </div>
  </div>:null;
  return <><div style={style} data-magic-id={round?.id||'offer'} data-expanded={expanded?'true':'false'} className={`table-magic${!round?' is-idle is-offer':''}${round&&scene3d?' is-world':''}${invited?' is-invited':''}`}>
    <button className="magic-object" aria-label={round?'진행 중인 테이블 마술 보기':'테이블 카드 마술 해보기'} onClick={()=>round?onExpand(true):onOpen()} disabled={!round&&disabled}>
      {!round||invited?<span className="magic-deck"><Card back/><Card back/></span>:!scene3d?<span key={`${round.id}:${round.version}`} className={`magic-mini-cards phase-${round.phase}`}>{round.phase==='revealed'?<Card value={round.answer}/>:rows.flat().map(value=><Card key={value} value={value}/>)}</span>:null}
    </button>
  </div>{portalTarget&&controls?createPortal(controls,portalTarget):null}</>;
}

export function TableGameDialog({kind='magic',offer,onClose,onTry,onWatch,canTry}){
 const cups=kind==='cups',dice=kind==='dice';
 const panel=useRef(null);
 useEffect(()=>{const previous=document.activeElement;panel.current?.querySelector('button')?.focus({preventScroll:true});return()=>{if(previous?.isConnected)previous.focus({preventScroll:true});};},[]);
 return <div className="shell-backdrop" onClick={onClose}><section ref={panel} className="shell-dialog couple-game-picker magic-dialog" role="dialog" aria-modal="true" aria-labelledby="magic-info-title" onClick={e=>e.stopPropagation()} onKeyDown={e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose();}
  if(e.key==='Tab'){const buttons=[...e.currentTarget.querySelectorAll('button:not(:disabled)')],first=buttons[0],last=buttons.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
 }}><button className="shell-close" aria-label={dice?'럭키 주사위 안내 닫기':cups?'야바위 안내 닫기':'카드 마술 안내 닫기'} onClick={onClose}><X size={20}/></button>
 <span className={`couple-game-art is-${dice?'dice':cups?'cups':'magic'}`} aria-hidden="true">{dice?<span className="dice-art"><b/><b/><b/><b/><b/></span>:cups?<><i/><i/><i/><b/></>:<><i>A<span>♠</span></i><i>K<span>♥</span></i></>}</span>
 <h2 id="magic-info-title">{dice?(offer?'럭키 주사위, 해볼까요?':'함께 굴리는 럭키 주사위'):cups?(offer?'야바위, 해볼까요?':'공이 든 컵을 찾는 야바위'):offer?'카드 마술, 해볼까요?':'생각한 카드를 맞히는 마술'}</h2>
 <p className="shell-description">{offer?'시작하면 다른 손님도 구경할 수 있어요.':dice?'홀수·짝수를 고르고 행운의 눈을 확인해요.':cups?'컵을 섞는 동안 공을 따라가 보세요.':'고른 카드가 있는 줄을 알려주면 맞혀요.'}</p>
 {!offer&&<p className="shell-description">나도 해보기를 누르면 내 자리에서 따로 시작해요.</p>}
 <div className="magic-dialog-actions"><button onClick={offer?onClose:onWatch}>{offer?'다음에':'구경하기'}</button><button disabled={!canTry} onClick={onTry}>{offer?'좋아요':'나도 해보기'}</button></div>
 </section></div>;
}
