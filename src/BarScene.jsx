import {SECRET_TRAVEL_MS} from './secret-room-model';
import {positionMagicControls} from './magic-layout';
import {positionShellControls} from './shell-layout';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, MicOff } from 'lucide-react';
import { LAMP_VISIBLE, LAMP_HIDE_MS, lampVisibilityAt, tableLampVisibility, avatarPose, cameraPitch, FIRST_PERSON_PITCH, FIRST_PERSON_WALK_SPEED, firstPersonWalk, paintBar, partnerFacing, seatWalk, secretDeparturePose, secretArrivalPose, swapWalk, walkCue, wrapFacing, shellTrayPosition, magicTrayPosition } from './bar-scene';
import { createBarRenderer } from './bar-renderer';
import './bar-scene.css';
import {SHELL_SHUFFLE_MS,tableGameAnimating} from './shell-game';
import {BAR_VIEWS} from './bar-view';

const MIN_FRAME_MS = 32;
const AMBIENT_FRAME_MS = 160;
const liquidTime = seconds => Math.ceil(Math.max(0,seconds)/5)*5;

export function BarViewOptions({ view, onChange, lockedFirst=false }) {
  return <div className="bar-view-options" role="group" aria-label="시점 선택">
    {BAR_VIEWS.map(([id, name, description]) => (
      <button type="button" key={id} disabled={lockedFirst&&id!=='first'} aria-pressed={view === id} autoFocus={view === id} onClick={() => onChange(id)}>
        <span><strong>{name}</strong><small>{lockedFirst&&id!=='first'?'게임 중에는 1인칭으로 진행해요.':description}</small></span>
        {view === id && <Check size={18} aria-hidden="true"/>}
      </button>
    ))}
  </div>;
}

