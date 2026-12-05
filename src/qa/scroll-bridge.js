// Chromium can retain the old iframe wheel target after a sheet closes.
export function forwardQaWheel(event,app,{locked,parent,origin,height}){
 if(locked||event.defaultPrevented||!app||Math.abs(event.deltaX)>Math.abs(event.deltaY)||!event.deltaY)return;
 if(event.target.closest?.('.qa-scenarios,.shell-backdrop,.ui-sheet-backdrop,.exit-confirm-backdrop,.bar-view-guide-backdrop,[role="dialog"]'))return;
 const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?height:1);
 if(delta<0?app.scrollTop>0:app.scrollTop+app.clientHeight<app.scrollHeight-1)return;
 event.preventDefault();parent.postMessage({type:'honsulbar-qa-scroll',delta},origin);
}
export function installQaScrollBridge(){
 if(window.parent===window||!(import.meta.env.VITE_WEB_DEMO==='1'||new URLSearchParams(location.search).has('qaLab')))return;
 const wheel=event=>forwardQaWheel(event,document.querySelector('.app'),{locked:document.documentElement.matches('.sheet-open,.exit-open'),parent:window.parent,origin:location.origin,height:innerHeight});
 document.addEventListener('wheel',wheel,{passive:false});
 return()=>document.removeEventListener('wheel',wheel);
}
