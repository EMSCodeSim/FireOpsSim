import assert from 'node:assert/strict';
import {create,action,assign,advance,finish,review,available,time} from '../incident-commander/engine.js';
for(let seed of [0,.25,.5,.75,.999]){
 const s=create(seed);assert(!available(s,'e2'));assert(!assign(s,'e2','Attack'));assert(!assign(s,'t1','Attack'));assert(!action(s,'unknown'));for(const id of ['command','size','aid','risk'])assert(action(s,id));assert(!action(s,'aid'));assert(assign(s,'e1','Attack'));assert(assign(s,'t1','Search'));advance(s);assert(!available(s,'e2'));advance(s);assert(available(s,'e2'));assert(assign(s,'e2','Water supply'));assert(assign(s,'m1','Medical care'));advance(s);assert(s.flags.search);assert(assign(s,'t1','Backup'));for(let i=0;i<10&&!s.ended;i++)advance(s);assert(s.ended);assert.equal(review(s).score,100);assert(!advance(s));assert(!assign(s,'e1','Available'));
}
const fail=create(.99);for(let i=0;i<20&&!fail.ended;i++)advance(fail);assert(fail.ended);assert.equal(review(fail).score,0);assert(fail.fire===100);assert(fail.time<=600);
const early=create();finish(early);assert(early.ended);assert.equal(review(early).score,0);assert.equal(time(90),'01:30');assert.equal(create().time,0);console.log('PASS First Due: five scenario seeds, resource arrival, invalid assignment, full completion, stalled failure, early review, reset.');


import {buildWorld} from '../incident-commander/renderer.js';
const modelState=create(.5), arrival=buildWorld(modelState,available);
action(modelState,'aid');advance(modelState);advance(modelState);assign(modelState,'e2','Water supply');assign(modelState,'e1','Attack');
const response=buildWorld(modelState,available);
for(const mesh of [arrival,response]){assert.equal(mesh.length%30,0);assert(mesh.length>100000);assert(mesh.every(Number.isFinite));}
assert(response.length>arrival.length);console.log('PASS WebGL scene mesh: arrival and response geometry.');
