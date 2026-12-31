// Crew POV follows confirmed positions from the fictional compartment simulation.
// Looking around is purely visual and never moves, assigns or scores a crew.
import {Mesh,multiply,look,perspective,firefighter,program,partVert,partFrag} from './renderer.js';
import {buildCutaway,createInteriorAnimator,layout,known,hoseFor,waterParticles} from './cutaway.js';
import {roomById,ROOMS} from './incident-model.js';
export function crewCameraStatus(s,id){let r=roomById(s.interior.positions[id]);if(!r)return{ready:false,room:null,status:s.interior.targets[id]?'Room order pending — advance the game clock.':'No confirmed interior position. Assign this crew to a room and advance time.'};return{ready:true,room:r,status:s.commandBoard.teams[id]?.relief?'Relief required · last reported location':s.crews[id]+' · '+r.name}}
export const PITCH_LIMIT=Math.PI*65/180;
export function clampPitch(pitch){return Math.max(-PITCH_LIMIT,Math.min(PITCH_LIMIT,Number.isFinite(pitch)?pitch:0))}
export function cameraPose(c,yaw=0,pitch=0){let bearing=(Number.isFinite(c.heading)?c.heading:0)+yaw,tilt=clampPitch(pitch),horizontal=Math.cos(tilt),eye=[c.x,c.y,1.08],forward=[Math.sin(bearing)*horizontal,Math.cos(bearing)*horizontal,Math.sin(tilt)];return{eye,forward,center:eye.map((v,i)=>v+forward[i]),bearing,pitch:tilt}}
 // Relative presentation index from the selected crew's current reported room.
 // Not a temperature, tenability or structural-failure prediction.
export function ceilingConditions(s,id){const r=roomById(s.interior.positions[id]);if(!r||!known(s,r))return null;const v=s.incident.rooms[r.id],smoke=Math.min(1,Math.max(0,v.smoke/100)),fire=Math.min(1,Math.max(0,v.fire/100)),heat=Math.min(1,fire*.9+smoke*.30);return{heat,smoke,label:heat>=.65?'High':heat>=.30?'Elevated':'Low'}}

