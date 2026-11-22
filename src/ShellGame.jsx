import React,{useEffect,useRef,useState} from 'react';
import {X} from 'lucide-react';
import {SHELL_SHUFFLE_MS,shellPositions} from './shell-game';
import './shell-game.css';

export function ShellCups({small=false}) {
  return <svg width={small?15:28} height={small?15:28} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7h3l1 10H2L3 7Zm7.5 0h3l1 10h-5l1-10ZM18 7h3l1 10h-5l1-10Z"/></svg>;
}
export function ShellTablePlay({game,me,serverNow,onAction,onInspect,canPlay=true}) {
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const playing=game.players.includes(me)&&canPlay,revealed=game.phase==='revealed';
  const shuffling=(serverNow||Date.now())-game.startedAt<SHELL_SHUFFLE_MS;
  const [a,b]=game.players,mine=game.picks[me],other=game.players.find(id=>id!==me);
  const same=game.picks[a]!==undefined&&game.picks[a]===game.picks[b];
  async function act(data){if(busy)return;setBusy(true);setError('');try{await onAction({...data,roundId:game.id});}catch(e){setError(e.message);}finally{setBusy(false);}}
  if(!playing)return <div className="shell-live shell-spectator">
    <button type="button" className="shell-inspect-hit" aria-label="테이블 야바위 보기" onClick={()=>onInspect(game.id)}/>
  </div>;
  const message=revealed?(game.correct?'정답이에요!':'아쉬워요! 공은 여기 있었어요.'):shuffling?'공을 보고 따라가세요.':same?'같은 컵을 골랐어요.':'이야기하며 같은 컵을 골라요.';
  return <div className={`shell-live${revealed?' is-revealed':''}`} role="group" aria-label="테이블 위 야바위">
    <p className="shell-live-message" role="status">{error||message}</p>
    {[0,1,2].map(cup=>{
      const chosen=game.players.filter(id=>game.picks[id]===cup);
      return <button type="button" key={cup} data-shell-cup={cup} style={{'--slot':cup}} className={`shell-live-cup${mine===cup?' is-mine':''}${game.picks[other]===cup?' is-peer':''}`} aria-label={`${cup+1}번 컵 고르기`} aria-pressed={mine===cup}
        disabled={busy||shuffling||revealed} hidden={shuffling||revealed} onClick={()=>act({op:'pick',cup})}>{cup+1}
        {chosen.length>0&&<small>{chosen.length===2?'나 · 상대':chosen[0]===me?'나':'상대'}</small>}
      </button>;
    })}
    <div className="shell-live-action">{revealed?<button type="button" disabled={busy} onClick={()=>act({op:'start'})}>한 판 더</button>:!shuffling&&<button type="button" disabled={!same||busy} onClick={()=>act({op:'confirm',cup:mine})}>이 컵으로 확정</button>}</div>
  </div>;
}

export function ShellGameInfo({onClose}) {
  const dialog=useRef(null);
  useEffect(()=>{const previous=document.activeElement;dialog.current?.querySelector('[data-shell-info-confirm]')?.focus({preventScroll:true});return ()=>{if(previous?.isConnected)previous.focus({preventScroll:true});};},[]);
  function keys(e){
    if(e.key==='Escape'){e.preventDefault();onClose();}
    if(e.key==='Tab'){
      const buttons=[...dialog.current.querySelectorAll('button')],first=buttons[0],last=buttons.at(-1);
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    }
  }
  return <div className="shell-backdrop" onClick={onClose}><section className="shell-dialog shell-info" role="dialog" aria-modal="true" aria-labelledby="shell-info-title" ref={dialog} onClick={e=>e.stopPropagation()} onKeyDown={keys}>
    <button type="button" className="shell-close" aria-label="야바위 안내 닫기" onClick={onClose}><X size={21}/></button>
    <span className="shell-info-icon"><ShellCups/></span><h2 id="shell-info-title">야바위 게임</h2>
    <p className="shell-description">공이 든 컵을 함께 찾아요.</p>
    <div className="shell-condition"><strong>참여 조건</strong><p>1:1 대화 중에만 할 수 있어요.</p></div>
    <button type="button" className="shell-info-confirm" data-shell-info-confirm onClick={onClose}>확인</button>
  </section></div>;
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