export function BarScene({ view, seat, memberId, gender, facing, partners, drinkId, seconds, elapsed, seatNeutralClock, guests, renderSeat, renderSeatReaction, onUnavailable, onOpenSeats, onFacingChange, moving, onMotionChange, seatPickerRef, onCue, micOff, theme, drinks, shellGames = [], gameClock, shellLookRequest, renderShellGame, magicRound, magicRounds=[], magicOfferAnchor, magicLookRequest, magicWatching, secretDepartures=[], secretArrivals=[], secretDoor=false, children }) {
  const canvas = useRef(null);
  const depthCanvas = useRef(null);
  const depth = useRef(null);
  const markers = useRef(null);
  const shellMarkers=useRef(null);
  const magicMarkers=useRef(null);
  const ambientEpoch=useRef({theme:theme?.id,at:performance.now()});
  const lampMotion=useRef({from:LAMP_VISIBLE,to:LAMP_VISIBLE,startedAt:0});
  const reactions = useRef(null);
  const previous = useRef(new Map());
  const moves = useRef(new Map());
  const [pitch, setPitch] = useState(FIRST_PERSON_PITCH);
  const drag = useRef(null);
  const lastDraw = useRef(-Infinity);
  const liquidSeconds = liquidTime(seconds);
  const visibleGuests = JSON.stringify(guests.map(({id,seat,gender,facing,drinkId,seconds}) => ({
    id,seat,gender,facing,drinkId,seconds:liquidTime(seat===11&&!seatNeutralClock ? seconds : seconds-elapsed),
  })).sort((a,b)=>a.id.localeCompare(b.id)));
  const visiblePartners = JSON.stringify(Object.entries(partners).sort());
  const visibleShellGames=JSON.stringify(shellGames);
  const visibleMagic=JSON.stringify({selected:magicRound||null,rounds:magicRounds,offer:magicOfferAnchor});
  const visibleSecret=JSON.stringify({departures:secretDepartures,arrivals:secretArrivals});
  const clockOffset=useRef(0);
  const myShell=shellGames.find(game=>game.players.includes(memberId));
  useLayoutEffect(()=>{
    if(view!=='first'||!myShell)return;
    const [x,z]=shellTrayPosition(myShell.seats);
    const pose=avatarPose(seat);
    const target=Math.atan2(x-pose.position[0],z-pose.position[1]);
    onFacingChange(wrapFacing((pose.yaw-target)*180/Math.PI));
    setPitch(-.30);
  },[myShell?.id,shellLookRequest,view,seat]);
  useLayoutEffect(()=>{
    if(view!=='first'||!magicWatching||!magicRound||magicRound.phase==='invited')return;
    const [x,z]=magicTrayPosition(magicRound.seats),pose=avatarPose(seat);
    const target=Math.atan2(x-pose.position[0],z-pose.position[1]);
    onFacingChange(wrapFacing((pose.yaw-target)*180/Math.PI));setPitch(.12);
  },[magicRound?.id,magicLookRequest,magicWatching,view,seat]);
  const magicPitch=useRef(null),shellPitch=useRef(null);
  useLayoutEffect(()=>{
    if(magicWatching){if(magicPitch.current===null)magicPitch.current=pitch;}
    else if(magicPitch.current!==null){setPitch(magicPitch.current);magicPitch.current=null;}
  },[magicWatching]);
  useLayoutEffect(()=>{
    const restore=()=>{if(shellPitch.current!==null){setPitch(shellPitch.current);shellPitch.current=null;}};
    if(myShell?.phase==='playing'){if(shellPitch.current===null)shellPitch.current=pitch;}
    else if(myShell?.phase==='revealed'){const timer=setTimeout(restore,2200);return()=>clearTimeout(timer);}
    else restore();
  },[myShell?.id,myShell?.phase]);
  const previousClock=useRef(null);
  if(gameClock && gameClock!==previousClock.current){clockOffset.current=gameClock-Date.now();previousClock.current=gameClock;}

  function turnBy(degrees) {
    onFacingChange(value => wrapFacing(value + degrees));
  }

  function startLook(event) {
    if (moving || drag.current || event.target.closest('.bar-music')) return;
    if (event.button !== 2 && (event.button !== 0 || event.target.closest('button'))) return;
    event.preventDefault();
    drag.current = {id:event.pointerId, x:event.clientX, y:event.clientY};
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveLook(event) {
    const last = drag.current;
    if (moving || last?.id !== event.pointerId) return;
    const dx = event.clientX - last.x, dy = event.clientY - last.y;
    turnBy(dx * .65);
    setPitch(value => cameraPitch(value - dy * .004));
    last.x = event.clientX;
    last.y = event.clientY;
  }

  function endLook(event) {
    if (drag.current?.id === event.pointerId) drag.current = null;
  }

  function lookKeys(event) {
    if (moving || event.target !== canvas.current) return;
    if (event.key === 'ArrowLeft') turnBy(-15);
    else if (event.key === 'ArrowRight') turnBy(15);
    else if (event.key === 'ArrowUp') setPitch(value => cameraPitch(value + .08));
    else if (event.key === 'ArrowDown') setPitch(value => cameraPitch(value - .08));
    else return;
    event.preventDefault();
  }
  const rotations = useRef(new Map());
  useLayoutEffect(() => {
    const surface = depthCanvas.current;
    const restore = () => { depth.current = createBarRenderer(surface); };
    const hold = event => event.preventDefault();
    restore();
    surface.addEventListener('webglcontextlost', hold);
    surface.addEventListener('webglcontextrestored', restore);
    return () => {
      surface.removeEventListener('webglcontextlost', hold);
      surface.removeEventListener('webglcontextrestored', restore);
      depth.current?.dispose();
      depth.current = null;
    };
  }, []);
  useLayoutEffect(() => () => onMotionChange(false), [onMotionChange]);

  useLayoutEffect(() => {
    const scene = canvas.current;
    const context = scene.getContext('2d');
    if (!context) { onUnavailable(); return; }
    const buttons = [...markers.current.children];
    const liveGames=JSON.parse(visibleShellGames);
    const {selected:liveMagic,rounds:liveMagics,offer:liveOffer}=JSON.parse(visibleMagic);
    const {departures,arrivals}=JSON.parse(visibleSecret);
    const myId = memberId || 'me';
    const scenePartners = Object.fromEntries(JSON.parse(visiblePartners));
    const people = [
      {id:myId, seat, mine:true, gender, facing, drinkId, seconds:liquidSeconds, unlimited:seat===11&&!seatNeutralClock},
      ...JSON.parse(visibleGuests).map(person=>({...person,unlimited:person.seat===11&&!seatNeutralClock})),
    ];
    for (const person of people) person.drinkMinutes = drinks?.find(drink => drink.id === person.drinkId)?.minutes;
    const updated = new Map(people.map(person => [person.id, person.seat]));
    const changedAt = performance.now();
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lampTargets=tableLampVisibility([...liveGames,...liveMagics.filter(r=>!['invited','ended'].includes(r.phase)).map(r=>({seats:r.seats}))]);
    if(JSON.stringify(lampTargets)!==JSON.stringify(lampMotion.current.to)){
      lampMotion.current={from:lampVisibilityAt(lampMotion.current,changedAt),to:lampTargets,startedAt:changedAt-(reduceMotion?LAMP_HIDE_MS:0)};
    }
    for (const id of rotations.current.keys()) if (!updated.has(id)) rotations.current.delete(id);
    for (const person of people) {
      const partner = scenePartners[person.mine ? 'me' : person.id];
      const partnerSeat = updated.get(partner === 'me' ? myId : partner);
      const reported = person.facing || 0;
      let turn = rotations.current.get(person.id);
      if (!turn) {
        const start = partner ? 0 : reported;
        turn = {value:start, from:start, target:start, at:changedAt};
        rotations.current.set(person.id, turn);
      }
      const startedFocus = !!partner && partner !== turn.partner;
      if (partner !== turn.partner) {
        turn.partner = partner;
        turn.reportAtFocus = reported;
        turn.awaitingFocus = startedFocus && !person.mine;
      } else if (turn.awaitingFocus && reported !== turn.reportAtFocus) {
        turn.awaitingFocus = false;
      }
      const target = turn.awaitingFocus ? partnerFacing(person.seat, partnerSeat) : reported;
      if (target !== turn.target) {
        Object.assign(turn, {from:turn.value, target, at:changedAt,
          duration:reduceMotion || (person.mine && view === 'first' && !startedFocus) ? 0 : startedFocus ? 300 : 170});
      }
    }
    for (const id of moves.current.keys()) if (!updated.has(id)) moves.current.delete(id);
    const changing = people.filter(person =>
      previous.current.has(person.id) && previous.current.get(person.id) !== person.seat);
    const staged = new Set();
    let startsAt = Math.max(changedAt, ...[...moves.current.values()].map(move => move.endsAt));
    const cameraWalk = (person, walk) => {
      const turn = rotations.current.get(person.id);
      const startYaw = avatarPose(person.seat, walk, 0, 0, -turn.value * Math.PI / 180).yaw;
      return firstPersonWalk(person.seat, walk, startYaw, -turn.target * Math.PI / 180, FIRST_PERSON_WALK_SPEED);
    };
    const stage = (person, walk, timeline, endsAt) => {
      moves.current.set(person.id, {
        walk, timeline, endsAt, changedAt:startsAt, fromAngle:-rotations.current.get(person.id).value * Math.PI / 180, elapsed:0,
      });
      staged.add(person.id);
      if (person.mine && timeline) onMotionChange(true);
    };
    const sorted = [...changing].sort((a,b) => previous.current.get(a.id) - previous.current.get(b.id));
    if (!reduceMotion) {
      for (const person of sorted) {
        if (staged.has(person.id)) continue;
        const oldSeat = previous.current.get(person.id);
        const other = sorted.find(candidate => candidate.seat === oldSeat && previous.current.get(candidate.id) === person.seat);
        if (other) {
          const [first, second] = swapWalk(oldSeat, person.seat);
          const mine = person.mine ? first : other.mine ? second : null;
          const timeline = view === 'first' && mine ? cameraWalk(person.mine ? person : other, mine) : null;
          const duration = timeline ? timeline.duration + (second.duration - mine.duration) / FIRST_PERSON_WALK_SPEED : second.duration;
          stage(person, first, timeline, startsAt + duration);
          stage(other, second, timeline, startsAt + duration);
          startsAt += duration;
        } else {
          const walk = seatWalk(oldSeat, person.seat);
          const timeline = view === 'first' && person.mine ? cameraWalk(person, walk) : null;
          const duration = timeline?.duration ?? walk.duration;
          stage(person, walk, timeline, startsAt + duration);
          startsAt += duration;
        }
      }
    } else if (changing.some(person => person.mine)) onCue('sit');
    previous.current = updated;

    let frame, ambientTimer;
    if(ambientEpoch.current.theme!==theme?.id)ambientEpoch.current={theme:theme?.id,at:performance.now()};
    const animateDecor = !reduceMotion && ['holiday','greenhouse','aurora','rooftop','tropical','sunset'].includes(theme?.id);
    function draw(now) {
      frame = undefined;
      clearTimeout(ambientTimer);
      if (document.hidden) return;
      if (now-lastDraw.current < MIN_FRAME_MS) { redraw(); return; }
      const {clientWidth:width, clientHeight:height} = scene;
      if (!width || !height) return;
      lastDraw.current = now;
      const scale = Math.min(1.5, window.devicePixelRatio || 1);
      const pixelsWide = Math.round(width * scale);
      const pixelsHigh = Math.round(height * scale);
      if (scene.width !== pixelsWide || scene.height !== pixelsHigh) {
        scene.width = pixelsWide;
        scene.height = pixelsHigh;
      }
      context.setTransform(scale, 0, 0, scale, 0, 0);
      let turning = false;
      const poses = people.map(person => {
        const move = moves.current.get(person.id);
        const time = move ? now - move.changedAt : 0;
        const camera = move?.timeline?.at(time);
        const elapsed = camera?.elapsed ?? time;
        if (move && person.mine) {
          const cue = walkCue(move.walk, move.elapsed, elapsed, move.timeline ? 125 : undefined);
          if (cue) onCue(cue, move.timeline ? FIRST_PERSON_WALK_SPEED : 1);
          move.elapsed = elapsed;
        }
        if (move && elapsed >= move.walk.duration) {
          moves.current.delete(person.id);
          if (person.mine && move.timeline) onMotionChange(false);
        }
        const turn = rotations.current.get(person.id);
        const progress = turn.duration ? Math.min(1,(now-turn.at)/turn.duration) : 1;
        turn.value = turn.from + wrapFacing(turn.target-turn.from) * (1 - (1-progress) ** 2);
        turning ||= progress < 1;
        const chairAngle = -turn.value * Math.PI / 180;
        const pose = avatarPose(person.seat, move?.walk, elapsed, chairAngle, move?.fromAngle);
        if (person.mine && view === 'first' && camera && elapsed < move.walk.duration) {
          pose.yaw = camera.yaw;
          if (camera.position) pose.position = camera.position;
        }
        return { ...person, chairAngle, pose };
      });
      const serverTime=Date.now()+clockOffset.current;
      for(const person of poses){const event=departures.find(event=>event.players.includes(person.id));if(!event)continue;const progress=Math.max(0,Math.min(1,(serverTime-event.startedAt)/SECRET_TRAVEL_MS));person.pose=secretDeparturePose(person.seat,progress,event.players.indexOf(person.id)===0?-1:1);}
      for(const person of poses){const event=arrivals.find(event=>event.players.includes(person.id));if(event){const progress=Math.max(0,Math.min(1,(serverTime-event.startedAt)/SECRET_TRAVEL_MS));person.pose=secretArrivalPose(person.seat,progress,event.players.indexOf(person.id)===0?-1:1);}}
      const points = paintBar(context, width, height, view, poses, poses[0].pose, pitch, depth.current, theme, animateDecor ? Math.max(0,now-ambientEpoch.current.at) : 0, {games:liveGames,secretDoor,departures,arrivals,magic:liveMagic,magics:liveMagics,magicOffer:liveOffer,magicViewing:magicWatching,reducedMotion:reduceMotion,now:Date.now()+clockOffset.current,lampVisibility:lampVisibilityAt(lampMotion.current,now)});
      scene.closest('.bar-stage')?.querySelectorAll('.table-magic.is-world,.table-magic.is-offer').forEach(hit=>{
        const marker=points.magics?.[hit.dataset.magicId],point=hit.dataset.magicId==='offer'?points.magicOffer:marker?.point;
        hit.hidden=!point||hit.dataset.expanded==='true'&&!hit.classList.contains('is-invited');
        if(point){const bounds=marker?.bounds;hit.style.left=`${bounds?(bounds.left+bounds.right)/2:point.left}px`;hit.style.top=`${bounds?(bounds.top+bounds.bottom)/2:point.top}px`;if(bounds){hit.style.width=`${Math.max(64,bounds.right-bounds.left+16)}px`;hit.style.height=`${Math.max(48,bounds.bottom-bounds.top+16)}px`;}}
      });
      positionMagicControls(scene.parentElement,points.magics);
      [...(magicMarkers.current?.children||[])].forEach((label,i)=>{const point=points.magicRows?.[i];label.hidden=magicWatching||!point;if(point){label.style.left=`${point.left}px`;label.style.top=`${point.top}px`;}});
      (points.shells||[]).forEach((point,i)=>{const wrap=shellMarkers.current.children[i];if(!wrap)return;wrap.hidden=!point;if(point){wrap.style.setProperty('--table-hit-width',`${Math.max(120,Math.max(...point.cups.map(c=>c.left))-Math.min(...point.cups.map(c=>c.left))+50)}px`);wrap.style.setProperty('--table-hit-height',`${Math.max(80,Math.max(...point.cups.map(c=>c.top))-Math.min(...point.cups.map(c=>c.top))+80)}px`);positionShellControls(wrap,point,width,height);}});
      const visiblePoints = view !== 'first' ? points : points.map(point =>
        point && !points.some(other => other && other.depth < point.depth
          && Math.hypot(point.left - other.left, point.top - other.top) < 24) ? point : null
      );
      visiblePoints.forEach((point, i) => {
        const marker = buttons[i];
        const obscuresGame=view==='first' && !guests.some(g=>g.seat===i) && i!==seat && (points.shells||[]).some(game=>game && Math.abs(point?.left-game.left)<100 && Math.abs(point?.top-game.top)<42);
        const obscuresMagic=view==='first'&&point&&Object.values(points.magics||{}).some(({bounds})=>bounds&&point.left>bounds.left-25&&point.left<bounds.right+25&&point.top>bounds.top-25&&point.top<bounds.bottom+25);
        if(obscuresGame||obscuresMagic)point=null;
        marker.dataset.secretWalking=String(!!point?.secretWalking);
        const reaction = reactions.current.children[i];
        const retainFocus = marker.contains(document.activeElement);
        marker.hidden = !point && !retainFocus;
        reaction.hidden = !point;
        if (!point) {
          if (retainFocus) marker.style.setProperty('--spot-x', '-100px');
          return;
        }
        const spacing = Math.min(41, ...visiblePoints.map((other,j) => (
          other && i !== j ? Math.hypot(other.left - point.left, other.top - point.top) : Infinity
        )));
        const depthSize = Math.max(26, Math.min(37, 450 / point.depth));
        const diameter = point.portraitSize ?? Math.max(24, Math.min(depthSize, spacing - 2));
        marker.style.setProperty('--portrait-size', `${diameter}px`);
        marker.style.setProperty('--spot-x', `${point.left}px`);
        marker.style.setProperty('--spot-y', `${point.top}px`);
        if (point.facingAngle !== undefined) marker.style.setProperty('--projected-facing', `${point.facingAngle}deg`);
        reaction.style.setProperty('--portrait-size', `${diameter}px`);
        reaction.style.setProperty('--spot-x', `${point.left}px`);
        reaction.style.setProperty('--spot-y', `${point.top}px`);
        // Keep profile badges above empty-seat controls, including while seats move.
        marker.style.zIndex = (i === seat ? 2000 : guests.some(guest => guest.seat === i) ? 1000 : 0)
          + Math.max(1, Math.floor(1000 - point.depth * 35));
      });
      if ((!reduceMotion&&[...departures,...arrivals].some(event=>Date.now()+clockOffset.current<event.startedAt+SECRET_TRAVEL_MS+200)) || (!reduceMotion&&liveMagics.some(r=>!['invited','ended'].includes(r.phase)&&Date.now()+clockOffset.current<r.changedAt+750)) || moves.current.size || turning || now-lampMotion.current.startedAt<LAMP_HIDE_MS || (!reduceMotion && liveGames.some(game=>tableGameAnimating(game,Date.now()+clockOffset.current)))) redraw();
      else if (animateDecor) ambientTimer = window.setTimeout(redraw, AMBIENT_FRAME_MS);
    }
    function redraw() {
      if (frame === undefined && !document.hidden) frame = requestAnimationFrame(draw);
    }
    const observer = new ResizeObserver(redraw);
    observer.observe(scene);
    redraw();
    document.addEventListener('visibilitychange', redraw);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); clearTimeout(ambientTimer); document.removeEventListener('visibilitychange', redraw); };
  }, [view, seat, memberId, gender, facing, visiblePartners, drinkId, liquidSeconds, seatNeutralClock, visibleGuests, visibleShellGames, visibleMagic, visibleSecret, secretDoor, magicWatching, pitch, theme, drinks, onUnavailable, onMotionChange, onCue]);

  const first = view === 'first';
  return <>
    <div className={`bar-space bar-scene bar-scene-${view}${moving ? ' is-moving' : ''}`}
      onPointerDown={first ? startLook : undefined} onPointerMove={first ? moveLook : undefined}
      onPointerUp={first ? endLook : undefined} onPointerCancel={first ? endLook : undefined}
      onLostPointerCapture={first ? endLook : undefined}
      onContextMenu={first ? event => event.preventDefault() : undefined}>
      <canvas ref={depthCanvas} className="bar-scene-depth" aria-hidden="true"/>
      <canvas ref={canvas} className="bar-scene-canvas" aria-hidden={first ? undefined : true}
        role={first ? 'img' : undefined} aria-label={first ? '혼술바 1인칭 시점. 드래그하거나 방향키로 둘러보기' : undefined}
        tabIndex={first ? 0 : undefined} onKeyDown={first ? lookKeys : undefined}/>
      <div className="bar-scene-markers" ref={markers}>
        {Array.from({length:12}, (_, i) => renderSeat(i, false, moving))}
      </div>
      <div className="bar-scene-reactions" ref={reactions} aria-hidden="true">
        {Array.from({length:12}, (_, i) => <div key={i} className="bar-scene-reaction-anchor">{renderSeatReaction(i)}</div>)}
      </div>
      <div className="bar-shell-tables" ref={shellMarkers}>{shellGames.map(game=><div className="bar-shell-game-wrap" key={game.id}>{renderShellGame(game)}</div>)}</div>
      <div ref={magicMarkers} className="magic-world-labels" aria-hidden="true"><span hidden>1</span><span hidden>2</span></div>
      {children}
      {first && micOff && <span className="bar-first-mic-off">
        <MicOff size={14} aria-hidden="true"/> 내 마이크 꺼짐
      </span>}
    </div>
    {first && <div className="bar-first-controls">
      <button type="button" aria-label="왼쪽 보기" disabled={moving} onClick={() => turnBy(-45)}><ArrowLeft size={17}/></button>
      <button ref={seatPickerRef} type="button" className="bar-seat-picker" aria-haspopup="dialog" onClick={onOpenSeats}>
        자리 선택 <ChevronDown size={15} aria-hidden="true"/>
      </button>
      <button type="button" aria-label="오른쪽 보기" disabled={moving} onClick={() => turnBy(45)}><ArrowRight size={17}/></button>
    </div>}
  </>;
}
