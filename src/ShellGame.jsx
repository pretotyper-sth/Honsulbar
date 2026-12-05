import {GameConfetti} from './GameConfetti';
import React,{useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {X,HeartHandshake} from 'lucide-react';
import {SHELL_SHUFFLE_MS,shellPositions,diceHit} from './shell-game';
import './shell-game.css';

export function ShellCups({small=false}) {
  return <HeartHandshake size={small?18:28} strokeWidth={1.8} aria-hidden="true"/>;
}
export function ShellOffer({onOpen,kind='cups'}){
 return <div className="table-magic is-idle is-offer shell-offer" data-magic-id="offer"><button type="button" className="magic-object" aria-label={kind==='dice'?'테이블 럭키 주사위 해보기':'테이블 야바위 해보기'} onClick={onOpen}><span className={kind==='dice'?'dice-art':'shell-offer-art'} aria-hidden="true">{kind==='dice'?<><b/><b/><b/><b/><b/></>:<><i/><i/><i/></>}</span></button></div>;
}
export function ShellTablePlay({game,me,serverNow,onAction,onInspect,canPlay=true,messageTarget}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const dice=game.kind==='dice',rolling=game.phase==='rolling';
  const playing=game.players.includes(me)&&canPlay,revealed=game.phase==='revealed';
  const shuffling=rolling||!dice&&(serverNow||Date.now())-game.startedAt<SHELL_SHUFFLE_MS;
  const [a,b]=game.players,mine=game.picks[me],other=game.players.find(id=>id!==me);
  const same=game.picks[a]!==undefined&&game.players.every(id=>game.picks[id]===game.picks[a]);
  const canConfirm=dice?game.players.every(id=>game.picks[id]!==undefined):same;
  const myHit=diceHit(game,me),peerHit=diceHit(game,other);
  const [needsAttention,setNeedsAttention]=useState(false);
  const nextAction=canConfirm?'confirm':mine===undefined||!dice&&game.picks[other]!==undefined&&mine!==game.picks[other]?'pick':null;
  useEffect(()=>{
    setNeedsAttention(false);
    if(!playing||shuffling||revealed||busy||!nextAction)return;
    const timer=setTimeout(()=>setNeedsAttention(true),5000);
    return()=>clearTimeout(timer);
  },[game.id,game.phase,playing,shuffling,revealed,busy,mine,game.picks[other],nextAction]);
  async function act(data){if(busy)return;setBusy(true);setError('');try{await onAction({...data,personal:!!game.personal,kind:game.kind||'cups',roundId:game.id});}catch(e){setError(e.message);}finally{setBusy(false);}}
  if(!playing)return <div className="shell-live shell-spectator">
    <button type="button" className="shell-inspect-hit" aria-label={dice?'테이블 럭키 주사위 보기':'테이블 야바위 보기'} onClick={()=>onInspect(game.id)}/>
  </div>;
  const message=dice?(revealed?`${game.answer} · ${game.answer%2?'홀수':'짝수'}${game.personal?` · ${myHit?'맞혔어요!':'아쉬워요!'}`:''}`:rolling?'행운의 눈이 나오는 중이에요.':canConfirm?(game.personal?'이제 굴려볼까요?':'둘 다 골랐어요.'):game.personal?'홀수 또는 짝수를 골라요.':mine!==undefined?'상대가 고르고 있어요.':'각자 홀수·짝수를 골라요.'):revealed?(game.correct?'정답이에요!':'아쉬워요! 공은 여기 있었어요.'):shuffling?'공을 보고 따라가세요.':game.personal?'공이 든 컵을 골라요.':same?'같은 컵을 골랐어요.':'이야기하며 같은 컵을 골라요.';
  const caption=<p className="shell-live-message" role="status">{error||message}{dice&&revealed&&!game.personal&&!error&&<span className="dice-result-picks"><span data-dice-result="mine" className={myHit?'is-hit':'is-miss'}>나 {mine===0?'홀':'짝'} · {myHit?'적중':'빗나감'}</span><span data-dice-result="peer" className={peerHit?'is-hit':'is-miss'}>상대 {game.picks[other]===0?'홀':'짝'} · {peerHit?'적중':'빗나감'}</span></span>}</p>;
  return <div className={`shell-live${revealed?' is-revealed':''}${needsAttention?' is-awaiting-action':''}`} data-next-action={nextAction} role="group" aria-label={dice?'럭키 주사위':'테이블 위 커플 게임'} data-my-result={myHit===undefined?undefined:myHit?'hit':'miss'} data-peer-result={peerHit===undefined?undefined:peerHit?'hit':'miss'}>
    {messageTarget?createPortal(caption,messageTarget):caption}
    {dice&&revealed&&myHit===true&&<GameConfetti className="dice-confetti" key={game.id}/>}
    {(dice?[0,1]:[0,1,2]).map(cup=>{
      const chosen=game.players.filter(id=>game.picks[id]===cup);
      return <button type="button" key={cup} data-shell-cup={cup} style={{'--slot':cup}} className={`shell-live-cup${mine===cup?' is-mine':''}${game.picks[other]===cup?' is-peer':''}`} aria-label={dice?`${cup===0?'홀수':'짝수'} 고르기`:`${cup+1}번 컵 고르기`} aria-pressed={mine===cup}
        disabled={busy||shuffling||revealed} hidden={shuffling||revealed} onClick={()=>act({op:'pick',cup})}>{dice?(cup===0?'홀':'짝'):cup+1}
        {chosen.length>0&&<small>{chosen.length===2?'나 · 상대':chosen[0]===me?'나':'상대'}</small>}
      </button>;
    })}
    <div className="shell-live-action">{revealed?<button type="button" disabled={busy} onClick={()=>act({op:'start'})}>한 판 더</button>:!shuffling&&<button type="button" disabled={!canConfirm||busy} onClick={()=>act({op:'confirm',cup:mine})}>{dice?'주사위 굴리기':'이 컵으로 확정'}</button>}{(game.personal||dice&&revealed)&&<button type="button" className="shell-end" disabled={busy} onClick={()=>act({op:'cancel'})} aria-label={dice?'럭키 주사위 끝내기':'야바위 끝내기'}><X size={12}/></button>}</div>
  </div>;
}

export function ShellFlatTable({game,serverNow,children}) {
  const [clock,setClock]=useState(Date.now());
  const offset=useRef(0),last=useRef(null);
  if(serverNow!==last.current){offset.current=(serverNow||Date.now())-Date.now();last.current=serverNow;}
  const elapsed=clock+offset.current-game.startedAt;
  const shuffling=game.phase!=='revealed'&&elapsed<SHELL_SHUFFLE_MS;
  useEffect(()=>{setClock(Date.now());},[serverNow,game.id]);
  useEffect(()=>{if(!shuffling)return;const tick=()=>{if(!document.hidden)setClock(Date.now());};const timer=setInterval(tick,50);return ()=>clearInterval(timer);},[shuffling,game.id]);
  return <div className="shell-flat-table"><div className="shell-flat-cups" aria-hidden="true">{shellPositions(game.seed,game.phase==='revealed'?SHELL_SHUFFLE_MS:elapsed).map(({cup,x,y})=>{
    const lifted=(elapsed<900&&game.previewCup===cup)||(game.phase==='revealed'&&game.answer===Math.round(x));
    return <span key={cup} className={lifted?'is-lifted':''} style={{left:22+x*42,top:y*35}}>{lifted&&<b/>}<i/></span>;
  })}</div>{children}</div>;
}

export function CoupleGamePicker({games,onChoose,onClose}) {
  const panel=useRef(null),lock=useRef(false),[busy,setBusy]=useState(false);
  useEffect(()=>{
    const previous=document.activeElement;
    panel.current?.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
    return()=>{if(previous?.isConnected)previous.focus({preventScroll:true});};
  },[]);
  async function choose(id){if(lock.current)return;lock.current=true;setBusy(true);try{await onChoose(id);}finally{lock.current=false;setBusy(false);}}
  return <div className="shell-backdrop" onClick={onClose}><section ref={panel} className="shell-dialog couple-game-picker" role="dialog" aria-modal="true" aria-labelledby="couple-game-title" onClick={e=>e.stopPropagation()} onKeyDown={e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose();}
    if(e.key==='Tab'){const buttons=[...e.currentTarget.querySelectorAll('button:not(:disabled)')],first=buttons[0],last=buttons.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}
  }}>
    <button className="shell-close" aria-label="커플 게임 선택 닫기" onClick={onClose}><X size={20}/></button>
    <h2 id="couple-game-title">함께할 미니게임</h2>
    <p className="shell-description">둘이 함께 즐길 게임을 골라보세요.</p>
    <div className="couple-game-options">{games.map(game=><button key={game.id} className="couple-game-option" disabled={busy||game.disabled} onClick={()=>choose(game.id)}>
      <span className={`couple-game-art is-${game.id}`} aria-hidden="true">{game.id==='cups'?<><i/><i/><i/><b/></>:game.id==='dice'?<span className="dice-art"><b/><b/><b/><b/><b/></span>:<><i>A<span>♠</span></i><i>K<span>♥</span></i></>}</span>
      <span><strong>{game.title}</strong><small>{game.description}</small></span>
    </button>)}</div>
  </section></div>;
}
