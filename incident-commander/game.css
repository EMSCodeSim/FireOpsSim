import {createCutaway} from './cutaway.js';
import {PRIORITIES,POSTURES} from './command-model.js';
import {ROOMS,roomObservable,sideCondition,roomById} from './incident-model.js';
import {CREWS,ACTIONS,GOALS,create,available,action,assign,advance,finish,review,time,inspectSide,placeApparatus,setPlan,recordAccountability,reassess,assignRoom} from './engine.js';
import {createRenderer} from './renderer.js';
import {SIDES,POINTS,SPOTS,occupied,unitPosition,spotById,pointById,availablePoints} from './tactics.js';
import {crewTarget} from './motion.js';
import {createIncidentAudio} from './incident-audio.js';
const $=id=>document.getElementById(id);
for(let [id,opts] of [['planPrimary',PRIORITIES],['planSecondary',PRIORITIES],['planPosture',POSTURES]])for(let [value,label] of opts){let o=document.createElement('option');o.value=value;o.textContent=label;$(id).append(o)}
let state=create(),angle=0,zoom=1,selected=null,mode='crew',floor=1,selectedRoom='lw',interiorView='3d',cutawaySide=false,webglActive=false,markerPositions=[];const audio=createIncidentAudio();
let cutaway=null;try{cutaway=createCutaway($('cutawayCanvas'))}catch{}if(!cutaway)interiorView='map';
const canvas=$('scene'), ctx=canvas.getContext('2d');
let W=0,H=0,dpr=1;
let renderer=null;try{renderer=createRenderer(canvas,available)}catch{}
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const views=['ALPHA SIDE','BRAVO SIDE','CHARLIE SIDE','DELTA SIDE'];
let polygons=[], strokes=[],camera=0;
function project(x,y,z){let a=camera, X=x*Math.cos(a)-y*Math.sin(a),Y=x*Math.sin(a)+y*Math.cos(a),scale=Math.min(W/39,H/29)*zoom;return [W/2+X*scale,H*.55+Y*scale*.53-z*scale*.84,Y]}
function face(points,color,outline=null){let p=points.map(v=>project(...v));polygons.push({p,color,outline,depth:p.reduce((sum,v)=>sum+v[2],0)/p.length});}
function line(points,color,width=1){let p=points.map(v=>project(...v));polygons.push({p,color,width,depth:p.reduce((sum,v)=>sum+v[2],0)/p.length+.03});}
function rect(x,y,z,w,d,color){face([[x,y,z],[x+w,y,z],[x+w,y+d,z],[x,y+d,z]],color);}
function shade(hex,k){let n=parseInt(hex.slice(1),16);return '#'+[n>>16,(n>>8)&255,n&255].map(v=>Math.max(0,Math.min(255,Math.round(v*k))).toString(16).padStart(2,'0')).join('')}
function box(x,y,z,w,d,h,color){const a=[x,y,z],b=[x+w,y,z],c=[x+w,y+d,z],e=[x,y+d,z],A=[x,y,z+h],B=[x+w,y,z+h],C=[x+w,y+d,z+h],E=[x,y+d,z+h];face([a,b,B,A],shade(color,.77));face([b,c,C,B],shade(color,.91));face([c,e,E,C],shade(color,.86));face([e,a,A,E],shade(color,.65));face([A,B,C,E],shade(color,1.13));}
function ground(){rect(-35,-35,-.05,70,70,'#677b65');rect(-23,5,0,46,8,'#39454b');rect(-23,4.8,.02,46,.3,'#d4d2c1');rect(-23,13,.02,46,.4,'#c6c8bf');rect(-23,3.5,.025,46,1.1,'#a5ada7');rect(-23,13.4,.025,46,1.1,'#a5ada7');for(let x=-23;x<23;x+=4)rect(x,8.9,.03,2,.12,'#d7b979');rect(-6,-8,.01,13,12,'#829273');rect(1,-2,.04,4.4,6.7,'#b1b4ac');rect(-6,2,.04,3,1.5,'#aaa99b');for(let i=0;i<26;i++){let x=-20+i*1.65;rect(x,-11,.015,.3,.16,'#a2ac87');} }
function house(x,y,w,d,h,main=false){let color=main?'#b3a78e':'#9dada8';rect(x-.4,y-.5,.035,w+1,d+1,'#4c6653');
 box(x,y,.1,w,d,h,color);
 // horizontal siding and front trim
 for(let z=.48;z<h;z+=.33){line([[x,y+d+.015,z],[x+w,y+d+.015,z]],'#727d76',.65);line([[x+w+.015,y,z],[x+w+.015,y+d,z]],'#74817b',.65)}
 const rz=h+.12, peak=h+1.75;
 face([[x-.35,y-.35,rz],[x+w+.35,y-.35,rz],[x+w+.35,y+d/2,peak],[x-.35,y+d/2,peak]],'#3e4b56');
 face([[x-.35,y+d/2,peak],[x+w+.35,y+d/2,peak],[x+w+.35,y+d+.35,rz],[x-.35,y+d+.35,rz]],'#56636b');
 face([[x-.35,y-.35,rz],[x-.35,y+d+.35,rz],[x-.35,y+d/2,peak]],shade(color,.77));
 face([[x+w+.35,y-.35,rz],[x+w+.35,y+d+.35,rz],[x+w+.35,y+d/2,peak]],shade(color,.9));
 for(let i=0;i<6;i++){let f=i/6;let yy=y+d/2+(d/2+.35)*f;let zz=peak-(peak-rz)*f;line([[x-.33,yy,zz+.02],[x+w+.33,yy,zz+.02]],'#3e4c56',.7)}
 const win=(wx,z,side=false)=>{let p=side?[[x+w+.025,wx,z],[x+w+.025,wx+1.1,z],[x+w+.025,wx+1.1,z+1.2],[x+w+.025,wx,z+1.2]]:[[wx,y+d+.025,z],[wx+1.15,y+d+.025,z],[wx+1.15,y+d+.025,z+1.2],[wx,y+d+.025,z+1.2]];
 face(p,'#d7d8c9');let C=p.map((v,i)=>[v[0],v[1],v[2]]);let x0=(p[0][0]+p[2][0])/2,y0=(p[0][1]+p[2][1])/2,z0=z+.6;C=C.map(v=>[x0+(v[0]-x0)*.8,y0+(v[1]-y0)*.8,z0+(v[2]-z0)*.8]);face(C,'#283c4b');line([[x0,y0,z+.1],[x0,y0,z+1.1]],'#a6b7b4',.9);};
 for(let j=1;j<w-1;j+=2.5){win(x+j,h-1.65);if(j<2||j>w-2.7)win(x+j,.75)}
 for(let j=1;j<d-1;j+=2.3){win(y+j,h-1.65,true);win(y+j,.75,true)}
 face([[x+w*.45,y+d+.035,.12],[x+w*.45+1.1,y+d+.035,.12],[x+w*.45+1.1,y+d+.035,2.15],[x+w*.45,y+d+.035,2.15]],'#39464b');box(x+w*.43,y+d,.07,1.6,.6,.13,'#b0aea0');
 if(main){box(x+w-.95,y+.5,h, .6,.65,1.7,'#8d6052');box(x+w-.99,y+.46,h+1.7,.68,.73,.14,'#626363');}
}
function tree(x,y,h){rect(x-.9,y-.8,.04,1.8,1.6,'#4d6552');box(x-.12,y-.12,0,.24,.24,h*.55,'#6b5140');for(let i=0;i<3;i++){let z=h*.33+i*h*.19,r=(1-i*.22)*h*.26;let pts=[];for(let j=0;j<8;j++){let a=j*Math.PI/4;pts.push([x+r*Math.cos(a),y+r*Math.sin(a),z])}for(let j=0;j<8;j++)face([pts[j],pts[(j+1)%8],[x,y,z+h*.44]],shade('#416653',.86+j*.035));}}
function truck(x,y,type,id){let w=type==='medic'?3.4:4.55,d=1.65,red=type==='medic'?'#b9c1c1':'#b72830';
 rect(x-.1,y-.13,.06,w+.3,d+.3,'#293237');
 box(x,y,.35,w,d,.48,'#222a30');box(x+.05,y+.07,.64,1.25,d-.14,.96,red);box(x+1.38,y+.03,.64,w-1.43,d-.06,.96,red);
 for(let sx of [x+.55,x+w-.65]){for(let sy of [y-.09,y+d-.06])box(sx,sy,.12,.64,.16,.65,'#1c242a')}
 for(let side of [y-.012,y+d+.012]){face([[x+.12,side,1.18],[x+.98,side,1.18],[x+.98,side,1.52],[x+.12,side,1.52]],'#2e4959');face([[x+1.45,side,.85],[x+w-.12,side,.85],[x+w-.12,side,.99],[x+1.45,side,.99]],'#e8e5d2');for(let sx=x+1.55;sx<x+w-.5;sx+=.78)face([[sx,side,1.04],[sx+.61,side,1.04],[sx+.61,side,1.52],[sx,side,1.52]],'#778791')}
 box(x+.4,y+.21,1.63,.45,1.2,.11,'#d63b3a');box(x+w-.7,y+.25,1.62,.42,1.1,.1,'#d5d9c9');
 if(type==='truck'){box(x+1.4,y+.55,1.74,w-1.65,.5,.11,'#9eaeb3');for(let sx=x+1.5;sx<x+w-.25;sx+=.3)box(sx,y+.5,1.85,.07,.6,.05,'#d6dedb')}
}
function person(x,y,color='#d3b36a'){box(x-.13,y-.11,0,.11,.17,.35,'#29313a');box(x+.02,y-.11,0,.11,.17,.35,'#29313a');box(x-.17,y-.14,.3,.34,.28,.42,color);box(x-.15,y-.15,.43,.3,.31,.075,'#e7ee9e');box(x-.11,y-.1,.72,.22,.2,.19,'#d4aa72');box(x-.17,y-.15,.87,.34,.29,.1,'#f2c34d');}
function hose(points,color){line(points.map(p=>[p[0],p[1],.09]),color,3)}
function paint(t){if(!W||!H)return;webglActive=false;if(renderer){try{if(renderer.draw(state,angle,zoom,t,W,H,dpr)){webglActive=true;updateMarkers();return;}}catch{canvas.style.opacity='1';const overlay=canvas.nextElementSibling;if(overlay?.tagName==='CANVAS')overlay.style.display='none';renderer=null;}}polygons=[];camera=Math.PI/5+angle*Math.PI/2;let grad=ctx.createLinearGradient(0,0,0,H);grad.addColorStop(0,'#a7b6bb');grad.addColorStop(1,'#536c72');ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
 ground();for(let o of polygons){ctx.beginPath();o.p.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.fillStyle=o.color;ctx.fill();}polygons=[];house(-5,-5,9,6.5,4.25,true);house(-17,-6,7,6,3.4);house(9,-7,7,6,3.3);
 for(let [x,y,h] of [[-8,-8,4.6],[7,-7,4.6],[-11,2,3.8],[9,2.5,4.1],[-18,3,3.9],[18,0,4.5],[-3,-10,3.4],[5,-12,4]])tree(x,y,h);
 // hydrant, driveway, apparatus and response crews
 box(-8.2,3.5,.04,.28,.28,.58,'#dcaa42');box(-8.38,3.55,.35,.64,.2,.16,'#e5bb55');
 for(let c of CREWS){if(!available(state,c.id))continue;let [x,y]=unitPosition(state,c.id);truck(x,y,c.id==='m1'?'medic':c.id==='t1'?'truck':'engine',c.id);let role=state.crews[c.id];let [tx,ty]=crewTarget(c.id,role,0,state);
 if(role==='Water supply')hose([[-8.05,3.65],[-8.05,4.4],[x+4.2,4.9],[x+4.2,y+1.7]],'#63bcdf');
 if(role==='Attack'||role==='Exposure protection')hose([[x+4.2,y+1.7],[x+4.2,4.9],[tx,4.5],[tx,ty]],'#d4b65f');
 for(let j=0;j<(c.id==='t1'?4:c.id==='m1'?2:3);j++){let p=crewTarget(c.id,role,j,state);person(p[0],p[1],c.id==='m1'?'#b7c4ca':'#d3b36a')}}
 polygons.sort((a,b)=>a.depth-b.depth);
 for(let o of polygons){ctx.beginPath();o.p.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));if(o.width){ctx.strokeStyle=o.color;ctx.lineWidth=o.width;ctx.stroke()}else{ctx.closePath();ctx.fillStyle=o.color;ctx.fill();if(o.outline){ctx.strokeStyle=o.outline;ctx.stroke()}}}
 const unit=Math.min(W/39,H/29)*zoom;
 // Animated flame tongues and layered volumetric-looking smoke are rendered above the roofline.
 if(state.fire>5){let hotspot=ROOMS.reduce((a,b)=>state.incident.rooms[a.id].fire>=state.incident.rooms[b.id].fire?a:b);let [fx,fy]=project(...hotspot.xyz);let intensity=state.fire/100;
  for(let j=0;j<9;j++){let phase=(t*.002+j*.73),xx=fx+(j-4)*unit*.16,hh=unit*(.4+intensity*1.7)*(.65+.35*Math.sin(phase*2));ctx.beginPath();ctx.moveTo(xx-unit*.11,fy+unit*.16);ctx.quadraticCurveTo(xx-unit*.4,fy-hh*.4,xx+Math.sin(phase)*unit*.24,fy-hh);ctx.quadraticCurveTo(xx+unit*.35,fy-hh*.2,xx+unit*.13,fy+unit*.16);ctx.fillStyle=j%3===0?'#ffdf7e':j%3===1?'#ff8a34':'#e34c27';ctx.fill()}
 }
 if(state.smoke>0){const smoky=ROOMS.reduce((a,b)=>state.incident.rooms[a.id].smoke>=state.incident.rooms[b.id].smoke?a:b);const origin=project(smoky.xyz[0],smoky.xyz[1],smoky.xyz[2]+.65);const n=Math.ceil(state.smoke/3);for(let i=n-1;i>=0;i--){let progress=((t*.00018+i/n)%1),r=unit*(.4+progress*1.9)*(0.6+state.smoke/90),x=origin[0]+(progress*4+Math.sin(i*5.3+progress*7)*.55)*unit,y=origin[1]-progress*7.2*unit;let g=ctx.createRadialGradient(x-r*.2,y-r*.15,r*.12,x,y,r);g.addColorStop(0,'rgba(38,43,47,'+(.34*(1-progress*.75))+')');g.addColorStop(.62,'rgba(61,65,67,'+(.24*(1-progress*.8))+')');g.addColorStop(1,'rgba(70,74,76,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}}
 // vignette
 let v=ctx.createRadialGradient(W/2,H*.48,H*.2,W/2,H*.48,Math.max(W,H)*.72);v.addColorStop(0,'#00000000');v.addColorStop(1,'#07111b55');ctx.fillStyle=v;ctx.fillRect(0,0,W,H);updateMarkers();
}
function resize(){let r=canvas.getBoundingClientRect();W=r.width;H=r.height;dpr=Math.min(devicePixelRatio||1,2);canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);paint(0)}
new ResizeObserver(resize).observe(canvas);
let lastFrame=-Infinity;function frame(t){if(t-lastFrame>=33){paint(reduced?0:t);lastFrame=t}if(!reduced)requestAnimationFrame(frame)}
requestAnimationFrame(frame);
const codes={e1:'E1',t1:'T1',e2:'E2',m1:'M1'};
function selectUnit(id,kind){if(state.ended||!available(state,id))return;selected=id;mode=kind;render()}
function inspectCurrent(){if(state.ended)return;selected=null;inspectSide(state,SIDES[angle].id);render()}
function choosePoint(id){let p=pointById(id);if(!selected||!p)return;if(assign(state,selected,p.role,p.id)){render()}}
function chooseSpot(id){if(selected&&placeApparatus(state,selected,id)){render()}}
function mkButton(text,id,aria,cls,onClick,disabled=false){let b=document.createElement('button');b.type='button';b.textContent=text;if(id)b.id=id;if(aria)b.setAttribute('aria-label',aria);b.className=cls||'';b.disabled=disabled;b.onclick=onClick;return b}
function marker(type,key,label,aria,cls,fn,disabled=false){let b=mkButton(label,'pin-'+type+'-'+key,aria,'scene-marker '+cls,fn,disabled);b.dataset.kind=type;b.dataset.key=key;$('sceneMarkers').append(b);return b}
function renderTactics(){
 const pinLayer=$('sceneMarkers'),choices=$('sceneChoices'),side=SIDES[angle],seen=state.inspections.includes(side.id),unit=CREWS.find(c=>c.id===selected);pinLayer.replaceChildren();choices.replaceChildren();
 $('clearSelection').hidden=!unit;$('sceneSelection').textContent=unit?unit.name+' · '+(mode==='crew'?'Crew assignment':'Apparatus placement'):'360° incident size-up · '+state.inspections.length+'/4';
 $('sceneHint').textContent=state.ended?'Exercise complete.':unit?mode==='crew'?'Select a marked destination or use the choices below.':'Select an unoccupied parking location while the crew is available.':'Rotate the scene and inspect each side. Tap an apparatus or crew to select it.';
 $('sceneFindings').textContent=seen?side.finding+' '+sideCondition(state,side.id):'';
 for(let c of CREWS)if(available(state,c.id)){
  marker('unit',c.id,codes[c.id],'Select '+c.name+' apparatus','unit'+(selected===c.id&&mode==='apparatus'?' selected':''),()=>selectUnit(c.id,'apparatus'),state.ended);
  marker('crew',c.id,codes[c.id]+' crew','Select '+c.name+' crew','crew-pin'+(selected===c.id&&mode==='crew'?' selected':''),()=>selectUnit(c.id,'crew'),state.ended);
 }
 marker('inspect',side.id,seen?'✓ '+side.label:'Inspect '+side.label,'Inspect '+side.label+' side','inspection'+(seen?' checked':''),inspectCurrent,state.ended);
 if(unit&&state.commandBoard.teams[unit.id].relief)$('sceneHint').textContent='This crew is at the game workload limit. Task progress is paused; assign rehab or return to available.';
 if(!unit){choices.append(mkButton(seen?'View '+side.label+' finding':'Inspect '+side.label+' side','inspect-current',null,'',inspectCurrent,state.ended));if(state.inspections.length===4&&!state.flags.size)choices.append(mkButton('Report size-up','report-size',null,'primary',()=>{action(state,'size');render()},state.ended));for(let c of CREWS)if(available(state,c.id))choices.append(mkButton(c.name,'select-unit-'+c.id,null,'',()=>selectUnit(c.id,'crew'),state.ended));return}
 choices.append(mkButton('Crew','mode-crew',null,mode==='crew'?'selected-choice':'',()=>{mode='crew';render()},state.ended),mkButton('Apparatus','mode-apparatus',null,mode==='apparatus'?'selected-choice':'',()=>{mode='apparatus';render()},state.ended));
 if(mode==='crew'){for(let p of availablePoints(unit.roles)){let active=state.targets[unit.id]===p.id;marker('target',p.id,(active?'✓ ':'')+p.short,'Assign '+unit.name+' to '+p.label,'target'+(active?' current':''),()=>choosePoint(p.id),active||state.ended);choices.append(mkButton(p.label,'choose-point-'+p.id,'Assign '+unit.name+' to '+p.label+' (list)','target-choice'+(active?' selected-choice':''),()=>choosePoint(p.id),active||state.ended))}
 if(state.crews[unit.id]!=='Available')choices.append(mkButton('Return to available','return-available',null,'',()=>{assign(state,unit.id,'Available');render()},state.ended));
 }else{
 if(state.crews[unit.id]!=='Available'){$('sceneHint').textContent='Return the crew to available before moving its apparatus in this game.';choices.append(mkButton('Return to available','return-available',null,'',()=>{assign(state,unit.id,'Available');render()},state.ended));return}
 for(let p of SPOTS){let own=state.placements[unit.id]===p.id;if(!own&&occupied(state,unit.id,p.id))continue;if(!own)marker('spot',p.id,p.short,'Place '+unit.name+' at '+p.label,'parking',()=>chooseSpot(p.id),state.ended);choices.append(mkButton(p.label,'choose-spot-'+p.id,'Place '+unit.name+' at '+p.label+' (list)',''+(own?'selected-choice':''),()=>chooseSpot(p.id),own||state.ended))}
 }
}
function anchorFor(kind,key,anchors){if(kind==='inspect')return SIDES.find(s=>s.id===key)?.point;if(kind==='target'){let p=pointById(key);return p&&[p.xyz[0],p.xyz[1],.42]}if(kind==='spot'){let p=spotById(key);return p&&[p.xy[0]+2.2,p.xy[1]+.9,.15]}
 if(kind==='unit'){let p=anchors?.trucks.find(p=>p.id===key);if(p)return [p.x,p.y,p.z];if(anchors)return null;let xy=unitPosition(state,key);return [xy[0]+2.35,xy[1]+.9,1.85]}
 if(kind==='crew'){let p=anchors?.people.find(p=>p.id===key);if(p)return [p.x,p.y,p.z];if(anchors)return null;let xy=crewTarget(key,state.crews[key],0,state);return [xy[0],xy[1],1.1]}return null}
function updateMarkers(){
 let anchors=webglActive?renderer?.anchors():null;markerPositions=[];let layout=[];
 for(let b of $('sceneMarkers').children){let {kind,key}=b.dataset,p=anchorFor(kind,key,anchors),xy=p&&(webglActive?renderer.project(...p):project(...p));let visible=!!xy&&xy[0]>-12&&xy[0]<W+12&&xy[1]>36&&xy[1]<H-24;b.hidden=!visible;if(visible){let font=W<480?9:11,w=Math.max(30,b.textContent.length*font*.62+17),h=W<480?35:30;layout.push({b,kind,x:xy[0],y:xy[1],w,h})}}
 const priority={inspect:0,target:1,spot:1,unit:2,crew:3};layout.sort((a,b)=>priority[a.kind]-priority[b.kind]);
 const placed=[],inset=(v,min,max)=>Math.max(min,Math.min(max,v));
 for(let m of layout){let w=m.w,h=m.h,offsets=[[0,0],[0,-h-5],[0,h+5],[-w*.65-9,0],[w*.65+9,0],[-w*.55,-h-6],[w*.55,-h-6],[-w*.55,h+6],[w*.55,h+6],[0,-2*h-10],[0,2*h+10],[-w-12,0],[w+12,0]];let best=null;
 for(let [dx,dy] of offsets){let x=inset(m.x+dx,w/2+5,W-w/2-5),y=inset(m.y+dy,48+h/2,H-48-h/2),overlap=0;for(let q of placed)overlap+=Math.max(0,(w+q.w)/2+5-Math.abs(x-q.x))*Math.max(0,(h+q.h)/2+5-Math.abs(y-q.y));let cost=overlap*100+Math.hypot(x-m.x,y-m.y);if(!best||cost<best.cost)best={x,y,cost}}
 if(!best)continue;m.b.style.left=best.x+'px';m.b.style.top=best.y+'px';placed.push({...best,w,h});markerPositions.push({b:m.b,x:best.x,y:best.y,ax:m.x,ay:m.y,kind:m.kind});
 }
}
canvas.parentElement.addEventListener('click',e=>{if(e.target.tagName!=='CANVAS')return;let rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top,near=markerPositions.filter(m=>!m.b.disabled).map(m=>({...m,d:Math.min(Math.hypot(m.x-x,m.y-y),Math.hypot(m.ax-x,m.ay-y))})).sort((a,b)=>a.d-b.d)[0];if(near&&near.d<48)near.b.click()});
$('clearSelection').onclick=()=>{selected=null;render()};
function renderConditions(){
 let d=state.incident,visible=ROOMS.filter(r=>roomKnown(r)),involved=visible.filter(r=>d.rooms[r.id].fire>=7).length;
 $('conditionsBrief').textContent=visible.length?involved+' observed involved · '+visible.length+'/6 observed':'Inspect sides to reveal rooms';
 let metrics=$('conditionMetrics');metrics.replaceChildren();let watered=Object.entries(state.crews).some(([id,role])=>role==='Water supply'&&!state.commandBoard.teams[id].relief);for(let [label,value,warning] of [['Structural index',Math.round(d.integrity)+'%'+(d.roofFailed?' · roof failure':''),d.integrity<55],['Exposure heat','W '+Math.round(d.exposure.west)+'% · E '+Math.round(d.exposure.east)+'%',Math.max(d.exposure.west,d.exposure.east)>=55],['Water supply',watered?(d.supplyDipUntil?'Temporarily restricted':d.waterRate<20?'Limited':'Established'):'Tank reserve',!!d.supplyDipUntil||state.water<20],['Smoke drift',d.wind[0].toUpperCase()+d.wind.slice(1),false]]){let e=document.createElement('div');e.className='condition-metric'+(warning?' warning':'');let small=document.createElement('small'),b=document.createElement('b');small.textContent=label;b.textContent=value;e.append(small,b);metrics.append(e)}
 renderInterior();
}
const roomKnown=r=>roomObservable(state.inspections,r)||!!state.interior.reports[r.id];
const unitShort=id=>id.toUpperCase();
function addText(root,tag,cls,value){let el=document.createElement(tag);if(cls)el.className=cls;el.textContent=value;root.append(el);return el}
function renderInterior(){
 let root=$('roomConditions');root.replaceChildren();
 for(let f of [1,2])$('floor'+f).setAttribute('aria-pressed',String(floor===f));
 const d=state.incident;
 for(let r of ROOMS.filter(r=>r.floor===floor)){
  let v=d.rooms[r.id],known=roomKnown(r),cell=document.createElement('button');cell.id='room-'+r.id;cell.type='button';cell.className='floor-room '+r.zone+(known?(v.fire>=35?' hot':v.smoke>=35||v.fire>=7?' smoky':' observed'):' unknown')+(v.searched?' searched':'');cell.setAttribute('aria-pressed',String(selectedRoom===r.id));cell.onclick=()=>{selectedRoom=r.id;renderInterior();$('room-'+r.id).focus({preventScroll:true})};
  addText(cell,'span','room-name',r.zone[0].toUpperCase()+r.zone.slice(1));
  addText(cell,'span','room-observation',known?(Math.round(v.fire)+'% fire · '+Math.round(v.smoke)+'% smoke'):'Not observed');
  if(known){let bars=document.createElement('div');bars.className='room-bars';for(let [value,color] of [[v.fire,'#ff7853'],[v.smoke,'#9baeb8']]){let bar=document.createElement('div');bar.className='room-bar';let fill=document.createElement('i');fill.style.width=value+'%';fill.style.background=color;bar.append(fill);bars.append(bar)}cell.append(bars)}
  if(v.searched)addText(cell,'span','search-status',state.flags.search&&r.id===d.occupantRoom?'✓ Occupant located':'✓ Searched');
  else if(v.searchProgress>0)addText(cell,'span','search-status','Search '+v.searchProgress+'%');
  let markers=document.createElement('div');markers.className='room-markers';for(let c of CREWS.filter(c=>available(state,c.id))){let target=state.interior.targets[c.id],pos=state.interior.positions[c.id];if(target===r.id||pos===r.id){let t=state.commandBoard.teams[c.id],status=t.relief?'relief':target&&pos!==target?'ordered':v.searched&&state.crews[c.id]==='Search'?'reported':'working';addText(markers,'span','room-marker '+status,unitShort(c.id)+' '+(status==='ordered'?'→':status==='relief'?'!':status==='reported'?'✓':'●'))}}if(markers.children.length)cell.append(markers);
  root.append(cell)
 }
 let hall=document.createElement('div');hall.className='floor-hall';hall.setAttribute('aria-hidden','true');addText(hall,'span','','LANDING');let steps=document.createElement('i');steps.className='floor-stairs';hall.append(steps);root.append(hall);
 let detail=$('roomDetail'),r=roomById(selectedRoom),v=d.rooms[r.id],known=roomKnown(r);detail.replaceChildren();addText(detail,'h4','',r.name);
 addText(detail,'p','',known?(v.searched?'Search completed.':v.searchProgress?'Search in progress: '+v.searchProgress+'%.':'Not yet searched.'):'Conditions not observed. Assign a crew or inspect the relevant exterior side.');
 if(known){addText(detail,'p','room-condition-text','Fire '+Math.round(v.fire)+'% · Smoke '+Math.round(v.smoke)+'%'+(v.windowFailed?' · Window failed':''));if(v.searched)addText(detail,'p','room-result',state.flags.search&&r.id===d.occupantRoom?'Occupant located.':'No reported occupant located.')}
 let current=CREWS.filter(c=>state.interior.targets[c.id]===r.id||state.interior.positions[c.id]===r.id);for(let c of current){let t=state.commandBoard.teams[c.id],status=t.relief?'Relief needed':state.interior.positions[c.id]!==r.id?'Order pending':state.crews[c.id]==='Search'&&v.searched?'Search reported':'Working / reported';let row=addText(detail,'div','room-crew-detail',c.name+' · '+state.crews[c.id]+' · '+status);let flow=state.interior.flow[c.id],report=state.interior.searchActivity[c.id];if(flow?.room===r.id&&flow.factor>0&&!t.relief)addText(row,'small','room-effect','Water applied in last game turn');if(report?.room===r.id)addText(row,'small','room-effect','Search report: '+report.progress+'%');if(state.interior.targets[c.id]===r.id&&!state.ended){let b=document.createElement('button');b.type='button';b.className='room-release';b.textContent='Return to exterior order';b.onclick=()=>{assign(state,c.id,state.crews[c.id],state.targets[c.id]);render()};row.append(b)}}
 let options=document.createElement('div');options.className='room-order-buttons';for(let c of CREWS.filter(c=>available(state,c.id))){for(let role of c.roles.filter(x=>x==='Attack'||x==='Search')){let b=document.createElement('button');b.id='room-order-'+c.id;b.type='button';b.textContent=c.name+' · '+role;b.disabled=state.ended||state.commandBoard.teams[c.id].relief||(role==='Search'&&v.searched)||(state.interior.targets[c.id]===r.id&&state.crews[c.id]===role);b.onclick=()=>{if(assignRoom(state,c.id,role,r.id))render()};options.append(b)}}detail.append(options);
 addText(detail,'p','room-note','Use the crew assignment list to return a crew to exterior duties or rehab.');
 $('cutawayScene').hidden=interiorView!=='3d';$('mapScene').hidden=interiorView!=='map';$('cutawayView').setAttribute('aria-pressed',String(interiorView==='3d'));$('mapView').setAttribute('aria-pressed',String(interiorView==='map'));$('cutawayView').disabled=!cutaway;$('cutawayRotate').hidden=interiorView!=='3d';$('cutawayFloor').textContent=floor===1?'LOWER':'UPPER';
 let labels=$('cutawayLabels');labels.replaceChildren();for(let room of ROOMS.filter(x=>x.floor===floor)){let value=d.rooms[room.id],b=document.createElement('button');b.id='cut-room-'+room.id;b.className='cut-room-label'+(roomKnown(room)&&value.fire>=35?' hot':'')+(value.searched?' searched':'');b.setAttribute('aria-pressed',String(room.id===selectedRoom));addText(b,'b','',room.zone[0].toUpperCase()+room.zone.slice(1));let subtitle=roomKnown(room)?(value.searched?(state.flags.search&&room.id===d.occupantRoom?'Occupant located':'Searched'):'F '+Math.round(value.fire)+'% · S '+Math.round(value.smoke)+'%'):'Not observed';let queued=CREWS.filter(c=>state.interior.targets[c.id]===room.id&&state.interior.positions[c.id]!==room.id).map(c=>c.id.toUpperCase()+' →');addText(b,'small','',subtitle+(queued.length?' · '+queued.join(' '):''));b.onclick=()=>{selectedRoom=room.id;renderInterior();$('cut-room-'+room.id)?.focus({preventScroll:true})};labels.append(b)}
 paintCutaway(performance.now());

}
let cutawayLast=-Infinity;
function paintCutaway(t){if(interiorView!=='3d'||!cutaway||!$('conditionPanel').open)return;let el=$('cutawayScene'),box=el.getBoundingClientRect();if(!box.width||!box.height)return;let frame;try{frame=cutaway.draw(state,floor,selectedRoom,t,cutawaySide)}catch{cutaway=null}if(!frame){interiorView='map';cutaway=null;renderInterior();return}for(let r of frame.rooms){let b=$('cut-room-'+r.id);if(b){b.style.left=r.point[0]+'%';b.style.top=r.point[1]+'%'}}
 let root=$('cutawayCrew');let ids=new Set(frame.crews.map(c=>c.id));for(let old of [...root.children])if(!ids.has(old.dataset.crew))old.remove();for(let c of frame.crews){let mark=[...root.children].find(x=>x.dataset.crew===c.id);if(!mark){mark=document.createElement('span');mark.dataset.crew=c.id;root.append(mark)}mark.className='cutaway-crew'+(c.relief?' relief':'');mark.textContent=c.label+(c.relief?' · Relief':c.moving?' →':c.water?' · Water':c.searching?' · Search':'');mark.style.left=c.point[0]+'%';mark.style.top=c.point[1]+'%';}
 let rescue=$('cutawayRescue'),status=$('cutawayStatus');rescue.hidden=!frame.rescue;if(frame.rescue){rescue.style.left=frame.rescue.point[0]+'%';rescue.style.top=frame.rescue.point[1]+'%';rescue.textContent=frame.rescue.complete?'Exterior transfer':'Occupant extraction'}status.hidden=!frame.rescueStatus;status.textContent=frame.rescueStatus;
}
function cutawayLoop(t){if(t-cutawayLast>100){let b=$('cutawayScene').getBoundingClientRect();if(b.bottom>0&&b.top<innerHeight)paintCutaway(t);cutawayLast=t}if(!reduced)requestAnimationFrame(cutawayLoop)}
$('cutawayView').onclick=()=>{if(cutaway){interiorView='3d';renderInterior()}};$('mapView').onclick=()=>{interiorView='map';renderInterior()};$('cutawayRotate').onclick=()=>{cutawaySide=!cutawaySide;paintCutaway(performance.now())};$('conditionPanel').addEventListener('toggle',()=>{if($('conditionPanel').open)paintCutaway(performance.now())});requestAnimationFrame(cutawayLoop);
for(let f of [1,2])$('floor'+f).onclick=()=>{floor=f;selectedRoom=f===1?'lw':'uw';renderInterior()};
if(matchMedia('(max-width:900px)').matches)$('conditionPanel').open=false;
function openPlan(){let p=state.commandBoard.plan;$('planPrimary').value=p?.primary||'';$('planSecondary').value=p?.secondary||'';$('planPosture').value=p?.posture||'';$('planError').textContent='';$('planDialog').showModal()}
$('planForm').onsubmit=e=>{e.preventDefault();let a=$('planPrimary').value,b=$('planSecondary').value,c=$('planPosture').value,old=state.commandBoard.plan;if(a===b){$('planError').textContent='Choose two different objectives.';return}if(!setPlan(state,a,b,c)&&!(old&&old.primary===a&&old.secondary===b&&old.posture===c)){$('planError').textContent='Select both objectives and a posture.';return}$('planDialog').close();render()};
$('cancelPlan').onclick=()=>$('planDialog').close();
$('accountability').onclick=()=>{recordAccountability(state);render()};
$('reassess').onclick=()=>{reassess(state);render()};
function renderCommand(){let c=state.commandBoard,box=$('attention');box.replaceChildren();box.hidden=!c.alerts.length;if(c.alerts.length){let head=document.createElement('strong');head.textContent=c.alerts.length+' condition alert'+(c.alerts.length===1?'':'s')+' to review';box.append(head);for(let a of c.alerts.slice(-3).reverse()){let p=document.createElement('p');p.textContent=a.kind+' · '+a.msg;box.append(p)}if(c.alerts.length>3){let p=document.createElement('p');p.textContent='+'+(c.alerts.length-3)+' earlier alerts in radio log';box.append(p)}}
 let plan=c.plan;$('planSummary').textContent=plan?'Plan: '+PRIORITIES.find(p=>p[0]===plan.primary)[1]+' / '+PRIORITIES.find(p=>p[0]===plan.secondary)[1]+' · '+POSTURES.find(p=>p[0]===plan.posture)[1]:'';
 $('accountabilityStatus').textContent=c.lastCheck===null?'Accountability not yet recorded':c.checkedRevision===c.revision?'Accountability current · '+time(c.lastCheck):'Assignments changed since check at '+time(c.lastCheck);$('accountabilityStatus').className='accountability-status'+(c.checkedRevision!==c.revision?' warn':'');$('accountability').disabled=state.ended;$('reassess').disabled=state.ended||!c.alerts.length;$('reassess').textContent=c.alerts.length?'Reassess ('+c.alerts.length+')':'Reassess conditions';
 $('mobileAdvance').disabled=state.ended;
}
function readinessElement(id){let t=state.commandBoard.teams[id],el=document.createElement('div');el.className='crew-readiness'+(t.relief?' relief':t.readiness<=45?' warning':'');let label=document.createElement('span');label.textContent=(t.relief?'Relief needed · ':'Readiness (game) · ')+t.readiness+'%';let bar=document.createElement('div');bar.className='mini';let fill=document.createElement('i');fill.style.width=t.readiness+'%';bar.append(fill);el.append(label,bar);return el}
function renderCommandReview(r,root){let c=r.command;if(!c)return;
 let scores=document.createElement('div');scores.className='review-score-grid';for(let [label,val] of [['Command process',c.score]]){let card=document.createElement('div');card.className='review-score-card';let l=document.createElement('small'),b=document.createElement('b');l.textContent=label;b.textContent=val+'%';card.append(l,b);scores.append(card)}root.prepend(scores);
 let group=document.createElement('div');group.className='review-command';let heading=document.createElement('strong');heading.textContent='Command process review';group.append(heading);for(let item of c.items){let row=document.createElement('div');row.className='review-item';let title=document.createElement('b'),detail=document.createElement('span');title.textContent=(item.done?'✓ ':'○ ')+item.label;detail.textContent=item.detail;row.append(title,detail);group.append(row)}root.append(group);
 if(c.history.length>1){let trend=document.createElement('div');trend.className='review-command';let hd=document.createElement('strong');hd.textContent='Incident trends';trend.append(hd);let canvas=document.createElement('canvas');canvas.width=480;canvas.height=166;canvas.className='review-trend';canvas.setAttribute('aria-label','Game trend chart for fire intensity, water reserve and occupant status');trend.append(canvas);let legend=document.createElement('div');legend.className='review-trend-legend';let series=[['Fire','fire','#ff805e'],['Water','water','#6bc7f1'],['Occupant','occupant','#79d5ae']];for(let [label,key,color] of series){let s=document.createElement('span'),i=document.createElement('i');i.style.background=color;s.append(i,document.createTextNode(label));legend.append(s)}trend.append(legend);root.append(trend);
 let ctx=canvas.getContext('2d'),W=480,H=166,pad=28,plotW=W-pad-12,plotH=H-44;ctx.fillStyle='#14222c';ctx.fillRect(0,0,W,H);ctx.font='11px system-ui';ctx.fillStyle='#9fb6c5';ctx.strokeStyle='#324655';ctx.lineWidth=1;for(let val of [0,25,50,75,100]){let y=12+plotH*(1-val/100);ctx.beginPath();ctx.moveTo(pad,y);ctx.lineTo(W-12,y);ctx.stroke();ctx.fillText(String(val),3,y+4)}let end=Math.max(30,c.history.at(-1).time);for(let [label,key,color] of series){ctx.strokeStyle=color;ctx.lineWidth=2.7;ctx.beginPath();c.history.forEach((p,i)=>{let x=pad+plotW*p.time/end,y=12+plotH*(1-p[key]/100);i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke()}ctx.fillStyle='#9fb6c5';ctx.fillText('00:00',pad,H-8);ctx.textAlign='center';ctx.fillText(time(end),W-36,H-8)}
}
function render(){audio.sync(state);const active=document.activeElement?.id;$('clock').textContent=time(state.time);$('stage').textContent=state.ended?'COMPLETE':state.time?'OPERATIONS':'SIZE-UP';$('sceneStatus').textContent=state.ended?'EXERCISE COMPLETE':state.fire<=5?'CONTROLLED':state.fire>=80?'ESCALATING':state.time?'OPERATING':'ARRIVAL';$('viewLabel').textContent=views[angle];
 $('meters').replaceChildren();for(let [label,val,color] of [['Fire intensity',state.fire,'#ff7c54'],['Smoke',state.smoke,'#9aaeb9'],['Water reserve',state.water,'#62bae5'],['Occupant status',state.occupant,'#7fd7a5']]){let m=document.createElement('div');m.className='meter';let text=document.createElement('div'),l=document.createElement('span'),b=document.createElement('b');l.textContent=label;b.textContent=val+'%';text.append(l,b);let bar=document.createElement('div');bar.className='bar';let i=document.createElement('i');i.style.width=val+'%';i.style.background=color;bar.append(i);m.append(text,bar);$('meters').append(m)}
 $('actions').replaceChildren();for(let [id,label] of ACTIONS){let b=document.createElement('button');b.id='action-'+id;b.textContent=id==='risk'?(state.flags.risk?'Revise incident plan':'Set incident plan'):(state.flags[id]?'✓ ':'')+(id==='size'&&!state.flags.size&&state.inspections.length<4?'Inspect sides '+state.inspections.length+'/4':label);b.disabled=(id!=='risk'&&!!state.flags[id])||state.ended;b.onclick=()=>{if(id==='risk'){openPlan();return}if(id==='size'&&state.inspections.length<4){selected=null;angle=SIDES.findIndex(s=>!state.inspections.includes(s.id));render();canvas.parentElement.scrollIntoView({block:'nearest'});return}action(state,id);render()};$('actions').append(b)}
 $('crews').replaceChildren();for(let c of CREWS){let row=document.createElement('div');row.className='crew';let info=document.createElement('div'),name=document.createElement('button'),detail=document.createElement('small');name.textContent=c.name;name.className='crew-name';name.disabled=state.ended||!available(state,c.id);name.onclick=()=>selectUnit(c.id,'crew');detail.textContent=available(state,c.id)?c.type+(state.interior.targets[c.id]?' · '+roomById(state.interior.targets[c.id]).name:state.targets[c.id]?' · '+pointById(state.targets[c.id]).short:''):state.aidAt===null?'Not requested':'En route';info.append(name,detail);let select=document.createElement('select');select.id='crew-'+c.id;select.setAttribute('aria-label','Assign '+c.name);for(let role of ['Available',...c.roles]){let o=document.createElement('option');o.textContent=role;o.value=role;select.append(o)}select.value=state.crews[c.id];select.disabled=state.ended||!available(state,c.id);select.onchange=()=>{assign(state,c.id,select.value);render()};row.append(info,select);if(available(state,c.id))row.append(readinessElement(c.id));$('crews').append(row)}
 $('radio').replaceChildren();for(let e of state.events){let row=document.createElement('div');row.className='entry';let ts=document.createElement('time'),msg=document.createElement('span');ts.textContent=time(e.t);msg.textContent=e.msg;row.append(ts,msg);$('radio').append(row)}
 $('objectives').replaceChildren();for(let [id,label] of GOALS){let el=document.createElement('div');el.className='objective'+(state.flags[id]?' done':'');let i=document.createElement('i');i.textContent=state.flags[id]?'✓':'·';let text=document.createElement('span');text.textContent=label;el.append(i,text);$('objectives').append(el)}
 renderTactics();renderConditions();renderCommand();$('advance').disabled=state.ended;$('finish').textContent=state.ended?'Review results':'End & review';if(active&&document.getElementById(active)&&!$(active).disabled)$(active).focus({preventScroll:true});paint(0);
}
function showReview(){let r=review(state);$('result').textContent=r.reason;$('grade').textContent=r.score+'% incident objectives';$('feedback').replaceChildren();for(let i of r.items){let p=document.createElement('p');p.textContent=(i.done?'✓ Completed — ':'○ Not completed — ')+i.label;$('feedback').append(p)}if(r.conditions){let c=r.conditions,box=document.createElement('div');box.className='condition-review';let head=document.createElement('strong');head.textContent='Dynamic incident summary';box.append(head);for(let line of ['Origin: '+c.origin+' · reported occupant area: '+c.occupant,'Peak fire '+c.peakFire+'% · '+c.peakRooms+' rooms involved','Window failures: '+c.failedWindows+' · Roof failure: '+(c.roofFailed?'Yes':'No'),'Structural index at close: '+c.integrity+'% · peak exposure '+c.peakExposure+'%','Temporary supply restriction: '+(c.waterRestriction?'Yes':'No'),'Interior room orders: '+r.interior.orders+' · '+r.interior.rooms+'/'+r.interior.total+' compartments searched']){let p=document.createElement('div');p.textContent=line;box.append(p)}$('feedback').append(box)}renderCommandReview(r,$('feedback'));if(!$('review').open)$('review').showModal()}
function restart(){state=create();angle=0;zoom=1;selected=null;floor=1;selectedRoom='lw';mode='crew';$('zoom').textContent='＋';if($('review').open)$('review').close();render()}
$('sound').onclick=async()=>{let enabled=await audio.toggle(state);$('sound').textContent=enabled?'Sound on':'Sound off';$('sound').setAttribute('aria-pressed',String(enabled))};
$('left').onclick=()=>{angle=(angle+3)%4;render()};$('right').onclick=()=>{angle=(angle+1)%4;render()};$('zoom').onclick=()=>{zoom=zoom===1?1.35:1;$('zoom').textContent=zoom===1?'＋':'−';paint(0)};$('advance').onclick=()=>{advance(state);render();if(state.ended)showReview()};$('mobileScene').onclick=()=>canvas.parentElement.scrollIntoView({block:'start',behavior:'smooth'});$('openInterior').onclick=$('mobileInterior').onclick=()=>{$('conditionPanel').open=true;$('conditionPanel').scrollIntoView({block:'start',behavior:'smooth'})};$('mobileCommand').onclick=()=>$('commandBoard').scrollIntoView({block:'start',behavior:'smooth'});$('mobileAdvance').onclick=()=>$('advance').click();$('finish').onclick=()=>{finish(state);render();showReview()};$('restart').onclick=()=>{if(state.ended||confirm('Restart this incident? Current progress will be lost.'))restart()};$('again').onclick=restart;$('closeReview').onclick=()=>$('review').close();render();


