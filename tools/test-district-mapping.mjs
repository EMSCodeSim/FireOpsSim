import assert from 'node:assert/strict';
import {boundsFor, queryFor, normalize, questionsFor, score} from '../js/district-mapping-core.js';
const FRANKTOWN={name:'Test fixture',lat:39.39138,lon:-104.75275,km:5};
const bounds=boundsFor(FRANKTOWN);
assert.throws(()=>boundsFor({lat:NaN,lon:0,km:1}));
assert.throws(()=>boundsFor({lat:0,lon:0,km:26}));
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
const {tigerUrl,tigerRoadData,loadRoadData}=await import('../js/district-mapping-sources.js');
const snapshot=JSON.parse(readFileSync(new URL('../data/franktown-tiger-roads.json',import.meta.url),'utf8'));
const real=normalize(tigerRoadData(snapshot.layers,snapshot.sourceDate),bounds);
assert.equal(real.streets.length,44);
for(const name of ['State Hwy 83','State Hwy 86','Castlewood Canyon Rd'])assert.ok(real.streets.some(s=>s.label===name));
assert.equal(snapshot.sourceDate,'2026-01-01');
assert.equal(new URL(tigerUrl(2,bounds)).searchParams.get('outFields'),'NAME,MTFCC');
assert.throws(()=>tigerRoadData([{features:[]},{features:[]},{features:[],exceededTransferLimit:true}]));
const calls=[];
const locationLoaded=await loadRoadData(FRANKTOWN,async url=>{calls.push(url);return {ok:true,json:async()=>({elements})};});
assert.equal(locationLoaded.source,'osm');assert.ok(calls.length===1&&calls[0].startsWith('https://overpass-api.de/'));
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
console.log('Location-first live map lookup, Census fixture, provider fallback, and failure tests passed');

