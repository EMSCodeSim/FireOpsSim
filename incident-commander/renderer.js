import {ROOMS} from './incident-model.js';
import {createAnimator,hosePath} from './motion.js';
// Original WebGL renderer for First Due. The existing Canvas renderer remains the fallback.
const V=(x,y,z)=>[x,y,z], add=(a,b)=>a.map((x,i)=>x+b[i]), sub=(a,b)=>a.map((x,i)=>x-b[i]), mul=(a,k)=>a.map(x=>x*k), dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], norm=a=>mul(a,1/(Math.hypot(...a)||1));
const color=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
function multiply(a,b){let c=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)c[i*4+j]+=a[k*4+j]*b[i*4+k];return c}
function look(eye,center){let z=norm(sub(eye,center)),x=norm(cross([0,0,1],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1])}
function perspective(fov,asp,n,f){let g=1/Math.tan(fov/2);return new Float32Array([g/asp,0,0,0,0,g,0,0,0,0,(f+n)/(n-f),-1,0,0,2*f*n/(n-f),0])}
function ortho(l,r,b,t,n,f){return new Float32Array([2/(r-l),0,0,0,0,2/(t-b),0,0,0,0,-2/(f-n),0,-(r+l)/(r-l),-(t+b)/(t-b),-(f+n)/(f-n),1])}
class Mesh{
 constructor(){this.data=[]}
 place(v,x,y,z=0,angle=0){let c=Math.cos(angle),s=Math.sin(angle);for(let i=0;i<v.length;i+=10)this.data.push(x+c*v[i]-s*v[i+1],y+s*v[i]+c*v[i+1],z+v[i+2],c*v[i+3]-s*v[i+4],s*v[i+3]+c*v[i+4],v[i+5],v[i+6],v[i+7],v[i+8],v[i+9])}
 tri(a,b,c,hex,m=0,n=null){const N=n||norm(cross(sub(b,a),sub(c,a))),C=typeof hex==='string'?color(hex):hex;for(let p of [a,b,c])this.data.push(...p,...N,...C,m)}
 face(a,b,c,d,h,m=0){this.tri(a,b,c,h,m);this.tri(a,c,d,h,m)}
 box(x,y,z,w,d,h,c,m=0){let a=V(x,y,z),b=V(x+w,y,z),C=V(x+w,y+d,z),e=V(x,y+d,z),A=V(x,y,z+h),B=V(x+w,y,z+h),D=V(x+w,y+d,z+h),E=V(x,y+d,z+h);this.face(a,b,B,A,c,m);this.face(b,C,D,B,c,m);this.face(C,e,E,D,c,m);this.face(e,a,A,E,c,m);this.face(A,B,D,E,c,m);this.face(e,C,b,a,c,m)}
 quad(x,y,z,w,d,c,m=0){this.face(V(x,y,z),V(x+w,y,z),V(x+w,y+d,z),V(x,y+d,z),c,m)}
 tube(a,b,r1,r2,h,m=0,sides=12){let axis=norm(sub(b,a)),u=norm(cross(axis,Math.abs(axis[2])>.95?[1,0,0]:[0,0,1])),v=cross(axis,u);for(let i=0;i<sides;i++){let a0=i*2*Math.PI/sides,a1=(i+1)*2*Math.PI/sides,p=add(mul(u,Math.cos(a0)),mul(v,Math.sin(a0))),q=add(mul(u,Math.cos(a1)),mul(v,Math.sin(a1)));let A=add(a,mul(p,r1)),B=add(a,mul(q,r1)),C=add(b,mul(q,r2)),D=add(b,mul(p,r2));this.face(A,B,C,D,h,m);this.tri(a,B,A,h,m);this.tri(b,D,C,h,m)}}
 ball(x,y,z,rx,ry,rz,h,m=0,steps=8){let p=(a,b)=>V(x+rx*Math.cos(a)*Math.sin(b),y+ry*Math.sin(a)*Math.sin(b),z+rz*Math.cos(b));for(let i=0;i<steps*2;i++)for(let j=0;j<steps;j++){let a=i*Math.PI/steps,b=j*Math.PI/steps,c=(i+1)*Math.PI/steps,d=(j+1)*Math.PI/steps;this.face(p(a,b),p(a,d),p(c,d),p(c,b),h,m)}}
 path(points,r,c,m=0){for(let i=1;i<points.length;i++)this.tube(points[i-1],points[i],r,r,c,m,8)}
}
function rng(n){let a=Math.sin(n*437.21+17.4)*45673.234;return a-Math.floor(a)}
const MAT={asphalt:1,grass:2,siding:3,roof:4,brick:5,metal:6,glass:7,glow:8,chrome:9,leaves:10,concrete:11,grille:12,wood:13};
function building(m,x,y,w,d,h,style,main=false){
 let siding=style==='blue'?'#8799a2':style==='green'?'#9da99a':'#c9b697',roof=main?'#343b43':'#4d5256',trim='#ded8c9',front=y+d;
 m.box(x-.07,y-.07,.02,w+.14,d+.14,.31,'#79766d',MAT.concrete);
 m.box(x,y,.33,w,d,h-.33,siding,MAT.siding);
 for(let px of [x-.055,x+w-.085])for(let py of [y-.055,front-.085])m.box(px,py,.31,.14,.14,h-.31,trim,MAT.siding);
 let over=.38, e=h+.06,rise=1.7,mid=y+d/2,lo=y-over,hi=front+over,L=x-over,R=x+w+over;
 m.face(V(L,lo,e),V(R,lo,e),V(R,mid,e+rise),V(L,mid,e+rise),roof,MAT.roof);
 m.face(V(R,hi,e),V(L,hi,e),V(L,mid,e+rise),V(R,mid,e+rise),roof,MAT.roof);
 m.tri(V(x,y,h),V(x,mid,e+rise),V(x,front,h),siding,MAT.siding);
 m.tri(V(x+w,y,h),V(x+w,front,h),V(x+w,mid,e+rise),siding,MAT.siding);
 m.path([V(L,lo,e-.03),V(L,mid,e+rise-.03),V(L,hi,e-.03)],.055,trim);
 m.path([V(R,lo,e-.03),V(R,mid,e+rise-.03),V(R,hi,e-.03)],.055,trim);
 m.box(L,hi-.03,e-.17,R-L,.10,.12,'#b6b7b2',MAT.metal);
 m.path([V(R-.08,hi,e-.11),V(R-.08,hi,.24)],.045,'#b7b7ae',MAT.metal);
 // Windows on four sides (local tangent, outward normal) with exterior frame, inset panes and sill.
 function window(u,z,side,burn=false){
 let P=(a,b,n)=>side===0?V(x+a,front+n,b):side===1?V(x+w+n,y+a,b):side===2?V(x+a,y-n,b):V(x-n,y+a,b);
 let panel=(a,b,W,H,n,c,mat=0)=>m.face(P(a,b,n),P(a+W,b,n),P(a+W,b+H,n),P(a,b+H,n),c,mat);
 let width=1.08,height=1.15;
 panel(u-.08,z-.08,width+.16,height+.16,.012,trim);
 panel(u,z,width,height,.024,burn?'#713e27':'#283c48',burn?MAT.glow:MAT.glass);
 panel(u+width/2-.027,z,.054,height,.035,'#b6b5a7');
 panel(u,z+height*.49,width,.045,.035,'#b6b5a7');
 panel(u-.1,z-.10,width+.2,.075,.046,trim);
 if(!burn){panel(u+.09,z+.10,.13,height-.2,.031,'#526473',MAT.glass);panel(u+.76,z+.10,.20,height-.2,.031,'#536775',MAT.glass)}
 }
 for(let side of [0,2]){for(let j=.78;j<w-1.3;j+=2.23){window(j,h-1.65,side,false);if(side===2||j<w*.37||j>w*.68)window(j,.85,side)}}
 for(let side of [1,3])for(let j=.75;j<d-1.2;j+=2.3){window(j,h-1.65,side);window(j,.85,side)}
 // Entry porch, stoop, framed door and trim.
 let door=x+w*.49-.55;
 m.box(door-.16,front+.025,.32,1.42,.045,2.13,trim);m.box(door,front+.08,.34,1.1,.04,2.00,'#514a42',MAT.wood);
 m.box(door+.81,front+.13,1.25,.065,.05,.065,'#b9a15d',MAT.chrome);
 m.box(door-.39,front,.035,1.88,1.12,.14,'#918e83',MAT.concrete);m.box(door-.25,front,.17,1.61,.69,.14,'#a5a092',MAT.concrete);
 m.box(door-.45,front+.01,2.48,1.9,1.06,.14,'#6d7069',MAT.roof);
 for(let dx of [-.38,1.3])m.box(door+dx,front+.81,.29,.095,.10,2.2,trim);
 if(main){m.box(x+w-1.25,y+.6,h-.1,.77,.78,2.04,'#8b6052',MAT.brick);m.box(x+w-1.31,y+.54,h+1.88,.89,.90,.14,'#93908b',MAT.concrete);
   m.box(x+w-.06,front-2.2,.32,.24,1.65,.21,'#666d6f',MAT.metal);
   m.box(x+w+.05,front-2.05,.53,.62,.74,.66,'#7e878a',MAT.grille);
 }
}
function tree(m,x,y,h,n){m.tube(V(x,y,.04),V(x,y,h*.78),h*.047,h*.016,'#685243',MAT.wood,10);for(let i=0;i<7;i++){let f=i/7,zz=h*(.34+f*.59),r=h*(.27*(1-f*.82));m.tube(V(x,y,zz),V(x,y,zz+h*.24),r,0.04,'#355949',MAT.leaves,9);if(i%2===0)m.ball(x+.15,y-.12,zz+.06,r*.85,r*.8,r*.42,'#456a50',MAT.leaves,5)}}
function bush(m,x,y,s,seed){for(let i=0;i<3;i++)m.ball(x+s*(rng(seed+i)-.5),y+s*(rng(seed+i+9)-.5),s*.36,s*.50,s*.46,s*.51,['#537148','#45643f','#687c47'][i],MAT.leaves,5)}
function car(m,x,y,c){m.box(x,y,.34,2.68,1.28,.53,c,MAT.metal);m.box(x+.69,y+.13,.84,1.28,1.02,.52,c,MAT.metal);
 m.box(x+.75,y+.10,1.00,1.16,.035,.26,'#29404c',MAT.glass);m.box(x+.75,y+1.145,1.0,1.16,.035,.26,'#29404c',MAT.glass);m.box(x+.67,y+.17,.92,.047,.94,.32,'#293b45',MAT.glass);
 for(let xx of [x+.47,x+2.17])for(let yy of [y-.025,y+1.305]){m.tube(V(xx,yy-.10,.38),V(xx,yy+.10,.38),.31,.31,'#24282a',0,14);m.tube(V(xx,yy-.111,.38),V(xx,yy+.111,.38),.17,.17,'#777d7d',MAT.chrome,10)}m.box(x-.02,y+.07,.47,.08,1.14,.10,'#c6c6b9',MAT.chrome);m.box(x+2.62,y+.08,.56,.08,.25,.10,'#b9332a',MAT.glow)
}
function truck(m,x,y,kind){
 const w=kind==='medic'?3.9:5.1,d=1.9,red=kind==='medic'?'#ddd9cb':'#a9282b',sideY=[y-.035,y+d+.035];
 m.box(x,y,.36,w,d,.40,'#252b2e',MAT.metal);
 m.box(x+.09,y+.07,.68,1.53,d-.14,1.21,red,MAT.metal);
 m.box(x+1.72,y+.035,.67,w-1.81,d-.07,1.29,red,MAT.metal);
 m.box(x+.22,y+.08,1.91,1.29,d-.16,.13,red,MAT.metal);
 m.box(x+.025,y+.12,1.22,.065,d-.24,.57,'#233841',MAT.glass);
 m.box(x-.025,y+.04,.68,.10,d-.08,.40,'#30393e',MAT.grille);
 m.box(x-.09,y-.02,.41,.16,d+.04,.12,'#b9c0c2',MAT.chrome);
 m.box(x+w-.05,y-.01,.46,.14,d+.02,.13,'#b7bfc1',MAT.chrome);
 for(let y0 of sideY){
   m.box(x+.34,y0,1.31,.93,.04,.43,'#30434c',MAT.glass);
   m.box(x+1.72,y0,.93,w-1.83,.045,.10,kind==='medic'?'#a33530':'#efe1a5',MAT.metal);
   m.box(x+.62,y0,.98,.33,.04,.045,'#b7bdbc',MAT.chrome);
   m.box(x+.14,y0,.73,1.31,.04,.08,'#91999a',MAT.chrome);
   if(kind!=='medic')for(let sx=x+1.89;sx<x+w-.63;sx+=.77){m.box(sx,y0,1.08,.67,.045,.72,'#8e999c',MAT.grille);m.box(sx+.21,y0-.009,1.10,.21,.06,.045,'#c9d0d1',MAT.chrome)}
   else{m.box(x+2.04,y0,1.2,.97,.045,.46,'#34464d',MAT.glass);m.box(x+3.22,y0,1.12,.32,.045,.50,'#c3c4bd',MAT.metal)}
 }
 for(let xx of [x+.71,x+w-.93])for(let yy of [y-.035,y+d+.035]){m.tube(V(xx,yy-.16,.40),V(xx,yy+.16,.40),.39,.39,'#222628',0,18);m.tube(V(xx,yy-.175,.40),V(xx,yy+.175,.40),.22,.22,'#929b9d',MAT.chrome,14);m.tube(V(xx,yy-.187,.40),V(xx,yy+.187,.40),.08,.08,'#444c50',MAT.metal,10)}
 for(let i=0;i<4;i++){m.box(x+.42+i*.19,y+.31,2.06,.16,1.28,.12,i%2?'#d3e7ee':'#9c2730',MAT.glow)}
 m.box(x+w-.36,y+.16,1.98,.26,.35,.11,'#d12731',MAT.glow);m.box(x+w-.36,y+d-.51,1.98,.26,.35,.11,'#d12731',MAT.glow);
 m.box(x-.035,y+.12,.87,.07,.32,.13,'#f3ecca',MAT.glow);m.box(x-.035,y+d-.44,.87,.07,.32,.13,'#f3ecca',MAT.glow);
 m.box(x+.18,y-.19,1.58,.22,.11,.19,'#31383a',MAT.metal);m.box(x+.18,y+d+.08,1.58,.22,.11,.19,'#31383a',MAT.metal);
 if(kind==='truck'){for(let dy of [.47,1.25])m.box(x+1.80,y+dy,2.06,w-1.98,.09,.13,'#bec8ca',MAT.chrome);for(let xx=x+1.90;xx<x+w-.19;xx+=.28)m.box(xx,y+.47,2.08,.075,.88,.07,'#c1c7c5',MAT.chrome)}
 else if(kind==='engine'){m.box(x+1.95,y+.24,2,1.08,1.4,.14,'#9f9b8d',MAT.metal);for(let i=0;i<6;i++)m.tube(V(x+3.13,y+.25+i*.25,2.05),V(x+w-.15,y+.25+i*.25,2.05),.085,.085,'#bca665',MAT.wood,8)}
}
function firefighter(m,x,y,seed,medic=false,step=0,walking=false){let z=.04,c=medic?'#3d5264':'#b39a62',dark='#33383a',swing=walking?Math.sin(step*Math.PI*2)*.19:0,bob=walking?Math.abs(Math.sin(step*Math.PI*2))*.045:0;
 for(let [i,d] of [-.11,.11].entries()){let foot=(i?1:-1)*swing, knee=foot*.44, lift=walking?Math.max(0,Math.cos(step*Math.PI*2+i*Math.PI))*.10:0;
 m.box(x+d-.08,y+foot-.10,z+lift,.15,.26,.12,dark);
 m.tube(V(x+d,y+foot,z+.13+lift),V(x+d,y+knee,z+.32),.080,.083,c,0,7);
 m.tube(V(x+d,y+knee,z+.28),V(x+d*.75,y,z+.55+bob),.083,.10,c,0,7);
 m.tube(V(x+d,y+foot*.77,z+.21+lift),V(x+d,y+foot*.62,z+.27+lift),.087,.087,'#c9db94',MAT.glow,7)}
 m.ball(x,y,z+.70+bob,.21,.135,.23,c,0,5);
 m.tube(V(x-.17,y,z+.69+bob),V(x-.29,y-swing*.72+.04,z+.47+bob),.079,.066,c,0,7);m.tube(V(x+.17,y,z+.69+bob),V(x+.27,y+swing*.72+.08,z+.51+bob),.079,.066,c,0,7);
 m.box(x-.13,y-.20,z+.49+bob,.26,.11,.37,'#303c3d',MAT.metal);m.tube(V(x,y-.22,z+.49+bob),V(x,y-.22,z+.91+bob),.085,.085,'#acb1a2',MAT.metal,8);
 m.ball(x,y,z+.99+bob,.115,.105,.13,'#a67c57',0,5);m.ball(x,y,z+1.075+bob,.19,.16,.09,medic?'#dde0d8':'#dcb03a',MAT.metal,5);m.tube(V(x,y,z+1.02+bob),V(x,y,z+1.06+bob),.205,.185,medic?'#deded7':'#ddb23d',MAT.metal,12);m.box(x-.16,y+.125,z+.61+bob,.32,.015,.07,'#d0e5a0',MAT.glow);
}
function hydrant(m,x,y){m.tube(V(x,y,.05),V(x,y,.66),.16,.16,'#caa344',MAT.metal,12);m.ball(x,y,.66,.18,.17,.15,'#d2ab42',MAT.metal,6);m.tube(V(x-.25,y,.45),V(x+.25,y,.45),.10,.10,'#c7a14b',MAT.metal,10)}
function buildStaticWorld(){
 let m=new Mesh();m.quad(-70,-70,-.08,140,140,'#6f7957',MAT.grass);
 m.quad(-70,4.9,-.02,140,8.4,'#383c3d',MAT.asphalt);
 m.box(-70,4.68,-.015,140,.22,.13,'#b2b1a4',MAT.concrete);m.box(-70,13.3,-.015,140,.22,.13,'#a7a79c',MAT.concrete);
 m.quad(-70,3.36,.045,140,1.32,'#a9aaa2',MAT.concrete);m.quad(-70,13.54,.045,140,1.15,'#a9aaa2',MAT.concrete);
 for(let x=-65;x<65;x+=3.25){m.quad(x,8.99,.001,1.56,.10,'#c9ac60');m.quad(x,3.37,.048,.025,1.28,'#6d716d');m.quad(x,13.56,.048,.025,1.1,'#6d716d')}
 m.quad(-23,-12,-.065,47,15.35,'#7c8760',MAT.grass);
 for(let x of [-12,8,22]){m.path([V(x,-11,.14),V(x,2.9,.14)],.025,'#746b52',MAT.wood)}
 for(let [x,y,w,d,h,style] of [[-17,-6,7,6,3.6,'blue'],[-5,-5,9,6.5,4.25,'sand'],[9,-7,7.6,6.5,3.6,'green']]){building(m,x,y,w,d,h,style,x===-5);let front=y+d;
 m.quad(x+w*.49-.8,front+.8,.05,1.6,3.34-(front+.8),'#aaa99e',MAT.concrete);
 m.quad(x+w+.18,front-1.6,.035,2.4,4.68-(front-1.6),'#a7a69b',MAT.concrete);
 for(let j=0;j<5;j++)bush(m,x+.55+j*w/5,front+.37,.53,j+Math.abs(x))}
 // Fence detail along the back garden, service lane, scattered lawn borders.
 for(let x=-20;x<20;x+=1.15){m.box(x,-10.9,0,.10,.12,1.06,'#887557',MAT.wood);m.box(x,-10.83,.31,1.11,.05,.13,'#a28b65',MAT.wood);m.box(x,-10.83,.75,1.11,.05,.12,'#a28b65',MAT.wood)}
 for(let [x,y,h] of [[-8,-8,4.9],[7,-7,5.1],[-11,2,4.2],[8,2.6,4.5],[-18,3,4], [18,.2,4.8],[-3,-10,4.1],[5,-12,4.5],[-24,-4,5.2],[22,-4,5.3],[24,15,5.5],[-21,15,5]])tree(m,x,y,h,x);
 for(let i=0;i<26;i++){let x=-24+rng(i)*48,y=-15+rng(i+30)*3;bush(m,x,y,.4+rng(i+70)*.5,i)}
 car(m,13,-.3,'#737f91');car(m,-18,14.8,'#92948f');
 hydrant(m,-8.2,3.75);return new Float32Array(m.data);
}
const modelCache=new Map();
function model(key,fn){if(!modelCache.has(key)){let m=new Mesh();fn(m);modelCache.set(key,new Float32Array(m.data))}return modelCache.get(key)}
function crewModel(m,p){let medic=p.id==='m1',phase=Math.floor(p.step*8)%8,walking=p.moving,key='crew:'+medic+':'+walking+':'+phase;m.place(model(key,o=>firefighter(o,0,0,0,medic,phase/8,walking)),p.x,p.y,0,p.heading)}
function buildAnimatedWorld(frame,state){let m=new Mesh();
 for(let p of frame.trucks){let kind=p.id==='m1'?'medic':p.id==='t1'?'truck':'engine';m.place(model('truck:'+kind,o=>truck(o,0,0,kind)),p.x,p.y)}
 for(let line of frame.lines){let [x,y]=line.truck,[tx,ty]=line.target;
  let pts=line.role==='Water supply'?[V(-8.2,3.75,.23),V(-8.1,4.4,.07),V(x+4.25,4.5,.07),V(x+4.25,y+1.90,.40)]:[V(x+4.3,y+1.85,.25),V(x+4.3,4.9,.06)];if(line.role!=='Water supply'){if(ty<-5.25){let side=tx<-.5?-5.85:4.9;pts.push(V(side,4.65,.06),V(side,ty,.06),V(tx,ty,.25))}else pts.push(V(tx,4.65,.06),V(tx,ty,.25))}
  if(line.progress>0)m.path(hosePath(pts,line.progress),line.role==='Water supply'?.075:.065,line.role==='Water supply'?'#4f9bc0':'#cfb448',MAT.metal)
 }
 let res=frame.rescue,escort=res?.moving?(res.transferred?'m1':'t1'):null;
 for(let p of frame.people)if(!(escort===p.id&&p.j<2))crewModel(m,p);
 if(res&&(!res.transferred||res.moving)){
  const angle=res.heading-Math.PI/2;
  m.place(model('stretcher',o=>{o.box(-.68,-.24,.68,1.36,.48,.10,'#c8ad55',MAT.metal);for(let xx of [-.52,.52])for(let yy of [-.16,.16]){o.tube(V(xx,yy,.10),V(xx,yy,.62),.035,.035,'#b5bfc1',MAT.chrome,6);o.tube(V(xx,yy-.03,.10),V(xx,yy+.03,.10),.095,.095,'#313b3e',0,10)}o.ball(-.49,0,.86,.13,.12,.13,'#dfba90',0,5);o.box(-.36,-.17,.80,.96,.34,.13,'#68828b',0);}),res.x,res.y,0,angle);
  if(escort){for(let i of [0,1]){let off=(i?1:-1)*.72;crewModel(m,{id:escort,x:res.x+Math.cos(angle)*off,y:res.y+Math.sin(angle)*off,heading:res.heading,step:res.progress*18%1,moving:true})}}
 }
 if(state?.incident){
  for(let room of ROOMS){let v=state.incident.rooms[room.id];if(v.fire<10&&!v.windowFailed&&v.smoke<55)continue;let [x,y,z]=room.xyz,front=room.side==='alpha',p=(dx,dz,offset=0)=>V(x+dx,y+(front?offset:-offset),z+dz);
   let glass=v.windowFailed?'#251e1a':v.fire>=15?'#8e4423':'#3a3b35';m.face(p(-.47,-.48),p(.47,-.48),p(.47,.48),p(-.47,.48),glass,v.fire>=15?MAT.glow:MAT.glass);
   if(v.windowFailed){m.tri(p(-.48,.48,.014),p(-.32,.26,.014),p(-.06,.48,.014),'#9d9a89',MAT.glass);m.tri(p(.47,-.48,.016),p(.22,-.48,.016),p(.47,-.17,.016),'#a39c86',MAT.glass);m.box(x-.58,y+(front?.006:-.07),z+.48,1.16,.07,.13,'#44352b',MAT.wood)}
  }
  if(state.incident.roofFailed){let z=y=>6.035-(y+1.75)*.472;let p=(x,y)=>V(x,y,z(y));m.face(p(-2.6,-1.58),p(.2,-1.58),p(.38,.56),p(-2.25,.78),'#252322',MAT.roof);
   for(let k=0;k<4;k++)m.path([p(-2.4+k*.68,-1.45),p(-2.2+k*.68,.56)],.06,'#55443a',MAT.wood)}
  for(let zone of ['west','east'])if(state.incident.exposure[zone]>=55){let x=zone==='west'?-13.4:13.7,y=zone==='west'?.08:-.42,z=2.55;m.face(V(x-.44,y,z-.46),V(x+.44,y,z-.46),V(x+.44,y,z+.46),V(x-.44,y,z+.46),'#65452d',MAT.glow)}
 }
 return new Float32Array(m.data);
}
export function buildWorld(state,available){let a=buildStaticWorld(),b=buildAnimatedWorld(createAnimator(available,true).update(state,0),state),out=new Float32Array(a.length+b.length);out.set(a);out.set(b,a.length);return out}

