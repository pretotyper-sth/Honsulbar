import {useEffect,useRef,useState} from 'react';
import {shouldOfferMagic,MAGIC_OFFER_MS} from './table-magic';
import {pickTableGameOffer} from './table-games';
import {track} from './ubl';
export function useTableGameOffer({magicEnabled,cupsEnabled,visitId,contextKey,now,solo,hasAvailableGuest,speaking,blocked,force=null}) {
  const state=useRef({}),[offer,setOffer]=useState(null);
  const changed=state.current.visitId!==visitId||state.current.contextKey!==contextKey;
  if(changed)state.current={visitId,contextKey,lastActivity:now,soloSince:solo?now:null,offered:state.current.visitId===visitId&&state.current.offered||false};
  const current=state.current;
  if(speaking||blocked){current.lastActivity=now;current.soloSince=solo?now:null;}
  if(!solo)current.soloSince=null;else if(current.soloSince===null)current.soloSince=now;
  useEffect(()=>{
    const active=()=>{state.current.lastActivity=Date.now();};
    window.addEventListener('pointerdown',active,{passive:true});window.addEventListener('keydown',active);
    return ()=>{window.removeEventListener('pointerdown',active);window.removeEventListener('keydown',active);};
  },[]);
  useEffect(()=>{setOffer(null);},[visitId,contextKey]);
  useEffect(()=>{
    if(!visitId||blocked){setOffer(null);return;}
    if(force&&!current.offered||shouldOfferMagic({soloMs:current.soloSince===null?0:now-current.soloSince,idleMs:now-current.lastActivity,hasAvailableGuest,audibleSpeech:speaking,blocked,offered:current.offered})){
      const kind=force||pickTableGameOffer(magicEnabled,cupsEnabled);if(!kind)return;current.offered=true;setOffer(kind);track(kind==='magic'?'magic_offer':kind==='dice'?'dice_offer':'cups_offer');
    }
  },[visitId,now,blocked,hasAvailableGuest,speaking,force,magicEnabled,cupsEnabled]);
  useEffect(()=>{if(!offer)return;const timer=setTimeout(()=>setOffer(null),MAGIC_OFFER_MS);return()=>clearTimeout(timer);},[offer]);
  return [!changed&&!blocked?offer:null,()=>setOffer(null)];
}
