import {SECRET_TRAVEL_MS} from './secret-room-model.js';
import {magicCardLayout,magicCardCorners} from './magic-layout.js';
import { SEATS, audioGain, drinkLevel } from './social.js';
import { DRINKS } from './model.js';
import {shellPositions,SHELL_SHUFFLE_MS} from './shell-game.js';
import {DICE_ROLL_MS} from './shell-game.js';
import { barMaterials, barThemes } from './bar-themes.js';

const THIRD_EYE = [0, 10.4, 12.7];
const THIRD_PITCH = -.64;
const MARKER_HEIGHT = 1.59;
const AVATAR_BODY_WIDTH = .72;
const depthAt = z => (THIRD_EYE[2] - z) * Math.cos(THIRD_PITCH)
  + (MARKER_HEIGHT - THIRD_EYE[1]) * Math.sin(THIRD_PITCH);
const rearDepth = depthAt((SEATS[0][1] - 50) * .13);
const frontDepth = depthAt((SEATS[4][1] - 50) * .13);
export const barSeats = SEATS.map(([x, y], i) => {
  const row = Math.min(i, 10 - i);
  if (row < 1 || row > 3) return [(x - 50) * .13, (y - 50) * .13];
  // Uniform spacing on screen follows reciprocal depth under perspective.
  const depth = 1 / ((1 - row / 4) / rearDepth + (row / 4) / frontDepth);
  const z = THIRD_EYE[2] - (depth - (MARKER_HEIGHT - THIRD_EYE[1]) * Math.sin(THIRD_PITCH)) / Math.cos(THIRD_PITCH);
  return [(x - 50) * .13, z];
});
const TAU = Math.PI * 2;
const STAND_MS = 165;
const STEP_MS = 160;
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const turnDelta = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const walkProgress = (t, entersMoving, exitsMoving) => {
  const ramp = .2;
  const start = entersMoving ? .35 : 0;
  const end = exitsMoving ? .35 : 0;
  const area = 1 - ramp * (2 - start - end) / 2;
  if (t < ramp) return (start * t + (1 - start) * t * t / (2 * ramp)) / area;
  if (t > 1 - ramp) return 1 - (end * (1 - t) + (1 - end) * (1 - t) ** 2 / (2 * ramp)) / area;
  return (t - ramp * (1 - start) / 2) / area;
};
const facingBar = ([x, z]) => Math.atan2(-x, -.5 - z);
export const FIRST_PERSON_PITCH = -.23;
export const FIRST_PERSON_WALK_SPEED = 2;
export const wrapFacing = degrees => ((degrees + 180) % 360 + 360) % 360 - 180;
export const cameraPitch = value => clamp(value, -.58, .14);
const facingYaw = (position, degrees) => facingBar(position) - degrees * Math.PI / 180;

export function partnerFacing(seat, otherSeat) {
  const from = barSeats[seat], to = barSeats[otherSeat];
  if (!from || !to || seat === otherSeat) return 0;
  const pairStart = Math.min(seat, otherSeat);
  if (Math.abs(seat - otherSeat) === 1 && (pairStart === 0 || pairStart === 9)) {
    const diagonal = Math.atan2(-Math.sign(from[0]), Math.sign(to[1] - from[1]));
    return Math.round(wrapFacing((facingBar(from) - diagonal) * 180 / Math.PI));
  }
  const toward = Math.atan2(to[0] - from[0], to[1] - from[1]);
  return 45 * Math.sign(wrapFacing((facingBar(from) - toward) * 180 / Math.PI));
}

export function facingIndicatorAngle(dx, dz) {
  return Math.atan2(dx, -dz) * 180 / Math.PI;
}

export function flatFacingIndicator(seat, degrees) {
  const yaw = facingYaw(barSeats[seat], degrees);
  return facingIndicatorAngle(Math.sin(yaw), Math.cos(yaw));
}

export function barVoice(listener, speaker, degrees, partners, muted, firstPerson = false) {
  const from = barSeats[listener.seat], to = barSeats[speaker.seat];
  if (!from || !to || listener.seat === speaker.seat) return { gain:0, pan:0 };
  const gain = audioGain(listener, speaker, partners, muted, firstPerson ? 0 : degrees);
  if (!firstPerson || !gain || speaker.speaker || partners?.[listener.id]) return { gain, pan:0 };

  const relative = facingYaw(from, degrees) - Math.atan2(to[0] - from[0], to[1] - from[1]);
  const focus = (1 + Math.cos(relative)) / 2;
  return { gain:gain * (.22 + .78 * focus), pan:.8 * Math.sin(relative) };
}

const outerSeat = index => {
  const [x,z] = barSeats[index];
  return [x * 1.29, Math.max(-5.95, z * 1.29)];
};

export function seatWalk(from, to) {
  const start = barSeats[from];
  const end = barSeats[to];
  const path = [start];
  if (from === 11 || to === 11) {
    const guestSeat = from === 11 ? to : from;
    const edge = guestSeat < 5 ? 0 : 10;
    const [x] = outerSeat(edge);
    const aisle = [[0, -5.96], [x, -5.96], outerSeat(edge)];
    for (let i = edge; i !== guestSeat;) {
      i += edge === 0 ? 1 : -1;
      aisle.push(outerSeat(i));
    }
    path.push(...(from === 11 ? aisle : aisle.reverse()));
  } else {
    const clockwise = (to - from + 11) % 11;
    const step = clockwise <= 5 ? 1 : -1;
    for (let i = from; i !== to; i = (i + step + 11) % 11) path.push(outerSeat(i));
    path.push(outerSeat(to));
  }
  path.push(end);
  const route = walkRoute(path);
  const duration = clamp(route.total * 110 + 420, 800, 1550);
  return { duration, legs:[{...route, start:STAND_MS, end:duration - STAND_MS}] };
}

function walkRoute(path) {
  const lengths = path.slice(1).map(([x,z], i) => Math.hypot(x - path[i][0], z - path[i][1]));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  return { path, lengths, total };
}

function secretApproach(seat,lane){
 const x=lane*.5;
 if(seat===11)return [barSeats[11],[x,-4.7]];
 const path=seatWalk(seat,11).legs[0].path.slice(0,-3);
 path[path.length-1]=[path.at(-1)[0],-4.7];
 return [...path,[x,-4.7]];
}
export function secretDeparturePose(seat,progress,lane=-1){
 const at=clamp(progress,0,1)*SECRET_TRAVEL_MS,path=secretApproach(seat,lane),inside=[lane*.5,-7.2];
 const walk={duration:SECRET_TRAVEL_MS+STAND_MS+1,legs:[{...walkRoute(path),start:STAND_MS,end:3000},{...walkRoute([path.at(-1),inside]),start:3000,end:4200},{...walkRoute([inside,inside]),start:4200,end:SECRET_TRAVEL_MS+1}]};
 if(at>=4200)return {position:inside,rise:1,stride:0,yaw:Math.PI,secretWalking:true};
 return {...avatarPose(seat,walk,at),secretWalking:true};
}
export function secretArrivalPose(seat,progress,lane=-1){
 const path=secretApproach(seat,lane).reverse(),inside=[lane*.5,-7.2],at=clamp(progress,0,1)*SECRET_TRAVEL_MS;
 if(at<900)return {position:inside,rise:1,stride:0,yaw:0,secretWalking:true};
 const walk={duration:SECRET_TRAVEL_MS,legs:[{...walkRoute([inside,path[0]]),start:900,end:2100},{...walkRoute(path),start:2100,end:SECRET_TRAVEL_MS-STAND_MS}]};
 return {...avatarPose(seat,walk,at),secretWalking:at<SECRET_TRAVEL_MS};
}
export function secretDoorProgress(events,now){
 const ease=value=>{const t=clamp(value,0,1);return t*t*(3-2*t);};
 return Math.max(0,...events.map(event=>{const age=now-event.startedAt;return ease((age-100)/1100)*(1-ease((age-4300)/1200));}));
}

function distanceToRoute(point, route) {
  return Math.min(...route.lengths.map((length, i) => {
    const [x,z] = route.path[i];
    const dx = route.path[i + 1][0] - x;
    const dz = route.path[i + 1][1] - z;
    const t = length ? clamp(((point[0] - x) * dx + (point[1] - z) * dz) / (length * length), 0, 1) : 0;
    return Math.hypot(point[0] - x - dx * t, point[1] - z - dz * t);
  }));
}

// One guest steps aside before the other crosses. Both clients choose the same order.
export function swapWalk(firstSeat, yieldingSeat) {
  const first = seatWalk(firstSeat, yieldingSeat);
  const second = seatWalk(yieldingSeat, firstSeat);
  const [x,z] = barSeats[yieldingSeat];
  const radial = Math.hypot(x,z);
  const [dx,dz] = [x/radial,z/radial];
  const pockets = [-1,1].map(side => [x + .24*dx - side*1.16*dz, z + .24*dz + side*1.16*dx]);
  const wait = pockets.sort((a,b) => distanceToRoute(b,first.legs[0]) - distanceToRoute(a,first.legs[0]))[0];
  const aside = walkRoute([[x,z], wait]);
  const back = walkRoute([wait, ...second.legs[0].path.slice(1)]);
  const parkedAt = STAND_MS + 310;
  const firstEnds = parkedAt + first.duration;
  return [
    { duration:firstEnds, legs:[{...first.legs[0], start:first.legs[0].start + parkedAt, end:firstEnds - STAND_MS}] },
    { duration:firstEnds + second.duration - STAND_MS, legs:[
      {...aside, start:STAND_MS, end:parkedAt},
      {...back, start:firstEnds, end:firstEnds + second.duration - 2*STAND_MS},
    ] },
  ];
}

export function walkCue(walk, before, elapsed, stepMs = STEP_MS) {
  if (before < walk.duration && elapsed >= walk.duration) return 'sit';
  const leg = walk.legs.find(({start,end}) => elapsed >= start && elapsed < end);
  if (leg && Math.floor((elapsed - leg.start) / stepMs) > Math.floor((before - leg.start) / stepMs)) return 'step';
  return null;
}

