import React, {useEffect, useRef, useState} from 'react';
import {ChevronDown, Gamepad2} from 'lucide-react';
import {BarWaitingGame} from './BarWaitingGame';
import {track} from './ubl';

export function LobbyWaitingGame({dismissRef}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  useEffect(() => { track('lobby_game_offer'); }, []);
  useEffect(() => {
    if (!open) return;
    track('lobby_game_open');
    return () => track('lobby_game_close');
  }, [open]);
  useEffect(() => {
    dismissRef.current = open ? close : null;
    return () => { dismissRef.current = null; };
  }, [open, dismissRef]);
  function close() {
    setOpen(false);
    requestAnimationFrame(() => trigger.current?.focus({preventScroll:true}));
  }
  return <section className="lobby-wait-game" aria-label="기다리는 동안 가볍게" onKeyDown={event => {
    if (open && event.key === 'Escape') {event.stopPropagation(); close();}
  }}>
    {!open ? <button ref={trigger} type="button" className="lobby-wait-game-trigger" aria-expanded={false}
      aria-controls="lobby-wait-game-content" onClick={() => setOpen(true)}>
      <Gamepad2 size={18} aria-hidden="true"/><span>기다리는 동안 가볍게</span><small>미니게임</small><ChevronDown size={16} aria-hidden="true"/>
    </button> : <BarWaitingGame inline canPlay onClose={close}/>}
  </section>;
}
