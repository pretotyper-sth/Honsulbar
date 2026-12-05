export const MAGIC_DEAL_MS=650;
export const MAGIC_REVEAL_MS=700;
export function magicOverlayLayout(marker,width,height,{noticeHeight=30,safeTop=48}={}){
 if(!marker?.point||!marker.bounds)return null;
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v)),{point}=marker,raw=marker.cardBounds||marker.bounds,bounds={...raw,top:raw.top-(marker.results?.length?22:0)};
 if(point.left<0||point.left>width||point.top<48||point.top>height-64)return null;
 const above=bounds.top-noticeHeight-12;
 const below=bounds.bottom+12;
 let notice=above>=safeTop?above:below+noticeHeight+44<=height-64?below:null;
 let action=notice===below?below+noticeHeight+8:below;
 if(action+32>height-64){action=bounds.top-44>=safeTop?bounds.top-44:null;notice=action!==null&&action-noticeHeight-8>=safeTop?action-noticeHeight-8:null;}
 return {x:clamp(point.left,116,width-116),notice,action,rows:(marker.rows||[]).map(p=>p&&p.top>=64&&p.top<=height-64?{x:clamp(p.left-12,64,width-30),y:p.top}:null)};
}
export function positionMagicControls(surface,markers){
 surface.querySelectorAll('.magic-play').forEach(control=>{
  const notice=control.querySelector('.magic-notice');
  const layout=magicOverlayLayout(markers?.[control.dataset.roundId],surface.clientWidth,surface.clientHeight,{noticeHeight:notice?.offsetHeight||30,safeTop:surface.classList.contains('secret-scene')?48:12});
  control.hidden=!layout;if(!layout)return;
  control.style.setProperty('--magic-x',`${layout.x}px`);
  const cards=markers?.[control.dataset.roundId]?.cardBounds;
  if(cards){control.style.setProperty('--magic-card-x',`${(cards.left+cards.right)/2}px`);control.style.setProperty('--magic-card-y',`${(cards.top+cards.bottom)/2}px`);control.style.setProperty('--magic-card-width',`${cards.right-cards.left}px`);control.style.setProperty('--magic-card-height',`${cards.bottom-cards.top}px`);}
  if(notice)notice.hidden=layout.notice===null;
  if(layout.notice!==null)control.style.setProperty('--magic-notice-y',`${layout.notice}px`);
  const action=control.querySelector('.magic-action');if(action)action.hidden=layout.action===null;
  if(layout.action!==null)control.style.setProperty('--magic-action-y',`${layout.action}px`);
  control.querySelectorAll('[data-magic-row]').forEach((button,i)=>{const row=layout.rows[i];button.hidden=!row;if(row){button.style.left=`${row.x}px`;button.style.top=`${row.y}px`;}});
  control.querySelectorAll('[data-magic-result]').forEach((label,i)=>{const point=markers?.[control.dataset.roundId]?.results?.[i];label.hidden=!point;if(point){label.style.left=`${point.left}px`;label.style.top=`${point.top-5}px`;}});
 });
}
export function magicCardCorners(round,now){
 return magicCardLayout(round,now).flatMap(pose=>[-1,1].flatMap(x=>[-1,1].map(y=>{
  const v=y*.17*pose.scale,offset=.004;
  return [pose.u+x*.115*pose.scale,pose.v+v*Math.cos(pose.flip)-offset*Math.sin(pose.flip),pose.rise+v*Math.sin(pose.flip),offset*Math.cos(pose.flip)];
 })));
}
const slot=(round,card,step)=>{
 const row=step<0?Math.floor(round.cards.indexOf(card)/4):(card>>step)&1;
 const group=step<0?round.cards.slice(row*4,row*4+4):round.cards.filter(value=>((value>>step)&1)===row);
 return {u:(group.indexOf(card)-1.5)*.27,v:(row-.5)*.42};
};
export function magicCardLayout(round,now,reduced=false) {
 if(!round||['invited','ended'].includes(round.phase))return [];
 const elapsed=Math.max(0,now-round.changedAt);
 if(round.phase==='revealed') {
  const t=reduced?1:Math.min(1,elapsed/MAGIC_REVEAL_MS);
  const values=round.answers?round.players.map(id=>round.answers[id]):[round.answer];
  return values.map((card,i)=>({card,u:values.length===2?(i-.5)*.64:0,v:0,rise:.12+.25*t,flip:Math.PI*(1-t),scale:values.length===2?1.35:1.65}));
 }
 const step=round.phase==='ready'?-1:Math.min(2,round.step);
 const t=reduced?1:Math.min(1,elapsed/MAGIC_DEAL_MS),smooth=t*t*(3-2*t);
 return round.cards.map(card=>{
  const from=slot(round,card,Math.max(-1,step-1)),to=slot(round,card,step);
  return {card,u:from.u+(to.u-from.u)*smooth,v:from.v+(to.v-from.v)*smooth,rise:reduced?0:Math.sin(t*Math.PI)*.12,flip:0,scale:1};
 });
}
