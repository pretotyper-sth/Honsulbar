import test from 'node:test';
import assert from 'node:assert/strict';
import {magicCardLayout,MAGIC_REVEAL_MS,magicOverlayLayout} from '../src/magic-layout.js';
import {paintBar,paintSecretRoom,avatarPose,secretDeparturePose,secretArrivalPose,secretDoorProgress,magicTrayPosition,magicBoardViewer,barSeats} from '../src/bar-scene.js';
import {barThemes} from '../src/bar-themes.js';

const round={id:'magic',seats:[4],cards:[0,1,2,3,4,5,6,7],step:0,phase:'choosing',changedAt:1000};
test('cards keep the same world orientation regardless of the observing camera',()=>{
 for(const seat of [0,2,4,6,8,10,11]){
  const [x,z]=barSeats[seat],anchor=magicTrayPosition([seat]),viewer=magicBoardViewer({seats:[seat]});
  const a=Math.atan2(x-anchor[0],z-anchor[1]),b=Math.atan2(viewer[0]-anchor[0],viewer[2]-anchor[1]);
  assert.ok(Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))<=Math.PI/6+1e-9);assert.ok(viewer[1]>2.4);
 }
 assert.ok(magicBoardViewer({seats:[0,1]}).every(Number.isFinite));
 const eye=[1,1.76,3];assert.deepEqual(magicBoardViewer(round,eye),magicBoardViewer(round));
});
test('small magic controls surround the board while leaving the sign and toolbar clear',()=>{
 for(const width of [288,343,736])for(const height of [330,440]){
  const marker={point:{left:width/2,top:140},bounds:{left:80,right:220,top:95,bottom:190},rows:[{left:85,top:120},{left:85,top:160}]};
  const layout=magicOverlayLayout(marker,width,height);
  assert.ok(layout.notice>=48);assert.ok(layout.notice+32<marker.bounds.top);
  assert.ok(layout.action>marker.bounds.bottom);assert.ok(layout.action+32<height-54);
  assert.ok(layout.rows.every((p,i)=>p.x<marker.rows[i].left&&p.y===marker.rows[i].top));
 }
 assert.equal(magicOverlayLayout(null,288,330),null);
});
test('ready, dealing and reveal notices never cover the actual cards in either space',()=>{
 for(const width of [288,343,736])for(const height of [330,440])for(const phase of ['ready','choosing','revealed'])for(const age of [0,325,700]){
  const r={...round,phase,answer:5,seats:[4,5]},person=avatarPose(4),anchor=magicTrayPosition(r.seats);
  const pose={...person,yaw:Math.atan2(anchor[0]-person.position[0],anchor[1]-person.position[1])};
  const ctx={canvas:{width,height},clearRect(){}},renderer={draw(){return true;}};
  const publicBoard=paintBar(ctx,width,height,'first',[{id:'me',mine:true,seat:4,pose}],pose,.12,renderer,barThemes[0],0,{magic:r,magicViewing:true,now:1000+age}).magics.magic;
  const privateBoard=paintSecretRoom(ctx,width,height,[{id:'a'},{id:'b'}],renderer,{magic:{...r,seats:[0,1]},magicViewing:true,seat:0,yaw:Math.PI,pitch:-.43,now:1000+age}).magics.magic;
  for(const [marker,safeTop] of [[publicBoard,12],[privateBoard,48]]){
   const layout=magicOverlayLayout(marker,width,height,{safeTop});
   if(!layout)continue;
   const cards=marker.cardBounds;
   if(layout.notice!==null)assert.ok(layout.notice+30<=cards.top-7||layout.notice>=cards.bottom+7,`${width}x${height} ${phase}: clear caption`);
   if(layout.action!==null)assert.ok(layout.action+32<=cards.top-7||layout.action>=cards.bottom+7,`${width}x${height} ${phase}: clear action`);
  }
 }
});
test('both secret-room players share the frontal magic stage and both avatars remain visible',()=>{
 for(const width of [254,288,343]){
  const height=330,ctx={canvas:{width,height},clearRect(){}},renderer={draw(){return true;}},people=[{id:'a'},{id:'b'}];
  const scene={magic:{...round,seats:[0,1]},magicViewing:true,yaw:Math.PI,pitch:-.43,now:1700};
  const a=paintSecretRoom(ctx,width,height,people,renderer,{...scene,seat:0});
  const b=paintSecretRoom(ctx,width,height,people,renderer,{...scene,seat:1});
  assert.deepEqual(a,b);
  assert.ok(a.people.every(p=>p&&p.left>0&&p.left<width));
  assert.ok(a.magics.magic.cardBounds&&a.magics.magic.rows.every(Boolean));
  const bounds=a.magics.magic.cardBounds;
  assert.ok(bounds.left>a.people[0].left&&bounds.right<a.people[1].left);
 }
});
test('eight cards move in world space and the revealed card rises and flips only briefly',()=>{
 const initial=magicCardLayout(round,1000),mid=magicCardLayout(round,1325),end=magicCardLayout(round,1650);
 assert.equal(end.length,8);assert.equal(new Set(end.map(p=>`${p.u}:${p.v}`)).size,8);
 assert.ok(mid.some(p=>p.rise>0));assert.ok(mid.some((p,i)=>p.u!==initial[i].u||p.v!==initial[i].v));
 const reveal={...round,phase:'revealed',answer:5};
 assert.equal(magicCardLayout(reveal,1000)[0].flip,Math.PI);
 const pose=magicCardLayout(reveal,1000+MAGIC_REVEAL_MS)[0];assert.equal(pose.flip,0);assert.ok(pose.rise>.3);
 assert.deepEqual(magicCardLayout({...round,phase:'invited'},1000),[]);
 assert.ok(magicCardLayout(round,1325,true).every(p=>p.rise===0));
});
test('two independently guessed cards reveal side by side in a stable player order',()=>{
 const duo={...round,phase:'revealed',players:['a','b'],answers:{a:2,b:5},answer:2};
 const poses=magicCardLayout(duo,1700);
 assert.deepEqual(poses.map(p=>p.card),[2,5]);
 assert.ok(poses[0].u<0&&poses[1].u>0);
 assert.ok(poses[0].u+.115*poses[0].scale<poses[1].u-.115*poses[1].scale);
 assert.equal(poses[0].rise,poses[1].rise);
});
test('cards are depth-rendered polygons in every seat and projected row labels stay finite',()=>{
 const context={canvas:{width:375,height:360},clearRect(){},fillRect(){},createRadialGradient:()=>({addColorStop(){}})};
 for(let seat=0;seat<12;seat++) {
  const [x,z]=magicTrayPosition([seat]);const base=avatarPose(seat);
  const pose={...base,yaw:Math.atan2(x-base.position[0],z-base.position[1])};
  const person={id:'me',mine:true,seat,pose};let geometry;
  const renderer={draw(faces){geometry=faces;return true;}};
  const points=paintBar(context,375,360,'first',[person],pose,.12,renderer,barThemes[0],0,{magic:{...round,seats:[seat]},magicViewing:true,now:1650});
  assert.equal(geometry.filter(face=>face.color==='#f8efdc').length,8,`seat ${seat}`);
  assert.ok(points.magic,`table visible at seat ${seat}`);
  assert.equal(points.magicRows.length,2);
  assert.ok(points.magicBounds.right-points.magicBounds.left>145,`readable in-scene board at seat ${seat}`);
  assert.ok(Math.hypot(points.magicRows[0].left-points.magicRows[1].left,points.magicRows[0].top-points.magicRows[1].top)>35,`separated rows at seat ${seat}`);
  assert.ok(points.magicRows.every(p=>p&&Number.isFinite(p.left)&&Number.isFinite(p.top)),`row labels at seat ${seat}`);
 }
});

