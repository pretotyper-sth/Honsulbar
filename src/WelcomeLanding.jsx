import React from 'react';
import {Headphones,MessageCircle,HeartHandshake} from 'lucide-react';
import {Button,SheetTitle,Waves} from './ui';
import {BarScene} from './BarScene';
import {Glass} from './Glass';
import {barThemes} from './bar-themes';
import './welcome-landing.css';

// Licensed sample portraits, independent of member data and live room occupancy.
const portraits=[
 new URL('../scripts/sample-portraits/man-one.jpg',import.meta.url).href,
 new URL('../scripts/sample-portraits/woman-one.jpg',import.meta.url).href,
 new URL('../scripts/sample-portraits/woman-two.jpg',import.meta.url).href,
];
const guests=[
 {id:'welcome-a',seat:3,gender:'male',facing:0,drinkId:'beer',seconds:1200,photo:portraits[0]},
 {id:'welcome-b',seat:4,gender:'female',facing:0,drinkId:'wine',seconds:1200,photo:portraits[1]},
 {id:'welcome-c',seat:7,gender:'female',facing:0,drinkId:'cocktail',seconds:1200,photo:portraits[2]},
];
const noop=()=>{};
export function WelcomeLanding({drinks,busy,paused,onEnter}){
 function renderSeat(i){
  const person=guests.find(p=>p.seat===i);
  return <div key={i} className={`seat-wrap welcome-scene-seat ${i===4?'is-speaking':''}`} style={{'--voice':.7}}>{person&&<><span className={`seat occupied welcome-portrait ${person.gender} ${i===4?'speaking':''}`}><img src={person.photo} alt=""/></span><span className="welcome-scene-drink"><Glass id={person.drinkId}/></span>{i===4&&<Waves/>}</>}</div>;
 }
 return <div className="welcome-landing">
  <div className="welcome-intro"><SheetTitle>온라인 혼술바</SheetTitle><p>자리를 골라 앉고, 목소리로 대화해요.</p></div>
  <figure className="welcome-screenshot" aria-label="손님들이 바에 앉아 대화하는 서비스 화면 예시">
   <div className="welcome-scene-heading"><span><i/> 혼술바</span><span>목소리로 대화 중</span></div>
   <div className="welcome-scene"><BarScene view="third" seat={5} memberId="welcome-me" gender="male" facing={0} partners={{}} drinkId="highball" seconds={1200} elapsed={0} guests={guests} renderSeat={renderSeat} renderSeatReaction={()=>null} onFacingChange={noop} onMotionChange={noop} onUnavailable={noop} onOpenSeats={noop} onCue={noop} theme={barThemes.find(theme=>theme.id==='izakaya')} drinks={drinks}/></div>
   <figcaption>서비스 화면 예시 · 프로필은 샘플 이미지예요</figcaption>
  </figure>
  <div className="welcome-features"><p><Headphones size={18}/>가까운 자리의 목소리가 들려요.</p><p><MessageCircle size={18}/>서로 원하면 1:1로 대화해요.</p><p><HeartHandshake size={18}/>둘이 함께 커플 게임을 해요.</p></div>
  <div className="welcome-cta"><p>{paused?'안전 점검 중이에요. 잠시 후 이용해 주세요.':'만 19세 이상 이용할 수 있어요.'}</p><Button size="xlarge" display="block" disabled={busy||paused} onClick={onEnter}>로그인하고 입장하기</Button></div>
 </div>;
}
