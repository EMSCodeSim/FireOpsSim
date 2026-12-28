import assert from 'node:assert/strict';
import {boundsFor, queryFor, normalize, questionsFor, score, FRANKTOWN} from '../js/district-mapping-core.js';
const bounds=boundsFor(FRANKTOWN);
assert.throws(()=>boundsFor({lat:NaN,lon:0,km:1}));
assert.throws(()=>boundsFor({lat:0,lon:0,km:11}));
assert.match(queryFor(bounds),/out tags geom/);
const names=['Oak','Elm','First','Second','Third','Oak'];
const elements=names.map((name,i)=>({type:'way',tags:{name,highway:'residential'},geometry:[{lat:FRANKTOWN.lat+i*.001,lon:bounds.west-.01},{lat:FRANKTOWN.lat+i*.001,lon:bounds.east+.01}]}));
elements.push({type:'way',tags:{highway:'residential'},geometry:[{lat:FRANKTOWN.lat,lon:FRANKTOWN.lon},{lat:FRANKTOWN.lat+.002,lon:FRANKTOWN.lon}]});
const map=normalize({elements},bounds);
assert.equal(map.streets.length,5);assert.equal(map.roads.length,7);
assert.ok(map.roads[0].segments[0][0].lon>=bounds.west-1e-9);
assert.ok(map.roads[0].segments[0][1].lon<=bounds.east+1e-9);
assert.throws(()=>normalize({elements:[],remark:'timeout'},bounds));
assert.throws(()=>normalize({elements:[]},bounds));
assert.equal(questionsFor(map.streets.slice(0,3)).length,0);
for(let i=0;i<50;i++){
 const q=questionsFor(map.streets);
 assert.equal(q.length,5);assert.equal(new Set(q.map(x=>x.target.key)).size,5);
 for(const item of q){assert.equal(new Set(item.choices.map(x=>x.key)).size,4);assert.ok(item.choices.some(x=>x.key===item.target.key));}
 assert.deepEqual(score(q,q.map(x=>x.target.key)),{correct:5,total:5,answered:5,percent:100});
 assert.deepEqual(score(q,[q[0].target.key]),{correct:1,total:5,answered:1,percent:20});
}
console.log('District mapping core tests passed');

const {imageryPoint,imageryUrls}=await import('../js/district-mapping-imagery.js');
const center=imageryPoint(FRANKTOWN);
assert.equal(center.lat,FRANKTOWN.lat);
const selectedPoint=imageryPoint(FRANKTOWN,map.roads,'elm');
assert.ok(Math.abs(selectedPoint.lat-(FRANKTOWN.lat+.001))<1e-8);
assert.ok(selectedPoint.lon>=bounds.west&&selectedPoint.lon<=bounds.east);
const links=imageryUrls(selectedPoint);
assert.equal(new URL(links.satellite).searchParams.get('basemap'),'satellite');
assert.equal(new URL(links.street).searchParams.get('map_action'),'pano');
assert.equal(new URL(links.street).searchParams.get('viewpoint'),selectedPoint.lat.toFixed(6)+','+selectedPoint.lon.toFixed(6));
assert.equal(links.embedStreet,null);assert.equal(links.embedSatellite,null);
const embedded=imageryUrls(selectedPoint,'fixture-only-not-a-real-key');
assert.equal(new URL(embedded.embedSatellite).pathname,'/maps/embed/v1/view');
assert.equal(new URL(embedded.embedSatellite).searchParams.get('maptype'),'satellite');
assert.equal(new URL(embedded.embedStreet).pathname,'/maps/embed/v1/streetview');
assert.ok(!embedded.street.includes('fixture-only'));
assert.throws(()=>imageryUrls({lat:NaN,lon:0,zoom:15}));
console.log('District imagery URL and selected-road tests passed');

const {readFileSync}=await import('node:fs');
const {isFranktownPreset,tigerUrl,tigerRoadData,loadRoadData}=await import('../js/district-mapping-sources.js');
const snapshot=JSON.parse(readFileSync(new URL('../data/franktown-tiger-roads.json',import.meta.url),'utf8'));
const real=normalize(tigerRoadData(snapshot.layers,snapshot.sourceDate),bounds);
assert.equal(real.streets.length,44);
for(const name of ['State Hwy 83','State Hwy 86','Castlewood Canyon Rd'])assert.ok(real.streets.some(s=>s.label===name));
assert.equal(snapshot.sourceDate,'2026-01-01');
assert.ok(isFranktownPreset(FRANKTOWN));assert.ok(!isFranktownPreset({...FRANKTOWN,km:6}));
assert.equal(new URL(tigerUrl(2,bounds)).searchParams.get('outFields'),'NAME,MTFCC');
assert.throws(()=>tigerRoadData([{features:[]},{features:[]},{features:[],exceededTransferLimit:true}]));
const calls=[];
const snapshotLoaded=await loadRoadData(FRANKTOWN,async url=>{calls.push(url);return {ok:true,json:async()=>snapshot};});
assert.equal(snapshotLoaded.source,'tiger');assert.deepEqual(calls,['/data/franktown-tiger-roads.json']);
const fallbackCalls=[];
const custom={...FRANKTOWN,km:6};
const fallback=await loadRoadData(custom,async url=>{
 fallbackCalls.push(url);
 if(url.includes('overpass-api'))throw Error('offline');
 const i=Number(url.match(/MapServer\/(\d+)\/query/)[1]);
 return {ok:true,json:async()=>snapshot.layers[i]};
});
assert.equal(fallback.source,'tiger');assert.equal(fallbackCalls.length,4);
await assert.rejects(loadRoadData(custom,async()=>({ok:false,status:503})));
console.log('Real Franktown Census snapshot, provider fallback, and failure tests passed');
