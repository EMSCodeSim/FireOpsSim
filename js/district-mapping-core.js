// Geographic training geometry and randomized assessment logic. No external dependencies.
export const FRANKTOWN = { name: 'Franktown, Colorado — training area', lat: 39.39138, lon: -104.75275, km: 5 };
export function boundsFor({lat, lon, km}) {
  if (![lat, lon, km].every(Number.isFinite) || Math.abs(lat)>80 || Math.abs(lon)>179 || km<1 || km>10)
    throw new Error('Enter a latitude from −80 to 80, longitude from −179 to 179, and a 1–10 km map width.');
  const dy=km/222.4, dx=dy/Math.cos(lat*Math.PI/180);
  return { south:lat-dy, north:lat+dy, west:lon-dx, east:lon+dx };
}
export function queryFor(b) {
  const box=[b.south,b.west,b.north,b.east].map(n=>n.toFixed(6)).join(',');
  return '[out:json][timeout:25];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"]('+box+');out tags geom('+box+');';
}
function clip(a,b,box) {
  let lo=0, hi=1; const dx=b.lon-a.lon, dy=b.lat-a.lat;
  for (const [p,q] of [[-dx,a.lon-box.west],[dx,box.east-a.lon],[-dy,a.lat-box.south],[dy,box.north-a.lat]]) {
    if (p===0) { if(q<0) return null; continue; }
    const t=q/p;
    if(p<0) lo=Math.max(lo,t); else hi=Math.min(hi,t);
    if(hi<=lo) return null;
  }
  return [{lon:a.lon+lo*dx,lat:a.lat+lo*dy},{lon:a.lon+hi*dx,lat:a.lat+hi*dy}];
}
export function normalize(data, bounds) {
  if (!Array.isArray(data?.elements) || data.remark) throw new Error('Map data was incomplete. Try again later or use a smaller area.');
  const roads=[]; const names=new Map();
  for (const element of data.elements) {
    if(element.type!=='way'||!Array.isArray(element.geometry)) continue;
    const tag=element.tags||{};
    const label=typeof tag.name==='string'&&tag.name.trim()?tag.name.trim():typeof tag.ref==='string'?tag.ref.trim():'';
    const key=label.toLocaleLowerCase();
    const segments=[];
    for(let i=1;i<element.geometry.length;i++){
      const a=element.geometry[i-1],b=element.geometry[i];
      if(!a||!b||![a.lat,a.lon,b.lat,b.lon].every(Number.isFinite)) continue;
      const part=clip(a,b,bounds); if(part) segments.push(part);
    }
    if(!segments.length) continue;
    roads.push({key,label,kind:tag.highway||'',segments});
    if(key&&!names.has(key)) names.set(key,label);
  }
  if(!roads.length) throw new Error('No roads were found in this area. Check the coordinates or select a larger map.');
  return {roads, streets:[...names].map(([key,label])=>({key,label})).sort((a,b)=>a.label.localeCompare(b.label))};
}
export function shuffle(values,random=Math.random){
  const a=[...values]; for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;
}
export function questionsFor(streets, limit=10, random=Math.random){
  if(streets.length<4) return [];
  return shuffle(streets,random).slice(0,limit).map(target=>({
    target, choices:shuffle([target,...shuffle(streets.filter(s=>s.key!==target.key),random).slice(0,3)],random)
  }));
}
export function score(questions, answers){
  const correct=questions.filter((q,i)=>answers[i]===q.target.key).length;
  return {correct,total:questions.length,answered:questions.filter((q,i)=>typeof answers[i]==='string').length,
    percent:questions.length?Math.round(correct/questions.length*100):0};
}

// Expand the visual context only; the original bounds remain the quiz authority.
export function contextBoundsFor(area){
  const b=boundsFor(area);
  return {south:area.lat+2*(b.south-area.lat),north:area.lat+2*(b.north-area.lat),west:area.lon+2*(b.west-area.lon),east:area.lon+2*(b.east-area.lon)};
}
export function contextLabelVisible(key,target,answeredPractice=false){
  return !target||key!==target||answeredPractice;
}