test('secret room has two world-space avatars and separate table geometry',async()=>{
 const {paintSecretRoom}=await import('../src/bar-scene.js');
 const context={canvas:{width:375,height:360},clearRect(){}};let geometry;
 const points=paintSecretRoom(context,375,360,[{id:'a',gender:'female'},{id:'b',gender:'male'}],{draw(faces){geometry=faces;return true;}},{games:[],now:1000});
 assert.equal(points.people.length,2);assert.ok(points.people.every(p=>p&&Number.isFinite(p.left)&&Number.isFinite(p.top)));
 assert.ok(geometry.length>50);assert.ok(geometry.some(f=>f.color==='#45332b'));
});

test('secret departure stands and walks all the way to the door without sitting back down',()=>{
 for(let seat=0;seat<11;seat++){
  const start=secretDeparturePose(seat,0),middle=secretDeparturePose(seat,.5),end=secretDeparturePose(seat,1);
  assert.equal(start.rise,0);assert.equal(middle.rise,1);assert.equal(end.rise,1);
  assert.ok(Math.hypot(middle.position[0]-start.position[0],middle.position[1]-start.position[1])>.3);
  assert.ok(Math.hypot(end.position[0]+.5,end.position[1]+7.2)<.03);
 }
});

test('return starts standing at the secret door and finishes seated in the allocated seat',()=>{
 for(let seat=0;seat<11;seat++){
  const start=secretArrivalPose(seat,0),middle=secretArrivalPose(seat,.5),end=secretArrivalPose(seat,1);
  assert.equal(start.rise,1);assert.ok(Math.hypot(start.position[0]+.5,start.position[1]+7.2)<.01);
  assert.equal(middle.rise,1);assert.equal(end.rise,0);assert.deepEqual(end.position,avatarPose(seat).position);
 }
});