const {inside,validateBoundary,roadsWithin,streetsFor,validateProfile,intersectionsFor,districtQuestions,profileKey}=await import('../js/district-mapping-builder.js');
const pt=(x,y)=>({lon:FRANKTOWN.lon+x*.001,lat:FRANKTOWN.lat+y*.001});
const square=[pt(-4,-4),pt(4,-4),pt(4,2),pt(-4,2)];
assert.deepEqual(validateBoundary(square,bounds),square);
assert.throws(()=>validateBoundary([square[0],square[2],square[1],square[3]],bounds));
assert.throws(()=>validateBoundary(square.slice(0,2),bounds));
assert.throws(()=>validateBoundary([pt(100,100),...square],bounds));
assert.ok(inside(pt(0,0),square));assert.ok(!inside(pt(0,3),square));
const clipped=roadsWithin(map.roads,square);
assert.ok(clipped.length<map.roads.length);
for(const r of clipped)for(const seg of r.segments)for(const p of seg)assert.ok(inside(p,square));
assert.deepEqual(streetsFor(clipped).map(x=>x.label),['Elm','First','Oak']);
const concave=[pt(-4,-4),pt(4,-4),pt(4,4),pt(1,4),pt(1,-1),pt(-1,-1),pt(-1,4),pt(-4,4)];
assert.equal(roadsWithin([{segments:[[pt(-5,2),pt(5,2)]]}],concave)[0].segments.length,2);
const roads=[];
for(let i=0;i<5;i++){const point=pt(-3+i,0);for(const [k,other] of [['A',pt(-3+i,-1)],['B',pt(-3+i+.4,1)]])roads.push({key:k+i,label:k+i,segments:[[point,other]]});}
assert.equal(intersectionsFor(roads,square).length,5);
assert.equal(intersectionsFor([{key:'a',label:'A',segments:[[pt(-2,0),pt(2,0)]]},{key:'b',label:'B',segments:[[pt(0,-2),pt(0,2)]]}]).length,0);
const landmarks=Array.from({length:5},(_,i)=>({id:'mark'+i,name:'Location '+i,type:'Fire station',...pt(i-2,1)}));
landmarks.push({id:'outside',name:'Outside',type:'Dead end',...pt(0,3)});
const profile=validateProfile({polygon:square,landmarks},bounds);
assert.throws(()=>validateProfile({polygon:[],landmarks:[...landmarks,landmarks[0]]},bounds));
assert.throws(()=>validateProfile({polygon:'bad',landmarks:[]},bounds));
const customDistrict={roads,allRoads:roads,streets:streetsFor(roads),profile};
for(const category of ['intersection','landmark','mixed']){
 const questions=districtQuestions(customDistrict,category);
 assert.ok(questions.length>=5);
 for(const q of questions){assert.equal(new Set(q.choices.map(x=>x.key)).size,4);assert.notEqual(q.target.key,'landmark:outside');assert.ok(q.choices.some(x=>x.key===q.target.key));}
}
assert.equal(districtQuestions({...customDistrict,profile:{polygon:[],landmarks:landmarks.slice(0,3)}},'landmark').length,0);
assert.equal(profileKey(FRANKTOWN),profileKey({...FRANKTOWN,name:'new name'}));
console.log('Boundary geometry, clipping, intersections, landmarks and question categories passed');
const {searchPlaces,searchAddress}=await import('../js/district-mapping-location.js');
const places=await searchPlaces("O'Fallon",'29',async url=>{
 const u=new URL(url);assert.match(u.searchParams.get('where'),/O''FALLON.*STATE = '29'/);
 return {ok:true,json:async()=>({features:u.pathname.includes('/4/')?[{attributes:{BASENAME:"O'Fallon",STATE:'29',INTPTLAT:'38.8',INTPTLON:'-90.7'}}]:[]})};
});
assert.equal(places[0].name,"O'Fallon, MO");
assert.deepEqual(await searchAddress('123 Example Street, Example, CO',async url=>{
 assert.equal(new URL(url).searchParams.get('benchmark'),'Public_AR_Current');
 return {ok:true,json:async()=>({result:{addressMatches:[{matchedAddress:'Fixture address',coordinates:{x:-104,y:39}}]}})};
}),[{name:'Fixture address',lat:39,lon:-104}]);
await assert.rejects(searchPlaces('Test','invalid'));
await assert.rejects(searchAddress('123 Example Street',async()=>({ok:false})));
console.log('U.S. Census place and address searches passed with fixture responses');
const {handle}=await import('../netlify/functions/district-location.mjs');
const req=(payload,origin='https://fireopssim.com')=>new Request('https://fireopssim.com/district-location',{method:'POST',headers:{'Content-Type':'application/json',origin},body:JSON.stringify(payload)});
assert.equal((await handle(req({kind:'arbitrary',query:'abc'}))).status,400);
assert.equal((await handle(req({kind:'city',query:'Franktown'},'https://example.com'))).status,403);
const addressResponse=await handle(req({kind:'address',query:'123 Example St, CO'}),async url=>{
 assert.equal(new URL(url).hostname,'geocoding.geo.census.gov');
 return {ok:true,json:async()=>({result:{addressMatches:[{matchedAddress:'Example',coordinates:{x:-104,y:39}}]}})};
});
assert.equal(addressResponse.status,200);
assert.deepEqual(await addressResponse.json(),{entries:[{name:'Example',lat:39,lon:-104}]});
assert.equal(addressResponse.headers.get('Cache-Control'),'no-store');
console.log('Bounded same-origin geocoder handler passed');