export function avatarPose(seat, walk, elapsed, angle = 0, startAngle = angle) {
  const position = barSeats[seat];
  const rest = { position, rise: 0, stride: 0, yaw: facingBar(position) + angle };
  if (!walk || elapsed >= walk.duration) return rest;
  const first = walk.legs[0];
  if (elapsed < first.start) {
    const from = first.path[0];
    return { ...rest, position:from, yaw:facingBar(from) + startAngle, rise:clamp((elapsed - first.start + STAND_MS) / STAND_MS, 0, 1) };
  }
  if (elapsed >= walk.duration - STAND_MS) return { ...rest, rise: (walk.duration - elapsed) / STAND_MS };
  const leg = walk.legs.find(({end}) => elapsed < end);
  if (elapsed < leg.start) {
    const waiting = leg.path[0];
    return { ...rest, position:waiting, rise:1, yaw:facingBar(waiting) };
  }

  let distance = leg.total * (elapsed - leg.start) / (leg.end - leg.start);
  let segment = 0;
  while (segment < leg.lengths.length - 1 && distance >= leg.lengths[segment]) {
    distance -= leg.lengths[segment++];
  }
  const [x,z] = leg.path[segment];
  const [nextX,nextZ] = leg.path[segment + 1];
  const t = clamp(distance / leg.lengths[segment], 0, 1);
  return {
    position: [mix(x, nextX, t), mix(z, nextZ, t)],
    rise: 1,
    stride: Math.sin((elapsed - leg.start) * Math.PI / STEP_MS),
    yaw: Math.atan2(nextX - x, nextZ - z),
  };
}

export function firstPersonWalk(seat, walk, startYaw, endAngle, speed = 1) {
  const phases = [];
  let duration = 0, elapsed = 0, yaw = startYaw;
  function phase(to, nextYaw, length = 0, corner = null) {
    const delta = turnDelta(yaw, nextYaw);
    const ms = Math.max((to - elapsed) * 1.45, length * 172, Math.abs(delta) * (corner ? 420 : 320)) / speed;
    if (!ms) return;
    phases.push({start:duration, end:duration + ms, from:elapsed, to, yaw, delta, walking:length > 0, corner});
    duration += ms;
    elapsed = to;
    yaw += delta;
  }
  for (const leg of walk.legs) {
    const runs = [];
    leg.lengths.forEach((length, i) => {
      if (!length) return;
      const [x,z] = leg.path[i];
      const [nextX,nextZ] = leg.path[i + 1];
      const heading = Math.atan2(nextX - x, nextZ - z);
      const previous = runs.at(-1);
      if (previous && Math.abs(turnDelta(previous.heading, heading)) < 1e-8) previous.length += length;
      else runs.push({heading, length, start:leg.path[i]});
    });
    if (leg !== walk.legs[0]) phase(leg.start, yaw);
    let end = leg.start;
    const msPerUnit = (leg.end - leg.start) / leg.total;
    const incoming = runs.at(-2), approach = runs.at(-1);
    const round = leg === walk.legs.at(-1) && incoming
      ? Math.min(.48, incoming.length / 3, approach.length / 2)
      : 0;
    for (const [index, {heading, length}] of runs.entries()) {
      const last = index === runs.length - 1;
      if (last && round) phase(end + round * msPerUnit, heading, round * 2, {point:approach.start, radius:round});
      else phase(end, heading);
      end = last ? leg.end : end + msPerUnit * length;
      const trim = round && (last || index === runs.length - 2) ? round : 0;
      phase(last ? end : end - trim * msPerUnit, heading, length - trim);
      if (trim) phases.at(-1)[last ? 'entersMoving' : 'exitsMoving'] = true;
    }
  }
  const endYaw = avatarPose(seat, undefined, 0, endAngle).yaw;
  phase(walk.duration, endYaw);
  return {
    duration,
    at(time) {
      if (time <= 0) return {elapsed:time * speed, yaw:startYaw};
      if (time >= duration) return {elapsed:walk.duration + (time - duration) * speed, yaw:endYaw};
      const {start, end, from, to, yaw, delta, walking, corner, entersMoving, exitsMoving} = phases.find(({end}) => time < end);
      const t = (time - start) / (end - start);
      const smooth = t * t * (3 - 2 * t);
      if (corner) {
        const before = [Math.sin(yaw), Math.cos(yaw)];
        const after = [Math.sin(yaw + delta), Math.cos(yaw + delta)];
        const tangent = before.map((value, i) => mix(value, after[i], t));
        return {
          elapsed:mix(from, to, t),
          yaw:Math.atan2(...tangent),
          position:corner.point.map((value, i) => value + corner.radius * (after[i] * t ** 2 - before[i] * (1 - t) ** 2)),
        };
      }
      return {elapsed:mix(from, to, walking ? walkProgress(t, entersMoving, exitsMoving) : smooth), yaw:yaw + delta * smooth};
    },
  };
}

function box(faces, x, y, z, width, height, depth, palette, yaw = 0) {
  const points = [
    [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
    [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1],
  ].map(([dx,dy,dz]) => {
    const px = dx * width / 2;
    const pz = dz * depth / 2;
    return [x + px * Math.cos(yaw) + pz * Math.sin(yaw), y + dy * height / 2, z - px * Math.sin(yaw) + pz * Math.cos(yaw)];
  });
  const sides = [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]];
  sides.forEach((side, index) => {
    faces.push({ points: side.map(i => points[i]), color: palette[index === 4 ? 0 : index === 1 || index === 2 ? 1 : 2] });
  });
}

function rounded(faces, x, y, z, width, height, depth, colors, yaw = 0) {
  const rings = [[-.5,.3],[-.29,.85],[.23,1],[.5,.58]].map(([dy,radius]) =>
    Array.from({length:8}, (_, i) => {
      const angle = i * TAU / 8;
      const px = Math.cos(angle) * width * radius / 2;
      const pz = Math.sin(angle) * depth * radius / 2;
      return [x + px * Math.cos(yaw) + pz * Math.sin(yaw), y + dy * height, z - px * Math.sin(yaw) + pz * Math.cos(yaw)];
    }));
  for (let row = 0; row < rings.length - 1; row++) {
    rings[row].forEach((point, i) => {
      const next = (i + 1) % rings[row].length;
      faces.push({points:[point,rings[row + 1][i],rings[row + 1][next],rings[row][next]],color:colors[i < 4 ? 1 : 2]});
    });
  }
  faces.push({points:[...rings.at(-1)].reverse(), color:colors[0]});
}

const { wood, trim, metal: brass, upholstery: olive, lamp: amber } = barMaterials;
const tops = {
  female: [
    ['#f5af9f','#d48076','#9e4f51'],
    ['#ddabc3','#b478a2','#87587d'],
    ['#f5c880','#c99352','#986738'],
  ],
  male: [
    ['#9cc8e3','#6397b9','#446986'],
    ['#8fcabd','#519b8d','#357169'],
    ['#afafe0','#8182be','#5c6094'],
  ],
};
const neutralTop = ['#ddc8a7','#aa9476','#80694e'];

export function avatarOutfit(id, gender) {
  const palette = tops[gender];
  if (!Array.isArray(palette)) return neutralTop;
  const color = [...id].reduce((value, char) => value + char.charCodeAt(0), 0);
  return palette[color % palette.length];
}

const room = [];
const walls = [];
const floor = [];
for (let row = -4; row <= 4; row++) {
  for (let col = 0; col < 7; col++) {
    const x = col * 1.9 - 7.1 + (row % 2 ? .45 : 0);
    const z = row * 1.58;
    const colors = barMaterials.floor;
    floor.push({points:[[x,0,z],[x,0,z+1.55],[x+1.88,0,z+1.55],[x+1.88,0,z]],color:colors[(col + row * row) % colors.length]});
  }
}
box(walls, 0, 1.65, -6.55, 13.1, 3.3, .16, barMaterials.rearWall);
box(room, 0, .28, -6.39, 13.1, .56, .16, trim);
const linen = ['#f9dcb0', '#e8b779', '#bf8859'];
const cherry = ['#c96350', '#9c4139', '#69302a'];
const bronze = ['#edc58b', '#ac824f', '#795935'];
const walnut = ['#72513e', '#53382d', '#392922'];
const evergreen = ['#64825c', '#476849', '#304d3a'];
const charcoal = ['#42383c', '#292427', '#221e21'];

const holidayBulbs = [
  ['#89583c', '#da9b63', '#ffd28f', '#fff1c4', '#fff9e8'],
  ['#884745', '#d97a6e', '#ffa598', '#ffccc2', '#fff0e4'],
  ['#596b65', '#81a59a', '#b8dbcc', '#e3f3d4', '#fbf9e8'],
];

const celestialBulbs=[['#66547d','#a78ec4','#dbc4ed','#f4e2ff','#fff5ff'],['#8b7046','#c7a567','#f0cc8c','#ffedbc','#fff9df']];
const celestialLights=Array.from({length:21},(_,i)=>[(i-10)*.47,3.07+Math.sin(i*.9)*.18,-5.76,.1+i%3*.025]);
for(const side of[-1,1])for(let i=0;i<6;i++)celestialLights.push([side*(2.05+i%3*.9),1.65+Math.floor(i/3)*.82,-5.76,.11+i%2*.035]);

function star(faces, x, y, z, radius, light, shade, tips = 4) {
  const center = [x,y,z + radius * .09];
  const rim = Array.from({length:tips * 2}, (_, i) => {
    const angle = i * Math.PI / tips;
    const r = i % 2 ? radius * .31 : radius;
    return [x + Math.sin(angle) * r, y + Math.cos(angle) * r, z];
  });
  rim.forEach((point,i) => faces.push({
    points:[center,point,rim[(i + 1) % rim.length]],
    color:i % 2 ? shade : light,
  }));
}

const holidayLights = [];
for (let i = -9; i <= 9; i++) {
  const x = i * .51;
  const y = 2.78 + .24 * (Math.abs(i) % 5 / 4) ** 2;
  holidayLights.push([x,y,-6.055,.087]);
}
holidayLights.push(
  [-.72,1.28,-5.52,.11],[.57,1.43,-5.53,.105],[-.28,1.52,-5.54,.075],
  [-.58,1.83,-5.54,.105],[.31,1.93,-5.56,.10],[.49,2.14,-5.55,.081],
  [-.36,2.33,-5.61,.106],[.22,2.47,-5.61,.09],[-.13,2.72,-5.64,.075],
  [-1.11,2.44,-6.03,.13],[1.11,2.44,-6.03,.13],
);

