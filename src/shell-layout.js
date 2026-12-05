export const SHELL_UI_GAP=12;
export function shellOverlayLayout(point,width,height,{messageHeight=26,safeTop=12,actionHeight=26}={}){
 if(!point?.cups?.length)return null;
 const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),xs=point.cups.map(c=>c.left),span=Math.max(...xs)-Math.min(...xs);
 const scale=Math.min(Math.max(1,100/(span||100)),(width-48)/(span||100));
 const row=clamp(Math.min(...point.cups.map(c=>c.top))-52,safeTop+messageHeight+SHELL_UI_GAP+16,height-60-actionHeight-48);
 const captionWidth=Math.min(200,width-32),center=clamp(point.left,captionWidth/2+16,width-captionWidth/2-16);
 const choices=point.cups.map(c=>({left:clamp(point.left+(c.left-point.left)*scale,22,width-22),top:row}));
 return {choices,captionBottom:row-16-SHELL_UI_GAP,captionTop:row-16-SHELL_UI_GAP-messageHeight,captionWidth,captionLeft:center-captionWidth/2,
  actionTop:clamp(Math.max((point.action?.top??point.top+6)+14,row+36+SHELL_UI_GAP),safeTop,height-60-actionHeight)};
}
export function positionShellControls(wrap,point,width,height,{captionTarget,safeTop=12}={}){
 const message=captionTarget?.querySelector('.shell-live-message')||wrap.querySelector('.shell-live-message');
 const layout=shellOverlayLayout(point,width,height,{messageHeight:message?.offsetHeight||26,safeTop,actionHeight:wrap.querySelector('.shell-live-action')?.offsetHeight||26});
 wrap.hidden=!layout;if(!layout)return;
 const span=Math.max(...point.cups.map(c=>c.left))-Math.min(...point.cups.map(c=>c.left));
 wrap.style.setProperty('--dice-confetti-size',`${Math.max(36,Math.min(100,span+28))}px`);
 wrap.style.setProperty('--table-x',`${point.left}px`);wrap.style.setProperty('--table-y',`${point.top}px`);
 wrap.style.setProperty('--shell-action-y',`${layout.actionTop-point.top}px`);
 wrap.style.setProperty('--shell-caption-bottom',`${point.top+1-layout.captionBottom}px`);
 wrap.style.setProperty('--shell-caption-left',`${layout.captionLeft-point.left+90}px`);
 wrap.style.setProperty('--shell-caption-width',`${layout.captionWidth}px`);
 if(captionTarget){captionTarget.style.top='auto';captionTarget.style.bottom=`${height-layout.captionBottom}px`;}
 wrap.querySelectorAll('[data-shell-cup]').forEach((button,i)=>{const choice=layout.choices[i];if(choice){button.style.setProperty('--choice-x',`${90+choice.left-point.left}px`);button.style.setProperty('--choice-y',`${choice.top-point.top}px`);}});
}
