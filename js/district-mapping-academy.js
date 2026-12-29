import {boundsFor,queryFor,normalize,questionsFor,score} from './district-mapping-core.js';
import {imageryPoint,imageryUrls} from './district-mapping-imagery.js';
import {loadRoadData,loadSurroundingRoadData} from './district-mapping-sources.js';
import {TYPES,inside,validateBoundary,roadsWithin,streetsFor,validateProfile,districtQuestions,profileKey} from './district-mapping-builder.js';
import {STATE_OPTIONS,requestLocation} from './district-mapping-location.js';
import {responseNetwork,responseScenarios,validateStreetSequence} from './district-mapping-response.js';
import {deviceLocation} from './district-mapping-gps.js';
import {DEFAULT_SETTINGS,validateSettings,trainingQuestions,recallAnswer,districtPackage,validatePackage,reportText,MAX_PACKAGE,nearestStreetAt,distanceMeters,DISPATCH_TOLERANCE} from './district-mapping-training.js';
import {embedKey} from './district-mapping-imagery-config.js';
const $=id=>document.getElementById(id), show=(id,value)=>{$(id).hidden=!value;};
show('roadmap-training-return',new URLSearchParams(location.search).get('source')==='roadmap');
const CACHE='fos-district-map-v1', MAX_SIZE=4_000_000;
let district=null, mode='learn', phase='idle', questions=[], answers=[], index=0, deadline=0, timerId, selected=null, busy=false;
let view={x:0,y:0,zoom:1}, pointer=null, imageryMode='road', edit=null, selectedMark=null, locationBusy=false,gpsPending=false;
let responseNet=null,responseItems=[],responseIndex=0,responseAnswers=[],responseStarted=0,responseRevealed=false,routeSequence=[],responseMethod='sequence',traineeRoute=null;
const PROFILES='fos-district-profiles-v2', SETTINGS='fos-district-exam-settings-v1';
let settings={...DEFAULT_SETTINGS},sessionSettings={...DEFAULT_SETTINGS},sessionStarted=0,revealLocation=false,typedAnswers=[],missed=[],lastReport=null;
let questionDeadline=0,pickedStreet=null,pickedPoint=null;
function currentSettings(){return validateSettings({exercise:$('exercise').value,seconds:$('question-seconds').value,category:$('question-type').value,difficulty:$('difficulty').value,count:$('question-count').value,minutes:$('test-minutes').value,passing:$('passing-score').value,landmarks:$('show-landmarks').checked});}
function applySettings(s){settings=validateSettings(s);$('exercise').value=settings.exercise;$('question-seconds').value=settings.seconds;$('question-type').value=settings.category;$('difficulty').value=settings.difficulty;$('question-count').value=settings.count;$('test-minutes').value=settings.minutes??'';$('passing-score').value=settings.passing;$('show-landmarks').checked=settings.landmarks;}
function readSettings(area){try{return validateSettings(JSON.parse(localStorage.getItem(SETTINGS)||'{}')[profileKey(area)]);}catch{return {...DEFAULT_SETTINGS};}}
function saveSettings(){settings=currentSettings();try{const all=JSON.parse(localStorage.getItem(SETTINGS)||'{}');const key=profileKey(district.area);delete all[key];all[key]=settings;for(const id of Object.keys(all).slice(0,-20))delete all[id];localStorage.setItem(SETTINGS,JSON.stringify(all));}catch{}}
function saveFile(filename,text,type='text/plain'){const blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function rememberReport(report){report.districtKey=profileKey(district.area);lastReport=report;try{const list=JSON.parse(localStorage.getItem('fos-district-result-history-v1')||'[]');localStorage.setItem('fos-district-result-history-v1',JSON.stringify([report,...list].slice(0,20)));}catch{}renderDashboard();}
async function copyReport(statusId){if(!lastReport)return;try{await navigator.clipboard.writeText(reportText(lastReport));$(statusId).textContent='Copied. Paste this training evidence into your Roadmap record for instructor review.';}catch{$(statusId).textContent='Clipboard unavailable. Use Download results instead.';}}
function downloadReport(){if(lastReport)saveFile('fireops-district-results.txt',reportText(lastReport));}
function renderDashboard(){
  let records=[];try{records=JSON.parse(localStorage.getItem('fos-district-result-history-v1')||'[]');}catch{}
  if(!Array.isArray(records))records=[];
  const matches=records.filter(r=>r&&district&&(r.districtKey===profileKey(district.area)||(!r.districtKey&&r.area===district.area.name)));
  const recent=matches.filter(r=>Date.parse(r.date)>=Date.now()-7*86400000);
  const total=recent.reduce((n,r)=>n+(Number(r.total)||0),0),correct=recent.reduce((n,r)=>n+(Number(r.correct)||0),0);
  $('week-rounds').textContent=recent.length+' '+(recent.length===1?'round':'rounds');
  $('week-accuracy').textContent=total?Math.round(correct/total*100)+'%':'—';
  $('latest-score').textContent=matches.length?matches[0].percent+'%':'—';
}
function openMapLibrary(){
  return new Promise((resolve,reject)=>{const req=indexedDB.open('fireops-district-library',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('districts',{keyPath:'id'});
    req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(Error('Map library unavailable.'));
  });
}
async function libraryOp(mode,operation){
  const db=await openMapLibrary();
  try{return await new Promise((resolve,reject)=>{const tx=db.transaction('districts',mode),request=operation(tx.objectStore('districts'));
    tx.oncomplete=()=>resolve(request.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  });}finally{db.close();}
}
async function renderLibrary(){
  const list=$('saved-districts');
  try{const records=await libraryOp('readonly',store=>store.getAll());list.replaceChildren();
    for(const entry of records){const row=document.createElement('div');row.className='dm-saved-row';
      const open=button(entry.value.area.name,()=>{if(busy||edit||phase==='playing')return;try{
        const next=validatePackage(entry.value);
        if(!confirm('Switch to this saved district?'))return;
        setDistrict(next.area,next.raw,entry.loadedAt,true);district.profile=next.profile;applySettings(next.settings);saveSettings();saveProfile('Saved district restored.');resetView();status('Saved district restored from this device.');
      }catch(e){status(e.message,true);}});
      const remove=button('Remove',async()=>{if(!confirm('Remove this saved district snapshot?'))return;try{await libraryOp('readwrite',store=>store.delete(entry.id));renderLibrary();}catch{status('Could not remove the saved district.',true);}});
      row.append(open,remove);list.append(row);
    }
    if(!records.length)list.textContent='No saved districts yet. Load a district and select Save district.';
  }catch{list.textContent='Saved district library unavailable in this browser.';}
}
$('save-district').onclick=async()=>{
  if(!district||phase==='playing'||edit||busy)return;
  const message=$('save-district-status');
  try{saveSettings();const value=districtPackage(district.area,district.raw,district.profile,settings);
    await libraryOp('readwrite',store=>store.put({id:profileKey(district.area),value,loadedAt:district.loadedAt}));
    message.textContent='District snapshot saved on this device.';renderLibrary();
  }catch(e){message.textContent='Could not save district: '+(e?.message||'Storage unavailable.');}
};
renderLibrary();
// Guided curriculum is district-specific and independent of manual session settings.
const GUIDE_KEY='fos-guided-district-v1';
let guideRound=null,guideTour=[],guideIndex=0;
function guideKey(){return profileKey(district.area)+'|'+JSON.stringify(district.profile.polygon);}
function guideProgress(){
  try{const all=JSON.parse(localStorage.getItem(GUIDE_KEY)||'{}'),progress=all[guideKey()]||{};if(progress.streetKeys?.some(key=>!district.streets.some(s=>s.key===key)))return {};return progress;}catch{return {};}
}
function writeGuide(progress){
  try{const all=JSON.parse(localStorage.getItem(GUIDE_KEY)||'{}'),key=guideKey();delete all[key];all[key]=progress;for(const old of Object.keys(all).slice(0,-20))delete all[old];localStorage.setItem(GUIDE_KEY,JSON.stringify(all));return true;}catch{return false;}
}
function studyConfig(exercise='name'){return validateSettings({...DEFAULT_SETTINGS,exercise,count:10,seconds:0,landmarks:false});}
function guideLessons(){
  const keys=guideProgress().streetKeys||null;
  const name=Math.min(5,trainingQuestions(district,studyConfig('name'),Math.random,keys).length),find=Math.min(5,trainingQuestions(district,studyConfig('find'),Math.random,keys).length),dispatch=trainingQuestions(district,studyConfig('dispatch')).length;
  return [
    {id:'tour',title:'Study the streets',description:Math.min(5,district.streets.length)+' guided map cards',available:district.streets.length>0},
    {id:'name',title:'Name the street',description:name?name+' studied-street questions':'Needs four named streets',available:name>0,exercise:'name'},
    {id:'find',title:'Find the street',description:find?find+' studied-street locations':'No named streets',available:find>0,exercise:'find'},
    {id:'dispatch',title:'Locate dispatch',description:dispatch?dispatch+' simulated locations':'No mapped dispatch locations',available:dispatch>0,exercise:'dispatch'},
    {id:'test',title:'Knowledge check',description:(name||find)?(name||find)+' timed questions · 80%':'No eligible streets',available:!!(name||find),exercise:name?'name':'find',test:true}
  ];
}
function nextLesson(){const progress=guideProgress();return guideLessons().find(lesson=>lesson.available&&!progress[lesson.id]);}
function renderGuide(){
  if(!district)return;
  show('guided-study',mode==='learn'&&phase==='idle'&&!guideTour.length&&!edit);
  const progress=guideProgress(),lessons=guideLessons(),available=lessons.filter(x=>x.available),next=available.find(x=>!progress[x.id]),done=available.filter(x=>progress[x.id]).length;
  $('guide-summary').textContent=available.length?done+' of '+available.length+' lessons completed'+(next?' · Up next: '+next.title:' · Study plan complete'):'No eligible lessons. Choose a larger map area.';
  $('guide-start').textContent=next?'Start '+next.title.toLowerCase():available.length?'Start a new study cycle':'No lessons available';
  $('guide-start').disabled=!available.length;
  const list=$('guide-lessons');list.replaceChildren();
  for(const lesson of lessons){const li=document.createElement('li'),title=document.createElement('strong'),detail=document.createElement('span');
    const state=!lesson.available?'skip':progress[lesson.id]?'done':lesson.id===next?.id?'current':'pending';li.dataset.state=state;
    title.textContent=(state==='done'?'✓ ':state==='skip'?'— ':'')+lesson.title;detail.textContent=state==='done'?'Completed'+(typeof progress[lesson.id]==='number'?' · '+progress[lesson.id]+'%':''):lesson.description;
    li.append(title,detail);list.append(li);
  }
}
function renderTour(){
  if(!district||!guideTour.length)return;
  const street=guideTour[guideIndex];selected=street.key;selectedMark=null;
  $('guide-tour-progress').textContent='Street '+(guideIndex+1)+' of '+guideTour.length;
  $('guide-tour-title').textContent=street.label;$('guide-tour-next').textContent=guideIndex+1===guideTour.length?'Complete street study':'Next street';
  configureImagery('road');focusStreet(street.key);$('guide-tour').scrollIntoView({block:'start'});
}
function startGuided(){
  if(!district||busy||locationBusy||gpsPending||edit||phase==='playing')return;
  let lesson=nextLesson();
  if(!lesson){if(!guideLessons().some(l=>l.available)||!confirm('Start a new study cycle for this district? Previous training results are kept.'))return;writeGuide({});lesson=nextLesson();}
  if(!lesson)return;
  if(lesson.id==='tour'){
    selectMode('learn');guideTour=trainingQuestions(district,studyConfig('find')).slice(0,5).map(q=>q.target);guideIndex=0;
    show('guided-study',false);show('guide-tour',true);show('builder',false);show('learn-panel',false);renderTour();return;
  }
  selectMode(lesson.test?'test':'practice');guideRound=lesson.id;
  const config=studyConfig(lesson.exercise),keys=lesson.exercise==='dispatch'?null:guideProgress().streetKeys||null,items=trainingQuestions(district,config,Math.random,keys);
  beginQuestions(items,config);
}
$('guide-start').onclick=startGuided;$('guide-result-next').onclick=startGuided;
$('guide-tour-exit').onclick=()=>selectMode('learn');
$('guide-tour-next').onclick=()=>{
  if(!guideTour.length)return;
  if(++guideIndex<guideTour.length){renderTour();return;}
  const saved=writeGuide({...guideProgress(),tour:true,streetKeys:guideTour.map(s=>s.key)});selectMode('learn');if(!saved)status('Study progress could not be saved on this device.',true);
  $('guided-study').scrollIntoView({block:'start'});
};
function renderHistory(){
  const list=$('history-list');list.replaceChildren();let records=[];
  try{records=JSON.parse(localStorage.getItem('fos-district-result-history-v1')||'[]');if(!Array.isArray(records))records=[];}catch{}
  for(const record of records){if(!record||!Array.isArray(record.items))continue;const row=document.createElement('div');row.className='dm-review';const heading=document.createElement('strong'),details=document.createElement('small');heading.textContent=record.kind+' • '+record.percent+'%';details.textContent=record.area+' · '+new Date(record.date).toLocaleDateString();const download=button('Download',()=>saveFile('fireops-district-results.txt',reportText(record)));row.append(heading,details,download);list.append(row);}
  if(!list.children.length)list.textContent='No completed sessions saved on this device.';
  $('clear-history').disabled=!list.children.length;
}
$('clear-history').onclick=()=>{if(confirm('Clear training result history on this device?')){try{localStorage.removeItem('fos-district-result-history-v1');}catch{}renderHistory();renderDashboard();}};
for(const id of ['download-results','download-response'])$(id).onclick=downloadReport;
$('copy-results').onclick=()=>copyReport('result-status');$('copy-response').onclick=()=>copyReport('response-result-status');
const canvas=$('map'), ctx=canvas.getContext('2d');
function status(message,error=false){$('status').textContent=message;$('status').dataset.error=String(error);}
function formArea(){
  const name=$('area-name').value.trim();
  if(!name) throw new Error('Enter a training area name.');
  const area={name,lat:$('lat').valueAsNumber,lon:$('lon').valueAsNumber,km:$('km').valueAsNumber};
  boundsFor(area);return area;
}
function setLink(id,url){
  const el=$(id);
  if(url){el.href=url;el.removeAttribute('aria-disabled');el.removeAttribute('tabindex');}
  else{el.removeAttribute('href');el.setAttribute('aria-disabled','true');el.tabIndex=-1;}
}
function updateSetupImagery(){
  let urls=null;
  try{urls=imageryUrls(imageryPoint(formArea()));}catch{}
  setLink('setup-satellite',urls?.satellite);setLink('setup-street',urls?.street);$('load').disabled=busy||!urls;
}
function fill(area){$('area-name').value=area.name;$('lat').value=area.lat;$('lon').value=area.lon;$('km').value=area.km;updateSetupImagery();}
$('area-form').addEventListener('input',updateSetupImagery);
updateSetupImagery();
function configureImagery(next='road'){
  imageryMode=mode==='learn'&&embedKey?next:'road';
  const isLearn=mode==='learn', embedded=isLearn&&imageryMode!=='road';
  show('imagery-tools',isLearn&&!edit);show('road-map',!embedded);show('imagery-frame-container',embedded);show('map-tools',(isLearn||mode==='response')&&!embedded);
  show('map-instructions',!embedded);
  show('satellite-view',!!embedKey);show('street-view',!!embedKey);
  show('satellite-link',!embedKey);show('street-link',!embedKey);
  for(const [id,value] of [['road-view','road'],['satellite-view','satellite'],['street-view','street']])$(id).setAttribute('aria-pressed',String(imageryMode===value));
  if(!isLearn||!district){$('imagery-frame').removeAttribute('src');return;}
  const mark=district.profile.landmarks.find(m=>m.id===selectedMark);
  const point=mark?{lat:mark.lat,lon:mark.lon,zoom:17}:imageryPoint(district.area,district.roads,selected),urls=imageryUrls(point,embedKey);
  const selectedName=mark?.name||district.streets.find(street=>street.key===selected)?.label;
  setLink('satellite-link',urls.satellite);setLink('street-link',urls.street);
  $('imagery-note').textContent=(selectedName?'Selected: '+selectedName+'. ':'Showing the training area center. ')+(embedKey?'Choose an imagery view.':'Google Maps imagery opens in a new tab; no API key required.');
  if(embedded){
    const street=imageryMode==='street', title=street?'Street View':'Satellite View';
    const src=street?urls.embedStreet:urls.embedSatellite;
    if($('imagery-frame').getAttribute('src')!==src)$('imagery-frame').setAttribute('src',src);
    $('imagery-frame').title=title+' — '+(selectedName||district.area.name);
    setLink('imagery-external',street?urls.street:urls.satellite);
  }else{
    $('imagery-frame').removeAttribute('src');setLink('imagery-external',null);
    if(mark)focusPoint(mark);else if(selected)focusStreet(selected);else draw();
  }
}
$('road-view').onclick=()=>configureImagery('road');
$('satellite-view').onclick=()=>configureImagery('satellite');
$('street-view').onclick=()=>configureImagery('street');
function setBusy(value){busy=value;for(const id of ['load','clear','import','export-query','use-gps','import-package']) $(id).disabled=value||(id==='use-gps'&&locationBusy);if(!value)updateSetupImagery();}
function savedProfiles(){try{return JSON.parse(localStorage.getItem(PROFILES)||'{}')||{};}catch{return {};}}
function loadProfile(area,bounds){try{return validateProfile(savedProfiles()[profileKey(area)],bounds);}catch{return {polygon:[],landmarks:[]};}}
function persistProfile(){
  try{const all=savedProfiles();delete all[profileKey(district.area)];all[profileKey(district.area)]=district.profile;const keys=Object.keys(all);while(keys.length>20)delete all[keys.shift()];localStorage.setItem(PROFILES,JSON.stringify(all));return true;}catch{return false;}
}
function applyProfile(){
  district.roads=roadsWithin(district.allRoads,district.profile.polygon);district.streets=streetsFor(district.roads);
  $('data-note').textContent=district.streets.length+' named streets / route references · '+district.sourceNote;
  refreshAvailability();renderStreetList();renderLandmarks();draw();renderGuide();
}
function hasQuestions(){return district&&(district.streets.length>0||trainingQuestions(district,{exercise:'dispatch'}).length>0||districtQuestions(district,'mixed',1).length>0);}
function refreshAvailability(){for(const id of ['practice','test'])$(id).disabled=!!edit||!hasQuestions();}
function setDistrict(area,raw,loadedAt=new Date().toISOString(),save=true){
  const bounds=boundsFor(area), data=normalize(raw,bounds);
  edit=null;guideTour=[];guideRound=null;selectedMark=null;district={area,bounds,raw,...data,allRoads:data.roads,source:raw.source||'osm',contextRoads:null,contextStatus:'idle',profile:loadProfile(area,bounds),loadedAt};
  if(save){try{const serialized=JSON.stringify({area,raw,loadedAt});if(serialized.length>MAX_SIZE)throw Error();localStorage.setItem(CACHE,serialized);}catch{try{localStorage.removeItem(CACHE);}catch{} status('Map loaded, but could not be saved on this device.');}}
  fill(area);applySettings(readSettings(area)); $('district').textContent=area.name;
  const census=raw.source==='tiger';
  district.sourceNote=(census?'U.S. Census TIGERweb'+(raw.sourceDate?' ('+raw.sourceDate+')':''):'OpenStreetMap')+' · loaded '+new Date(loadedAt).toLocaleDateString();
  $('map-attribution').textContent=census?'Source: U.S. Census Bureau · TIGERweb':'© OpenStreetMap contributors · ODbL';
  $('map-attribution').href=census?'https://tigerweb.geo.census.gov/tigerweb/':'https://www.openstreetmap.org/copyright';
  show('work',true);$('setup').open=false;
  applyProfile();selectMode('learn');
}
async function load(){
  if(busy||phase==='playing'||edit)return;
  let area;try{area=formArea();}catch(error){status(error.message,true);return;}
  setBusy(true);status('Loading district road geometry…');
  try{
    const raw=await loadRoadData(area,fetch,status);status('Your district is ready. Start the guided study plan.');
    setDistrict(area,raw);return true;
  }catch(error){status('Unable to load map: '+error.message+' Try again later, reduce the area, or import a saved Overpass JSON file. Any previous map remains available.',true);return false;}
  finally{setBusy(false);}
}
$('area-form').addEventListener('submit',e=>{e.preventDefault();load();});
$('clear').onclick=()=>{
  if(phase==='playing'||edit)return;
  try{localStorage.removeItem(CACHE);}catch{}
  district=null;$('area-name').value='';$('lat').value='';$('lon').value='';updateSetupImagery();$('imagery-frame').removeAttribute('src');show('work',false);$('setup').open=true;status('Saved map cleared.');
};
$('export-query').onclick=()=>{try{const query=queryFor(boundsFor(formArea()));window.open('https://overpass-turbo.eu/?Q='+encodeURIComponent(query),'_blank','noopener,noreferrer');}catch(error){status(error.message,true);}};
$('import').onchange=async e=>{
  const file=e.target.files[0];if(!file||busy||phase==='playing'||edit)return;
  setBusy(true);
  try{if(file.size>MAX_SIZE)throw Error('Choose a JSON file smaller than 4 MB.');const area=formArea(), raw=JSON.parse(await file.text());status('Imported map loaded. Verify its coverage matches the selected area.');setDistrict(area,raw);}
  catch(error){status('Import failed: '+error.message,true);}
  finally{setBusy(false);e.target.value='';}
};
function streetQuestion(){return phase==='playing'&&(mode==='practice'||mode==='test')&&questions[index]?.target?.kind==='street';}
function tapExercise(){return phase==='playing'&&['practice','test'].includes(mode)&&sessionSettings.exercise!=='name';}
function mapQuestion(){return streetQuestion()||tapExercise();}
function canExploreMap(){return mode==='learn'||mode==='response'||mapQuestion();}
function updateContextNote(){
  if(!mapQuestion())return;
  $('context-note').textContent=district.contextStatus==='ready'?'Wider surroundings loaded · context only.':district.contextStatus==='failed'?'Wider roads unavailable. You can still explore all roads from the loaded map.':'Loading surrounding road context… you can pan and zoom now.';
}
async function ensureContext(){
  const loaded=district;
  if(loaded.contextStatus!=='idle'){updateContextNote();return;}
  loaded.contextStatus='loading';updateContextNote();
  try{loaded.contextRoads=await loadSurroundingRoadData(loaded.area,loaded.source);loaded.contextStatus='ready';}
  catch{loaded.contextStatus='failed';}
  if(district===loaded&&mapQuestion()){updateContextNote();draw();}
}
function resetView(){view={x:0,y:0,zoom:1};draw();}
function project(p){const b=district.bounds;return {x:(p.lon-b.west)/(b.east-b.west),y:(b.north-p.lat)/(b.north-b.south)};}
function transform(p,w,h){const size=Math.min(w,h)*.91*view.zoom,q=project(p);return {x:w/2+(q.x-.5)*size+view.x,y:h/2+(q.y-.5)*size+view.y};}
function focusStreet(key,close=false){
  const segs=district.roads.filter(r=>r.key===key).flatMap(r=>r.segments);
  if(!segs.length)return resetView();
  let minX=1,minY=1,maxX=0,maxY=0;
  for(const seg of segs)for(const p of seg){const q=project(p);minX=Math.min(minX,q.x);minY=Math.min(minY,q.y);maxX=Math.max(maxX,q.x);maxY=Math.max(maxY,q.y);}
  const size=Math.min(canvas.clientWidth,canvas.clientHeight)*.91;
  const zoom=streetQuestion()&&!close?Math.max(.5,Math.min(.85,.7/Math.max(maxX-minX,maxY-minY,.14))):Math.min(close?12:3,Math.max(1,.65/Math.max(maxX-minX,maxY-minY,.015)));
  view={zoom,x:(.5-(minX+maxX)/2)*size*zoom,y:(.5-(minY+maxY)/2)*size*zoom};draw();
}
function focusPoint(p){
  const q=project(p),size=Math.min(canvas.clientWidth,canvas.clientHeight)*.91,zoom=3;
  view={zoom,x:(.5-q.x)*size*zoom,y:(.5-q.y)*size*zoom};draw();
}
function fromCanvas(x,y){
  const w=canvas.clientWidth,h=canvas.clientHeight,size=Math.min(w,h)*.91*view.zoom;
  const nx=(x-w/2-view.x)/size+.5,ny=(y-h/2-view.y)/size+.5,b=district.bounds;
  if(nx<0||nx>1||ny<0||ny>1)return null;
  return {lon:b.west+nx*(b.east-b.west),lat:b.north-ny*(b.north-b.south)};
}
function draw(){
  if(!district||!canvas.clientWidth)return;
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  const metersPerPixel=district.area.km*1000/(Math.min(w,h)*.91*view.zoom),desired=metersPerPixel*75;
  const power=10**Math.floor(Math.log10(desired)),ratio=desired/power,meters=power*(ratio>=5?5:ratio>=2?2:1);
  $('map-scale').style.width=Math.round(meters/metersPerPixel)+'px';$('scale-label').textContent=meters>=1000?(meters/1000)+' km':meters+' m';
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#e8ede7';ctx.fillRect(0,0,w,h);
  const b=district.bounds,tl=transform({lat:b.north,lon:b.west},w,h),br=transform({lat:b.south,lon:b.east},w,h);
  ctx.fillStyle='#f5f5ec';ctx.fillRect(tl.x,tl.y,br.x-tl.x,br.y-tl.y);ctx.strokeStyle='#98aca0';ctx.lineWidth=1;ctx.strokeRect(tl.x,tl.y,br.x-tl.x,br.y-tl.y);
  const current=phase==='playing'?questions[index]?.target:null;
  const target=mode==='learn'?selected:current?.kind==='street'&&(!tapExercise()||(mode==='practice'&&answers[index]!==undefined))?current.key:null;
  const labels=new Map();
  function path(road){
    ctx.beginPath();
    for(const seg of road.segments){const a=transform(seg[0],w,h),z=transform(seg[1],w,h);ctx.moveTo(a.x,a.y);ctx.lineTo(z.x,z.y);
      if(road.key){const x=(a.x+z.x)/2,y=(a.y+z.y)/2,len=Math.hypot(z.x-a.x,z.y-a.y);if(x>6&&x<w-6&&y>25&&y<h-25&&len>(labels.get(road.key)?.len||0))labels.set(road.key,{x,y,len,label:road.label});}
    }
  }
  ctx.lineJoin='round';ctx.lineCap='round';
  for(const road of (mapQuestion()?[...(district.contextRoads||[]),...district.allRoads]:edit?.kind==='boundary'?district.allRoads:district.roads)){const major=/^(motorway|trunk|primary|secondary|tertiary)$/.test(road.kind);path(road);ctx.strokeStyle=major?'#a38b68':'#aebbb5';ctx.lineWidth=major?5:3.2;ctx.stroke();ctx.strokeStyle=major?'#f8d893':'#fff';ctx.lineWidth=major?3.3:1.8;ctx.stroke();}
  const poly=edit?.kind==='boundary'?edit.points:district.profile.polygon;
  if(poly.length){
    ctx.beginPath();poly.forEach((p,i)=>{const q=transform(p,w,h);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y);});
    if(poly.length>=3){ctx.closePath();ctx.fillStyle='rgba(30,100,190,.06)';ctx.fill();}
    ctx.strokeStyle='#1559c5';ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.stroke();ctx.setLineDash([]);
    if(edit?.kind==='boundary')for(const p of poly){const q=transform(p,w,h);ctx.beginPath();ctx.arc(q.x,q.y,5,0,2*Math.PI);ctx.fillStyle='#1559c5';ctx.fill();}
  }
  if(tapExercise()&&pickedStreet){for(const road of district.roads.filter(r=>r.key===pickedStreet.key)){path(road);ctx.strokeStyle='#d97706';ctx.lineWidth=8;ctx.stroke();}}
  if(target){
    const chosen=district.roads.filter(r=>r.key===target);
    for(const road of chosen){path(road);ctx.strokeStyle='#fff';ctx.lineWidth=11;ctx.stroke();ctx.strokeStyle='#1559c5';ctx.lineWidth=6;ctx.stroke();}
    if(streetQuestion()){
      const points=chosen.flatMap(r=>r.segments.flat()).map(p=>transform(p,w,h));
      if(points.length){let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;for(const p of points){left=Math.min(left,p.x);right=Math.max(right,p.x);top=Math.min(top,p.y);bottom=Math.max(bottom,p.y);}
        if(Math.max(right-left,bottom-top)<28){ctx.beginPath();ctx.arc((left+right)/2,(top+bottom)/2,18,0,Math.PI*2);ctx.strokeStyle='#fff';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='#1559c5';ctx.lineWidth=2.5;ctx.stroke();}
      }
    }
  }
  if(mode==='learn'||mode==='response'||(mode==='practice'&&revealLocation&&streetQuestion())){
    const occupied=[];ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    const entries=[...labels].sort(([a,av],[z,zv])=>a===target?-1:z===target?1:zv.len-av.len);
    for(const [key,l] of entries){const width=ctx.measureText(l.label).width+10, rect={x:l.x-width/2,y:l.y-9,w:width,h:19};
      if(rect.x<3||rect.x+width>w-3||occupied.some(r=>r.x<rect.x+rect.w&&r.x+r.w>rect.x&&r.y<rect.y+rect.h&&r.y+r.h>rect.y))continue;
      occupied.push(rect);ctx.fillStyle=key===target?'#1559c5':'rgba(255,255,255,.94)';ctx.fillRect(rect.x,rect.y,rect.w,rect.h);ctx.fillStyle=key===target?'#fff':'#23384b';ctx.fillText(l.label,l.x,l.y);
    }
  }
  function marker(point,label,highlight=false){
    const p=transform(point,w,h);ctx.beginPath();ctx.arc(p.x,p.y,highlight?9:6,0,Math.PI*2);ctx.fillStyle=highlight?'#1559c5':'#b91c1c';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
    if(label){ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.textBaseline='bottom';const width=ctx.measureText(label).width+8;ctx.fillStyle='rgba(255,255,255,.96)';ctx.fillRect(p.x-width/2,p.y-30,width,18);ctx.fillStyle='#14263d';ctx.fillText(label,p.x,p.y-14);}
  }
  if(mode==='response'&&responseItems[responseIndex]){
    const scenario=responseItems[responseIndex];
    if(responseRevealed&&traineeRoute){
      ctx.beginPath();traineeRoute.points.forEach((p,i)=>{const v=transform(p,w,h);i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y);});
      ctx.strokeStyle='#15803d';ctx.lineWidth=8;ctx.stroke();
    }
    if(responseRevealed){
      ctx.beginPath();scenario.target.route.points.forEach((p,i)=>{const v=transform(p,w,h);i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y);});
      ctx.strokeStyle='#fff';ctx.lineWidth=8;ctx.stroke();ctx.strokeStyle='#1559c5';ctx.lineWidth=5;ctx.stroke();
    }
    marker(scenario.station.point,'START',false);marker(scenario.target.point,'DISPATCH',true);
  }else if(mode==='learn'){
    for(const mark of district.profile.landmarks)if(inside(mark,district.profile.polygon)||mark.id===selectedMark)marker(mark,mark.id===selectedMark?mark.name:'',mark.id===selectedMark);
    if(edit?.kind==='landmark'&&edit.point)marker(edit.point,'New location',true);
  }else if(mapQuestion()){
    for(const mark of sessionSettings.landmarks&&sessionSettings.exercise!=='dispatch'?district.profile.landmarks:[]){
      if(mark.type==='Dispatch address'||(target&&mark.name.toLocaleLowerCase().includes(target))||(tapExercise()&&mark.name===current?.label))continue;
      const p=transform(mark,w,h);if(p.x<12||p.x>w-12||p.y<35||p.y>h-12)continue;
      marker(mark,mark.name,false);
    }
    if(tapExercise()&&pickedPoint){const p=transform(pickedPoint,w,h);ctx.beginPath();ctx.arc(p.x,p.y,8,0,2*Math.PI);ctx.fillStyle='#d97706';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();}
    if(tapExercise()&&current?.kind==='dispatch'&&mode==='practice'&&answers[index]!==undefined){const p=transform(current.point,w,h);ctx.beginPath();ctx.arc(p.x,p.y,DISPATCH_TOLERANCE/metersPerPixel,0,2*Math.PI);ctx.fillStyle='rgba(21,89,197,.12)';ctx.fill();ctx.strokeStyle='#1559c5';ctx.lineWidth=2;ctx.stroke();marker(current.point,'',true);}
  }else if(current?.point)marker(current.point,mode==='practice'&&answers[index]!==undefined?current.label:'',true);
}
function zoom(factor){if(!canExploreMap())return;const old=view.zoom;view.zoom=Math.min(12,Math.max(mapQuestion()?0.4:1,old*factor));view.x*=view.zoom/old;view.y*=view.zoom/old;draw();}
$('focus-target').onclick=()=>{if(streetQuestion())focusStreet(questions[index].target.key,true);else if(phase==='playing'&&questions[index]?.target.point)focusPoint(questions[index].target.point);};
$('zoom-in').onclick=()=>zoom(1.5);$('zoom-out').onclick=()=>zoom(1/1.5);$('reset-map').onclick=()=>{if(tapExercise()){resetView();return;}if(streetQuestion()){focusStreet(questions[index].target.key);return;}selected=null;selectedMark=null;resetView();configureImagery('road');};
canvas.addEventListener('keydown',e=>{if(!canExploreMap())return;const moves={ArrowLeft:[30,0],ArrowRight:[-30,0],ArrowUp:[0,30],ArrowDown:[0,-30]};if(moves[e.key]){e.preventDefault();view.x+=moves[e.key][0];view.y+=moves[e.key][1];draw();}});
canvas.addEventListener('pointerdown',e=>{if(!canExploreMap())return;pointer={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!pointer)return;if(Math.hypot(e.clientX-pointer.startX,e.clientY-pointer.startY)>7)pointer.moved=true;if(pointer.moved){view.x+=e.clientX-pointer.x;view.y+=e.clientY-pointer.y;draw();}pointer.x=e.clientX;pointer.y=e.clientY;});
canvas.addEventListener('pointerup',e=>{if(edit&&pointer&&!pointer.moved){const r=canvas.getBoundingClientRect();placeEditPoint(fromCanvas(e.clientX-r.left,e.clientY-r.top));}else if(tapExercise()&&pointer&&!pointer.moved){const r=canvas.getBoundingClientRect();pickMap(e.clientX-r.left,e.clientY-r.top);}pointer=null;});
for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{pointer=null;});
new ResizeObserver(()=>draw()).observe(canvas);
function pickMap(x,y){
  if(!tapExercise()||answers[index]!==undefined)return;
  if(sessionSettings.exercise==='find'){
    pickedStreet=nearestStreetAt(district.roads,p=>transform(p,canvas.clientWidth,canvas.clientHeight),{x,y});
    $('tap-status').textContent=pickedStreet?'Street selected. Confirm or adjust your selection.':'No named road at that position. Zoom in and select a street.';
  }else{pickedPoint=fromCanvas(x,y);$('tap-status').textContent=pickedPoint?'Location selected. Confirm or adjust your selection.':'Choose a point inside the loaded training map.';}
  $('tap-submit').disabled=!(pickedStreet||pickedPoint);draw();
}
$('tap-center').onclick=()=>pickMap(canvas.clientWidth/2,canvas.clientHeight/2);
$('tap-clear').onclick=()=>{if(answers[index]!==undefined)return;pickedStreet=null;pickedPoint=null;$('tap-submit').disabled=true;$('tap-status').textContent='Tap the map to select your answer.';draw();};
$('tap-submit').onclick=()=>{if(!tapExercise()||answers[index]!==undefined)return;const target=questions[index].target;
  if(pickedStreet){typedAnswers[index]=pickedStreet.label;choose(pickedStreet.key);}
  else if(pickedPoint){const meters=distanceMeters(pickedPoint,target.point);typedAnswers[index]=Math.round(meters)+' m from the target';choose(meters<=DISPATCH_TOLERANCE?target.key:'tap-incorrect');}
};
function button(label,action){const el=document.createElement('button');el.type='button';el.textContent=label;el.onclick=action;return el;}
function renderStreetList(){const value=$('search').value.trim().toLowerCase(),list=$('street-list');list.replaceChildren();const matches=district.streets.filter(s=>s.label.toLowerCase().includes(value));for(const street of matches)list.append(button(street.label,()=>{selected=street.key;selectedMark=null;configureImagery(imageryMode);}));if(!matches.length)list.textContent='No matching street names.';}
$('search').oninput=renderStreetList;
function lockSession(locked){
  document.body.classList.toggle('dm-playing',locked);
  for(const id of ['learn','practice','test','response'])$(id).disabled=locked||(['practice','test'].includes(id)&&!hasQuestions());
  $('setup').open=false;$('setup').style.display=locked?'none':'';
}
function selectMode(next){
  if(!district||phase==='playing'||edit||gpsPending)return;
  clearInterval(timerId);guideRound=null;guideTour=[];show('guide-tour',false);mode=next;renderDashboard();phase='idle';revealLocation=false;selected=null;selectedMark=null;answers=[];questions=[];index=0;
  for(const id of ['learn','practice','test','response'])$(id).setAttribute('aria-pressed',String(id===mode));
  responseItems=[];responseAnswers=[];responseIndex=0;responseRevealed=false;deadline=0;
  canvas.style.touchAction=mode==='learn'||mode==='response'?'none':'pan-y';canvas.tabIndex=mode==='learn'||mode==='response'?0:-1;
  show('response-setup',mode==='response');show('response-dispatch',false);show('response-quiz',false);show('response-results',false);
  show('context-note',false);show('quiz-header',false);show('focus-target',false);show('results',false);show('start-panel',mode==='practice'||mode==='test');show('activity',mode==='learn');show('learn-panel',mode==='learn');show('builder',mode==='learn');show('quiz',false);show('map-tools',mode==='learn');
  configureImagery('road');
  if(mode==='learn'){$('map-instructions').textContent='Street names are visible. Drag to pan, zoom or select a street below.';$('search').value='';renderStreetList();renderLandmarks();renderHistory();resetView();}
  else if(mode==='response'){prepareResponse();}
  else{renderQuestionType();}
  renderGuide();
}
for(const id of ['learn','practice','test','response'])$(id).onclick=()=>selectMode(id);
function beginQuestions(items,config){
  if(!items.length)return;
  sessionSettings=validateSettings(config);questions=items;answers=[];typedAnswers=[];index=0;phase='playing';sessionStarted=Date.now();deadline=mode==='test'?sessionStarted+(sessionSettings.minutes||questions.length)*60000:0;
  lockSession(true);show('start-panel',false);show('activity',true);show('learn-panel',false);show('builder',false);show('map-tools',false);show('quiz',true);show('quiz-header',true);show('timer',mode==='test'||sessionSettings.seconds>0);
  renderQuestion();if(deadline||sessionSettings.seconds){tick();timerId=setInterval(tick,250);}
}
$('start').onclick=()=>{
  if(!district||phase!=='idle'||mode==='learn'||busy)return;
  guideRound=null;saveSettings();beginQuestions(trainingQuestions(district,settings),settings);
};
$('practice-missed').onclick=()=>{
  if(phase!=='results'||!missed.length)return;
  const previous=[...missed],config={...sessionSettings};selectMode('practice');beginQuestions(previous,config);
};
$('show-location').onclick=()=>{if(mode!=='practice'||phase!=='playing'||answers[index]===undefined||answers[index]===questions[index].target.key)return;revealLocation=!revealLocation;$('show-location').textContent=revealLocation?'Hide street names':'Show location and street names';draw();};
$('typed-answer').onsubmit=e=>{e.preventDefault();if(phase!=='playing'||answers[index]!==undefined)return;const value=$('street-answer').value.trim();if(!value)return;typedAnswers[index]=value;choose(recallAnswer(value,questions[index].target));};
function renderQuestion(){
  const question=questions[index];revealLocation=false;pickedStreet=null;pickedPoint=null;questionDeadline=sessionSettings.seconds?Date.now()+sessionSettings.seconds*1000:0;show('tap-panel',tapExercise());$('tap-submit').disabled=true;$('tap-clear').disabled=false;$('tap-center').disabled=false;$('tap-status').textContent='Tap the map to select your answer.';$('progress').textContent='Question '+(index+1)+' of '+questions.length;$('progress-fill').style.width=(index/questions.length*100)+'%';
  show('show-location',false);$('show-location').textContent='Show location and street names';
  const typed=!tapExercise()&&sessionSettings.difficulty==='expert'&&question.target.kind==='street';show('typed-answer',typed);show('answers',!typed&&!tapExercise());$('street-answer').value='';$('street-answer').disabled=false;$('typed-answer').querySelector('button').disabled=false;
  $('answers').replaceChildren();$('feedback').textContent='';$('next').disabled=true;$('next').textContent=index===questions.length-1?'Finish session':'Next question';
  for(const choice of typed?[]:question.choices){const el=button(choice.label,()=>choose(choice.key));el.dataset.key=choice.key;$('answers').append(el);}
  $('question-prompt').textContent=sessionSettings.exercise==='find'?'Find '+question.target.label:sessionSettings.exercise==='dispatch'?'Locate simulated dispatch: '+question.target.label:question.target.kind==='intersection'?'Which pair of roads meets at the blue marker?':question.target.kind==='landmark'?'Identify the station or landmark at the blue marker.':'Identify the blue highlighted street.';
  $('map-instructions').textContent=tapExercise()?(sessionSettings.exercise==='find'?'Select the named street. Street labels are hidden.':'Place a pin within 100 m (328 ft) of the simulated dispatch.') :question.target.kind==='street'?'Street names are hidden. Use road shapes, connections and saved landmarks.':'Location labels are hidden. Identify the blue marker.';
  show('map-tools',mapQuestion());show('focus-target',streetQuestion()&&!tapExercise());show('context-note',mapQuestion());
  canvas.style.touchAction=mapQuestion()?'none':'pan-y';canvas.tabIndex=mapQuestion()?0:-1;
  if(mapQuestion())ensureContext();
  if(tapExercise())resetView();else if(question.target.point)focusPoint(question.target.point);else focusStreet(question.target.key);window.scrollTo(0,0);requestAnimationFrame(()=>window.scrollTo(0,0));
}
function choose(key){
  if(phase!=='playing'||answers[index]!==undefined)return;
  if(deadline&&Date.now()>=deadline){end(true);return;}
  if(questionDeadline&&Date.now()>=questionDeadline&&key!=='timeout'){key='timeout';typedAnswers[index]='Time expired';}
  answers[index]=key;$('tap-submit').disabled=true;$('tap-clear').disabled=true;$('tap-center').disabled=true;if(tapExercise())$('tap-status').textContent='Selection recorded.';$('next').disabled=false;$('street-answer').disabled=true;$('typed-answer').querySelector('button').disabled=true;
  const right=questions[index].target.key;
  for(const el of $('answers').children){el.disabled=true;el.dataset.picked=String(el.dataset.key===key);if(mode==='practice'){el.dataset.correct=String(el.dataset.key===right);el.dataset.wrong=String(el.dataset.key===key&&key!==right);}}
  $('feedback').textContent=mode==='practice'?(key===right?'Correct! ':'Not quite. ')+(questions[index].target.kind==='street'?'The highlighted street is ':'The correct answer is ')+questions[index].target.label+'.':'Answer recorded.';
  if(mode==='practice'){if(tapExercise())$('feedback').textContent=(key===right?'Correct! ':'Not quite. ')+(sessionSettings.exercise==='dispatch'?(typedAnswers[index]||'No location selected')+'. Reference location shown in blue.':'Reference street shown in blue: '+questions[index].target.label+'.');show('show-location',streetQuestion()&&key!==right);draw();}
}
$('next').onclick=()=>{if(phase!=='playing'||answers[index]===undefined)return;if(deadline&&Date.now()>=deadline){end(true);return;}if(index+1===questions.length)end();else{index++;renderQuestion();}};
$('finish').onclick=()=>{if(confirm('End this session? Unanswered questions will count as incorrect.'))end();};
function tick(){
  if(phase!=='playing')return;
  const parts=[];
  if(deadline){const remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));parts.push(Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0')+' round');if(!remaining){end(true);return;}}
  if(questionDeadline&&answers[index]===undefined){const remaining=Math.max(0,Math.ceil((questionDeadline-Date.now())/1000));parts.push(remaining+'s question');if(!remaining){typedAnswers[index]='Time expired';choose('timeout');}}
  $('timer').textContent=parts.join(' · ');
}
document.addEventListener('visibilitychange',tick);
function end(expired=false){
  if(phase!=='playing')return;
  phase='results';clearInterval(timerId);lockSession(false);show('activity',false);show('quiz-header',false);show('results',true);
  const result=score(questions,answers.map(answer=>answer==='timeout'?undefined:answer));$('score').textContent=result.percent+'%';$('score-detail').textContent=(expired?'Time expired. ':'')+result.correct+' of '+result.total+' correct · '+result.answered+' answered.'+(mode==='test'?' · '+(result.correct*100>=sessionSettings.passing*result.total?'Passing target met':'Passing target not met')+' ('+sessionSettings.passing+'%)':'');
  missed=questions.filter((q,i)=>answers[i]!==q.target.key);show('practice-missed',missed.length>0);$('result-status').textContent='';
  const items=questions.map((q,i)=>({category:q.target.kind,correct:answers[i]===q.target.key,target:q.target.label,answer:typedAnswers[i]||q.choices.find(c=>c.key===answers[i])?.label||'Not answered'}));
  rememberReport({area:district.area.name,kind:mode==='test'?'Timed Test':'Practice',exercise:sessionSettings.exercise,category:sessionSettings.category,difficulty:sessionSettings.difficulty,date:new Date().toISOString(),...result,seconds:Math.floor((Date.now()-sessionStarted)/1000),...(mode==='test'?{passing:sessionSettings.passing}:{}),items});
  show('guide-result',!!guideRound);
  if(guideRound){const passed=result.correct*100>=80*result.total;
    const saved=passed?writeGuide({...guideProgress(),[guideRound]:result.percent}):true;
    $('guide-result-note').textContent=passed?(saved?'Lesson complete. '+(nextLesson()?'Your next lesson is ready.':'You completed your study plan.'): 'Lesson passed, but local study progress could not be saved.'):'Review the missed questions, then repeat this lesson. Aim for at least 80%.';
    $('guide-result-next').textContent=passed&&saved?(nextLesson()?'Continue to next lesson':'Return to study plan'):'Repeat lesson';
    $('guide-result-next').onclick=()=>{if(passed&&saved&&!nextLesson())selectMode('learn');else startGuided();};
  }
  $('review').replaceChildren();questions.forEach((q,i)=>{const item=document.createElement('div');item.className='dm-review';const title=document.createElement('strong'),detail=document.createElement('small');title.textContent=(answers[i]===q.target.key?'✓ ':'✗ ')+q.target.label;detail.textContent='Your answer: '+(typedAnswers[i]||q.choices.find(c=>c.key===answers[i])?.label||'Not answered');item.append(title,detail);$('review').append(item);});$('results').focus();
}
$('retry').onclick=()=>selectMode(mode);$('return-learn').onclick=()=>selectMode('learn');
// Explicitly submitted location search; data stays on this device unless a query is submitted.
for(const option of STATE_OPTIONS){const el=document.createElement('option');el.value=option.code;el.textContent=option.label;$('location-state').append(el);}
async function findLocation(address){
  if(locationBusy||busy||edit||phase==='playing')return;
  const query=$('location-query').value;locationBusy=true;
  $('find-city').disabled=$('find-address').disabled=$('use-gps').disabled=true;
  $('location-results').replaceChildren();$('location-status').textContent='Searching U.S. Census location data…';
  try{
    const entries=await requestLocation(address?'address':'city',query,$('location-state').value);
    $('location-status').textContent=entries.length?'Select a result to center your training area. Verify locations with your department.':'No match. Try an exact city name and state or a complete station address.';
    for(const entry of entries)$('location-results').append(button(entry.name.slice(0,120),()=>{
      if(busy||edit||phase==='playing')return;
      fill({name:entry.name.slice(0,90),lat:Number(entry.lat.toFixed(6)),lon:Number(entry.lon.toFixed(6)),km:Number($('km').value)||5});
      $('location-status').textContent='Location selected. Loading your district…';$('location-results').replaceChildren();load().then(loaded=>{$('location-status').textContent=loaded?'District ready. Begin your study plan.':'Roads unavailable. Retry Load district streets or choose another location.';});
    }));
  }catch(error){$('location-status').textContent=error.message+' Try GPS or enter coordinates in advanced options.';}
  finally{locationBusy=false;$('find-city').disabled=$('find-address').disabled=false;$('use-gps').disabled=busy;}
}
// GPS is initiated only by this button. Lock controls while waiting so a late
// permission response cannot overwrite another location or interrupt a drill.
$('use-gps').onclick=async()=>{
  if(locationBusy||busy||edit||phase==='playing')return;
  const policy=document.permissionsPolicy||document.featurePolicy;if(policy?.allowsFeature&&!policy.allowsFeature('geolocation')){$('gps-status').textContent='This page is not permitted to request device location. Use the city or station search, or open FireOpsSim directly.';return;}
  const km=$('km').valueAsNumber;
  if(!Number.isFinite(km)||km<1||km>25){$('gps-status').textContent='Choose a map width from 1 to 25 km first.';return;}
  const controls=[...$('setup').querySelectorAll('button,input,select'),...['learn','practice','test','response','start','response-start','draw-boundary','add-landmark','reset-boundary','import-profile'].map($)];
  const previous=controls.map(el=>el.disabled);
  locationBusy=true;gpsPending=true;controls.forEach(el=>el.disabled=true);
  $('gps-status').textContent='Requesting your current location…';
  let result;
  try{result=await deviceLocation(navigator.geolocation,km);}
  catch(error){$('gps-status').textContent=error.message+' You can still search for a city or station or use manual coordinates.';}
  finally{locationBusy=false;gpsPending=false;controls.forEach((el,i)=>el.disabled=previous[i]);}
  if(!result)return;
  fill(result.area);$('location-results').replaceChildren();
  $('gps-status').textContent='Location found (reported accuracy '+result.accuracy+' m). Loading nearby streets…';
  const loaded=await load();
  $('gps-status').textContent=loaded?'Location found (reported accuracy '+result.accuracy+' m). Nearby streets loaded.':'Location found, but roads could not be loaded. Retry Load district streets or choose another area.';
};
$('find-city').onclick=()=>findLocation(false);$('find-address').onclick=()=>findLocation(true);
$('location-query').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();findLocation(/\d/.test($('location-query').value));}};
for(const type of TYPES){const el=document.createElement('option');el.value=type;el.textContent=type;$('landmark-type').append(el);}
function builderStatus(message,error=false){$('builder-status').textContent=message;$('builder-status').dataset.error=String(error);}
function renderLandmarks(){
  if(!district)return;
  const marks=district.profile.landmarks, list=$('landmark-list');list.replaceChildren();
  $('profile-summary').textContent=(district.profile.polygon.length?'Custom boundary':'Full map area')+' · '+marks.length+' locations';
  for(const mark of marks){
    const row=document.createElement('div');row.className='dm-landmark-row';
    const inArea=inside(mark,district.profile.polygon);
    const select=button(mark.name+' · '+mark.type+(inArea?'':' (outside boundary)'),()=>{if(edit)return;selected=null;selectedMark=mark.id;configureImagery('road');});
    const remove=button('Remove',()=>{if(edit)return;district.profile.landmarks=district.profile.landmarks.filter(m=>m.id!==mark.id);selectedMark=null;saveProfile('Landmark removed.');});
    remove.setAttribute('aria-label','Remove '+mark.name);row.append(select,remove);list.append(row);
  }
  if(!marks.length)list.textContent='No stations or landmarks added yet.';
  $('reset-boundary').disabled=!!edit||!district.profile.polygon.length;
}
function saveProfile(message){
  const saved=persistProfile();applyProfile();builderStatus(saved?message:message+' Changes could not be saved on this device.',!saved);
}
function beginEdit(kind){
  if(!district||phase==='playing'||mode!=='learn'||busy||edit)return;
  selected=null;selectedMark=null;configureImagery('road');resetView();
  edit={kind,points:kind==='boundary'?district.profile.polygon.map(p=>({...p})):[],point:null};
  $('edit-help').textContent=kind==='boundary'?'Tap the map to add boundary corners in order. Drag to pan, zoom for precision, then save.':'Name the location, choose a type, then tap the map to place its marker.';
  $('edit-location').textContent=kind==='boundary'?edit.points.length+' points':'Choose a location on the map.';
  show('edit-panel',true);show('landmark-fields',kind==='landmark');show('undo-point',kind==='boundary');$('landmark-name').value='';$('landmark-type').value='Fire station';
  canvas.dataset.edit='true';$('setup').style.display='none';
  for(const id of ['draw-boundary','add-landmark','reset-boundary','learn','practice','test','response','export-profile','import-profile','satellite-view','street-view','road-view'])$(id).disabled=true;
  show('imagery-tools',false);show('learn-panel',false);renderGuide();
  draw();
}
function placeEditPoint(point){
  if(!edit)return;
  if(!point){builderStatus('Choose a position inside the loaded map.',true);return;}
  if(edit.kind==='boundary'){
    if(edit.points.length>=100){builderStatus('Maximum 100 boundary points.',true);return;}
    edit.points.push(point);$('edit-location').textContent=edit.points.length+' points';
  }else{
    if(!inside(point,district.profile.polygon)){builderStatus('Choose a location inside the active boundary.',true);return;}
    edit.point=point;$('edit-location').textContent='Selected: '+point.lat.toFixed(5)+', '+point.lon.toFixed(5);
  }
  builderStatus('Editing — save to keep changes.');draw();
}
function finishEdit(){
  edit=null;delete canvas.dataset.edit;show('edit-panel',false);$('setup').style.display='';
  for(const id of ['draw-boundary','add-landmark','learn','response','export-profile','import-profile','satellite-view','street-view','road-view'])$(id).disabled=false;
  show('learn-panel',true);configureImagery('road');renderLandmarks();refreshAvailability();draw();renderGuide();
}
$('draw-boundary').onclick=()=>beginEdit('boundary');
$('add-landmark').onclick=()=>beginEdit('landmark');
$('reset-boundary').onclick=()=>{if(!edit&&district){district.profile.polygon=[];selected=null;selectedMark=null;saveProfile('Full map area restored. Landmarks retained.');resetView();}};
$('center-point').onclick=()=>placeEditPoint(fromCanvas(canvas.clientWidth/2,canvas.clientHeight/2));
$('undo-point').onclick=()=>{if(edit?.kind==='boundary'){edit.points.pop();$('edit-location').textContent=edit.points.length+' points';draw();}};
$('cancel-edit').onclick=()=>{finishEdit();builderStatus('Edit canceled. Saved setup unchanged.');};
$('save-edit').onclick=()=>{
  if(!edit)return;
  try{
    if(edit.kind==='boundary'){
      const polygon=validateBoundary(edit.points,district.bounds);
      if(!roadsWithin(district.allRoads,polygon).length)throw Error('This boundary contains no loaded roads. Draw a larger area.');
      district.profile.polygon=polygon;
      finishEdit();saveProfile('Custom boundary saved. Questions now use streets inside it.');
    }else{
      const name=$('landmark-name').value.trim(),type=$('landmark-type').value;
      if(!name||!edit.point)throw Error('Enter a name and place a marker before saving.');
      if(district.profile.landmarks.some(m=>m.name.toLowerCase()===name.toLowerCase()&&m.type===type))throw Error('Choose a unique name for this landmark type.');
      district.profile=validateProfile({...district.profile,landmarks:[...district.profile.landmarks,{id:crypto.randomUUID(),name,type,...edit.point}]},district.bounds);
      finishEdit();saveProfile('Location saved.');
    }
  }catch(error){builderStatus(error.message,true);}
};
$('export-profile').onclick=()=>{
  if(!district||edit)return;
  try{saveSettings();saveFile('fireops-district-setup.json',JSON.stringify(districtPackage(district.area,district.raw,district.profile,settings)), 'application/json');builderStatus('District package exported with its road snapshot and settings.');}catch(error){builderStatus(error.message,true);}
};
async function importDistrict(e,fromSetup=false){
  const file=e.target.files[0];if(!file||edit||phase==='playing'||busy)return;
  try{
    if(file.size>MAX_PACKAGE)throw Error('District package must be smaller than 4 MB.');
    const value=JSON.parse(await file.text());
    if(value.version===2){
      const next=validatePackage(value);
      if(!confirm('Load this district, replacing the active map and its setup on this device?'))return;
      setDistrict(next.area,next.raw,new Date().toISOString(),true);district.profile=next.profile;applySettings(next.settings);saveSettings();saveProfile('District setup imported with its original road snapshot.');resetView();
    }else{
      if(fromSetup||!district||mode!=='learn'||!value?.profile||!Array.isArray(value.profile.polygon)||!Array.isArray(value.profile.landmarks))throw Error('Invalid district setup. Version 1 files require the matching map in Learn mode.');
      if(value.version!==1||!value.area||profileKey(value.area)!==profileKey(district.area))throw Error('Load the matching training area before importing this setup.');
      const next=validateProfile(value.profile,district.bounds);
      if(next.polygon.length&&!roadsWithin(district.allRoads,next.polygon).length)throw Error('Imported boundary contains no loaded roads.');
      if(!confirm('Replace the boundary and landmarks for this training area?'))return;
      district.profile=next;selected=null;selectedMark=null;saveProfile('District setup imported.');resetView();
    }
  }catch(error){if(fromSetup)status(error.message,true);else builderStatus(error.message,true);}
  finally{e.target.value='';}
}
$('import-profile').onchange=e=>importDistrict(e);$('import-package').onchange=e=>importDistrict(e,true);
function renderQuestionType(){
  const select=$('question-type'),config=currentSettings();
  show('category-setting',config.exercise==='name');$('show-landmarks').disabled=config.exercise==='dispatch';$('difficulty').disabled=config.exercise==='dispatch';if(config.exercise!=='name'||config.difficulty==='expert')select.value='street';
  for(const o of select.options)o.disabled=(config.difficulty==='expert'&&o.value!=='street')||districtQuestions(district,o.value,1).length===0;
  if(select.selectedOptions[0]?.disabled)select.value=[...select.options].find(o=>!o.disabled)?.value||'street';
  const actual=currentSettings(),n=trainingQuestions(district,actual).length;
  $('start').disabled=!n;
  $('start-title').textContent=mode==='practice'?'District knowledge practice':'Timed district knowledge test';
  show('time-setting',mode==='test');show('passing-setting',mode==='test');
  $('start-info').textContent=n?(mode==='practice'?n+' randomized questions. Get feedback immediately after each answer.':n+' randomized questions · '+(actual.minutes||n)+' minutes total · '+actual.passing+'% passing target. Street names are hidden on the map; answers and feedback remain hidden until completion.')+(n<actual.count?' Only '+n+' eligible questions are available.':''):'Not enough eligible roads or verified locations for this difficulty. Choose another difficulty or load a larger training area.';
}
for(const id of ['exercise','question-seconds','question-type','difficulty','question-count','test-minutes','passing-score','show-landmarks'])$(id).onchange=()=>{saveSettings();renderQuestionType();};
function prepareResponse(){
  const select=$('response-station');select.replaceChildren();responseNet=null;
  try{
    responseNet=responseNetwork(district);
    for(const station of responseNet.stations){const o=document.createElement('option');o.value=station.id;o.textContent=station.name;select.append(o);}
    const saved=district.profile.landmarks.filter(m=>m.type==='Fire station').length;
    const usable=responseNet.stations.filter(s=>!s.demo).length;
    $('response-setup-note').textContent=(saved>usable?(saved-usable)+' saved station(s) are outside the boundary or too far from mapped named roads. ':'')+(usable?'Select your station. ':'No usable saved fire station; choose the fictional demo start or add a verified station in Learn. ');
    if(!responseNet.stations.length)$('response-setup-note').textContent='No connected training start available. Add a station near a mapped named street or load a larger district.';
    updateResponseStart();
  }catch(error){$('response-setup-note').textContent=error.message;$('response-start').disabled=true;}
}
function updateResponseStart(){
  const available=responseNet?responseScenarios(responseNet,$('response-station').value):[];
  $('response-start').disabled=!available.length;
  $('response-start').textContent=available.length?'Start '+available.length+' dispatch drill'+(available.length===1?'':'s'):'No usable routes — try another station or larger area';
}
$('response-station').onchange=updateResponseStart;
$('response-start').onclick=()=>{
  if(mode!=='response'||phase!=='idle'||!responseNet||busy)return;
  responseItems=responseScenarios(responseNet,$('response-station').value);if(!responseItems.length)return;
  phase='playing';responseIndex=0;responseAnswers=[];responseStarted=Date.now();responseRevealed=false;responseMethod=$('response-method').value;
  lockSession(true);show('response-setup',false);show('activity',true);show('response-dispatch',true);show('response-quiz',true);show('map-tools',true);show('quiz-header',false);
  renderResponse();
};
function renderResponse(){
  const q=responseItems[responseIndex];responseRevealed=false;traineeRoute=null;routeSequence=[];
  const build=responseMethod==='sequence';show('route-builder',build);show('response-answers',!build);
  $('route-street').replaceChildren();for(const street of district.streets){const option=document.createElement('option');option.value=street.label;option.textContent=street.label;$('route-street').append(option);}
  $('route-street').disabled=false;$('route-add').disabled=false;renderRouteSequence();
  $('response-progress').textContent='Dispatch '+(responseIndex+1)+' of '+responseItems.length;
  $('response-count').textContent=responseAnswers.filter(a=>a.correct).length+' correct';
  $('response-address').textContent=(q.target.address?'Training address: ':'Intersection: ')+q.target.name;
  $('response-origin').textContent='From '+q.station.name;
  $('response-feedback').textContent='';$('response-next').disabled=true;
  $('response-next').textContent=responseIndex===responseItems.length-1?'Finish drill':'Next dispatch';
  $('response-answers').replaceChildren();
  for(const option of build?[]:q.options){const el=button(option.label,()=>answerResponse(option));el.dataset.route=option.label;$('response-answers').append(el);}
  $('map-instructions').textContent='Start is red; dispatch location is blue. Pan or zoom to inspect street names.';
  resetView();window.scrollTo(0,0);requestAnimationFrame(()=>window.scrollTo(0,0));
}
function renderRouteSequence(){
  $('route-sequence').replaceChildren();for(const name of routeSequence){const item=document.createElement('li');item.textContent=name;$('route-sequence').append(item);}
  $('route-add').disabled=responseRevealed||routeSequence.length>=20;
  $('route-undo').disabled=responseRevealed||!routeSequence.length;
  $('route-submit').disabled=responseRevealed||!routeSequence.length;
  $('route-street').disabled=responseRevealed;
}
$('route-add').onclick=()=>{const name=$('route-street').value;if(responseRevealed||!name||routeSequence.length>=20||name===routeSequence.at(-1))return;routeSequence.push(name);renderRouteSequence();};
$('route-undo').onclick=()=>{if(responseRevealed)return;routeSequence.pop();renderRouteSequence();};
$('route-submit').onclick=()=>{if(!routeSequence.length||responseRevealed||phase!=='playing')return;const q=responseItems[responseIndex];traineeRoute=validateStreetSequence(responseNet,q.station.node,q.target.node,routeSequence);answerResponse({label:routeSequence.join(' → '),connected:!!traineeRoute});};
function answerResponse(option){
  if(mode!=='response'||phase!=='playing'||responseRevealed)return;
  const q=responseItems[responseIndex],correct=responseMethod==='sequence'?option.connected:option.label===q.correct;
  responseAnswers.push({correct,label:option.label});responseRevealed=true;renderRouteSequence();
  for(const el of $('response-answers').children){el.disabled=true;el.dataset.picked=String(el.dataset.route===option.label);el.dataset.correct=String(el.dataset.route===q.correct);el.dataset.wrong=String(el.dataset.route===option.label&&!correct);}
  $('response-feedback').textContent=(responseMethod==='sequence'?(correct?'Connected route — nice work. Your route: '+(traineeRoute.meters/1000).toFixed(2)+' km (green). ':'That sequence could not connect the station to the dispatch on this map. '):(correct?'Correct! ':'Not quite. '))+'Reference route: '+q.correct+' · '+(q.target.route.meters/1000).toFixed(2)+' km on the road graph (blue). Verify local apparatus access.';
  $('response-count').textContent=responseAnswers.filter(a=>a.correct).length+' correct';$('response-next').disabled=false;draw();
}
$('response-next').onclick=()=>{if(mode!=='response'||!responseRevealed||phase!=='playing')return;if(responseIndex+1===responseItems.length)finishResponse();else{responseIndex++;renderResponse();}};
$('response-finish').onclick=()=>{if(mode==='response'&&phase==='playing'&&confirm('End the response drill? Unanswered dispatches count as incorrect.'))finishResponse();};
function finishResponse(){
  phase='results';lockSession(false);show('activity',false);show('response-results',true);
  const correct=responseAnswers.filter(a=>a.correct).length,total=responseItems.length;
  $('response-score').textContent=Math.round(correct/total*100)+'%';
  $('response-detail').textContent=correct+' of '+total+' correct · '+responseAnswers.length+' answered · '+Math.floor((Date.now()-responseStarted)/1000)+' seconds elapsed.';
  $('response-review').replaceChildren();responseItems.forEach((q,i)=>{const row=document.createElement('div');row.className='dm-review';
    const heading=document.createElement('strong'),detail=document.createElement('small');heading.textContent=(responseAnswers[i]?.correct?'✓ ':'✗ ')+q.target.name;
    detail.textContent='Your route: '+(responseAnswers[i]?.label||'Not answered')+' | Reference: '+q.correct;row.append(heading,detail);$('response-review').append(row);});
  $('response-result-status').textContent='';rememberReport({area:district.area.name,kind:'Virtual Response',date:new Date().toISOString(),percent:Math.round(correct/total*100),correct,total,answered:responseAnswers.length,seconds:Math.floor((Date.now()-responseStarted)/1000),items:responseItems.map((q,i)=>({target:q.target.name,correct:!!responseAnswers[i]?.correct,answer:responseAnswers[i]?.label||'Not answered'}))});$('response-results').focus();
}
$('response-retry').onclick=()=>selectMode('response');$('response-learn').onclick=()=>selectMode('learn');
try{const cached=JSON.parse(localStorage.getItem(CACHE)||'null');if(cached&&cached.area?.name==='Franktown, Colorado — training area'&&cached.area?.lat===39.39138&&cached.area?.lon===-104.75275){localStorage.removeItem(CACHE);}else if(cached){status('Saved map restored from this device. Load again to refresh the road data.');setDistrict(cached.area,cached.raw,cached.loadedAt,false);}}catch{try{localStorage.removeItem(CACHE);}catch{}status('Saved map could not be restored. Load a training area again.',true);}