function auroraRibbon(faces,time){
 const palettes=['#27536d','#438e8e','#5de2b5','#b6ffc0','#b597f3','#58658c'];
 for(let band=0;band<6;band++)for(let i=0;i<32;i++){
  const x=-4.8+i*.3,next=x+.3;
  const edge=(u,b)=>{
   const wave=Math.sin(u*.68+time/9000)*.3+Math.sin(u*1.35-time/12000)*.1;
   const height=.98+.16*Math.sin(u*.9+time/11000);
   return Math.min(3.47,2.3+wave+b/6*height);
  };
  faces.push({color:palettes[band],points:[[x,edge(x,band),-6.32+band*.003],[next,edge(next,band),-6.32+band*.003],[next,edge(next,band+1),-6.32+band*.003],[x,edge(x,band+1),-6.32+band*.003]]});
 }
 // Short vertical rays soften the ribbon into a curtain without textures or extra effects.
 for(let i=0;i<24;i++){
  const x=-4.6+i*.4,y=2.28+Math.sin(x*.68+time/9000)*.3;
  const h=.12+.14*(.5+.5*Math.sin(i*1.7+time/5000));
  faces.push({color:i%3?'#376e76':'#4b9290',points:[[x,y,-6.3],[x+.035,y,-6.3],[x+.035,y-h,-6.3],[x,y-h*.8,-6.3]]});
 }
 for(let i=0;i<8;i++){const x=(i-3.5)*1.15,pulse=.5+.5*Math.sin(time/1500+i*1.7);star(faces,x,3.14+Math.sin(i*1.4)*.21,-6.2,.035+pulse*.025,i%2?'#ffe6ae':'#c1ffe7',i%2?'#b49b72':'#619c95');}
}

