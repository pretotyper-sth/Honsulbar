import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {newShellRound,shellAction,shellPublic,DICE_ROLL_MS,diceHit,tableGameAnimating} from '../src/shell-game.js';
import {dicePose,paintBar,avatarPose} from '../src/bar-scene.js';
import {themeForBar,barThemes} from '../src/bar-themes.js';
import {barMusic,holidayMusic,allBarMusic,themeMusic,themeMusicPriority,shuffleBarMusic} from '../src/bar-music.js';
import {shellOverlayLayout,SHELL_UI_GAP} from '../src/shell-layout.js';

test('dice accepts independent choices, hides the result while rolling and scores each player correctly',()=>{
 for(let ball=1;ball<=6;ball++)for(const pickA of[0,1])for(const pickB of[0,1]){
  let r=newShellRound({id:'d',kind:'dice',players:['a','b'],seats:[4,5],seed:1,ball,now:1000});
  const act=(who,op,cup)=>r=shellAction(r,who,{op,cup,roundId:'d'},1001);
  act('a','pick',pickA);assert.throws(()=>act('a','confirm',pickA),/모두/);act('b','pick',pickB);
  const actor=ball%2?'a':'b';act(actor,'confirm',actor==='a'?pickA:pickB);assert.deepEqual(r.confirmed,[actor]);
  const rolling=shellPublic(r,1002);assert.equal(rolling.phase,'rolling');for(const key of ['ball','initialBall','answer','correct'])assert.equal(key in rolling,false);
  assert.equal(diceHit(rolling,'a'),undefined);assert.equal(tableGameAnimating(rolling,1002),true);assert.throws(()=>act('a','confirm',pickA),/끝났/);
  const result=shellPublic(r,1001+DICE_ROLL_MS);assert.equal(result.answer,ball);assert.equal(result.correct,undefined);
  assert.equal(diceHit(result,'a'),pickA===(ball%2?0:1));assert.equal(diceHit(result,'b'),pickB===(ball%2?0:1));assert.equal(diceHit(result,'spectator'),undefined);
  assert.equal(shellPublic(r,1001+DICE_ROLL_MS+600000).phase,'revealed');
  assert.equal(shellAction(r,'a',{op:'cancel',roundId:'d'},1002),null);assert.throws(()=>shellAction(r,'c',{op:'cancel',roundId:'d'},1002),/구경/);
  for(const phase of ['playing','rolling','revealed'])for(const reduced of[false,true])for(const now of[1001,1900,3001,4000])assert.ok(Object.values(dicePose({...result,phase},now,reduced)).every(Number.isFinite));
 }
});
test('solo dice has no partner vote and rejects invalid choices or stale rounds',()=>{
 let r=newShellRound({id:'solo',kind:'dice',personal:true,players:['a'],seats:[2],ball:2,seed:1,now:1});
 assert.throws(()=>shellAction(r,'a',{op:'pick',cup:2,roundId:r.id},2),/홀수/);
 assert.throws(()=>shellAction(r,'a',{op:'pick',cup:0,roundId:'old'},2),/끝났/);
 r=shellAction(r,'a',{op:'pick',cup:1,roundId:r.id},2);r=shellAction(r,'a',{op:'confirm',cup:1,roundId:r.id},3);assert.equal(diceHit(shellPublic(r,2003),'a'),true);
});
test('December in Korea has three holiday weights; January restores equal proportions',()=>{
 const distribution=at=>{const n={};for(let i=1;i<=24000;i++){const id=themeForBar({region:'서울',number:i},new Date(at)).id;n[id]=(n[id]||0)+1;}return n;};
 const dec=distribution('2026-12-31T14:59:59Z'),jan=distribution('2026-12-31T15:00:00Z');
 assert.ok(Math.abs(dec.holiday/24000-3/(barThemes.length+2))<.02);
 for(const value of Object.values(jan))assert.ok(Math.abs(value/24000-1/barThemes.length)<.01);
 for(let i=1;i<100;i++)assert.equal(themeForBar({region:'서울',number:i},new Date('2026-11-30T15:00:00Z')).id,themeForBar({region:'서울',number:i},new Date('2026-12-31T14:59:59Z')).id);
});
test('only holiday starts with carols and all music files exist',()=>{
 for(let i=0;i<20;i++){
  const queue=shuffleBarMusic(null,undefined,'holiday');assert.ok(queue.slice(0,2).every(t=>holidayMusic.includes(t)));assert.equal(new Set(queue).size,12);
  assert.ok(shuffleBarMusic(queue[0],undefined,'holiday')[0]!==queue[0]);
  for(const theme of ['original','secret'])assert.ok(shuffleBarMusic(null,undefined,theme).every(t=>barMusic.includes(t)));
 }
 for(const t of allBarMusic)assert.ok(existsSync(new URL('../public/audio/lounge/'+t.file+'.m4a',import.meta.url)),t.file);
});
test('caption keeps a twelve pixel gap above equal-height choices at different projections',()=>{
 for(const width of[320,390,900])for(const height of[320,400,600])for(const safeTop of[12,48])for(const messageHeight of[26,42]){
  const p={left:width/2,top:height*.7,cups:[{left:width*.3,top:height*.7},{left:width*.5,top:height*.67},{left:width*.7,top:height*.65}],action:{top:height*.85}};
  const l=shellOverlayLayout(p,width,height,{safeTop,messageHeight});
  assert.ok(l.captionTop>=safeTop);assert.equal(l.choices[0].top-16-l.captionBottom,SHELL_UI_GAP);
  assert.equal(new Set(l.choices.map(c=>c.top)).size,1);assert.ok(l.actionTop>=l.choices[0].top+48);assert.ok(l.actionTop+26<=height-60);
 }
});
test('every theme opens with its matching music and keeps disabled regular tracks disabled',()=>{
 for(const theme of ['original','speakeasy','rooftop','greenhouse','aurora','tropical','sunset','secret']){
  const priority=themeMusicPriority[theme];
  for(let i=0;i<10;i++){const q=shuffleBarMusic(null,undefined,theme);assert.ok(themeMusic[theme]?.includes(q[0])||priority.includes(q[0].file),theme);assert.equal(new Set(q.map(t=>t.file)).size,barMusic.length+(themeMusic[theme]?.length||0));if(!themeMusic[theme])assert.notEqual(shuffleBarMusic(q[0],undefined,theme)[0].file,q[0].file);}
 }
 for(const theme of ['izakaya','holiday','speakeasy','tropical']){
  const q=shuffleBarMusic(null,['lobby-time'],theme);assert.deepEqual(q.filter(t=>barMusic.includes(t)).map(t=>t.file),['lobby-time']);
  assert.equal(q[0].file,theme==='izakaya'?'ishikari-lore':theme==='holiday'?q[0].file:'lobby-time');
 }
 assert.equal(shuffleBarMusic(null,undefined,'izakaya')[0].file,'ishikari-lore');
 for(const theme of Object.keys(themeMusicPriority).filter(t=>t!=='izakaya'))assert.ok(!shuffleBarMusic(null,undefined,theme).some(t=>t.file==='ishikari-lore'));
});

test('only the authoritative die face is gold and its dark pips match the result for all six values',()=>{
 const ctx={canvas:{width:390,height:380},clearRect(){},fillRect(){},createRadialGradient:()=>({addColorStop(){}})},pose=avatarPose(4);
 for(let answer=1;answer<=6;answer++){
  let mesh;const renderer={draw(faces){mesh=faces;return true;}};
  paintBar(ctx,390,380,'third',[{id:'a',mine:true,seat:4,pose}],pose,undefined,renderer,undefined,0,{games:[{kind:'dice',players:['a'],seats:[4],phase:'revealed',answer,endedAt:1,picks:{}}],now:1000});
  assert.equal(mesh.filter(f=>f.color==='#ffe0a0').length,1);assert.equal(mesh.filter(f=>f.color==='#793c23').length,answer);
  assert.equal(mesh.filter(f=>f.color==='#bdbbb5').length,5);assert.ok(mesh.flatMap(f=>f.points).flat().every(Number.isFinite));
 }
});
