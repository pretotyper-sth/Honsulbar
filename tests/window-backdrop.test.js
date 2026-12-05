import test from 'node:test';
import assert from 'node:assert/strict';
import {WINDOW_BOUNDS,windowBackdrop,clipWindowBackdrop,windowMask,SUNSET_DURATION_MS} from '../src/bar-scene.js';
const themes=['aurora','rooftop','tropical','sunset'];
test('all moving outdoor geometry stays inside the window and outside the open secret doorway throughout its cycle',()=>{
 const {left,right,bottom,top}=WINDOW_BOUNDS;
 for(const theme of themes)for(const time of[0,1900,7000,19000,45000,90000,180000,360000])for(const door of[false,true]){
  const mesh=windowBackdrop(theme,time,door);assert.ok(mesh.length,theme);
  for(const f of mesh){assert.ok(f.points.length>=3);for(const [x,y,z] of f.points){assert.ok(Number.isFinite(z));assert.ok(x>=left-1e-8&&x<=right+1e-8,theme);assert.ok(y>=bottom-1e-8&&y<=top+1e-8,theme);}
   if(door)assert.ok(f.points.every(p=>p[0]<=-1.06+1e-8)||f.points.every(p=>p[0]>=1.06-1e-8)||f.points.every(p=>p[1]>=2.7-1e-8),theme);
  }
 }
});
test('sky, stars, windows and water animate while each fresh visit begins at the same initial scene',()=>{
 for(const theme of themes){assert.notDeepEqual(windowBackdrop(theme,0),windowBackdrop(theme,7000),theme);assert.deepEqual(windowBackdrop(theme),windowBackdrop(theme,0));}
 const day=windowBackdrop('sunset',0).find(f=>f.color==='#ffdf9f'),night=windowBackdrop('sunset',SUNSET_DURATION_MS).find(f=>f.color==='#c77e83');
 const average=f=>f.points.reduce((sum,p)=>sum+p[1],0)/f.points.length;assert.ok(average(day)-average(night)>1);
});
test('clipping trims crossing polygons instead of moving the scene or drawing outside the frame',()=>{
 const clipped=clipWindowBackdrop([{color:'#fff',points:[[-9,-1,-6],[9,-1,-6],[9,9,-6],[-9,9,-6]]}]);
 assert.equal(clipped.length,1);assert.equal(clipped[0].points.length,4);
 assert.deepEqual(new Set(clipped[0].points.map(p=>p[0])),new Set([WINDOW_BOUNDS.left,WINDOW_BOUNDS.right]));
});

test('a solid aperture mask sits in front of outdoor geometry so perspective cannot expose it above the frame',()=>{
 for(const theme of themes){const masks=windowMask(theme),scene=windowBackdrop(theme,7000);assert.equal(masks.length,4);
  assert.ok(Math.min(...masks.flatMap(f=>f.points.map(p=>p[2])))>Math.max(...scene.flatMap(f=>f.points.map(p=>p[2]))));
  assert.ok(masks[0].points.every(p=>p[1]>=WINDOW_BOUNDS.top));assert.ok(masks[1].points.every(p=>p[1]<=WINDOW_BOUNDS.bottom));
 }
});

test('city sky is in front of the rear wall and behind the sun and skyline',()=>{
 for(const theme of ['rooftop','sunset']){const sky=windowBackdrop(theme,0).slice(0,5);assert.equal(sky.length,5);for(const f of sky)assert.ok(f.points.every(p=>p[2]>-6.47&&p[2]<-6.4));}
});