const vert=`attribute vec3 aPos,aNormal,aColor;attribute float aMat;uniform mat4 uVP,uLight;varying vec3 vP,vN,vC;varying float vM;varying vec4 vShadow;void main(){vP=aPos;vN=aNormal;vC=aColor;vM=aMat;vShadow=uLight*vec4(aPos,1.);gl_Position=uVP*vec4(aPos,1.);}`;
const frag=`precision highp float;varying vec3 vP,vN,vC;varying float vM;varying vec4 vShadow;uniform sampler2D uShadow;uniform vec3 uEye,uFirePos;uniform float uFire;uniform float uTime;float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}float shadow(vec3 n){vec3 p=vShadow.xyz/vShadow.w*.5+.5;if(p.x<.002||p.x>.998||p.y<.002||p.y>.998||p.z>1.)return 1.;float sum=0.;for(int x=-1;x<=1;x++){for(int y=-1;y<=1;y++){vec2 s=texture2D(uShadow,p.xy+vec2(float(x),float(y))/1024.).rg;float depth=s.x+s.y/255.;sum+=step(p.z-.0017,depth);}}return sum/9.;}
void main(){vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.);vec3 c=vC;float m=vM;float tex=1.;vec2 q=abs(n.x)>.7?vP.yz:abs(n.y)>.7?vP.xz:vP.xy;float n1=noise(q*11.),n2=noise(q*59.);if(m==1.)tex=.83+.18*n1+.10*n2;else if(m==2.)tex=.76+.22*noise(q*.75)+.14*noise(q*5.)+.10*n2;else if(m==3.){float strip=fract(vP.z*5.7);tex=.92+.10*n1-.11*smoothstep(.85,.98,strip)+.035*n2;}else if(m==4.){vec2 h=vec2(vP.x*3.3,(vP.y+vP.z*.6)*7.2);h.x+=mod(floor(h.y),2.)*.5;vec2 f=fract(h);tex=.79+.18*hash(floor(h))+.08*n2-.13*(1.-step(.065,f.y));}else if(m==5.){vec2 h=vec2((vP.x+vP.y)*3.1,vP.z*6.);h.x+=mod(floor(h.y),2.)*.5;vec2 f=fract(h);tex=.83+.22*hash(floor(h));if(f.x<.07||f.y<.10) c=mix(c,vec3(.64,.60,.53),.65);}else if(m==10.)tex=.70+.25*n1+.20*n2;else if(m==11.)tex=.92+.12*n1+.05*n2;else if(m==12.)tex=.65+.35*smoothstep(.2,.8,fract(vP.z*20.))+.06*n2;else if(m==13.)tex=.79+.23*noise(vec2(q.x*16.,q.y*1.5))+.07*n2;
 vec3 L=normalize(vec3(-.55,-.45,.84)),E=normalize(uEye-vP),H=normalize(L+E);float dif=max(dot(n,L),0.);float s=shadow(n);float amb=.58+.20*max(n.z,0.);float spec=pow(max(dot(n,H),0.),m==7.?45.:m==9.?30.:20.);float shine=(m==7.? .62:m==9.? .65:m==6.? .22:.055);vec3 light=vec3(amb*.91,amb*.98,amb*1.04)+vec3(1.,.92,.78)*dif*s*.67;
 vec3 result=c*tex*light+spec*shine*s;float fdist=distance(vP,uFirePos);float fire=uFire*.3/(1.+fdist*fdist*.25);result+=vec3(1.,.28,.025)*fire*(.8+.2*sin(uTime*9.));if(m==8.)result+=c*.13;if(m==7.)result+=vec3(.09,.15,.19)*pow(1.-abs(dot(n,E)),2.);float fog=smoothstep(37.,100.,distance(vP,uEye));result=mix(result,vec3(.56,.64,.65),fog*.64);gl_FragColor=vec4(clamp(result,0.,1.),1.);}`;
