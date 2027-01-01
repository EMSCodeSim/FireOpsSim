import {unitPosition,pointById,defaultPoint} from './tactics.js';
// Presentation-only animation. Gameplay rules/clock are unchanged.
const ids=['e1','t1','e2','m1'];
export const stations={e1:[-7.9,6.05],t1:[2.3,10.5],e2:[-15,10.5],m1:[7.7,6.05]};
const counts={e1:3,t1:4,e2:3,m1:2};
const staging={e1:[-5.4,8.25],t1:[3.65,9.88],e2:[-10.4,10],m1:[8,8.2]};
const clamp=x=>Math.max(0,Math.min(1,x)),lerp=(a,b,t)=>t===1?b:t===0?a:a+(b-a)*t;
const smooth=t=>(t=clamp(t),t*t*(3-2*t));
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function crewTarget(id,role,j,state=null){let i=ids.indexOf(id),point=pointById(state?.targets?.[id])||defaultPoint(role),p=point?.xyz||staging[id];if(role==='Available'&&state){let pos=unitPosition(state,id);if(pos&&(pos[0]!==stations[id][0]||pos[1]!==stations[id][1]))p=[pos[0]+1.7,pos[1]+2.10]}return [p[0]+(j%2)*.46+i*.12,p[1]+Math.floor(j/2)*.54]}
function route(a,b){if(dist(a,b)<.01)return [a,b];let points=[a];if(a[1]<-5.25){let side=a[0]<-.5?-5.8:4.85;points.push([side,a[1]],[side,2.4])}else if(a[1]<2.1){points.push([a[0],2.4])}if(b[1]<-5.25){let side=b[0]<-.5?-5.8:4.85;points.push([side,2.4],[side,b[1]])}else if(b[1]<2.1){points.push([b[0],2.4])}points.push(b);return points.filter((p,i)=>!i||dist(p,points[i-1])>.01)}
export function samplePath(points,progress){let lengths=[],total=0;for(let i=1;i<points.length;i++){let len=dist(points[i-1],points[i]);lengths.push(len);total+=len}if(!total)return {x:points[0][0],y:points[0][1],heading:0};if(progress>=1){let a=points.at(-2),b=points.at(-1);return{x:b[0],y:b[1],heading:Math.atan2(-(b[0]-a[0]),b[1]-a[1])}}let s=clamp(progress)*total;for(let i=0;i<lengths.length;i++){if(s<=lengths[i]||i===lengths.length-1){let [a,b]=[points[i],points[i+1]],f=lengths[i]?clamp(s/lengths[i]):0;return{x:lerp(a[0],b[0],f),y:lerp(a[1],b[1],f),heading:Math.atan2(-(b[0]-a[0]),b[1]-a[1])}}s-=lengths[i]}return{x:points.at(-1)[0],y:points.at(-1)[1],heading:0}}
const duration=pts=>Math.min(4500,Math.max(600,pts.slice(1).reduce((n,p,i)=>n+dist(p,pts[i]),0)*240));
function makeTrack(points,t,ms){return{points,start:t,ms}}
function at(track,t){const p=track.ms===0?1:clamp((t-track.start)/track.ms);return {...samplePath(track.points,smooth(p)),progress:p,moving:p<1}}
export function createAnimator(available,reduced=false){let current=null,track={},trucks={},rescue=null,rescueLeg='',lastFrame=null;
 function update(state,t){if(state!==current){current=state;track={};trucks={};rescue=null;rescueLeg='';lastFrame=null}
  const frame={trucks:[],people:[],hose:{attack:0,water:0},lines:[],rescue:null,waterActive:false,animating:false};
  for(let id of ids){if(!available(state,id))continue;
   let destination=unitPosition(state,id)||stations[id];
   if(!trucks[id]){let incoming=(id==='e2'||id==='m1')&&!reduced;trucks[id]=makeTrack(incoming?[[id==='e2'?29:27,destination[1]],destination]:[destination,destination],t,incoming?3000:0);trucks[id].incoming=incoming}
   let trk=trucks[id];
   if(dist(trk.points.at(-1),destination)>.01){let current=at(trk,t),p=[current.x,current.y],pts=[p,[p[0],9.05],[destination[0],9.05],destination].filter((p,i,a)=>!i||dist(p,a[i-1])>.01);trucks[id]=makeTrack(pts,t,reduced?0:Math.max(1800,duration(pts)));trucks[id].incoming=trk.incoming&&current.moving;trk=trucks[id]}
   let truck=at(trk,t);if(!truck.moving)trk.incoming=false;frame.trucks.push({id,...truck});frame.animating||=truck.moving;
   let role=state.crews[id],lineProgress=0;for(let j=0;j<counts[id];j++){let k=id+j,to=crewTarget(id,role,j,state);
    if(!track[k]){let p=truck.moving?[truck.x+1.7+(j%2)*.4,truck.y+2.16+Math.floor(j/2)*.5]:crewTarget(id,'Available',j,state);track[k]={role,track:makeTrack([p,p],t,0),waiting:truck.moving}}
    let tr=track[k];if(truck.moving&&(trk.incoming||role==='Available')){tr.waiting=true;continue}
    if(tr.waiting||tr.role!==role||dist(tr.track.points.at(-1),to)>.01){let p=tr.waiting?[truck.x+1.7+(j%2)*.4,truck.y+2.16+Math.floor(j/2)*.5]:[at(tr.track,t).x,at(tr.track,t).y],pts=route(p,to);tr.track=makeTrack(pts,t,reduced?0:duration(pts));tr.role=role;tr.waiting=false}
    let pos=at(tr.track,t);frame.people.push({id,j,role,...pos,step:pos.moving?(t/540+j*.4)%1:0});frame.animating||=pos.moving;
    if(role==='Attack'||role==='Water supply'||role==='Exposure protection'){let key=role==='Water supply'?'water':'attack';frame.hose[key]=Math.max(frame.hose[key],pos.progress);lineProgress=Math.max(lineProgress,pos.progress)}
   }
   if(role==='Attack'||role==='Water supply'||role==='Exposure protection'){const point=pointById(state.targets?.[id])||defaultPoint(role);if(point)frame.lines.push({id,role,progress:lineProgress,truck:[truck.x,truck.y],target:point.xyz,active:!state.commandBoard?.teams[id]?.relief})}
  }
  if(state.flags.search){if(!rescue){let pts=[[.08,2.15],[.08,3.22],[6.4,3.22]];rescue=makeTrack(pts,t,reduced?0:3500);rescueLeg='search'}
   if(state.flags.medical&&rescueLeg!=='medical'){let p=at(rescue,t);rescue=makeTrack([[p.x,p.y],[6.4,3.22],[6.4,5.1],[unitPosition(state,'m1')[0]+.35,unitPosition(state,'m1')[1]+2.10]],t,reduced?0:3500);rescueLeg='medical'}let p=at(rescue,t);frame.rescue={...p,transferred:rescueLeg==='medical'};frame.animating||=p.moving;
  }
  frame.waterActive=frame.lines.some(l=>l.role!=='Water supply'&&l.progress>.96&&l.active!==false)&&state.water>0&&state.fire>5&&!state.ended;lastFrame=frame;return frame;
 }
 return {update};
}
export function hosePath(points,progress){let total=0,lens=[];for(let i=1;i<points.length;i++){let a=points[i-1],b=points[i],d=Math.hypot(...b.map((x,j)=>x-a[j]));lens.push(d);total+=d}let remaining=total*clamp(progress),out=[points[0]];for(let i=0;i<lens.length&&remaining>0;i++){if(remaining>=lens[i]){out.push(points[i+1]);remaining-=lens[i]}else{let p=remaining/lens[i];out.push(points[i].map((x,j)=>lerp(x,points[i+1][j],p)));break}}return out}