export const WINDOW_BOUNDS={left:-4.75,right:4.75,bottom:.84,top:3.44};
export const SUNSET_DURATION_MS=180000;
export function clipWindowBackdrop(faces,door=false){
 const clipAxis=(points,axis,bound,lower)=>points.flatMap((p,i)=>{
  const q=points[(i+1)%points.length],inside=lower?p[axis]>=bound:p[axis]<=bound,next=lower?q[axis]>=bound:q[axis]<=bound;
  if(inside===next)return inside?[p]:[];
  const t=(bound-p[axis])/(q[axis]-p[axis]),edge=p.map((n,j)=>n+(q[j]-n)*t);
  return inside?[p,edge]:[edge];
 });
 const {left,right,bottom,top}=WINDOW_BOUNDS;
 const clipped=faces.flatMap(face=>{
  let points=face.points;for(const [axis,bound,lower] of[[0,left,true],[0,right,false],[1,bottom,true],[1,top,false]])points=clipAxis(points,axis,bound,lower);
  return points.length>=3?[{...face,points}]:[];
 });
 return door?cutDoorway(clipped):clipped;
}
function skyBlend(a,b,t){
 const rgb=color=>[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
 const from=rgb(a),to=rgb(b);return '#'+from.map((n,i)=>Math.round(n+(to[i]-n)*t).toString(16).padStart(2,'0')).join('');
}
export function windowBackdrop(theme,time=0,door=false){
 if(!['aurora','rooftop','tropical','sunset'].includes(theme))return [];
 const faces=[],quad=(x,y,w,h,z,color)=>faces.push({color,points:[[x-w/2,y-h/2,z],[x+w/2,y-h/2,z],[x+w/2,y+h/2,z],[x-w/2,y+h/2,z]]});
 const disc=(x,y,r,z,color)=>faces.push({color,points:Array.from({length:32},(_,i)=>[x+Math.cos(i*TAU/32)*r,y+Math.sin(i*TAU/32)*r,z])});
 if(theme==='aurora')auroraRibbon(faces,time);
 if(theme==='rooftop'||theme==='sunset'){
  const sunset=theme==='sunset',night=sunset?clamp(time/SUNSET_DURATION_MS,0,1):1;
  const warm=['#ffcf9e','#f0ad95','#de9599','#c5879d','#a47898'],cool=['#6c677b','#434962','#2c3753','#20324c','#182b43'];
  for(let i=0;i<5;i++)quad(0,1.1+i*.52,9.6,.53,-6.44,sunset?skyBlend(warm[i],cool[i],night):skyBlend('#263c54','#12273d',i/4));
  if(sunset)disc(-3.2,2.82-night*1.8,.43,-6.4,skyBlend('#ffdf9f','#c77e83',night));
  for(let i=0;i<19;i++){
   const x=(i-9)*.48,h=.45+(i*7%11)*.12;
   box(faces,x,.9+h/2,-6.35,.39,h,.08,sunset?['#46516a','#36445e','#2d3b56']:['#2d4960','#243e55','#20354c']);
   for(let row=0;row<5;row++)if(row*.22<h-.15)for(const dx of[-.1,.1])if((i+row)%3){
    const pulse=.5+.5*Math.sin(time/5000+i*1.7+row*.8),light=.2+.4*night+.4*pulse;
    quad(x+dx,1+row*.22,.045,.075,-6.29,skyBlend('#5f6371','#ffe0a6',light));
   }
  }
  for(let i=0;i<12;i++){
   const pulse=.5+.5*Math.sin(time/2100+i*2.3),x=(i-5.5)*.77,y=2.7+(i*7%9)*.07;
   star(faces,x,y,-6.25,.011+pulse*.012,skyBlend('#506078','#e7eee3',pulse*(sunset?night:1)),'#627990');
  }
  const aircraft=((time/20000+5.5)%11)-5.5;quad(aircraft,3.19,.035,.014,-6.24,'#edcda5');
 }
 if(theme==='tropical'){
  for(const [y,h,color] of[[2.9,1.2,'#bc7884'],[2.05,.55,'#e6a078'],[1.52,.5,'#b89284'],[.97,.6,'#63858b']])quad(0,y,9.6,h,-6.46,color);
  disc(3.15,2.25+Math.sin(time/90000)*.035,.54,-6.3,'#ffdb9e');
  for(let i=0;i<11;i++){
   const phase=time/5000+i*.85,pulse=.5+.5*Math.sin(phase),x=2.95+Math.sin(phase)*.12,y=1.04+i*.065;
   quad(x,y,.28+i*.08+pulse*.12,.018+pulse*.008,-6.25,skyBlend('#9c9d8e','#f7d6a4',pulse));
  }
  for(let i=0;i<2;i++){
   const x=((i*5.4+time/90000+5)%11)-5.5;
   faces.push({color:'#d8a9aa',points:[[x-.8,3.15-i*.14,-6.28],[x-.35,3.22-i*.14,-6.28],[x+.45,3.18-i*.14,-6.28],[x+.85,3.13-i*.14,-6.28]]});
  }
 }
 return clipWindowBackdrop(faces,door);
}

export function windowMask(theme){
 const faces=[],depth=theme==='tropical'?-5.99:theme==='aurora'?-6.17:-6.19;
 const {left,right,bottom,top}=WINDOW_BOUNDS;
 const panel=(x0,x1,y0,y1)=>faces.push({color:barMaterials.rearWall[2],points:[[x0,y0,depth],[x1,y0,depth],[x1,y1,depth],[x0,y1,depth]]});
 panel(-6.45,6.45,top,3.8);panel(-6.45,6.45,0,bottom);panel(-6.45,left,bottom,top);panel(right,6.45,bottom,top);
 return faces;
}

function backbar(theme,withDoor=false) {
  const faces = [];
  const classic = theme === 'original'&&!withDoor;
  for (let shelf = 0; shelf < 2; shelf++) {
    const base = shelf ? 2.13 : 1.22;
    for (const x of classic ? [0] : [-2.88,2.88]) {
      if(withDoor&&theme==='speakeasy'&&x>0)continue;
      box(faces, x, shelf ? 2.05 : 1.13, shelf ? -6.35 : -6.24, classic ? 8.4 : 2.64, shelf ? .15 : .16, shelf ? .48 : .44, wood);
    }
    for (let i = 0; i < 12; i++) {
      const x = (i - 5.5) * .62;
      if(withDoor&&theme==='speakeasy'&&x>0)continue;
      if (!classic && Math.abs(x) < 1.75) continue;
      const palette = [olive, brass, barMaterials.bottles][(i + shelf) % 3];
      if (theme === 'izakaya') {
        const sake = i % 2 ? linen : evergreen;
        rounded(faces, x, base + .19, -6.12, .30, .38, .26, sake);
        box(faces, x, base + .39, -6.12, .09, .13, .09, walnut);
        box(faces, x, base + .16, -5.99, .105, .15, .026, i % 2 ? cherry : linen);
      } else {
        box(faces, x, base + .14, -6.15, .22, .28, .20, palette);
        box(faces, x, base + .32, -6.15, .10, .12, .10, palette);
      }
    }
  }

  const decorStart=faces.length;
  if (theme === 'izakaya') {
    if(!withDoor){
    box(faces, 0, 1.65, -6.39, 2.8, 2.38, .10, walnut);
    for (const x of [-.67,.67]) {
      box(faces, x, 1.65, -6.29, 1.24, 2.18, .14, linen);
      for (const offset of [-.41,0,.41]) box(faces, x + offset, 1.65, -6.19, .035, 2.18, .06, walnut);
    }
    for (const y of [.99,1.43,1.87,2.31]) box(faces, 0, y, -6.19, 2.6, .035, .06, walnut);
    }
    for (const x of [-2.1,0,2.1]) {
      const y = x ? 2.72 : 2.89;
      box(faces, x, y + .30, -5.89, .031, .38, .031, walnut);
      rounded(faces, x, y, -5.89, .50, .58, .43, x ? cherry : linen);
      for (const offset of [-.19,.18]) box(faces, x, y + offset, -5.89, .32, .032, .33, walnut);
    }
  } else if (theme === 'speakeasy') {
    box(faces, 0, 1.8, -6.36, 3, 2.36, .10, charcoal);
    for (const side of [-1,1]) {
      for (let i = 0; i < 4; i++) {
        const height = 1.94 - i * .32;
        box(faces, side * (.91 + i * .16), .68 + height / 2, -6.25, .045, height, .05, bronze);
      }
    }
    function record(radius, z, color) {
      const points = Array.from({length:24}, (_, i) => {
        const angle = i * TAU / 24;
        return [radius * Math.cos(angle), 1.93 + radius * Math.sin(angle), z];
      });
      faces.push({points,color});
    }
    record(.83, -6.23, bronze[0]);
    record(.77, -6.21, charcoal[1]);
    record(.52, -6.19, '#504349');
    record(.48, -6.17, charcoal[1]);
    record(.23, -6.15, cherry[0]);
    record(.045, -6.13, linen[0]);
    box(faces, 0, .76, -6.07, 1.44, .23, .47, walnut);
    box(faces, 0, .88, -6.07, 1.38, .06, .41, bronze);
  } else if (theme === 'holiday') {
    box(faces, 0, .74, -6.05, .76, .32, .62, bronze);
    for (const [y,radius] of [[.86,.96],[1.37,.79],[1.86,.60],[2.28,.42]]) {
      for (let i = 0; i < 8; i++) {
        const point = angle => [radius * Math.cos(angle), y, -5.99 + radius * .36 * Math.sin(angle)];
        faces.push({points:[[0,y+.79,-5.99],point(i * TAU / 8),point((i + 1) * TAU / 8)],color:evergreen[i % evergreen.length]});
      }
    }
    star(faces, 0, 3.06, -5.91, .235, '#fff3c1', '#e8ac58', 5);
    for (const [i,[x,y]] of [[-.66,1.06],[.64,1.13],[.13,1.28],[-.46,1.52],[.46,1.61],[-.29,1.99],[.24,2.11],[.05,2.56]].entries()) {
      rounded(faces, x, y, -5.62, .18, .19, .16, i % 2 ? cherry : bronze);
    }
    for (const [x,y,w,h] of [[-1.11,.73,.39,.35],[.98,.67,.43,.25],[1.34,.70,.31,.30]]) {
      box(faces, x, y, -5.88, w, h, .40, x<0 ? cherry : evergreen);
      box(faces, x, y, -5.87, .06, h + .015, .42, linen);
    }
    if(withDoor)for(let i=decorStart;i<faces.length;i++)faces[i]={...faces[i],points:faces[i].points.map(([x,y,z])=>[x-3.1,y,z])};
    for (const [i,[x,y,z,radius]] of holidayLights.entries()) {
      if (i < 19) box(faces, x, y + .055, z - .065, .54, .064, .055, evergreen);
      const color = holidayBulbs[i % holidayBulbs.length];
      const size = radius * .95;
      rounded(faces, x, y, z - .014, size, size * 1.23, size, [color[3],color[2],color[1]]);
    }
  } else if(theme==='rooftop'||theme==='sunset'){
    for(const x of[-4.8,-2.4,0,2.4,4.8])box(faces,x,2.1,-6.18,.045,2.8,.05,bronze);
    for(const y of[.8,3.5])box(faces,0,y,-6.18,9.7,.07,.07,bronze);
    for(const x of[-3.8,3.8]){box(faces,x,.64,-5.9,.68,.6,.58,charcoal);for(const offset of[-.22,0,.22])rounded(faces,x+offset,1.15,-5.9,.22,.8,.22,olive);}
  } else if(theme==='greenhouse'){
    box(faces,0,2.18,-6.43,9.6,2.75,.09,['#2d2447','#2d2447','#2d2447']);
    for(const x of[-4.8,-1.5,1.5,4.8])box(faces,x,2.15,-6.29,.035,2.8,.04,brass);
    for(const y of[.78,3.5])box(faces,0,y,-6.29,9.65,.045,.05,brass);
    for(const [i,[x,y,z,r]] of celestialLights.entries()){
      box(faces,x,(3.49+y)/2,z-.1,.014,3.49-y,.014,brass);
      star(faces,x,y,z-.03,r*.9,'#e5c18a','#a99161',i%3===0?5:4);
    }
    const disc=(x,y,z,r,color)=>faces.push({color,points:Array.from({length:28},(_,i)=>[x+Math.cos(i*TAU/28)*r,y+Math.sin(i*TAU/28)*r,z])});
    disc(0,3.18,-5.82,.28,'#f7dba3');disc(.13,3.25,-5.81,.245,'#2d2447');
    for(const x of[-3.3,3.3]){box(faces,x,.79,-5.91,.65,.15,.5,brass);star(faces,x,1.17,-5.76,.23,'#ebd5fa','#a28bc0',5);}
   } else if(theme==='aurora'){
    box(faces,0,2.18,-6.48,9.6,2.75,.08,['#102839','#102839','#102839']);
    for(let i=0;i<16;i++){const x=(i-7.5)*.6;star(faces,x,2.2+(i*7%13)*.085,-6.23,.025,'#e0f7ee','#8ebcbf');}
    for(const side of[-1,1]){
      faces.push({color:'#315368',points:[[side*1.6,.8,-6.21],[side*3.5,1.85,-6.21],[side*4.8,.8,-6.21]]});
      faces.push({color:'#bdd5d8',points:[[side*3.1,1.62,-6.2],[side*3.5,1.85,-6.2],[side*3.8,1.6,-6.2],[side*3.5,1.66,-6.2]]});
    }
    for(const x of[-4.8,-1.5,1.5,4.8])box(faces,x,2.15,-6.16,.035,2.75,.04,brass);
    box(faces,0,3.51,-6.16,9.65,.045,.05,brass);
  } else if(theme==='tropical'){
    for(const side of[-1,1]){
      for(let i=0;i<7;i++)box(faces,side*(3.85-i*.035),.8+i*.3,-6.1,.12,.34,.1,walnut);
      for(let leaf=0;leaf<6;leaf++){
        const a=(leaf-2.5)*.62,dx=Math.sin(a)*1.1,dy=Math.cos(a)*.5;
        faces.push({color:leaf%2?'#576b58':'#74866b',points:[[side*3.64,2.85,-6.02],[side*(3.64+dx*.5),2.85+dy*.5+.15,-6.02],[side*(3.64+dx),2.85+dy-.3,-6.02],[side*(3.64+dx*.46),2.85+dy*.4,-6.02]]});
      }
    }
    for(const x of[-4.8,-1.5,1.5,4.8])box(faces,x,2.15,-5.98,.045,2.75,.045,wood);
    box(faces,0,3.5,-5.98,9.65,.07,.07,wood);
  }

  if(['aurora','rooftop','tropical','sunset'].includes(theme))faces.push(...windowMask(theme));
  if(withDoor&&theme==='speakeasy')for(let i=decorStart;i<faces.length;i++)faces[i]={...faces[i],points:faces[i].points.map(([x,y,z])=>[x+3.05,y,z])};
  return faces;
}

const themedBackbars = Object.fromEntries(barThemes.map(({id}) => [id, backbar(id)]));

function counter(x, z, width, depth) {
  box(room, x, .59, z, width - .13, 1.18, depth - .13, trim);
  box(room, x, 1.21, z, width, .15, depth, wood);
}

for (const side of [-1,1]) {
  for (let section = 0; section < 5; section++) counter(side * 2.78, -3.56 + section * 1.08, 1.05, 1.08);
}
counter(0, 1.92, 6.61, 1.24);
for (let i = -7; i <= 7; i++) box(room, i * .42, .64, 2.50, .055, .84, .055, wood);
export const TABLE_LAMPS = [[-2.78,-2.95],[2.78,-2.95],[0,1.92]];
export const LAMP_HIDE_MS=250;
export const LAMP_VISIBLE=TABLE_LAMPS.map(()=>1);
export function lampVisibilityAt(motion,now){
  const t=clamp((now-motion.startedAt)/LAMP_HIDE_MS,0,1),ease=t*t*(3-2*t);
  return motion.to.map((value,i)=>mix(motion.from[i],value,ease));
}
export function tableLampVisibility(games=[]){
  const trays=games.filter(game=>!['invited','ended'].includes(game.phase)).map(game=>shellTrayPosition(game.seats));
  return TABLE_LAMPS.map(([x,z])=>trays.some(([tx,tz])=>tz===1.92?Math.abs(tx-x)<1.05&&Math.abs(tz-z)<.65:Math.abs(tx-x)<.65&&Math.abs(tz-z)<1.05)?0:1);
}
export function flatMagicAnchor(seats){
 const [x,y]=seats.reduce((sum,i)=>[sum[0]+SEATS[i][0]/seats.length,sum[1]+SEATS[i][1]/seats.length],[0,0]);
 return {left:`${50+(x-50)*.8}%`,top:`${44+(y-44)*.85}%`};
}
export function flatTableAnchor([x,z]){
  if(z===1.92)return {left:`${50+x/5.56*100}%`,top:'calc(100% + 9px)'};
  return {left:x<0?'-9px':'calc(100% + 9px)',top:`calc(${24+(z+2.95)/4.87*76}% + 6px)`};
}

const firstPersonWalls = [];
const wallDetails = [];
for (const side of [-1,1]) {
  const wall = barMaterials.sideWall;
  box(firstPersonWalls, side * 6.45, 1.9, .18, .15, 3.8, 13.5, wall);
  box(wallDetails, side * 6.31, .46, .18, .13, .92, 13.5, trim);
  for (const z of [-3.4,0,3.4]) {
    box(wallDetails, side * 6.31, 1.35, z, .10, 2.7, .07, wood);
    rounded(wallDetails, side * 6.18, 2.18, z, .24, .40, .36, amber);
  }
}
box(firstPersonWalls, 0, 1.9, 6.93, 13, 3.8, .15, barMaterials.entryWall);
box(wallDetails, 0, .48, 6.78, 13, .96, .15, trim);
box(wallDetails, 0, 1.34, 6.79, 1.3, 2.68, .26, wood);

function cutDoorway(polygons){
 const clip=(points,axis,limit,low)=>points.flatMap((p,i)=>{const q=points[(i+1)%points.length],inside=low?p[axis]<=limit:p[axis]>=limit,next=low?q[axis]<=limit:q[axis]>=limit;if(inside===next)return inside?[p]:[];const t=(limit-p[axis])/(q[axis]-p[axis]),edge=p.map((v,j)=>v+(q[j]-v)*t);return inside?[p,edge]:[edge];});
 return polygons.flatMap(face=>{
  if(face.points.some(p=>p[2]>-5.35))return [face];
  const left=clip(face.points,0,-1.06,true),right=clip(face.points,0,1.06,false),top=clip(clip(clip(face.points,0,-1.06,false),0,1.06,true),1,2.7,false);
  return [left,right,top].filter(points=>points.length>=3).map(points=>({...face,points}));
 });
}
const secretWalls=cutDoorway(walls),secretRoomBase=cutDoorway(room);
const secretBackbars=Object.fromEntries(barThemes.map(({id})=>[id,cutDoorway(backbar(id,true))]));

export function secretDoorGeometry(theme,progress){
 const faces=[];
 box(faces,0,1.35,-7.65,2.12,2.7,.08,['#171312','#100e0d','#171312']);
 for(const side of[-1,1]){box(faces,side*1.08,1.35,-6.75,.08,2.7,1.8,barMaterials.trim);box(faces,side*1.08,1.35,-5.82,.07,2.7,.14,brass);}
 box(faces,0,.015,-6.75,2.12,.03,1.8,barMaterials.trim);box(faces,0,2.72,-6.75,2.12,.06,1.8,barMaterials.trim);
 for(const side of[-1,1]){
  const angle=progress*Math.PI*.485,yaw=side*angle,cx=side*(.99-.49*Math.cos(angle)),cz=-5.88+.49*Math.sin(angle);
  const panel=(u,y,w,h,palette,offset=.07,depth=.035)=>box(faces,cx+u*Math.cos(yaw)+offset*Math.sin(yaw),y,cz-u*Math.sin(yaw)+offset*Math.cos(yaw),w,h,depth,palette,yaw);
  box(faces,cx,1.3,cz,.98,2.6,.09,barMaterials.trim,yaw);
  if(theme==='izakaya'){
   panel(0,1.3,.82,2.36,linen);for(const u of[-.27,0,.27])panel(u,1.3,.025,2.38,wood,.1);for(const y of[.72,1.3,1.88])panel(0,y,.84,.025,wood,.1);
  }else if(theme==='speakeasy'){
   panel(0,1.3,.8,2.33,barMaterials.upholstery);for(const u of[-.32,.32])panel(u,1.3,.025,2.3,brass,.1);for(const y of[.25,2.35])panel(0,y,.66,.025,brass,.1);panel(0,1.3,.035,.65,brass,.1);
  }else if(theme==='holiday'){
   panel(0,1.3,.8,2.34,barMaterials.upholstery);panel(0,1.3,.04,2.36,brass,.1);panel(0,1.82,.82,.04,cherry,.11);for(const u of[-.17,.17])panel(u,1.9,.25,.1,cherry,.11);
  }else if(theme==='rooftop'){
   panel(0,1.3,.8,2.35,barMaterials.rearWall);for(const u of[-.36,.36])panel(u,1.3,.018,2.38,brass,.1);for(const y of[.3,1.3,2.3])panel(0,y,.74,.018,brass,.1);
  }else if(theme==='sunset'){
   panel(0,1.3,.8,2.35,barMaterials.rearWall);for(const u of[-.34,.34])panel(u,1.3,.02,2.35,brass,.1);for(const y of[.4,.85,1.3,1.75,2.2])panel(0,y,.7,.025,brass,.1);
  }else if(theme==='aurora'){
   panel(0,1.3,.8,2.34,barMaterials.rearWall);for(const u of[-.34,.34])panel(u,1.3,.022,2.34,brass,.1);for(const y of[.5,1.3,2.1])panel(0,y,.68,.02,brass,.1);
  }else if(theme==='tropical'){
   panel(0,1.3,.8,2.34,wood);for(const u of[-.28,-.14,0,.14,.28])panel(u,1.3,.025,2.3,brass,.1);for(const y of[.3,.6,.9,1.2,1.5,1.8,2.1,2.3])panel(0,y,.72,.022,barMaterials.trim,.12);
  }else if(theme==='greenhouse'){
   panel(0,1.3,.8,2.34,barMaterials.rearWall);for(const u of[-.34,.34])panel(u,1.3,.02,2.34,brass,.1);for(const y of[.2,2.4])panel(0,y,.7,.02,brass,.1);
   const start=faces.length;star(faces,0,1.83,0,.18,'#f8d99d','#bd9860',5);for(let i=start;i<faces.length;i++)faces[i].points=faces[i].points.map(([u,y,z])=>[cx+u*Math.cos(yaw)+(.11+z)*Math.sin(yaw),y,cz-u*Math.sin(yaw)+(.11+z)*Math.cos(yaw)]);
  }else{
   for(const y of[.66,1.94]){panel(0,y,.76,1.1,wood);panel(0,y,.58,.9,barMaterials.trim,.1);}
  }
  panel(-side*.37,1.3,.025,.38,brass,.14);
  for(const y of[.65,1.95])box(faces,side*.99,y,-5.82,.045,.17,.06,brass);
 }
 box(faces,0,2.67,-5.82,2.14,.07,.12,brass);
 if(theme==='holiday')for(const x of[-.75,-.4,0,.4,.75])rounded(faces,x,2.88,-5.86,.25,.15,.16,x===0?cherry:evergreen);
 else if(theme==='sunset')star(faces,0,2.87,-5.8,.14,'#ffdda7','#c69567',8);
 else if(theme==='greenhouse')star(faces,0,2.89,-5.8,.18,'#f8d99d','#bd9860',5);
 else box(faces,0,2.83,-5.88,.54,.08,.06,theme==='rooftop'?brass:barMaterials.lamp);
 return faces;
}

function chair(faces, i, angle = 0) {
  const [x,z] = barSeats[i];
  const yaw = facingBar([x,z]) + angle;
  box(faces, x, .28, z, .33, .54, .34, trim, yaw);
  box(faces, x, .58, z, .75, .15, .72, i === 11 ? brass : olive, yaw);
  box(faces, x - Math.sin(yaw) * .35, .79, z - Math.cos(yaw) * .35, .75, .30, .10, i === 11 ? brass : olive, yaw);
}
const chairs = barSeats.map((_, seat) => {
  const faces = [];
  chair(faces, seat);
  return faces;
});

const skin = ['#f3c8a8','#dca68a','#bb856d'];

function heldGlass(faces, x, y, z, person, yaw = 0, scale = 1) {
  const drink = DRINKS.find(item => item.id === person.drinkId);
  if (!drink) return;
  const fill = drinkLevel(person.seconds, person.unlimited, (person.drinkMinutes ?? drink.minutes) * 60).fill;
  const wine = drink.id === 'wine', beer = drink.id === 'beer';
  const height = (wine ? .28 : beer ? .40 : .36) * scale;
  const width = (beer ? .27 : .24) * scale;
  const rim = .024 * scale;
  const base = y + (wine ? .11 * scale : 0);
  const offset = (side, forward) => [x + Math.cos(yaw)*side + Math.sin(yaw)*forward, z - Math.sin(yaw)*side + Math.cos(yaw)*forward];
  const glass = ['#f0dfc4','#bcae9b','#8a847d'];
  const liquid = [drink.color, drink.color, drink.color];
  box(faces, x, y, z, width, rim, width, glass, yaw);
  if (wine) box(faces, x, (y+base)/2, z, .038*scale, base-y, .038*scale, glass, yaw);
  if (fill > 0) {
    const level = (height - 2 * rim) * fill;
    box(faces, x, base + rim + level/2, z, width - rim, level, width - rim, liquid, yaw);
    if (beer) box(faces, x, base + rim + level, z, width - rim, rim, width - rim, ['#f8eac9','#eedcb4','#e2cfa7'], yaw);
  }
  for (const side of [-1,1]) {
    const [cx,cz] = offset(side * width / 2, 0);
    box(faces, cx, base + height, cz, rim, rim, width, glass, yaw);
    for (const end of [-1,1]) {
      const [ex,ez] = offset(side * width / 2, end * width / 2);
      box(faces, ex, base + height / 2, ez, rim, height, rim, glass, yaw);
    }
    const [rx,rz] = offset(0, side * width / 2);
    box(faces, rx, base + height, rz, width, rim, rim, glass, yaw);
    box(faces, rx, base, rz, width, rim, rim, glass, yaw);
  }
  if (beer) {
    const [hx,hz] = offset(width / 2 + .035*scale, 0);
    box(faces, hx, base + height * .56, hz, .045*scale, height * .41, .08*scale, glass, yaw);
  }
}

function avatar(faces, pose, outfit, person) {
  const { position: [x,z], yaw, rise, stride } = pose;
  const point = (side, ahead) => [x + Math.cos(yaw)*side + Math.sin(yaw)*ahead, z - Math.sin(yaw)*side + Math.cos(yaw)*ahead];
  const rightHand = -1;
  const trousers = ['#555468','#403f53','#343346'];
  for (const side of [-1,1]) {
    const [footX,footZ] = point(side * .16, mix(.25, side * stride * .19, rise));
    box(faces, footX, mix(.42, .24, rise), footZ, .23, mix(.29, .45, rise), .29, trousers, yaw);
    box(faces, footX, mix(.29, .08, rise) + Math.max(0, side * stride) * .11, footZ, .24, .16, .34, trim, yaw);
    const holding = side === rightHand && !!person.drinkId;
    const [armX,armZ] = point(side * .37, holding ? .12 + stride * .025 : -side * stride * .09);
    rounded(faces, armX, 1 + rise * .22, armZ, .25, .29, .24, outfit);
    const handY = (holding ? .95 : .79) + rise * .22;
    rounded(faces, armX, handY, armZ, .18, .26, .18, skin);
    if (holding) {
      const [glassX,glassZ] = point(rightHand * .46, .22 + stride * .025);
      heldGlass(faces, glassX, handY - .09, glassZ, person, yaw, 1.08);
    }
  }
  rounded(faces, x, 1 + rise * .24, z, AVATAR_BODY_WIDTH, .67, .52, outfit, yaw);
}

function projection(width, height, eye, yaw, pitch, zoom, verticalOffset=0) {
  const sin = Math.sin(yaw), cos = Math.cos(yaw);
  const tilt = Math.sin(pitch), level = Math.cos(pitch);
  const focal = Math.min(width * zoom, height * 1.57);
  const camera = ([x,y,z]) => {
    x -= eye[0]; y -= eye[1]; z -= eye[2];
    const forward = x * sin + z * cos;
    return [z * sin - x * cos, y * level - forward * tilt, forward * level + y * tilt];
  };
  const centerY = height * .52 + 8 + verticalOffset;
  const screen = ([x,y,depth]) => [width / 2 + x * focal / depth, centerY - y * focal / depth, depth];
  return {camera, screen, focal, lens:{eye, yaw:[sin,cos], pitch:[tilt,level], projection:[2*focal/width,2*focal/height,1-2*centerY/height]}};
}

// Clip polygons against the near plane so the view can move between chairs.
function clip(points) {
  const near = .24;
  return points.flatMap((current, i) => {
    const previous = points[(i + points.length - 1) % points.length];
    const inFront = current[2] >= near;
    if (inFront === (previous[2] >= near)) return inFront ? [current] : [];
    const t = (near - previous[2]) / (current[2] - previous[2]);
    const edge = [mix(previous[0], current[0], t), mix(previous[1], current[1], t), near];
    return inFront ? [edge, current] : [edge];
  });
}

export function shellTrayPosition(seats) {
  const positions=seats.map(seat=>{
    const [x,z]=barSeats[seat];
    return z>1.5?[Math.max(-2.7,Math.min(2.7,x)),1.92]:[x<0?-2.78:2.78,Math.max(-5.1,Math.min(1.9,z))];
  });
  const center=[positions.reduce((sum,p)=>sum+p[0],0)/positions.length,positions.reduce((sum,p)=>sum+p[1],0)/positions.length];
  return center;
}

const magicSeatCenter=seats=>seats.map(i=>barSeats[i]).reduce((sum,p)=>[sum[0]+p[0]/seats.length,sum[1]+p[1]/seats.length],[0,0]);
export function magicTrayPosition(seats) {
 const center=magicSeatCenter(seats);
 const target=seats[0]===11?[0,0]:shellTrayPosition(seats);
 const distance=Math.hypot(target[0]-center[0],target[1]-center[1])||1;
 return [center[0]+(target[0]-center[0])*1.6/distance,center[1]+(target[1]-center[1])*1.6/distance];
}

export function magicBoardViewer(round){
 const [x,z]=magicSeatCenter(round.seats),anchor=magicTrayPosition(round.seats);
 const yaw=Math.atan2(x-anchor[0],z-anchor[1]),cameraYaw=Math.atan2(THIRD_EYE[0]-anchor[0],THIRD_EYE[2]-anchor[1]);
 const delta=Math.atan2(Math.sin(cameraYaw-yaw),Math.cos(cameraYaw-yaw));
 const tilt=Math.max(-Math.PI/6,Math.min(Math.PI/6,delta));
 const distance=Math.hypot(x-anchor[0],z-anchor[1]);
 return [anchor[0]+Math.sin(yaw+tilt)*distance,2.4+distance*Math.tan(Math.PI/6),anchor[1]+Math.cos(yaw+tilt)*distance];
}

export function magicBoardPoint(anchor,u,v,rise=0,offset=0,viewer){
  u*=.72;v*=.72;
  const toward=viewer||[anchor[0]*1.4,anchor[1]===1.92?4.6:anchor[1]];
  const spatial=toward.length===3,dx=toward[0]-anchor[0],dz=toward[spatial?2:1]-anchor[1],distance=Math.hypot(dx,dz)||1;
  const nx=dx/distance,nz=dz/distance,dy=spatial?toward[1]-2.4:0,total=spatial?Math.hypot(distance,dy):1;
  const tilt=spatial?dy/total:.36,level=spatial?distance/total:.93;
  return [anchor[0]+u*nz+(v*tilt+offset*level)*nx,2.4+rise-v*level+offset*tilt,anchor[1]-u*nx+(v*tilt+offset*level)*nz];
}
function magicCard(faces,anchor,pose,viewer,boardScale=1) {
  const scale=pose.scale*boardScale,cos=Math.cos(pose.flip),sin=Math.sin(pose.flip);
  const point=(u,v,offset=0)=>magicBoardPoint(anchor,pose.u*boardScale+u*scale,pose.v*boardScale+v*scale*cos-offset*sin,pose.rise+v*scale*sin,offset*cos,viewer);
  const quad=(u,v,w,h,color,offset=.004)=>faces.push({points:[point(u-w/2,v-h/2,offset),point(u+w/2,v-h/2,offset),point(u+w/2,v+h/2,offset),point(u-w/2,v+h/2,offset)],color});
  quad(0,0,.23,.34,'#ece1c9',0);
  quad(0,0,.23,.34,'#594564',-.005);
  quad(0,0,.19,.30,'#f8efdc');
  const ink=pose.card%2?'#ad3948':'#292723';
  // Geometric pips and rank strokes are world polygons, so they share depth and perspective.
  const pip=(u,v,r)=>{
    const type=pose.card%4;
    if(type===2){
      // Three separate round lobes keep clubs distinct from the pointed spade at mobile scale.
      for(const [cx,cy] of [[0,-.46],[-.43,.13],[.43,.13]])faces.push({points:Array.from({length:16},(_,i)=>{const a=i*TAU/16;return point(u+(cx+Math.cos(a)*.43)*r,v+(cy+Math.sin(a)*.43)*r,.007);}),color:ink});
      faces.push({points:[[-.14,.1],[.14,.1],[.23,.87],[-.23,.87]].map(([a,b])=>point(u+a*r,v+b*r,.007)),color:ink});
      return;
    }
    const shape=type===3?[[0,-1],[.65,0],[0,1],[-.65,0]]:type===1?[[0,-.35],[.4,-.7],[.8,-.25],[.65,.2],[0,.9],[-.65,.2],[-.8,-.25],[-.4,-.7]]:type===0?[[0,-.9],[.7,-.1],[.6,.4],[.2,.45],[.15,.8],[-.15,.8],[-.2,.45],[-.6,.4],[-.7,-.1]]:[[0,-.8],[.35,-.6],[.3,-.2],[.7,-.3],[.8,.1],[.4,.4],[.15,.2],[.15,.8],[-.15,.8],[-.15,.2],[-.4,.4],[-.8,.1],[-.7,-.3],[-.3,-.2],[-.35,-.6]];
    faces.push({points:shape.map(([a,b])=>point(u+a*r,v+b*r,.007)),color:ink});
  };
  pip(0,.035,.085);
  const stroke=(ax,ay,bx,by)=>{
    const length=Math.hypot(bx-ax,by-ay),dx=-(by-ay)/length*.0055,dy=(bx-ax)/length*.0055;
    faces.push({points:[point(ax+dx,ay+dy,.009),point(bx+dx,by+dy,.009),point(bx-dx,by-dy,.009),point(ax-dx,ay-dy,.009)],color:ink});
  };
  if(pose.card<4){stroke(-.028,-.075,0,-.132);stroke(0,-.132,.028,-.075);stroke(-.018,-.095,.018,-.095);}
  else{stroke(-.023,-.132,-.023,-.075);stroke(-.023,-.103,.025,-.132);stroke(-.023,-.103,.025,-.075);}

}

export function dicePose(game,now,reduced=false){
 const rolling=game.phase==='rolling',t=Math.max(0,Math.min(1,(now-(game.revealAt-DICE_ROLL_MS))/DICE_ROLL_MS));
 const settle=game.phase==='revealed'?(reduced?1:Math.max(0,Math.min(1,(now-game.endedAt)/350))):0;
 const value=game.answer||1,angles=({1:[0,0],2:[Math.PI/2,0],3:[0,-Math.PI/2],4:[0,Math.PI/2],5:[-Math.PI/2,0],6:[0,Math.PI]})[value];
 const spin=rolling&&!reduced?(1-Math.pow(1-t,3))*TAU*3:0;
 return {pitch:-.25+spin+angles[0]*settle,yaw:-.35+spin*.6666666667+angles[1]*settle,rise:rolling&&!reduced?Math.sin(t*Math.PI)*.3:0};
}
function diceMesh(faces,game,x,z,now,reduced,worldYaw=0){
 const local=[],pose=dicePose(game,now,reduced);
 const mappings=[(u,v)=>[u,v,.246],(u,v)=>[-u,v,-.246],(u,v)=>[.246,v,-u],(u,v)=>[-.246,v,u],(u,v)=>[u,.246,-v],(u,v)=>[u,-.246,v]];
 for(const [face,value] of[1,6,3,4,2,5].entries()){
  const result=game.phase==='revealed',winner=result&&game.answer===value,map=mappings[face];
  local.push({color:winner?'#ffe0a0':result?'#bdbbb5':'#f1e4ce',points:[[-.24,-.24],[.24,-.24],[.24,.24],[-.24,.24]].map(([u,v])=>map(u,v))});
  if(winner)for(const [u,v,w,h] of[[0,-.22,.44,.018],[0,.22,.44,.018],[-.22,0,.018,.44],[.22,0,.018,.44]])local.push({color:'#c8903e',points:[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>map(u+a*w/2,v+b*h/2).map(n=>n*1.005))});
  const dots=value===1?[[0,0]]:value===2?[[-1,-1],[1,1]]:value===3?[[-1,-1],[0,0],[1,1]]:value===6?[[-1,-1],[-1,0],[-1,1],[1,-1],[1,0],[1,1]]:[[-1,-1],[-1,1],[1,-1],[1,1],...(value===5?[[0,0]]:[])];
  for(const [u,v] of dots)local.push({color:winner?'#793c23':result?'#827e76':'#503644',points:Array.from({length:8},(_,i)=>{const a=i*TAU/8;return mappings[face](u*.115+Math.cos(a)*.028,v*.115+Math.sin(a)*.028).map(n=>n*1.01);})});
 }
 for(const face of local)faces.push({...face,points:face.points.map(([u,v,w])=>{
  const py=v*Math.cos(pose.pitch)-w*Math.sin(pose.pitch),pz=v*Math.sin(pose.pitch)+w*Math.cos(pose.pitch),yaw=worldYaw+pose.yaw;
  return [x+u*Math.cos(yaw)+pz*Math.sin(yaw),1.6+pose.rise+py,z-u*Math.sin(yaw)+pz*Math.cos(yaw)];
 })});
}
export function shellCupPosition(seats,slot,arc=0){
  const [x,z]=shellTrayPosition(seats);
  return z===1.92?[x+(slot-1)*.42,z+arc*.5]:[x+arc*.5,z+(slot-1)*.42];
}

function shellCup(faces,x,z,front,reveal){
  const tilt=reveal?(front?-.35:Math.sign(x)*.35):0;
  const roll=reveal?(front?-.48:.48):0;
  const baseY=reveal?1.69:1.34;
  const baseX=x+(reveal?(front?.12:-Math.sign(x)*.22):0),baseZ=z+(reveal?(front?-.22:.12):0);
  const point=(radius,y,i)=>{
    const a=i*TAU/8,dx=Math.cos(a)*radius,dz=Math.sin(a)*radius;
    if(front){
      const rx=dx*Math.cos(roll)-y*Math.sin(roll),ry=dx*Math.sin(roll)+y*Math.cos(roll);
      return [baseX+rx,baseY+ry*Math.cos(tilt)-dz*Math.sin(tilt),baseZ+ry*Math.sin(tilt)+dz*Math.cos(tilt)];
    }
    const ry=y*Math.cos(roll)-dz*Math.sin(roll),rz=y*Math.sin(roll)+dz*Math.cos(roll);
    return [baseX+dx*Math.cos(tilt)-ry*Math.sin(tilt),baseY+dx*Math.sin(tilt)+ry*Math.cos(tilt),baseZ+rz];
  };
  const ring=(r,y)=>Array.from({length:8},(_,i)=>point(r,y,i));
  const bottom=ring(.145,0),top=ring(.105,.32),inner=ring(.112,.015),ceiling=ring(.076,.285);
  for(let i=0;i<8;i++){
    const j=(i+1)%8;
    faces.push({points:[bottom[i],top[i],top[j],bottom[j]],color:i<4?'#e1b77d':'#8f5d34'});
    faces.push({points:[bottom[i],bottom[j],inner[j],inner[i]],color:'#b47a46'});
    faces.push({points:[inner[i],inner[j],ceiling[j],ceiling[i]],color:'#49301f'});
  }
  faces.push({points:top,color:'#b47a46'},{points:ceiling.slice().reverse(),color:'#49301f'});
}

export function paintBar(context, width, height, view, people, ownPose, pitch = FIRST_PERSON_PITCH, depthRenderer = null, theme = barThemes[0], ambientTime = 0, shellScene = {}) {
  const first = view === 'first';
  const [x,z] = ownPose.position;
  const eye=[x,1.76+ownPose.rise*.05,z];
  const {camera, screen, focal, lens} = first
    ? projection(width,height,eye,ownPose.yaw,pitch,.67)
    : projection(width,height,THIRD_EYE,Math.PI,THIRD_PITCH,1.39);

  const faces = shellScene.secretDoor?[...secretRoomBase,...secretBackbars[theme.id]]:[...room,...themedBackbars[theme.id]];
  const magics=(shellScene.magics||(shellScene.magic?[shellScene.magic]:[])).filter(r=>r.phase!=='ended');
  const lampVisibility=shellScene.lampVisibility||tableLampVisibility([...(shellScene.games||[]),...magics.map(r=>({seats:r.seats}))]);
  for(const [i,[x,z]] of TABLE_LAMPS.entries()){
    const scale=lampVisibility[i];if(scale<=.001)continue;
    const start=faces.length;
    box(faces,x,1.40,z,.07,.24,.07,brass);
    rounded(faces,x,1.62,z,.45,.25,.43,amber);
    if(scale<1)for(let j=start;j<faces.length;j++)faces[j]={...faces[j],points:faces[j].points.map(([px,py,pz])=>[x+(px-x)*scale,1.28+(py-1.28)*scale,z+(pz-z)*scale])};
  }
  chairs.forEach((geometry, seat) => {
    const angle = people.find(person => person.seat === seat)?.chairAngle;
    if (angle) chair(faces, seat, angle);
    else faces.push(...geometry);
  });
  const visible = (polygons, project = camera) => polygons.map(({points, color}) => {
    const corners = clip(points.map(project)).map(screen);
    const depth = corners.reduce((sum, corner) => sum + corner[2], 0) / corners.length;
    return {corners,color,depth};
  }).filter(({corners}) => corners.length >= 3).sort((a,b) => b.depth - a.depth);
  function drawFaces(polygons) {
    for (const {corners,color} of polygons) {
      context.beginPath();
      corners.forEach(([px,py], i) => i === 0 ? context.moveTo(px,py) : context.lineTo(px,py));
      context.closePath();
      context.fillStyle = color;
      context.fill();
    }
  }
  if(shellScene.secretDoor){
    const progress=secretDoorProgress([...(shellScene.departures||[]),...(shellScene.arrivals||[])],shellScene.now);
    faces.push(...secretDoorGeometry(theme.id,progress));
  }
  const rear=shellScene.secretDoor?secretWalls:walls;
  const wallFaces = first ? [...rear, ...firstPersonWalls] : rear;
  const details = first ? wallDetails : [];
  const geometry = [floor, wallFaces, details, faces].map(layer => layer.map(face => {
    const color = theme.colors[face.color];
    return color ? { ...face, color } : face;
  }));
  const foreground = geometry[3];
  if (theme.id === 'holiday') {
    for (const [i,[x,y,z,radius]] of holidayLights.entries()) {
      const colors = holidayBulbs[i % holidayBulbs.length];
      const brightness = .5 + .5 * Math.cos(ambientTime * TAU / (2300 + i % 4 * 310) + i * 2.39);
      const level = Math.round(brightness * 4);
      star(foreground, x, y, z + .063, radius * (.64 + .66 * brightness), colors[level], colors[Math.max(0,level - 1)]);
    }
  }

  foreground.push(...windowBackdrop(theme.id,ambientTime,!!shellScene.secretDoor));

  if(theme.id==='greenhouse')for(const [i,[x,y,z,r]] of celestialLights.entries()){
    const colors=celestialBulbs[i%2],brightness=.5+.5*Math.cos(ambientTime*TAU/(2600+i%4*420)+i*1.73),level=Math.round(brightness*4);
    star(foreground,x,y,z+.02,r*(.65+.5*brightness),colors[level],colors[Math.max(0,level-1)],i%3===0?5:4);
  }

  for(const game of shellScene.games||[]) {
    const [x,z]=shellTrayPosition(game.seats);
    box(foreground,x,1.31,z,z===1.92?1.48:.55,.035,z===1.92?.55:1.48,['#684631','#503622','#37281e']);
    if(game.kind==='dice'){const center=magicSeatCenter(game.seats);diceMesh(foreground,game,x,z,shellScene.now,shellScene.reducedMotion,Math.atan2(center[0]-x,center[1]-z));continue;}
    const elapsed=shellScene.now-game.startedAt;
    for(const {cup,x:slot,y:arc} of shellPositions(game.seed,game.phase==='revealed'?SHELL_SHUFFLE_MS:elapsed)) {
      const reveal=(game.phase==='revealed'&&Math.round(slot)===game.answer)||(elapsed<900&&game.previewCup===cup);
      const [cx,cz]=shellCupPosition(game.seats,slot,arc);
      shellCup(foreground,cx,cz,z===1.92,reveal);
      if(reveal)rounded(foreground,cx,1.415,cz,.15,.15,.15,['#ffb1b8','#e44761','#a62b4c']);
    }
  }
  for(const magic of magics){
    const anchor=magicTrayPosition(magic.seats);
    const viewer=magicBoardViewer(magic);
    for(const pose of magicCardLayout(magic,shellScene.now,shellScene.reducedMotion))magicCard(foreground,anchor,pose,viewer,1.35);
  }
  for (const person of people) {
    if (!first || !person.mine) avatar(foreground, person.pose, avatarOutfit(person.id, person.gender), person);
  }
  if (depthRenderer?.draw(geometry.flat(), lens, context.canvas.width, context.canvas.height)) {
    context.clearRect(0,0,width,height);
  } else {
    const background = context.createLinearGradient(0,0,0,height);
    background.addColorStop(0, theme.background[0]);
    background.addColorStop(1, theme.background[1]);
    context.fillStyle = background;
    context.fillRect(0,0,width,height);
    drawFaces(geometry.flatMap(layer => visible(layer)));
  }

  for (const [i,[x,z]] of first ? [] : TABLE_LAMPS.entries()) {
    if(lampVisibility[i]<=.001)continue;
    const point = camera([x,1.62,z]);
    if (point[2] < .55) continue;
    const [px,py,depth] = screen(point);
    const radius = Math.min(60, 360 / depth);
    const glow = context.createRadialGradient(px,py,0,px,py,radius);
    glow.addColorStop(0, theme.glow + Math.round(80*lampVisibility[i]).toString(16).padStart(2,'0'));
    glow.addColorStop(1, theme.glow + '00');
    context.fillStyle = glow;
    context.fillRect(px - radius, py - radius, radius * 2, radius * 2);
  }

  const me = people.find(person => person.mine);
  if (first && me?.drinkId) {
    const hand = [];
    rounded(hand, .64, -.55, 1.17, .23, .26, .26, skin);
    heldGlass(hand, .72, -.48, 1.27, me, 0, .73);
    drawFaces(visible(hand, point => point));
  }

  const markers = barSeats.map(([seatX,seatZ], seat) => {
    const person = people.find(item => item.seat === seat);
    if (first && person?.mine) return null;
    const pose = person?.pose;
    const [px,pz] = pose?.position ?? [seatX,seatZ];
    if(pose?.secretWalking&&pz<-6.1)return null;
    const markerHeight = first
      ? pose ? 1.66 + pose.rise * .24 : .72
      : MARKER_HEIGHT + (pose?.rise ?? 0) * .3;
    const point = camera([px, markerHeight, pz]);
    if (point[2] < .55) return null;
    const [left,top,depth] = screen(point);
    if (left < 20 || left > width - 20 || top < 18 || top > height - 19) return null;
    let facingAngle;
    if (!first && seat === 11 && person?.mine) {
      const [aheadX,aheadY] = screen(camera([px + Math.sin(pose.yaw), markerHeight, pz + Math.cos(pose.yaw)]));
      facingAngle = facingIndicatorAngle(aheadX - left, aheadY - top);
    }
    return {left,top,depth,facingAngle,secretWalking:!!pose?.secretWalking,portraitSize:pose?.secretWalking?AVATAR_BODY_WIDTH*focal/depth*1.15:first&&pose?AVATAR_BODY_WIDTH*focal/depth:null};
  });
  markers.shells=(shellScene.games||[]).map(game=>{
    const [x,z]=shellTrayPosition(game.seats),point=camera([x,1.55,z]);
    if(point[2]<.55)return null;
    const [left,top]=screen(point);
    const cups=(game.kind==='dice'?[0,1]:[0,1,2]).map(slot=>{const [cx,cz]=game.kind==='dice'?[x+(slot-.5)*.56,z]:shellCupPosition(game.seats,slot);const [left,top]=screen(camera([cx,game.kind==='dice'?1.87:1.65,cz]));return {left,top};});
    const [actionX,actionY]=screen(camera([x,1.28,z]));
    return left>15&&left<width-15&&top>15&&top<height-15?{left,top,cups,action:{left:actionX,top:actionY}}:null;
  });
  markers.magics={};
  for(const magic of magics){
    const anchor=magicTrayPosition(magic.seats),viewer=magicBoardViewer(magic),scale=1.35;
    const marker=(u,v)=>{const p=camera(magicBoardPoint(anchor,u*scale,v*scale,magic.phase==='revealed'?.37:0,.01,viewer));if(p[2]<.24)return null;const [left,top]=screen(p);return left>0&&left<width&&top>0&&top<height?{left,top}:null;};
    const point=marker(0,0),edges=[[-.7,-.55],[.7,-.55],[.7,.55],[-.7,.55]].map(([u,v])=>marker(u,v)).filter(Boolean);
    const corners=magicCardCorners(magic,shellScene.now).map(([u,v,rise,offset])=>{const p=camera(magicBoardPoint(anchor,u*scale,v*scale,rise,offset,viewer));if(p[2]<.24)return null;const [left,top]=screen(p);return {left,top};}).filter(Boolean);
    const cardBounds=corners.length?{left:Math.min(...corners.map(p=>p.left)),right:Math.max(...corners.map(p=>p.left)),top:Math.min(...corners.map(p=>p.top)),bottom:Math.max(...corners.map(p=>p.top))}:null;
    const results=magic.answers?magicCardLayout(magic,shellScene.now).map(pose=>{const p=camera(magicBoardPoint(anchor,pose.u*scale,(pose.v-.17*pose.scale)*scale,pose.rise,.01,viewer));if(p[2]<.24)return null;const [left,top]=screen(p);return {left,top};}):[];
    const bounds=magic.phase==='invited'&&point?{left:point.left-28,right:point.left+28,top:point.top-24,bottom:point.top+24}:edges.length?{left:Math.min(...edges.map(p=>p.left)),right:Math.max(...edges.map(p=>p.left)),top:Math.min(...edges.map(p=>p.top)),bottom:Math.max(...edges.map(p=>p.top))}:null;
    const rows=magic.phase==='choosing'?[-.21,.21].map(v=>marker(-.67,v)):[];
    markers.magics[magic.id]={point,bounds,cardBounds,rows,results};
    if(magic.id===shellScene.magic?.id){markers.magic=point;markers.magicBounds=bounds;markers.magicRows=rows;}
  }
  if(shellScene.magicOffer){const [x,z]=magicTrayPosition(shellScene.magicOffer),p=camera([x,2.4,z]);if(p[2]>.24){const [left,top]=screen(p);if(left>35&&left<width-35&&top>40&&top<height-30)markers.magicOffer={left,top};}}
  return markers;
}

export function paintSecretRoom(context,width,height,people,depthRenderer,scene={}){
 const eye=[0,3.5,5.7];
 const {camera,screen,lens}=projection(width,height,eye,scene.yaw??Math.PI,scene.pitch??-.43,1.19,Math.min(28,height*.075));
 const faces=[];
 const walnut=['#604735','#453126','#2c211c'],velvet=['#805352','#634043','#452c32'],gold=['#c8a36b','#9a784b','#705239'];
 box(faces,0,-.08,0,8,.15,8,['#302724','#261e1b','#211a18']);
 box(faces,0,2,-3.0,8,4,.12,['#45332b','#382820','#291e1b']);
 for(const x of [-3.7,3.7])box(faces,x,2,0,.12,4,6,['#352a25','#2b211e','#241c19']);
 for(let x=-3.5;x<3.6;x+=.7){box(faces,x,.55,-2.90,.60,.92,.04,walnut);box(faces,x,.98,-2.86,.55,.025,.03,gold);}
 // A framed night window and velvet curtains make a small lounge rather than another public bar.
 box(faces,0,2.23,-2.86,3.1,1.8,.04,gold);box(faces,0,2.23,-2.81,2.95,1.65,.04,['#142329','#142329','#142329']);
 for(let i=0;i<13;i++){
  const x=-1.35+i*.22,h=.18+(i*7%9)*.055;
  box(faces,x,1.43+h/2,-2.77,.19,h,.025,['#233039','#233039','#233039']);
  for(let j=0;j<3;j++)if((i+j)%3!==0)box(faces,x,1.48+j*.12,-2.744,.025,.035,.01,['#d4b37c','#d4b37c','#d4b37c']);
 }
 box(faces,0,2.23,-2.73,.035,1.65,.02,gold);box(faces,0,2.23,-2.73,2.95,.035,.02,gold);
 for(const side of [-1,1])for(let fold=0;fold<5;fold++)rounded(faces,side*(1.78+fold*.16),1.98,-2.68,.19,2.8,.15,fold%2?velvet:['#754b4b','#56343a','#3e282e']);
 rounded(faces,0,.025,.1,4.8,.035,3.5,['#6c4c43','#50362f','#3c2925']);rounded(faces,0,.048,.1,4.5,.012,3.2,['#96744f','#77583f','#59402d']);rounded(faces,0,.061,.1,4.36,.012,3.06,['#573b36','#573b36','#573b36']);
 rounded(faces,0,1.27,0,1.85,.045,1.48,gold);rounded(faces,0,1.32,0,1.8,.08,1.43,walnut);
 box(faces,0,.65,0,.3,1.3,.3,walnut);rounded(faces,0,.08,0,1,.08,.8,walnut);
 for(const [i,p] of people.entries()){
  const side=i===0?-1:1,x=side*1.4;
  rounded(faces,x,.47,0,1.0,.25,1.02,velvet);rounded(faces,side*1.89,.93,0,.23,.95,1.08,velvet);
  for(const z of [-.51,.51])rounded(faces,x,.7,z,.98,.3,.18,velvet);
  for(const z of [-.32,0,.32])rounded(faces,side*1.74,1.04,z,.03,.045,.045,gold);
  for(const z of [-.35,.35])box(faces,x,.2,z,.12,.4,.12,walnut);
  const pose={position:[x,0],yaw:i===0?Math.PI/2:-Math.PI/2,rise:0,stride:0};avatar(faces,pose,avatarOutfit(p.id,p.gender),{...p,seconds:1200});
 }
 for(const x of [-2.7,2.7]){
  rounded(faces,x,.07,-1.55,.48,.10,.48,gold);box(faces,x,1,-1.55,.045,1.9,.045,gold);
  rounded(faces,x,1.98,-1.55,.58,.42,.58,['#e3bf85','#bd935c','#8d6944']);rounded(faces,x,1.74,-1.55,.38,.04,.38,gold);
 }
 rounded(faces,0,1.43,-.57,.18,.21,.18,['#cdb287','#a38459','#806143']);rounded(faces,0,1.56,-.57,.055,.08,.055,['#ffe6b4','#f5cc89','#dbac61']);
 const liveGames=scene.games||[];
 for(const game of liveGames){if(game.kind==='dice'){diceMesh(faces,game,0,0,scene.now,scene.reducedMotion);continue;}for(const {cup,x:slot,y:arc} of shellPositions(game.seed,game.phase==='revealed'?SHELL_SHUFFLE_MS:scene.now-game.startedAt)){
  const cx=(slot-1)*.42,cz=arc*.5,reveal=game.phase==='revealed'&&Math.round(slot)===game.answer||scene.now-game.startedAt<900&&game.previewCup===cup;
  shellCup(faces,cx,cz,true,reveal);if(reveal)rounded(faces,cx,1.415,cz,.15,.15,.15,['#ffb1b8','#e44761','#a62b4c']);
 }}
 const magics=(scene.magics||(scene.magic?[scene.magic]:[])).filter(r=>r.phase!=='ended');
 const anchor=r=>r.personal?[r.seats[0]===0?-.65:.65,0]:[0,0];
 const viewer=()=>eye;
 const boardScale=2.2;
 for(const magic of magics)for(const pose of magicCardLayout(magic,scene.now,scene.reducedMotion))magicCard(faces,anchor(magic),pose,viewer(magic),boardScale);
 if(depthRenderer?.draw(faces,lens,context.canvas.width,context.canvas.height))context.clearRect(0,0,width,height);
 else{context.fillStyle='#211b1a';context.fillRect(0,0,width,height);const polys=faces.map(f=>({...f,corners:clip(f.points.map(camera)).map(screen)})).filter(f=>f.corners.length>=3).sort((a,b)=>b.corners.reduce((s,p)=>s+p[2],0)/b.corners.length-a.corners.reduce((s,p)=>s+p[2],0)/a.corners.length);for(const f of polys){context.beginPath();f.corners.forEach(([x,y],i)=>i?context.lineTo(x,y):context.moveTo(x,y));context.closePath();context.fillStyle=f.color;context.fill();}}
 const project=p=>{const point=camera(p);if(point[2]<.24)return null;const [left,top]=screen(point);return {left,top};};
 const markers=Object.fromEntries(magics.map(r=>{
  const point=(u,v)=>project(magicBoardPoint(anchor(r),u*boardScale,v*boardScale,r.phase==='revealed'?.37:0,.01,viewer(r))),edges=[[-.7,-.55],[.7,-.55],[.7,.55],[-.7,.55]].map(([u,v])=>point(u,v)).filter(Boolean);
  const corners=magicCardCorners(r,scene.now).map(([u,v,rise,offset])=>project(magicBoardPoint(anchor(r),u*boardScale,v*boardScale,rise,offset,viewer(r)))).filter(Boolean);
  const cardBounds=corners.length?{left:Math.min(...corners.map(p=>p.left)),right:Math.max(...corners.map(p=>p.left)),top:Math.min(...corners.map(p=>p.top)),bottom:Math.max(...corners.map(p=>p.top))}:null;
  const results=r.answers?magicCardLayout(r,scene.now).map(pose=>project(magicBoardPoint(anchor(r),pose.u*boardScale,(pose.v-.17*pose.scale)*boardScale,pose.rise,.01,viewer(r)))):[];
  const bounds=edges.length?{left:Math.min(...edges.map(p=>p.left)),right:Math.max(...edges.map(p=>p.left)),top:Math.min(...edges.map(p=>p.top)),bottom:Math.max(...edges.map(p=>p.top))}:null;
  return [r.id,{point:point(0,0),bounds,cardBounds,results,rows:r.phase==='choosing'?[-.21,.21].map(v=>point(-.67,v)):[]}];
 }));
 const magicRows=markers[scene.magic?.id]?.rows||[];
 return {magics:markers,magicRows,people:people.map((_,i)=>project([i===0?-1.4:1.4,1.64,0])),shells:liveGames.map(game=>({...project([0,1.55,0]),action:project([0,1.34,0]),cups:(game.kind==='dice'?[0,1]:[0,1,2]).map(i=>project([game.kind==='dice'?(i-.5)*.56:(i-1)*.42,game.kind==='dice'?1.87:1.65,0]))}))};
}
