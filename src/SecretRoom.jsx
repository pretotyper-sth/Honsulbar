import {SECRET_TRAVEL_MS} from './secret-room-model';
import {positionMagicControls} from './magic-layout';
import {positionShellControls} from './shell-layout';
import {tableGameAnimating} from './shell-game';
import React,{useEffect,useRef,useState} from 'react';
import {X,DoorOpen,Clock3,LockKeyhole} from 'lucide-react';
import {SheetTitle} from './ui';
import {createBarRenderer} from './bar-renderer';
import {paintSecretRoom} from './bar-scene';
import './secret-room.css';
export function SecretRoom({secret,me,profile,guests,seconds,shellGames,magicRound,magicRounds=[],magicWatching,renderShellGame,onGuest,children}){
 const canvas=useRef(null),depthCanvas=useRef(null),surface=useRef(null),shells=useRef(null),portraits=useRef(null),magicLabels=useRef(null);
 const renderer=useRef(null),drag=useRef(null);
 const [captionTarget,setCaptionTarget]=useState(null);
 const [look,setLook]=useState({yaw:0,pitch:0});
 const previousLook=useRef(null);
 useEffect(()=>{if(magicWatching){previousLook.current=look;setLook({yaw:0,pitch:0});}else if(previousLook.current){setLook(previousLook.current);previousLook.current=null;}},[magicWatching]);
 useEffect(()=>{renderer.current=createBarRenderer(depthCanvas.current);return()=>renderer.current?.dispose?.();},[]);
 useEffect(()=>{
  const draw=()=>{
   const node=canvas.current,ctx=node.getContext('2d'),width=node.clientWidth,height=node.clientHeight;if(!ctx||!width||!height)return;
   const ratio=Math.min(1.5,devicePixelRatio||1);node.width=width*ratio;node.height=height*ratio;ctx.setTransform(ratio,0,0,ratio,0,0);
   const people=[{...profile,id:me},...guests].sort((a,b)=>Number(b.id===secret.sender)-Number(a.id===secret.sender)).slice(0,2);
   const points=paintSecretRoom(ctx,width,height,people,renderer.current,{games:shellGames,magic:magicRound,magics:magicRounds,magicViewing:magicWatching,seat:secret.sender===me?0:1,yaw:Math.PI+look.yaw,pitch:-.43+look.pitch,now:Date.now()});
   surface.current.closest('.bar-stage')?.querySelectorAll('.table-magic.is-world').forEach(hit=>{const marker=points.magics[hit.dataset.magicId],point=marker?.point;hit.hidden=!point||hit.dataset.expanded==='true'&&!hit.classList.contains('is-invited');if(point){const bounds=marker.bounds;hit.style.left=`${bounds?(bounds.left+bounds.right)/2:point.left}px`;hit.style.top=`${bounds?(bounds.top+bounds.bottom)/2:point.top}px`;if(bounds){hit.style.width=`${Math.max(64,bounds.right-bounds.left+16)}px`;hit.style.height=`${Math.max(48,bounds.bottom-bounds.top+16)}px`;}}});
   positionMagicControls(surface.current,points.magics);
   [...magicLabels.current.children].forEach((label,i)=>{const point=points.magicRows[i];label.hidden=magicWatching||!point;if(point){label.style.left=`${point.left}px`;label.style.top=`${point.top}px`;}});
   [...portraits.current.children].forEach((element,i)=>{const point=points.people[i];element.hidden=!point;if(point){element.style.left=`${point.left}px`;element.style.top=`${point.top}px`;}});
   [...shells.current.children].forEach((wrap,i)=>positionShellControls(wrap,points.shells[i],width,height,{captionTarget,safeTop:48}));
  };
  draw();const observer=new ResizeObserver(draw);observer.observe(surface.current);
  const moving=(shellGames||[]).some(g=>tableGameAnimating(g,Date.now()))||magicRounds.some(r=>Date.now()<r.changedAt+750);
  let timer;if(moving)timer=setInterval(draw,33);
  return()=>{observer.disconnect();clearInterval(timer);};
 },[me,profile.photo,guests,shellGames,magicRound,magicRounds,magicWatching,seconds,look,secret.sender,captionTarget]);
 return <div className="secret-scene" ref={surface}>
  <canvas ref={depthCanvas} className="secret-depth" aria-hidden="true"/><canvas ref={canvas} className="secret-canvas" aria-label="둘만의 시크릿 룸. 드래그해 둘러보기" onPointerDown={e=>{drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{const last=drag.current;if(last?.id!==e.pointerId)return;const dx=e.clientX-last.x,dy=e.clientY-last.y;setLook(v=>({yaw:v.yaw-dx*.006,pitch:Math.max(-.35,Math.min(.5,v.pitch-dy*.004))}));last.x=e.clientX;last.y=e.clientY;}} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}/>
  <div ref={portraits} className="secret-portraits">{[{...profile,id:me},...guests].sort((a,b)=>Number(b.id===secret.sender)-Number(a.id===secret.sender)).slice(0,2).map(p=><button key={p.id} type="button" className="secret-portrait" aria-label={p.id===me?'내 자리':`${p.nickname} 프로필`} disabled={p.id===me} onClick={()=>onGuest(p)}>{p.photo?<img src={p.photo} alt={p.nickname||'손님'}/>:<span/>}</button>)}</div>
  <div className="bar-shell-tables" ref={shells}>{shellGames.map(game=><div className="bar-shell-game-wrap" key={game.id}>{renderShellGame(game,captionTarget)}</div>)}</div>
  <div ref={magicLabels} className="magic-world-labels" aria-hidden="true"><span hidden>1</span><span hidden>2</span></div>
  <div className="secret-shell-caption" ref={setCaptionTarget}/>
  <span className="secret-room-sign"><LockKeyhole size={12}/> SECRET ROOM</span>{children}
 </div>;
}
export function SecretStatus({secret,me,now,onAction,openSheet}){
 if(!secret)return null;
 const mine=secret.sender===me,other=mine?secret.receiverName:secret.senderName;
 const left=Math.min(secret.phase==='greeting'?10:30,Math.max(0,Math.ceil((Date.parse(secret.deadline)-now)/1000)));
 if(secret.phase==='invited')return <div className="secret-status"><LockKeyhole size={16}/><span>{mine?'시크릿 룸 초대를 보냈어요':`${other}의 시크릿 룸 초대가 왔어요`}</span><button onClick={()=>mine?onAction({op:'cancel',id:secret.id}):openSheet('secret-receive')}>{mine?'취소':'확인'}</button></div>;
 if(secret.phase==='greeting')return <div className="secret-greeting"><span>이동 전, 옆자리 분께 인사해 주세요</span><small>{left}초</small><button onClick={()=>onAction({op:'cancel',id:secret.id})}>취소</button></div>;
 if(secret.phase==='departing')return null;
 return null;
}
export function SecretInviteFields({receiving=false,secret,target,balance,onSend,onAccept,onDecline,busy}){
 const [permanent,setPermanent]=useState(false);
 if(receiving)return <><p className="eyebrow">시크릿 룸 초대</p><SheetTitle>둘만의 공간으로 갈까요?</SheetTitle><p className="sheet-description"><strong>{secret.senderName}</strong>에게서 초대가 왔어요.<br/>수락하면 10초 뒤 함께 이동해요.</p>
 <div className="swap-reward secret-invitation-card"><LockKeyhole size={26}/><strong>둘이 함께 20분</strong><span>이용료는 초대한 손님이 부담해요</span></div>
 <p className="secret-receive-note">돌아올 때는 빈자리에 앉아요. 만석이면 로비에서 기다려요.</p>
 <label className="secret-decline-choice"><input type="checkbox" checked={permanent} onChange={e=>setPermanent(e.target.checked)}/>이 손님의 초대 계속 받지 않기</label>
 <div className="actions"><button className="ui-button ui-button-large ui-button-dark ui-button-weak" disabled={busy} onClick={()=>onDecline(permanent)}>거절하기</button><button className="ui-button ui-button-large" disabled={busy} onClick={onAccept}>함께 가기</button></div><p className="secret-receive-footnote">거절하면 20분간 이 손님의 초대를 받지 않아요.</p></>;
 return <><p className="eyebrow">{target?.nickname||'손님'}에게 초대</p><SheetTitle>원하는 손님과{' '}<span className="secret-title-phrase">둘만의 공간으로</span></SheetTitle><p className="secret-price"><span>두 사람이 함께 20분간 이용해요</span><strong>3,000P</strong></p>
 <ul className="secret-conditions">
  <li>연결 후 결제, 이동 전 취소는 전액 반환</li>
  <li>수락 10초 뒤 시크릿 룸으로 이동</li>
  <li>빈자리로 복귀, 만석이면 로비 대기</li>
  <li>직접 종료 시 남은 시간 환급 불가</li>
  <li>구독·쿠폰 혜택 제외</li>
 </ul>
 <div className="secret-sheet-actions"><button disabled={busy||balance<3000} onClick={onSend}>{balance<3000?'3,000P가 필요해요':'3,000P로 초대'}</button></div></>;
}

export function SecretTravelFade({deadline,now}){
 const age=useRef(Math.max(0,now-(Date.parse(deadline)-SECRET_TRAVEL_MS))).current;
 return <div className="secret-space-fade" style={{animationDelay:`-${age/1000}s`}} aria-hidden="true"/>;
}
export function SecretFlatDoor({event,now}){
 const age=useRef(Math.max(0,event?now-event.startedAt:0)).current;
 return <div style={{'--door-delay':`-${age/1000}s`}} className={`secret-flat-door${event?' is-open':''}`} aria-hidden="true"><i/><i/></div>;
}
