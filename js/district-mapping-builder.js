import {boundsFor,shuffle,questionsFor} from './district-mapping-core.js';
const EPS=1e-10;
export const TYPES=['Fire station','Hydrant','Cistern','Water supply','School','Gate','Dead end','Landmark','Dispatch address'];
const cross=(a,b,c)=>(b.lon-a.lon)*(c.lat-a.lat)-(b.lat-a.lat)*(c.lon-a.lon);
const within=(p,b)=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&p.lat>=b.south-EPS&&p.lat<=b.north+EPS&&p.lon>=b.west-EPS&&p.lon<=b.east+EPS;
const onSegment=(p,a,b)=>Math.abs(cross(a,b,p))<EPS&&p.lon>=Math.min(a.lon,b.lon)-EPS&&p.lon<=Math.max(a.lon,b.lon)+EPS&&p.lat>=Math.min(a.lat,b.lat)-EPS&&p.lat<=Math.max(a.lat,b.lat)+EPS;
export function inside(p,polygon){
  if(!polygon?.length)return true;
  let hit=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[j],b=polygon[i];
    if(onSegment(p,a,b))return true;
    if((a.lat>p.lat)!==(b.lat>p.lat)&&p.lon<(b.lon-a.lon)*(p.lat-a.lat)/(b.lat-a.lat)+a.lon)hit=!hit;
  }
  return hit;
}
function intersects(a,b,c,d){
  const x=cross(a,b,c),y=cross(a,b,d),z=cross(c,d,a),w=cross(c,d,b);
  return (x*y<0&&z*w<0)||onSegment(c,a,b)||onSegment(d,a,b)||onSegment(a,c,d)||onSegment(b,c,d);
}
export function validateBoundary(points,bounds){
  if(!Array.isArray(points)||points.length<3||points.length>100||points.some(p=>!within(p,bounds)))throw Error('Draw 3–100 points inside the loaded map.');
  let area=0;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    if(Math.hypot(a.lon-b.lon,a.lat-b.lat)<1e-7)throw Error('Boundary points must be distinct.');
    area+=(a.lon-points[0].lon)*(b.lat-points[0].lat)-(b.lon-points[0].lon)*(a.lat-points[0].lat);
    for(let j=i+2;j<points.length;j++){
      if(i===0&&j===points.length-1)continue;
      if(intersects(a,b,points[j],points[(j+1)%points.length]))throw Error('Boundary edges cannot cross. Undo a point or redraw.');
    }
  }
  if(Math.abs(area)<1e-8)throw Error('Draw a boundary with a larger enclosed area.');
  return points.map(p=>({lat:p.lat,lon:p.lon}));
}
function clipSegment([a,b],polygon){
  const dx=b.lon-a.lon,dy=b.lat-a.lat,ts=[0,1];
  for(let i=0;i<polygon.length;i++){
    const c=polygon[i],d=polygon[(i+1)%polygon.length],ex=d.lon-c.lon,ey=d.lat-c.lat,den=dx*ey-dy*ex;
    if(Math.abs(den)<1e-16)continue;
    const ax=c.lon-a.lon,ay=c.lat-a.lat,t=(ax*ey-ay*ex)/den,u=(ax*dy-ay*dx)/den;
    if(t>0&&t<1&&u>=-EPS&&u<=1+EPS)ts.push(t);
  }
  ts.sort((x,y)=>x-y);
  const p=t=>({lon:a.lon+t*dx,lat:a.lat+t*dy}),out=[];
  for(let i=1;i<ts.length;i++)if(ts[i]-ts[i-1]>1e-8&&inside(p((ts[i]+ts[i-1])/2),polygon))out.push([p(ts[i-1]),p(ts[i])]);
  return out;
}
export function roadsWithin(roads,polygon){
  if(!polygon?.length)return roads;
  return roads.map(r=>({...r,segments:r.segments.flatMap(s=>clipSegment(s,polygon))})).filter(r=>r.segments.length);
}
export function streetsFor(roads){
  return [...new Map(roads.filter(r=>r.key).map(r=>[r.key,{key:r.key,label:r.label}])).values()].sort((a,b)=>a.label.localeCompare(b.label));
}
export function validateProfile(value,bounds){
  if(value!==undefined&&(!value||!Array.isArray(value.polygon)||!Array.isArray(value.landmarks)))throw Error('Invalid district setup.');
  const polygon=value?.polygon?.length?validateBoundary(value.polygon,bounds):[];
  const landmarks=value?.landmarks??[];
  if(!Array.isArray(landmarks)||landmarks.length>100)throw Error('A district can contain up to 100 landmarks.');
  const seen=new Set();
  const clean=landmarks.map(m=>{
    if(typeof m?.id!=='string'||!m.id||m.id.length>100||seen.has(m.id)||typeof m.name!=='string'||!m.name.trim()||m.name.length>80||!TYPES.includes(m.type)||!within(m,bounds))throw Error('Invalid landmark data.');
    seen.add(m.id);return {id:m.id,name:m.name.trim(),type:m.type,lat:m.lat,lon:m.lon};
  });
  return {polygon,landmarks:clean};
}
// Only use coincident vertices, never infer a connected intersection from a graphical crossing.
// Road data may still omit bridges/grade separation; the user validates local conditions.
export function intersectionsFor(roads,polygon=[]){
  const nodes=new Map();
  for(const r of roads){
    if(!r.key)continue;
    for(const seg of r.segments)for(const p of seg){
      if(!inside(p,polygon))continue;
      const k=p.lat.toFixed(6)+','+p.lon.toFixed(6);
      if(!nodes.has(k))nodes.set(k,{point:p,roads:new Map()});
      nodes.get(k).roads.set(r.key,r.label);
    }
  }
  const out=new Map();
  for(const n of nodes.values()){
    const keys=[...n.roads.keys()].sort();
    if(keys.length!==2)continue;
    const key='intersection:'+keys.join('|');
    if(!out.has(key))out.set(key,{key,label:keys.map(k=>n.roads.get(k)).join(' & '),point:n.point,kind:'intersection'});
  }
  return [...out.values()];
}
function pointQuestions(targets,random){
  if(targets.length<4)return [];
  return shuffle(targets,random).map(target=>({target,choices:shuffle([target,...shuffle(targets.filter(t=>t.key!==target.key),random).slice(0,3)],random)}));
}
export function districtQuestions(district,category='street',limit=10,random=Math.random){
  const streets=questionsFor(district.streets,limit,random).map(q=>({...q,target:{...q.target,kind:'street'}}));
  const intersections=pointQuestions(intersectionsFor(district.allRoads||district.roads,district.profile?.polygon),random);
  const uniqueMarks=new Map(), pointCounts=new Map();
  for(const m of district.profile?.landmarks||[]){const p=m.lat.toFixed(5)+','+m.lon.toFixed(5);pointCounts.set(p,(pointCounts.get(p)||0)+1);}
  for(const m of district.profile?.landmarks||[]){
    if(!inside(m,district.profile.polygon)||pointCounts.get(m.lat.toFixed(5)+','+m.lon.toFixed(5))!==1)continue;
    const label=m.name+' ('+m.type+')'; if(!uniqueMarks.has(label.toLowerCase()))uniqueMarks.set(label.toLowerCase(),{key:'landmark:'+m.id,label,point:{lat:m.lat,lon:m.lon},kind:'landmark'});
  }
  const marks=pointQuestions([...uniqueMarks.values()],random);
  return (category==='intersection'?intersections:category==='landmark'?marks:category==='mixed'?shuffle([...streets,...intersections,...marks],random):streets).slice(0,limit);
}
export const profileKey=area=>[area.lat,area.lon,area.km].map(n=>Number(n).toFixed(6)).join(',');