const {responseNetwork,responseScenarios}=await import('../js/district-mapping-response.js');
const responseDistrict={...real,area:FRANKTOWN,profile:{polygon:[],landmarks:[]}};
const responseNet=responseNetwork(responseDistrict);
const demoQuestions=responseScenarios(responseNet,'demo-origin',()=>.37);
assert.equal(demoQuestions.length,10);
for(const q of demoQuestions){
 assert.ok(q.station.demo);assert.ok(q.options.length>=2&&q.options.length<=4);
 assert.equal(q.options.filter(o=>o.label===q.correct).length,1);
 assert.ok(q.options.filter(o=>o.label!==q.correct).every(o=>!q.target.names.includes(o.last)));
 assert.deepEqual(q.target.route.points[0],q.station.point);
 assert.deepEqual(q.target.route.points.at(-1),q.target.point);
 assert.ok(q.target.route.meters>0);
}
const station={id:'s',name:'Test station',type:'Fire station',...demoQuestions[0].station.point};
const address={id:'a',name:'Verified test address',type:'Dispatch address',...demoQuestions[0].target.point};
const disconnected={id:'d',name:'Out of map',type:'Dispatch address',lat:0,lon:0};
const savedNet=responseNetwork({...responseDistrict,profile:{polygon:[],landmarks:[station,address,disconnected]}});
assert.equal(savedNet.addresses.length,1);
const savedQuestions=responseScenarios(savedNet,'s',()=>.37);
assert.equal(savedQuestions[0].target.name,address.name);
assert.ok(savedQuestions[0].target.address);
assert.equal(savedQuestions[0].station.name,station.name);
assert.deepEqual(responseScenarios(savedNet,'missing'),[]);
const empty=responseNetwork({area:FRANKTOWN,roads:[],profile:{polygon:[],landmarks:[]}});
assert.equal(empty.stations.length,0);
console.log('Response drill: connected paths, demo and verified address dispatch, distractors and unavailable routes passed');

const {deviceLocation,gpsArea}=await import('../js/district-mapping-gps.js');
assert.deepEqual(gpsArea({latitude:39.39138,longitude:-104.75275,accuracy:12.4},6),{area:{name:'Current location — training area',lat:39.3914,lon:-104.7528,km:6},accuracy:12});
assert.throws(()=>gpsArea({latitude:39,longitude:-104,accuracy:1200},5),/approximate/);
assert.throws(()=>gpsArea({latitude:90,longitude:0,accuracy:10},5));
assert.throws(()=>gpsArea({latitude:NaN,longitude:0,accuracy:10},5));
const got=await deviceLocation({getCurrentPosition(ok,fail,options){assert.equal(options.maximumAge,0);assert.equal(options.enableHighAccuracy,true);ok({coords:{latitude:39.39,longitude:-104.74,accuracy:20}});}},5);
assert.equal(got.area.lat,39.39);
await assert.rejects(deviceLocation({getCurrentPosition(ok,fail){fail({code:1});}},5),/permission denied/);
await assert.rejects(deviceLocation({getCurrentPosition(ok,fail){fail({code:2});}},5),/unavailable/);
await assert.rejects(deviceLocation({getCurrentPosition(ok,fail){fail({code:3});}},5),/timed out/);
await assert.rejects(deviceLocation(null,5),/unavailable/);
await assert.rejects(deviceLocation({getCurrentPosition(){}},5,10),/timed out/);
console.log('One-shot GPS coordinates, accuracy, permission, unavailable and timeout tests passed');

const {contextBoundsFor}=await import('../js/district-mapping-core.js');
const {loadSurroundingRoadData}=await import('../js/district-mapping-sources.js');
const wide=contextBoundsFor(FRANKTOWN);
assert.ok(Math.abs((wide.north-wide.south)-2*(bounds.north-bounds.south))<1e-8);
const outerRoad={type:'way',tags:{name:'Outer context road',highway:'residential'},geometry:[{lat:(wide.north+bounds.north)/2,lon:bounds.west},{lat:(wide.north+bounds.north)/2,lon:bounds.east}]};
const extended={elements:[...elements,outerRoad]};
assert.ok(!normalize(extended,bounds).streets.some(s=>s.label==='Outer context road'));
const roadsWide=await loadSurroundingRoadData(FRANKTOWN,'osm',async url=>{
 assert.match(url,/overpass-api/);
 assert.ok(decodeURIComponent(url).includes(wide.north.toFixed(6)));
 return {ok:true,json:async()=>extended};
});
assert.ok(roadsWide.some(r=>r.label==='Outer context road'));
await assert.rejects(loadSurroundingRoadData(FRANKTOWN,'osm',async()=>({ok:false})));
console.log('Wider visual-only road context, provider failure tests passed');