const shadowVert=`attribute vec3 aPos;uniform mat4 uLight;void main(){gl_Position=uLight*vec4(aPos,1.);}`;
const shadowFrag=`precision highp float;void main(){float d=gl_FragCoord.z;gl_FragColor=vec4(floor(d*255.)/255.,fract(d*255.),0.,1.);}`;
const partVert=`attribute vec3 aPos;attribute vec3 aInfo;uniform mat4 uVP;uniform float uScale;varying vec3 vInfo;void main(){gl_Position=uVP*vec4(aPos,1.);gl_PointSize=clamp(aInfo.x*uScale/max(gl_Position.w,2.),2.,180.);vInfo=aInfo;}`;
const partFrag=`precision mediump float;varying vec3 vInfo;void main(){vec2 p=gl_PointCoord*2.-1.;float d=length(p);if(d>1.)discard;float soft=pow(max(0.,1.-d*d),2.2);vec3 c;float a;if(vInfo.z<.5){float swirl=.86+.09*sin(p.x*11.+p.y*8.)+.05*cos(p.y*18.-p.x*3.);c=mix(vec3(.12,.13,.14),vec3(.49,.48,.46),min(1.,d*.93+vInfo.y*.10));a=soft*vInfo.y*swirl;}else if(vInfo.z<1.5){float f=max(0.,1.-abs(p.x)*1.4-abs(p.y+.13)*.7);c=mix(vec3(1.,.17,.014),vec3(1.,.91,.31),pow(soft,2.));a=soft*f*vInfo.y;}else {c=vInfo.z>3.5?vec3(.68,.87,1.):vInfo.z<2.5?vec3(1.,.05,.025):vec3(.25,.65,1.);a=soft*vInfo.y;}gl_FragColor=vec4(c,a);}`;
function program(gl,v,f){let compile=(type,src)=>{let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};let p=gl.createProgram(),vs=compile(gl.VERTEX_SHADER,v),fs=compile(gl.FRAGMENT_SHADER,f);gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
export function createRenderer(fallback,available){
 let canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';let gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:true,powerPreference:'low-power'});if(!gl)return null;
 let scene,shadow,part,tex,fbo,rb,meshBuf,dynamicBuf,particleBuf;try{
 scene=program(gl,vert,frag);shadow=program(gl,shadowVert,shadowFrag);part=program(gl,partVert,partFrag);
 meshBuf=gl.createBuffer();dynamicBuf=gl.createBuffer();particleBuf=gl.createBuffer();tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1024,1024,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 fbo=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);rb=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,rb);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,1024,1024);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,rb);if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Shadow framebuffer unavailable');gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }catch(e){return null}
 fallback.insertAdjacentElement('afterend',canvas);
 fallback.style.opacity='0';
 let lastVP=null,lastViewport=null;
 let lost=false, count=0,dynamicCount=0,oldW=0,oldH=0,lastUpdate=-Infinity,lastShadow=-Infinity,lastSignature='',reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,animator=createAnimator(available,reduced),frame=null;const staticMesh=buildStaticWorld();gl.bindBuffer(gl.ARRAY_BUFFER,meshBuf);gl.bufferData(gl.ARRAY_BUFFER,staticMesh,gl.STATIC_DRAW);count=staticMesh.length/10;
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;canvas.style.display='none';fallback.style.opacity='1'});
 // Keep the existing renderer active if a graphics context is lost.
 let light=multiply(ortho(-35,35,-35,35,1,120),look([-30,-25,55],[0,1,0]));
 const un=(p,n)=>gl.getUniformLocation(p,n);
 const attr=(p,n,size,stride,offset)=>{let loc=gl.getAttribLocation(p,n);if(loc>=0){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,stride,offset)}return loc};
 const clearAttrs=ids=>ids.forEach(i=>{if(i>=0)gl.disableVertexAttribArray(i)});
 function shadowPass(){
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.viewport(0,0,1024,1024);gl.clearColor(1,1,1,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.BLEND);gl.useProgram(shadow);gl.uniformMatrix4fv(un(shadow,'uLight'),false,light);
  for(let [buf,n] of [[meshBuf,count],[dynamicBuf,dynamicCount]]){if(!n)continue;gl.bindBuffer(gl.ARRAY_BUFFER,buf);let a=attr(shadow,'aPos',3,40,0);gl.drawArrays(gl.TRIANGLES,0,n);clearAttrs([a])}gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 function updateWorld(state,t){let signature=JSON.stringify([state.crews,state.placements,state.targets,state.flags.search,state.flags.medical,available(state,'e2'),available(state,'m1'),state.ended,state.water,state.fire,state.incident,Object.values(state.commandBoard?.teams||{}).map(t=>t.relief)]);
 let next=animator.update(state,t);let moving=next.animating||frame?.animating, settled=!!frame?.animating&&!next.animating;frame=next;
 if(signature!==lastSignature||settled||moving&&t-lastUpdate>65){lastSignature=signature;lastUpdate=t;let vertices=buildAnimatedWorld(frame,state);dynamicCount=vertices.length/10;gl.bindBuffer(gl.ARRAY_BUFFER,dynamicBuf);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.DYNAMIC_DRAW);if(t-lastShadow>100||lastShadow===-Infinity||!moving||settled){shadowPass();lastShadow=t}}
 }
 function particles(state,t,eye,VP,H){let a=[],time=t/1000,fire=state.fire/100,smoke=state.smoke/100,addP=(x,y,z,s,opacity,kind)=>a.push({p:[x,y,z,s,opacity,kind],d:(x-eye[0])**2+(y-eye[1])**2+(z-eye[2])**2});
 const wind=state.incident.wind==='east'?1:-1;
 for(let [j,room] of ROOMS.entries()){let v=state.incident.rooms[room.id],[rx,ry,rz]=room.xyz,sm=v.smoke/100,f=v.fire/100,dir=room.side==='alpha'?1:-1;
  if(sm>.15){let n=Math.ceil(40*sm);for(let i=0;i<n;i++){let p=(time*.105+i/n+j*.17)%1,rr=rng(i+j*99),ss=rng(i+j*103);addP(rx+wind*p*4.5+Math.sin(p*9+i*2.7)*(.25+p*.72),ry+dir*(.25+p*.7)+(rr-.5)*(1.+p*2.3),rz+.30+p*8.4,(1.+p*3.5)*(.72+ss*.55),sm*(.42+.33*(1-p))*(1-p*.78),0)}}
  if(f>.08){let n=Math.ceil(28*f);for(let i=0;i<n;i++){let p=(time*(.65+rng(i+j*7)*.8)+rng(i+j*6))%1;addP(rx+(rng(i+j*21)-.5)*.82+Math.sin(p*5+i)*.16,ry+dir*(.14+p*.10),rz-.22+p*(.9+f*1.45),(.48+f)*(1-p*.43),Math.min(1,f*1.6)*(1-p*.6),1)}}
 }
 if(state.incident.roofFailed){for(let i=0;i<38;i++){let p=(time*.11+i/38)%1;addP(-1.35+wind*p*4.8+Math.sin(i*3)*.7,-.2+(rng(i+70)-.5)*2,5.8+p*7.4,1.4+p*3,.55*(1-p*.7),0)}}
 for(let zone of ['west','east'])if(state.incident.exposure[zone]>=55){let xx=zone==='west'?-13.4:13.7;for(let i=0;i<22;i++){let p=(time*.10+i/22)%1;addP(xx+wind*p*2.7+(rng(i+77)-.5),-.1+(rng(i+79)-.5),3.4+p*4.8,1.+p*2.1,state.incident.exposure[zone]/100*.32*(1-p*.7),0)}}
 let blink=(Math.sin(time*12)>0)?1:.13;for(let {x,y} of frame.trucks){addP(x+.54,y+.38,2.2,.63,.60*blink,2);addP(x+.88,y+1.55,2.2,.59,.53*(1.13-blink),3)}
 if(frame.waterActive)for(let line of frame.lines.filter(l=>l.role!=='Water supply'&&l.progress>.96&&l.active!==false)){let [x,y]=line.target,zone=line.role==='Exposure protection'?(x>0?'east':'west'):y<-5.25?'rear':x>4?'east':'west',room=ROOMS.filter(r=>r.zone===zone).sort((a,b)=>state.incident.rooms[b.id].fire-state.incident.rooms[a.id].fire)[0],tx=line.role==='Exposure protection'?(zone==='east'?13.7:-13.4):room.xyz[0],ty=line.role==='Exposure protection'?0:room.xyz[1],tz=line.role==='Exposure protection'?2.5:room.xyz[2];for(let i=0;i<44;i++){let p=(time*2.7+i/44)%1;addP(x+(tx-x)*p+(rng(i+211)-.5)*p*.35,y+(ty-y)*p+(rng(i+304)-.5)*p*.2,.72+p*(tz-.72)+Math.sin(p*Math.PI)*.35,.16+p*.22,.70*(1-p*.5),4)}}
 a.sort((x,y)=>y.d-x.d);let data=new Float32Array(a.flatMap(o=>o.p));gl.bindBuffer(gl.ARRAY_BUFFER,particleBuf);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);gl.useProgram(part);gl.uniformMatrix4fv(un(part,'uVP'),false,VP);gl.uniform1f(un(part,'uScale'),H/(2*Math.tan(.40)));let ids=[attr(part,'aPos',3,24,0),attr(part,'aInfo',3,24,12)];gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.drawArrays(gl.POINTS,0,a.length);gl.depthMask(true);gl.disable(gl.BLEND);clearAttrs(ids);
 }
 return {anchors(){return frame?{trucks:frame.trucks.map(p=>({id:p.id,x:p.x+2.4,y:p.y+.9,z:2.23})),people:frame.people.filter(p=>p.j===0).map(p=>({id:p.id,x:p.x,y:p.y,z:1.22}))}:null},project(x,y,z){if(!lastVP||!lastViewport)return null;let v=lastVP,p=[x,y,z,1],clip=[0,1,2,3].map(row=>p.reduce((sum,q,i)=>sum+v[i*4+row]*q,0));if(clip[3]<=0)return null;return [(clip[0]/clip[3]*.5+.5)*lastViewport[0],(.5-clip[1]/clip[3]*.5)*lastViewport[1]]},draw(state,angle,zoom,t,W,H,dpr){
 if(lost||gl.isContextLost())return false;
 let r=Math.min(dpr,1.7);if(W!==oldW||H!==oldH){oldW=W;oldH=H;canvas.width=Math.round(W*r);canvas.height=Math.round(H*r)}
 let now=performance.now();updateWorld(state,now);t=reduced?0:now;
 let a=.53+angle*Math.PI/2,dist=38/zoom,center=[0,2.7,1.3],eye=[center[0]+Math.sin(a)*dist*.80,center[1]+Math.cos(a)*dist*.80,center[2]+dist*.63],vp=multiply(perspective(.80,W/H,.5,170),look(eye,center));
 lastVP=vp;lastViewport=[W,H];gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.57,.66,.69,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.disable(gl.CULL_FACE);gl.useProgram(scene);gl.uniformMatrix4fv(un(scene,'uVP'),false,vp);gl.uniformMatrix4fv(un(scene,'uLight'),false,light);gl.uniform3fv(un(scene,'uEye'),eye);gl.uniform1f(un(scene,'uFire'),state.fire/100);let hottest=ROOMS.reduce((a,b)=>state.incident.rooms[a.id].fire>=state.incident.rooms[b.id].fire?a:b);gl.uniform3fv(un(scene,'uFirePos'),hottest.xyz);gl.uniform1f(un(scene,'uTime'),t/1000);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(un(scene,'uShadow'),0);for(let [buf,n] of [[meshBuf,count],[dynamicBuf,dynamicCount]]){if(!n)continue;gl.bindBuffer(gl.ARRAY_BUFFER,buf);let ids=[attr(scene,'aPos',3,40,0),attr(scene,'aNormal',3,40,12),attr(scene,'aColor',3,40,24),attr(scene,'aMat',1,40,36)];gl.drawArrays(gl.TRIANGLES,0,n);clearAttrs(ids)}particles(state,t,eye,vp,canvas.height);return true;
 }};
}



// Shared primitives for the separate interior cutaway camera.
export {Mesh,multiply,look,perspective,firefighter,program,partVert,partFrag};
