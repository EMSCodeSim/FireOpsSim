// Training only: a distance-weighted, undirected graph of named mapped streets.
// Connections require shared vertices; no real-time traffic, access or turn restrictions.
import {shuffle} from './district-mapping-core.js';
import {inside} from './district-mapping-builder.js';
const MAX_SEGMENTS=40000, MAX_SNAP=150;
const key=p=>p.lat.toFixed(6)+','+p.lon.toFixed(6);
const distance=(a,b)=>111200*Math.hypot(b.lat-a.lat,(b.lon-a.lon)*Math.cos((a.lat+b.lat)*Math.PI/360));
function projection(p,a,b){
  const c=Math.cos(p.lat*Math.PI/180), x=(b.lon-a.lon)*c,y=b.lat-a.lat;
  const t=Math.max(0,Math.min(1,((p.lon-a.lon)*c*x+(p.lat-a.lat)*y)/(x*x+y*y)));
  const point={lat:a.lat+t*(b.lat-a.lat),lon:a.lon+t*(b.lon-a.lon)};
  return {t,point,distance:distance(p,point)};
}
export function responseNetwork(district){
  const nodes=new Map(), segments=[], marks=new Map();
  function node(p,id=key(p)){
    if(!nodes.has(id))nodes.set(id,{id,point:p,edges:[],names:new Set()});
    return nodes.get(id);
  }
  function join(a,b,road){
    const meters=distance(a.point,b.point);if(meters<.01)return;
    a.names.add(road.label);b.names.add(road.label);
    a.edges.push({to:b.id,road:road.label,meters});b.edges.push({to:a.id,road:road.label,meters});
  }
  for(const road of district.roads){
    if(!road.key||!road.label)continue;
    for(const [a,b] of road.segments){
      if(key(a)===key(b))continue;
      if(segments.length>=MAX_SEGMENTS)throw Error('This map is too detailed for the local drill. Load a smaller area.');
      segments.push({road,a:node(a),b:node(b),cuts:[]});
    }
  }
  for(const mark of district.profile?.landmarks||[]){
    if(!['Fire station','Dispatch address'].includes(mark.type)||!inside(mark,district.profile.polygon))continue;
    let best=null;
    for(const segment of segments){
      const snap=projection(mark,segment.a.point,segment.b.point);
      if(!best||snap.distance<best.distance)best={...snap,segment};
    }
    if(!best||best.distance>MAX_SNAP||!inside(best.point,district.profile.polygon))continue;
    const id=best.t<1e-6?best.segment.a.id:best.t>1-1e-6?best.segment.b.id:'snap:'+key(best.point)+':'+best.segment.a.id+':'+best.segment.b.id;
    const n=node(best.point,id);
    if(id!==best.segment.a.id&&id!==best.segment.b.id)best.segment.cuts.push({t:best.t,node:n});
    marks.set(mark.id,{...mark,node:n.id,point:n.point});
  }
  for(const s of segments){
    const points=[s.a,...s.cuts.sort((a,b)=>a.t-b.t).map(x=>x.node),s.b];
    for(let i=1;i<points.length;i++)join(points[i-1],points[i],s.road);
  }
  const intersections=[...nodes.values()].filter(n=>n.names.size===2);
  const stations=[...marks.values()].filter(m=>m.type==='Fire station');
  const addresses=[...marks.values()].filter(m=>m.type==='Dispatch address');
  // Explicit demo origin, never presented as a real fire station.
  const center=district.area;
  const demo=intersections.sort((a,b)=>distance(a.point,center)-distance(b.point,center))[0];
  if(demo)stations.push({id:'demo-origin',name:'Demo station (fictional training start)',node:demo.id,point:demo.point,demo:true});
  return {nodes,stations,addresses,intersections};
}
function shortest(network,start){
  const dist=new Map([[start,0]]), prev=new Map(), heap=[];
  function push(item){let i=heap.length;heap.push(item);while(i){const p=(i-1)>>1;if(heap[p][0]<=item[0])break;heap[i]=heap[p];i=p;}heap[i]=item;}
  function pop(){const top=heap[0],last=heap.pop();if(heap.length){let i=0;while(2*i+1<heap.length){let j=2*i+1;if(j+1<heap.length&&heap[j+1][0]<heap[j][0])j++;if(heap[j][0]>=last[0])break;heap[i]=heap[j];i=j;}heap[i]=last;}return top;}
  push([0,start]);
  while(heap.length){
    const [d,id]=pop();if(d!==dist.get(id))continue;
    for(const edge of network.nodes.get(id).edges){const next=d+edge.meters;if(next<(dist.get(edge.to)??Infinity)){dist.set(edge.to,next);prev.set(edge.to,{from:id,edge});push([next,edge.to]);}}
  }
  return {dist,prev};
}
function pathTo(net,tree,start,end){
  if(start===end||!tree.prev.has(end))return null;
  const points=[net.nodes.get(end).point],roads=[];let id=end;
  while(id!==start){const p=tree.prev.get(id);if(!p)return null;roads.push(p.edge.road);id=p.from;points.push(net.nodes.get(id).point);}
  const sequence=roads.reverse().filter((r,i,a)=>i===0||r!==a[i-1]);
  return {sequence,label:sequence.join(' → '),points:points.reverse(),meters:tree.dist.get(end),last:sequence.at(-1)};
}
export function responseScenarios(net,stationId,random=Math.random){
  const station=net.stations.find(s=>s.id===stationId);if(!station)return [];
  const tree=shortest(net,station.node), pool=[];
  const seen=new Set();
  for(const n of shuffle(net.intersections,random)){
    if(pool.length>=120)break;
    const names=[...n.names].sort(),name=names.join(' & ');
    if(seen.has(name))continue;
    const route=pathTo(net,tree,station.node,n.id);
    if(!route||route.meters<100||route.sequence.length<2)continue;
    seen.add(name);pool.push({name,node:n.id,point:n.point,names,route,address:false});
  }
  const addressPool=net.addresses.flatMap(m=>{
    const route=pathTo(net,tree,station.node,m.node);
    return route&&route.meters>=20&&route.sequence.length>=1?[{name:m.name,node:m.node,point:m.point,names:[...net.nodes.get(m.node).names],route,address:true}]:[];
  });
  const all=[...addressPool,...pool];
  const scenarios=[];
  for(const target of [...shuffle(addressPool,random),...shuffle(pool,random)]){
    const options=[target.route],labels=new Set([target.route.label]);
    // Distractors are connected sequences to different roads, never another route
    // terminating on the destination's incident roads.
    for(const alt of shuffle(all,random)){
      if(alt.node===target.node||target.names.includes(alt.route.last)||labels.has(alt.route.label))continue;
      options.push(alt.route);labels.add(alt.route.label);if(options.length===4)break;
    }
    if(options.length>=2)scenarios.push({station,target,options:shuffle(options,random),correct:target.route.label});
    if(scenarios.length===10)break;
  }
  return scenarios;
}