const {trainingQuestions,validateSettings,recallKey,recallAnswer,districtPackage,validatePackage,reportText}=await import('../js/district-mapping-training.js');
const config={category:'street',difficulty:'all',count:50,minutes:25,passing:90,landmarks:false};
assert.equal(trainingQuestions(responseDistrict,config).length,44);
assert.ok(trainingQuestions(responseDistrict,{...config,difficulty:'beginner'}).length>=1);
assert.ok(trainingQuestions(responseDistrict,{...config,difficulty:'advanced'}).length<44);
assert.equal(validateSettings({difficulty:'expert',category:'landmark'}).category,'street');
assert.equal(recallKey('South Castlewood Road'),'s castlewood rd');
assert.equal(recallAnswer('State Highway 83',{key:'correct',label:'State Hwy 83'}),'correct');
assert.equal(recallAnswer('State Highway 86',{key:'correct',label:'State Hwy 83'}),'typed-incorrect');
const packageData=districtPackage(FRANKTOWN,tigerRoadData(snapshot.layers,snapshot.sourceDate),responseDistrict.profile,config);
const verified=validatePackage(JSON.parse(JSON.stringify(packageData)));
assert.equal(verified.streetCount,44);
assert.deepEqual(verified.settings,validateSettings(config));
assert.throws(()=>validatePackage({version:2,area:FRANKTOWN,raw:{elements:[]},profile:responseDistrict.profile}));
assert.match(reportText({area:'Training',kind:'Test',date:'2026-12-28',percent:100,correct:1,total:1,answered:1,seconds:2,passing:80,items:[{target:'A',correct:true,answer:'A'}]}),/Passing target: 80%/);
const {validateStreetSequence}=await import('../js/district-mapping-response.js');
for(const q of demoQuestions){
 const accepted=validateStreetSequence(responseNet,q.station.node,q.target.node,q.target.route.sequence);
 assert.ok(accepted,q.correct);
 assert.equal(validateStreetSequence(responseNet,q.station.node,q.target.node,['Not a street']),null);
}
assert.ok(boundsFor({...FRANKTOWN,km:25}).north>bounds.north);
console.log('Assessment settings, typed recall, self-contained district packages, reports, and connected route grading passed');

const {nearestStreetAt,distanceMeters,DISPATCH_TOLERANCE}=await import('../js/district-mapping-training.js');
assert.equal(validateSettings({exercise:'find',seconds:15}).seconds,15);
assert.equal(validateSettings({exercise:'unknown',seconds:99}).exercise,'name');
assert.ok(trainingQuestions(responseDistrict,{exercise:'find',count:25}).every(q=>q.target.kind==='street'&&!q.choices.length));
const dispatchItems=trainingQuestions(responseDistrict,{exercise:'dispatch',count:25});
assert.ok(dispatchItems.length>0&&dispatchItems.every(q=>q.target.kind==='dispatch'&&q.target.point&&!q.choices.length));
assert.equal(nearestStreetAt([{key:'one',label:'One',segments:[[{lat:0,lon:0},{lat:0,lon:100}]]}],p=>({x:p.lon,y:p.lat}),{x:50,y:4}).key,'one');
assert.equal(nearestStreetAt([],p=>p,{x:1,y:1}),null);
assert.ok(distanceMeters({lat:39,lon:-105},{lat:39.0005,lon:-105})<DISPATCH_TOLERANCE);
assert.ok(distanceMeters({lat:39,lon:-105},{lat:39.002,lon:-105})>DISPATCH_TOLERANCE);
console.log('Map tap exercises, dispatch generation, hit detection and distance tolerance passed');
const focusedKeys=responseDistrict.streets.slice(0,5).map(s=>s.key);
for(const exercise of ['name','find']){
  const questions=trainingQuestions(responseDistrict,{exercise,count:10},Math.random,focusedKeys);
  assert.equal(questions.length,5);
  assert.ok(questions.every(q=>focusedKeys.includes(q.target.key)));
}
console.log('Guided review uses the studied street batch for recognition and map selection');
