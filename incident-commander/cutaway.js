// Presentation-only 3D schematic of the six modeled compartments.
import {Mesh,multiply,look,perspective,firefighter,program,partVert,partFrag} from './renderer.js';
import {ROOMS,roomObservable,roomById} from './incident-model.js';
export const layout={west:{x:-4.5,y:.55,w:4.25,d:3.9,center:[-2.35,2.5]},east:{x:.25,y:.55,w:4.25,d:3.9,center:[2.35,2.5]},rear:{x:-4.5,y:-4.45,w:9,d:3.8,center:[0,-2.5]}};
export const known=(s,r)=>roomObservable(s.inspections,r)||!!s.interior.reports[r.id];
const rng=n=>{let x=Math.sin(n*231.73+7.1)*38199.721;return x-Math.floor(x)};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const crewOffset={e1:-.48,e2:.45,t1:0},crewNames={e1:'E1',e2:'E2',t1:'T1'};
const location=(r,id)=>{let c=layout[r.zone].center,off=crewOffset[id]||0;return [c[0]+off,c[1]+.6]};
const hall=[0,0];
function pathPoints(from,to){let a=from||[0,4.7],b=to;return [a,[a[0],0],hall,[b[0],0],b].filter((p,i,arr)=>!i||Math.hypot(p[0]-arr[i-1][0],p[1]-arr[i-1][1])>.01)}
function at(points,p){let lengths=points.slice(1).map((q,i)=>Math.hypot(q[0]-points[i][0],q[1]-points[i][1]));let rest=clamp(p)*lengths.reduce((a,b)=>a+b,0);for(let i=0;i<lengths.length;i++){if(rest<=lengths[i])return lerp(points[i],points[i+1],rest/(lengths[i]||1));rest-=lengths[i]}return points.at(-1)}
// The animator only consumes confirmed simulated positions, never queued orders.
export function createInteriorAnimator(reduced=false){let previous=null,tracks={};
 return {update(s,floor,t){if(s!==previous){tracks={};previous=s}let result=[];
 for(let [id,roomId] of Object.entries(s.interior.positions)){let r=roomById(roomId);if(!r)continue;let dest=location(r,id),track=tracks[id];if(!track||track.room!==r.id){let from=track&&track.floor===r.floor?at(track.path,(t-track.start)/track.ms):track?[0,0]:[0,4.7];let path=pathPoints(from,dest);track={room:r.id,floor:r.floor,path,start:t,ms:reduced?1:Math.min(2400,Math.max(650,path.length*450))};tracks[id]=track}
 if(r.floor!==floor)continue;let p=reduced?1:clamp((t-track.start)/track.ms),xy=at(track.path,p),relief=!!s.commandBoard.teams[id]?.relief,activity=s.interior.searchActivity[id],flow=s.interior.flow[id];
 if(activity?.room===r.id&&track.searchTurn!==activity.time){track.searchTurn=activity.time;track.searchAt=Math.max(t,track.start+track.ms)}
 let searchAge=t-(track.searchAt??-Infinity),searching=!relief&&!s.ended&&activity?.room===r.id&&s.crews[id]==='Search'&&p>=1&&(reduced||searchAge<2300),sweep=searching?(reduced?.5:clamp(searchAge/2300)):0,water=!relief&&!s.ended&&s.crews[id]==='Attack'&&flow?.room===r.id?flow.factor:0;
 let ahead=p<1?at(track.path,Math.min(1,p+.035)):layout[r.zone].center,heading=Math.atan2(ahead[0]-xy[0],ahead[1]-xy[1]);result.push({id,room:r.id,x:xy[0],y:xy[1],heading,moving:p<1,relief,role:s.crews[id],searching,sweep,water,searchProgress:activity?.room===r.id?activity.progress:0})}
 for(let id of Object.keys(tracks))if(!s.interior.positions[id]&&!s.interior.targets[id])delete tracks[id];return result}}
}
// Effects depict fictional game events only; no route or technique is a training prescription.
export function hoseFor(c,floor){if(c.role!=='Attack')return null;let entry=floor===2?[0,0]:[0,4.7],path=pathPoints(entry,[c.x,c.y]);return path.map((p,i)=>[p[0],p[1],i===path.length-1?.43:.10])}
export function waterParticles(c,t){if(c.moving||c.relief||!c.water)return [];let r=roomById(c.room),center=layout[r.zone].center,from=[c.x,c.y-.15,.49],to=[center[0],center[1]-.35,.26];if(Math.hypot(from[0]-to[0],from[1]-to[1])<.2)to[1]-=.65;let points=[];for(let i=0;i<Math.max(6,Math.ceil(c.water*34));i++){let p=(t*2.4+i/34)%1,xy=lerp(from,to,p);points.push([xy[0]+(rng(i+63)-.5)*p*.26,xy[1]+(rng(i+84)-.5)*p*.24,xy[2]+Math.sin(p*Math.PI)*.29,.16+p*.13,.83*(1-p*.35),4])}return points}
export function createExtractionAnimator(reduced=false){let previous=null,start=null,event=null;
 return{update(s,floor,t){if(previous!==s){previous=s;start=null;event=null}if(!s.flags.search||!s.interior.rescue)return {visible:false,status:''};if(event!==s.interior.rescue){event=s.interior.rescue;start=t}let room=roomById(event.room),upper=room.floor===2,elapsed=reduced?6000:Math.max(0,t-start),origin=layout[room.zone].center,leg=upper&&elapsed<2800?1:2,stage=elapsed>=6000?'exterior':leg===1?'upper':'lower',status=s.flags.medical?'Medical transfer recorded':stage==='exterior'?'Exterior transfer shown':'Occupant extraction replay';
 if(stage==='exterior')return{visible:floor===1,x:0,y:4.72,heading:0,status,complete:true};
 let points=stage==='upper'?pathPoints(origin,[0,0]):pathPoints(upper?[0,0]:origin,[0,4.72]),progress=stage==='upper'?elapsed/2800:(elapsed-(upper?2800:0))/(upper?3200:6000),xy=at(points,progress),ahead=at(points,Math.min(1,progress+.025));return{visible:floor===(stage==='upper'?2:1),x:xy[0],y:xy[1],heading:Math.atan2(ahead[1]-xy[1],ahead[0]-xy[0])-Math.PI/2,status,complete:false}
 }}
}
function extractionMesh(m,e,t){if(!e?.visible)return;let part=new Mesh();part.box(-.31,-.82,.38,.62,1.64,.10,'#e5a84b');for(let y of [-.90,.83]){part.tube([-.39,y,.41],[.39,y,.41],.045,.045,'#b4c4ce',9);part.tube([-.30,y,.43],[-.30,y,.24],.032,.032,'#a6b2b6',9);part.tube([.30,y,.43],[.30,y,.24],.032,.032,'#a6b2b6',9)}part.ball(0,-.43,.55,.18,.19,.115,'#bea493',0,6);part.box(-.23,-.23,.47,.46,.83,.14,'#50748a');part.box(-.19,.48,.47,.38,.23,.10,'#50748a');for(let y of [-1.12,1.12]){let f=new Mesh();firefighter(f,0,0,0,false,t/450,!e.complete);part.place(f.data,0,y,.06,y<0?Math.PI:0)}m.place(part.data,e.x,e.y,.04,e.heading)}
function couch(m,x,y){m.box(x,y,.13,1.9,.68,.36,'#667b7a');m.box(x,y+.53,.31,1.9,.18,.47,'#637477');for(let dx of [0,1.72])m.box(x+dx,y,.30,.18,.68,.33,'#778785');for(let dx of [.22,.99])m.box(x+dx,y+.06,.49,.69,.47,.12,'#97a49c')}
function bed(m,x,y){m.box(x,y,.11,1.55,2.12,.27,'#797067');m.box(x+.05,y+.06,.38,1.45,2.0,.22,'#b1bec2');m.box(x+.06,y+.57,.61,1.43,1.46,.10,'#778d9d');for(let dx of [.14,.79])m.box(x+dx,y+.15,.61,.55,.40,.13,'#d0d8d5');m.box(x-.04,y-.04,.15,1.63,.14,.72,'#846f59')}
function table(m,x,y){m.box(x,y,.63,1.15,.83,.13,'#a98b67');for(let dx of [.06,.99])for(let dy of [.06,.67])m.box(x+dx,y+dy,.1,.10,.10,.54,'#745f4f')}
function cabinet(m,x,y,w,d){m.box(x,y,.10,w,d,.77,'#9f9480');m.box(x-.025,y-.025,.86,w+.05,d+.05,.10,'#656967');for(let i=.10;i<w-.12;i+=.45)m.box(x+i,y+d,.57,.22,.028,.045,'#d2cab6')}
export function buildCutaway(s,floor,selected,crews=[],t=0,extraction=null,thermalMaterials=false){let m=new Mesh(),wall='#c9c5b6',edge='#8f9e9e',wood='#9c8262';
 m.box(-4.75,-4.75,-.3,9.5,9.5,.30,'#4c5962',11);
 for(let r of ROOMS.filter(r=>r.floor===floor)){let a=layout[r.zone],v=s.incident.rooms[r.id],isKnown=known(s,r),tone=isKnown?(v.fire>=35?'#88513b':v.smoke>=35?'#756b5d':wood):'#697582';m.box(a.x,a.y,0,a.w,a.d,.07,tone,13);
 if(isKnown){let x=a.x+.15,y=a.y+.15;for(let i=.3;i<a.w-.1;i+=.55)m.box(a.x+i,a.y+.05,.07,.018,a.d-.10,.007,'#74644f');if(r.zone==='rear'){cabinet(m,x,y,a.w>5?3.6:1.9,.58);table(m,.65,-2.5)}else if(floor===2){bed(m,x+.26,y+.25);cabinet(m,a.x+a.w-.55,y+.25,.39,1.2)}else if(r.zone==='west'){couch(m,x+.25,y+.25);table(m,x+.7,y+1.45)}else{table(m,x+.65,y+.7);cabinet(m,a.x+a.w-.66,y+.15,.53,1.8)}}
 let mark=selected===r.id?'#ffbd60':v.searched?'#6bc9aa':'#667e8c';for(let yy of [a.y,a.y+a.d-.065])m.box(a.x,yy,.08,a.w,.065,.06,mark);for(let xx of [a.x,a.x+a.w-.065])m.box(xx,a.y,.08,.065,a.d,.06,mark);
 }
 // Cut walls remain low on viewing sides, with door breaks and a stair core.
 m.box(-4.72,-4.70,.08,9.44,.19,1.65,wall,3);
 for(let x of [-4.72,4.53])m.box(x,-4.51,.08,.19,9.0,.72,wall,3);
 m.box(-4.72,4.48,.08,3.8,.19,.42,wall);m.box(.92,4.48,.08,3.8,.19,.42,wall);
 for(let [x,w] of [[-4.52,3.92],[.60,3.92]])m.box(x,-.66,.08,w,.14,.70,wall);for(let [x,w] of [[-4.52,1.52],[-1.68,1.68],[.10,1.58],[3.0,1.52]])m.box(x,.40,.08,w,.14,.55,wall)
 m.box(-.105,.55,.08,.21,3.9,.50,wall);
 m.box(-4.5,-.52,.01,9,1.04,.065,'#66757a',11);
 for(let i=0;i<8;i++)m.box(-.62+i*.155,-.47,.09,.15,.85,.07+i*.047,edge,11);
 // Window strips and room outlines; open top exposes each compartment.
 for(let xx of [-3.5,-.55,2.55])m.box(xx,-4.72,.76,1.14,.08,.52,'#7e9eac',7);
 for(let c of crews){
  let hose=hoseFor(c,floor);if(hose?.length>1){m.path(hose,.065,'#d6ae4f',13);let p=hose.at(-1);m.tube([p[0],p[1],p[2]],[p[0],p[1]-.23,p[2]+.01],.075,.04,'#94a9b3',9)}
  for(let j=0;j<2;j++){let local=new Mesh(),angle=c.searching?Math.sin(c.sweep*Math.PI*2+j)*.95:0,move=c.moving||c.searching;firefighter(local,0,0,j,false,t/450+j*.42,move&&!c.relief);if(c.searching)for(let k=0;k<local.data.length;k+=10)local.data[k+2]*=.74;if(thermalMaterials)for(let k=9;k<local.data.length;k+=10)local.data[k]=17;m.place(local.data,c.x+(j-.5)*.53+(c.searching?Math.sin(c.sweep*Math.PI*2+j)*.38:0),c.y+(j%2)*.29,.07,angle)}
  if(c.searching){let a=c.sweep*Math.PI*2,from=[c.x,c.y-.15,.54],end=[c.x+Math.sin(a)*1.12,c.y-Math.cos(a)*1.12,.1];m.tube(from,end,.015,.09,'#e2d6a0',8,8);m.ball(end[0],end[1],.12,.18,.18,.025,'#f0de9a',8,5)}
 }
 extractionMesh(m,extraction,t);
 return new Float32Array(m.data)
}
const vertex='attribute vec3 aPos,aNormal,aColor;attribute float aMat;uniform mat4 uVP;varying vec3 vN,vC,vP;varying float vM;void main(){vN=aNormal;vC=aColor;vP=aPos;vM=aMat;gl_Position=uVP*vec4(aPos,1.);}';
const fragment='precision mediump float;varying vec3 vN,vC,vP;varying float vM;void main(){vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.);float light=.57+.44*max(dot(n,normalize(vec3(-.5,-.4,1.))),0.);float noise=.94+.06*fract(sin(dot(floor(vP.xy*75.),vec2(12.9898,78.233)))*43758.54);gl_FragColor=vec4(vC*light*noise+vec3(.035,.047,.055),1.);}';
export function createCutaway(canvas){let gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'low-power'});if(!gl)return null;let mesh=program(gl,vertex,fragment),part=program(gl,partVert,partFrag),buf=gl.createBuffer(),pbuf=gl.createBuffer(),lost=false,anim=createInteriorAnimator(matchMedia('(prefers-reduced-motion: reduce)').matches),vp=null,extract=createExtractionAnimator(matchMedia('(prefers-reduced-motion: reduce)').matches);canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const attr=(p,n,size,stride,offset)=>{let l=gl.getAttribLocation(p,n);if(l>=0){gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,size,gl.FLOAT,false,stride,offset)}return l};
 const clear=ids=>ids.forEach(l=>{if(l>=0)gl.disableVertexAttribArray(l)});
 function project(x,y,z){if(!vp)return null;let p=[x,y,z,1],c=[0,1,2,3].map(row=>p.reduce((a,q,i)=>a+vp[i*4+row]*q,0));return[(c[0]/c[3]*.5+.5)*100,(.5-c[1]/c[3]*.5)*100]}
 return {draw(s,floor,selected,t,side){if(lost||gl.isContextLost())return null;let w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return null;let ratio=Math.min(devicePixelRatio||1,1.5);if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)}
 let eye=[(side?1:-1)*7.5,13.6,15.4],fov=w/h<1.1?.84:.70;vp=multiply(perspective(fov,w/h,.5,100),look(eye,[0,0,.25]));let crews=anim.update(s,floor,t),rescue=extract.update(s,floor,t);if(rescue.status&&!rescue.complete&&s.interior.rescue){const e=s.interior.rescue;crews=crews.filter(c=>!(c.id===e.crew&&c.room===e.room&&c.role==='Search'))}let v=buildCutaway(s,floor,selected,crews,reduced?0:t,rescue);
 gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.075,.12,.17,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.CULL_FACE);gl.useProgram(mesh);gl.uniformMatrix4fv(gl.getUniformLocation(mesh,'uVP'),false,vp);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,v,gl.DYNAMIC_DRAW);let ids=[attr(mesh,'aPos',3,40,0),attr(mesh,'aNormal',3,40,12),attr(mesh,'aColor',3,40,24),attr(mesh,'aMat',1,40,36)];gl.drawArrays(gl.TRIANGLES,0,v.length/10);clear(ids);
 let particles=[],time=reduced?0:t/1000;for(let [j,r] of ROOMS.filter(r=>r.floor===floor&&known(s,r)).entries()){let a=layout[r.zone],v=s.incident.rooms[r.id],sm=v.smoke/100,fi=v.fire/100;for(let i=0;i<Math.ceil(sm*25);i++){let f=(time*.19+rng(i+j*29))%1;particles.push([a.center[0]+(rng(i+17*j)-.5)*a.w*.55,a.center[1]+(rng(i+29*j+5)-.5)*a.d*.65,.40+f*2.1,.65+f*1.2,sm*.5*(1-f*.4),0])}if(fi>.05)for(let i=0;i<Math.ceil(fi*22);i++){let f=(time*.75+rng(i+18+j*24))%1;particles.push([a.center[0]+(rng(i+30*j)-.5)*1.3,a.center[1]+(rng(i+12*j+4)-.5)*1.1,.25+f*1.4,.45+fi*.55,fi*.9*(1-f*.4),1])}}
 for(let c of crews)particles.push(...waterParticles(c,time));
 particles.sort((a,b)=>Math.hypot(...b.slice(0,3).map((v,i)=>v-eye[i]))-Math.hypot(...a.slice(0,3).map((v,i)=>v-eye[i])));gl.useProgram(part);gl.uniformMatrix4fv(gl.getUniformLocation(part,'uVP'),false,vp);gl.uniform1f(gl.getUniformLocation(part,'uScale'),canvas.height/(2*Math.tan(fov/2)));gl.bindBuffer(gl.ARRAY_BUFFER,pbuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(particles.flat()),gl.DYNAMIC_DRAW);ids=[attr(part,'aPos',3,24,0),attr(part,'aInfo',3,24,12)];gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.drawArrays(gl.POINTS,0,particles.length);gl.depthMask(true);gl.disable(gl.BLEND);clear(ids);
 return {rescue:rescue.visible?{...rescue,point:project(rescue.x,rescue.y,.65)}:null,rescueStatus:rescue.status,rooms:ROOMS.filter(r=>r.floor===floor).map(r=>({id:r.id,point:project(...layout[r.zone].center,1.6)})),crews:crews.map(c=>({...c,label:crewNames[c.id]||c.id.toUpperCase(),point:project(c.x,c.y,1.45)}))}
 }}
}