// Check the trainee's actual ordered street sequence on the public road graph.
// This deliberately does not grade real-world apparatus access or fastest response.
export function validateStreetSequence(network,start,end,sequence){
  if(!Array.isArray(sequence)||!sequence.length||sequence.length>20||!network.nodes.has(start)||!network.nodes.has(end)||sequence.some((s,i)=>typeof s!=='string'||!s||s===sequence[i-1]))return null;
  const keyFor=(node,stage)=>JSON.stringify([node,stage]);
  const first=keyFor(start,-1),queue=[{node:start,stage:-1,key:first}],seen=new Map([[first,null]]);
  for(let head=0;head<queue.length;head++){
    if(queue.length>150000)return null;
    const state=queue[head];
    if(state.node===end&&state.stage===sequence.length-1){
      const points=[network.nodes.get(end).point];let cur=state.key,meters=0;
      while(seen.get(cur)){const previous=seen.get(cur);meters+=previous.meters;points.push(network.nodes.get(previous.node).point);cur=previous.key;}
      return {points:points.reverse(),meters,label:sequence.join(' → ')};
    }
    for(const edge of network.nodes.get(state.node).edges){
      const stage=state.stage>=0&&edge.road===sequence[state.stage]?state.stage:edge.road===sequence[state.stage+1]?state.stage+1:-2;
      if(stage<0)continue;
      const key=keyFor(edge.to,stage);if(seen.has(key))continue;
      seen.set(key,{key:state.key,node:state.node,meters:edge.meters});queue.push({node:edge.to,stage,key});
    }
  }
  return null;
}
