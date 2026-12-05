import React from 'react';
import './table-magic.css';

export function GameConfetti({className=''}){
 return <span className={`magic-confetti${className?' '+className:''}`} aria-hidden="true">{Array.from({length:12},(_,i)=><i key={i} style={{left:`${50+Math.cos(i*Math.PI/6)*45}%`,top:`${50+Math.sin(i*Math.PI/6)*45}%`,'--dx':`${Math.cos(i*Math.PI/6)*25}px`,'--dy':`${Math.sin(i*Math.PI/6)*19+12}px`,'--spin':`${i*49}deg`,'--delay':`${i%4*90}ms`}}/>)}</span>;
}