// Only the selected crew's confirmed, settled compartment may contain a visible
// occupant. The same opaque geometry/depth testing applies in both views.
export const TIC_MATERIAL={crew:17,clothing:18,skin:19};
export function occupantForPOV(s,floor,own){
 if(!own||own.moving||own.relief||s.flags.search||s.occupant<=0||s.interior.positions[own.id]!==own.room||own.room!==s.incident.occupantRoom)return null;
 const r=roomById(own.room);if(!r||r.floor!==floor)return null;
 const a=layout[r.zone];return {x:a.center[0]+(r.zone==='rear'?-1.15:.9),y:a.center[1]-1.15};
}
function occupantMesh(m,p){
 const a=new Mesh(),cloth='#546775',skin='#a98d77',pants='#3e4b59',c=TIC_MATERIAL.clothing,k=TIC_MATERIAL.skin;
 a.ball(0,-.57,.24,.16,.19,.15,skin,k,7);
 a.ball(0,-.21,.23,.27,.34,.15,cloth,c,7);
 a.tube([-.20,-.36,.23],[-.40,-.03,.16],.085,.065,cloth,c,8);a.tube([.20,-.36,.23],[.37,-.05,.16],.085,.065,cloth,c,8);
 a.ball(-.40,.02,.15,.073,.10,.06,skin,k,6);a.ball(.37,.01,.15,.073,.10,.06,skin,k,6);
 for(let x of [-.14,.14]){a.tube([x,.06,.21],[x*1.5,.67,.13],.13,.085,pants,c,8);a.ball(x*1.5,.74,.14,.095,.16,.075,'#474a4c',c,6)}
 m.place(a.data,p.x,p.y,.06);
}
export function buildCrewWorld(s,floor,selected,others=[],t=0,own=null){
 const base=buildCutaway(s,floor,selected,others,t,null,true),m=new Mesh(),wall='#b8b2a4';
 // Floor-height walls extend the cutaway into a closed schematic interior.
 m.box(-4.72,-4.70,1.73,9.44,.19,.65,wall);
 for(let x of [-4.72,4.53])m.box(x,-4.51,.80,.19,9.0,1.58,wall);
 m.box(-4.72,4.48,.50,3.8,.19,1.88,wall);m.box(.92,4.48,.50,3.8,.19,1.88,wall);m.box(-.92,4.48,1.93,1.84,.19,.45,wall);
 for(let [x,w] of [[-4.52,3.92],[.60,3.92]])m.box(x,-.66,.78,w,.14,1.60,wall);
 for(let [x,w] of [[-4.52,1.52],[-1.68,1.68],[.10,1.58],[3.0,1.52]])m.box(x,.40,.63,w,.14,1.75,wall);
 for(let x of [-3.0,1.68])m.box(x,.40,1.92,1.32,.14,.46,wall);
 m.box(-.6,-.66,1.92,1.2,.14,.46,wall);m.box(-.105,.55,.58,.21,3.9,1.8,wall);
 m.box(-4.71,-4.70,2.38,9.42,9.4,.12,'#a4a198',20);
 // Ceiling fixtures and trim give the camera perceptible depth.
 for(let r of ROOMS.filter(r=>r.floor===floor&&known(s,r))){let a=layout[r.zone];m.box(a.center[0]-.34,a.center[1]-.15,2.29,.68,.30,.09,'#ccc5ac',8)}
 if(own){let line=hoseFor(own,floor);if(line?.length>1)m.path(line,.064,'#d6ae4f',13);if(!own.moving){let local=new Mesh();firefighter(local,0,0,1,false,t/450,own.searching&&!own.relief);for(let i=9;i<local.data.length;i+=10)local.data[i]=TIC_MATERIAL.crew;let pose=cameraPose(own),right=[Math.cos(pose.bearing),-Math.sin(pose.bearing)],p=[own.x+right[0]*.72+pose.forward[0]*.75,own.y+right[1]*.72+pose.forward[1]*.75];if(Math.abs(p[0])<4.3&&Math.abs(p[1])<4.3)m.place(local.data,p[0],p[1],.07,pose.bearing)}}
 const occupant=occupantForPOV(s,floor,own);if(occupant)occupantMesh(m,occupant);
 const result=new Float32Array(base.length+m.data.length);result.set(base);result.set(m.data,base.length);return result
}
const vs='attribute vec3 aPos,aNormal,aColor;attribute float aMat;uniform mat4 uVP;varying vec3 vP,vN,vC;varying float vM;void main(){vP=aPos;vN=aNormal;vC=aColor;vM=aMat;gl_Position=uVP*vec4(aPos,1.);}';
const fs='precision mediump float;varying vec3 vP,vN,vC;varying float vM;uniform vec3 uEye,uForward,uFirePos;uniform vec4 uRoomBounds;uniform float uSmoke,uFire,uLamp,uTime,uTIC,uCeilingHeat;void main(){vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.);vec3 d=vP-uEye;float dist=length(d);float beam=smoothstep(.63,.96,dot(normalize(d),normalize(uForward)));float lit=.26+.22*max(n.z,0.)+uLamp*beam*.95/(1.+dist*.22);float flicker=.86+.14*sin(uTime*9.);vec3 fire=vec3(1.,.35,.06)*uFire*flicker/(1.+dot(vP-uFirePos,vP-uFirePos)*.55);float ceiling=step(19.5,vM)*step(vM,20.5)*step(uRoomBounds.x,vP.x)*step(uRoomBounds.y,vP.y)*step(vP.x,uRoomBounds.z)*step(vP.y,uRoomBounds.w);float texture=clamp(.68+.15*sin(vP.x*3.2+vP.y*1.7)+.12*sin(vP.y*6.1-vP.x),.35,1.);float ceilingHeat=ceiling*uCeilingHeat*texture;if(uTIC>.5){float surface=dot(vC,vec3(.299,.587,.114));float shade=.62+.38*max(0.,dot(n,normalize(vec3(.35,.48,1.))));float hot=uFire/(1.+dot(vP-uFirePos,vP-uFirePos)*.42);float heat=clamp(.10+surface*.22+uSmoke*.10+hot*.85,0.,1.);if(vM>16.5&&vM<17.5)heat=max(heat,.53);if(vM>17.5&&vM<18.5)heat=max(heat,.64);if(vM>18.5&&vM<19.5)heat=max(heat,.82);heat=max(heat,ceilingHeat*.94);float gray=clamp(heat*shade,.02,1.);vec3 thermal=vec3(gray);float accent=max(vM<16.5?hot:0.,ceilingHeat);thermal=mix(thermal,vec3(1.,.57,.10),smoothstep(.40,.80,accent)*.95);float haze=clamp(dist*(.012+uSmoke*.023),0.,.25);gl_FragColor=vec4(mix(thermal,vec3(.21),haze),1.);return;}vec3 c=vC*lit+fire*.65;c=mix(c,c*.29+vec3(.09,.035,.015)*uFire,ceiling*clamp(uSmoke*texture+uCeilingHeat*.24,0.,.9));float overhead=smoothstep(1.2,2.35,vP.z);float fog=1.-exp(-dist*(.035+uSmoke*(.32+.42*overhead)));vec3 smoke=vec3(.16,.17,.17)+fire*.12;gl_FragColor=vec4(mix(c,smoke,clamp(fog,0.,.94)),1.);}';
const random=n=>{let x=Math.sin(n*229.47+17)*38199.721;return x-Math.floor(x)};
export function createCrewCamera(canvas){const gl=canvas.getContext('webgl',{alpha:false,antialias:true,powerPreference:'low-power'});if(!gl)return null;let geometry=program(gl,vs,fs),particles=program(gl,partVert,partFrag),buffer=gl.createBuffer(),pbuf=gl.createBuffer(),lost=false,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,anim=createInteriorAnimator(reduced);canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true});
 const attr=(p,n,size,stride,offset)=>{let l=gl.getAttribLocation(p,n);if(l>=0){gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,size,gl.FLOAT,false,stride,offset)}return l};const clear=ids=>ids.forEach(l=>{if(l>=0)gl.disableVertexAttribArray(l)});const uni=(p,n)=>gl.getUniformLocation(p,n);
 return{draw(s,id,yaw,lamp,t,thermal=false,pitch=0){if(lost||gl.isContextLost())return null;let stat=crewCameraStatus(s,id),w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return stat;let ratio=Math.min(devicePixelRatio||1,1.5);if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio)}gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.07,.10,.13,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);if(!stat.ready)return stat;
 let floor=stat.room.floor,all=anim.update(s,floor,t),c=all.find(x=>x.id===id);if(!c)return stat;let pose=cameraPose(c,yaw,pitch),fov=1.20,vp=multiply(perspective(fov,w/h,.045,40),look(pose.eye,pose.center)),time=reduced?0:t/1000,room=stat.room,data=s.incident.rooms[room.id],a=layout[room.zone],smoke=known(s,room)?data.smoke/100:0,fire=known(s,room)?data.fire/100:0,ceiling=ceilingConditions(s,id),mesh=buildCrewWorld(s,floor,room.id,all.filter(x=>x.id!==id),reduced?0:t,c);
 gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.CULL_FACE);gl.useProgram(geometry);gl.uniformMatrix4fv(uni(geometry,'uVP'),false,vp);gl.uniform3fv(uni(geometry,'uEye'),pose.eye);gl.uniform3fv(uni(geometry,'uForward'),pose.forward);gl.uniform3fv(uni(geometry,'uFirePos'),[...a.center,.2]);gl.uniform1f(uni(geometry,'uSmoke'),smoke);gl.uniform1f(uni(geometry,'uFire'),fire);gl.uniform1f(uni(geometry,'uLamp'),lamp?1:0);gl.uniform1f(uni(geometry,'uTime'),time);gl.uniform1f(uni(geometry,'uTIC'),thermal?1:0);gl.uniform1f(uni(geometry,'uCeilingHeat'),ceiling?.heat||0);gl.uniform4fv(uni(geometry,'uRoomBounds'),[a.x,a.y,a.x+a.w,a.y+a.d]);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.DYNAMIC_DRAW);let ids=[attr(geometry,'aPos',3,40,0),attr(geometry,'aNormal',3,40,12),attr(geometry,'aColor',3,40,24),attr(geometry,'aMat',1,40,36)];gl.drawArrays(gl.TRIANGLES,0,mesh.length/10);clear(ids);
 let ps=[];if(!thermal){for(let i=0;i<Math.ceil(fire*28);i++){let p=(time*.7+random(i))%1;ps.push([a.center[0]+(random(i+30)-.5)*1.4,a.center[1]+(random(i+50)-.5)*.85,.15+p*1.65,.42+fire*.55,fire*.82*(1-p*.45),1])}for(let i=0;i<Math.ceil(smoke*24);i++){let p=(time*.19+random(i+80))%1;ps.push([a.center[0]+(random(i+90)-.5)*a.w*.65,a.center[1]+(random(i+110)-.5)*a.d*.7,.75+p*1.52,.65+p*.9,smoke*(.18+p*.24),0])}for(let crew of all)ps.push(...waterParticles(crew,time));}ps.sort((a,b)=>Math.hypot(...b.slice(0,3).map((v,i)=>v-pose.eye[i]))-Math.hypot(...a.slice(0,3).map((v,i)=>v-pose.eye[i])));gl.useProgram(particles);gl.uniformMatrix4fv(uni(particles,'uVP'),false,vp);gl.uniform1f(uni(particles,'uScale'),canvas.height/(2*Math.tan(fov/2)));gl.bindBuffer(gl.ARRAY_BUFFER,pbuf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(ps.flat()),gl.DYNAMIC_DRAW);ids=[attr(particles,'aPos',3,24,0),attr(particles,'aInfo',3,24,12)];gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.drawArrays(gl.POINTS,0,ps.length);gl.depthMask(true);gl.disable(gl.BLEND);clear(ids);return{...stat,ceiling,pitch:pose.pitch,moving:c.moving,smoke:Math.round(smoke*100),fire:Math.round(fire*100),water:!!c.water,searching:c.searching,relief:c.relief}}
 }
}