test('couple cards face both seats and the camera stays at the seated character eye height',()=>{
 const context={canvas:{width:375,height:360},clearRect(){}};
 for(const seats of [[0,1],[4,5],[9,10]])for(const seat of seats){
  const anchor=magicTrayPosition(seats),base=avatarPose(seat),pose={...base,yaw:Math.atan2(anchor[0]-base.position[0],anchor[1]-base.position[1])};let lens;
  const markers=paintBar(context,375,360,'first',[{id:'me',mine:true,seat,pose}],pose,.12,{draw(faces,projection){lens=projection;return true;}},barThemes[0],0,{magic:{...round,seats},magicViewing:true,now:1650});
  assert.deepEqual(lens.eye,[base.position[0],1.76,base.position[1]]);
  assert.ok(markers.magicRows.every(Boolean));assert.ok(markers.magicBounds.right-markers.magicBounds.left>100);
 }
});

test('secret doors ease open, remain open for the crossing and ease shut without a snap',()=>{
 const events=[{startedAt:1000}];
 assert.equal(secretDoorProgress(events,1000),0);assert.equal(secretDoorProgress(events,2200),1);
 assert.equal(secretDoorProgress(events,3700),1);assert.equal(secretDoorProgress(events,7000),0);
 assert.ok(secretDoorProgress(events,1200)<.03);assert.ok(secretDoorProgress(events,6400)<.03);
 assert.ok(secretDoorProgress(events,5900)>.4&&secretDoorProgress(events,5900)<.6);
 assert.equal(secretDoorProgress([],2000),0);
});

test('small lounge views leave clear space between the sign, game prompt, cup choices and table action',async()=>{
 const {paintSecretRoom}=await import('../src/bar-scene.js');
 for(const width of [320,375])for(const height of [330,360,440]){
  const points=paintSecretRoom({canvas:{width,height},clearRect(){}},width,height,[{id:'a'},{id:'b'}],{draw(){return true;}},{now:1000,games:[{phase:'playing',seed:42,startedAt:1000}]});
  const table=points.shells[0];
  for(const cup of table.cups){
   const choiceTop=cup.top-38-16;assert.ok(choiceTop>94,`${width}x${height}: prompt has breathing room`);
   assert.ok(choiceTop+34+15<cup.top,`${width}x${height}: selection label clears the cup`);
  }
  assert.ok(table.action.top+14+30<height-60,`${width}x${height}: confirm stays above the toolbar`);
 }
});


test('flat magic markers stay inside the floor for every seat and occupied neighboring gap',async()=>{
 const {flatMagicAnchor}=await import('../src/bar-scene.js');
 for(let i=0;i<12;i++)for(const seats of [[i],...(i<10?[[i,i+1]]:[])]){const point=flatMagicAnchor(seats);assert.ok(parseFloat(point.left)>15&&parseFloat(point.left)<85);assert.ok(parseFloat(point.top)>15&&parseFloat(point.top)<85);}
});


test('two secret guests cross distinct halves facing into the doorway before it closes',()=>{
 for(const seat of Array.from({length:12},(_,i)=>i)){
  for(const progress of [.5,.55,.6,.65,.7]){
   const left=secretDeparturePose(seat,progress,-1),right=secretDeparturePose(seat,progress,1);
   assert.equal(left.position[0],-.5);assert.equal(right.position[0],.5);
   assert.equal(Math.abs(left.yaw),Math.PI);assert.equal(Math.abs(right.yaw),Math.PI);
   assert.equal(left.secretWalking,true);
  }
  for(const progress of [0,.15,.2,.25,.3]){
   const left=secretArrivalPose(seat,progress,-1),right=secretArrivalPose(seat,progress,1);
   assert.equal(left.position[0],-.5);assert.equal(right.position[0],.5);
  }
  assert.equal(secretDeparturePose(seat,.7,-1).position[1],-7.2);
  assert.equal(secretDoorProgress([{startedAt:0}],4200),1);
 }
});


test('player, first-person spectator and third-person spectator see the same world-space cards',()=>{
 for(const seats of [[0],[4],[8],[4,5]]){
  const magic={...round,seats,anchorSeats:[8,9]},width=343,height=440;
  const cards=(view,seat)=>{
   let faces;const pose=avatarPose(seat);
   paintBar({canvas:{width,height},clearRect(){},createRadialGradient(){return {addColorStop(){}};},fillRect(){}},width,height,view,[{id:'me',mine:true,seat,pose}],pose,.12,{draw(geometry){faces=geometry;return true;}},barThemes[0],0,{magic,magics:[magic],now:1700});
   return faces.filter(face=>face.color==='#f8efdc');
  };
  const own=cards('first',seats[0]);assert.equal(own.length,8);
  assert.deepEqual(cards('third',seats[0]),own);
  assert.deepEqual(cards('first',seats[0]===8?4:8),own);
 }
});
