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

import {createAnimator,crewTarget,hosePath,stations} from '../incident-commander/motion.js';
const motionState=create(.5),anim=createAnimator(available),frame0=anim.update(motionState,0);assert.equal(frame0.trucks.length,2);assert.equal(frame0.people.length,7);assign(motionState,'e1','Attack');const walking=anim.update(motionState,100);assert(walking.people.some(p=>p.id==='e1'&&p.moving));assert.equal(walking.hose.attack,0);const mid=anim.update(motionState,1000);assert(mid.hose.attack>0&&mid.hose.attack<1);const atAttack=anim.update(motionState,5000);assert.equal(atAttack.hose.attack,1);assert(atAttack.waterActive);const arrivalCrew=atAttack.people.find(p=>p.id==='e1'&&p.j===0);assert.deepEqual([arrivalCrew.x,arrivalCrew.y],crewTarget('e1','Attack',0));
action(motionState,'aid');advance(motionState);advance(motionState);const dispatched=anim.update(motionState,6000);assert.equal(dispatched.trucks.length,4);assert(dispatched.trucks.find(p=>p.id==='e2').x>stations.e2[0]);assert(!dispatched.people.some(p=>p.id==='e2'));const parked=anim.update(motionState,9000);assert.equal(parked.trucks.find(p=>p.id==='e2').x,stations.e2[0]);assert(parked.people.some(p=>p.id==='e2'));motionState.flags.search=true;let rescue=anim.update(motionState,10000).rescue;assert(rescue.moving&&!rescue.transferred);assert(anim.update(motionState,14000).rescue.progress===1);motionState.flags.medical=true;rescue=anim.update(motionState,15000).rescue;assert(rescue.transferred&&rescue.moving);assert(!anim.update(motionState,19000).rescue.moving);
const reset=anim.update(create(),20000);assert.equal(reset.trucks.length,2);assert.equal(reset.rescue,null);const reduced=createAnimator(available,true).update(motionState,0);assert(!reduced.animating);assert.equal(reduced.hose.attack,1);assert.deepEqual(hosePath([[0,0,0],[4,0,0],[4,4,0]],.75).at(-1),[4,2,0]);console.log('PASS crew walking, apparatus arrival, animated hose, rescue transfer, reduced motion, reset.');
