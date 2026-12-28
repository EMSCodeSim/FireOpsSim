import {FRANKTOWN,boundsFor,queryFor,normalize,questionsFor,score,contextLabelVisible} from './district-mapping-core.js';
import {imageryPoint,imageryUrls} from './district-mapping-imagery.js';
import {loadRoadData,loadSurroundingRoadData} from './district-mapping-sources.js';
import {TYPES,inside,validateBoundary,roadsWithin,streetsFor,validateProfile,districtQuestions,profileKey} from './district-mapping-builder.js';
import {STATE_OPTIONS,requestLocation} from './district-mapping-location.js';
import {responseNetwork,responseScenarios} from './district-mapping-response.js';
import {deviceLocation} from './district-mapping-gps.js';
import {embedKey} from './district-mapping-imagery-config.js';
const $=id=>document.getElementById(id), show=(id,value)=>{$(id).hidden=!value;};
show('roadmap-training-return',new URLSearchParams(location.search).get('source')==='roadmap');
const CACHE='fos-district-map-v1', MAX_SIZE=4_000_000;
let district=null, mode='learn', phase='idle', questions=[], answers=[], index=0, deadline=0, timerId, selected=null, busy=false;
let view={x:0,y:0,zoom:1}, pointer=null, imageryMode='road', edit=null, selectedMark=null, locationBusy=false,gpsPending=false;
let responseNet=null,responseItems=[],responseIndex=0,responseAnswers=[],responseStarted=0,responseRevealed=false;
const PROFILES='fos-district-profiles-v2';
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
  setLink('setup-satellite',urls?.satellite);setLink('setup-street',urls?.street);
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
function setBusy(value){busy=value;for(const id of ['load','preset','clear','import','export-query','use-gps']) $(id).disabled=value||(id==='use-gps'&&locationBusy);}
function savedProfiles(){try{return JSON.parse(localStorage.getItem(PROFILES)||'{}')||{};}catch{return {};}}
function loadProfile(area,bounds){try{return validateProfile(savedProfiles()[profileKey(area)],bounds);}catch{return {polygon:[],landmarks:[]};}}
function persistProfile(){
  try{const all=savedProfiles();delete all[profileKey(district.area)];all[profileKey(district.area)]=district.profile;const keys=Object.keys(all);while(keys.length>20)delete all[keys.shift()];localStorage.setItem(PROFILES,JSON.stringify(all));return true;}catch{return false;}
}
function applyProfile(){
  district.roads=roadsWithin(district.allRoads,district.profile.polygon);district.streets=streetsFor(district.roads);
  $('data-note').textContent=district.streets.length+' named streets / route references · '+district.sourceNote;
  refreshAvailability();renderStreetList();renderLandmarks();draw();
}
function hasQuestions(){return district&&districtQuestions(district,'mixed',1).length>0;}
function refreshAvailability(){for(const id of ['practice','test'])$(id).disabled=!!edit||!hasQuestions();}
function setDistrict(area,raw,loadedAt=new Date().toISOString(),save=true){
  const bounds=boundsFor(area), data=normalize(raw,bounds);
  edit=null;selectedMark=null;district={area,bounds,...data,allRoads:data.roads,source:raw.source||'osm',contextRoads:null,contextStatus:'idle',profile:loadProfile(area,bounds),loadedAt};
  if(save){try{const serialized=JSON.stringify({area,raw,loadedAt});if(serialized.length>MAX_SIZE)throw Error();localStorage.setItem(CACHE,serialized);}catch{try{localStorage.removeItem(CACHE);}catch{} status('Map loaded, but could not be saved on this device.');}}
  fill(area); $('district').textContent=area.name;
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
    const raw=await loadRoadData(area,fetch,status);status('District map loaded. Your previous map is replaced on this device.');
    setDistrict(area,raw);return true;
  }catch(error){status('Unable to load map: '+error.message+' Try again later, reduce the area, or import a saved Overpass JSON file. Any previous map remains available.',true);return false;}
  finally{setBusy(false);}
}
$('area-form').addEventListener('submit',e=>{e.preventDefault();load();});
$('preset').onclick=()=>{fill(FRANKTOWN);status('Franktown preset selected. Load district streets to apply it.');};
$('clear').onclick=()=>{
  if(phase==='playing'||edit)return;
  try{localStorage.removeItem(CACHE);}catch{}
  district=null;$('imagery-frame').removeAttribute('src');show('work',false);$('setup').open=true;status('Saved map cleared.');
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
function canExploreMap(){return mode==='learn'||mode==='response'||streetQuestion();}
function updateContextNote(){
  if(!streetQuestion())return;
  $('context-note').textContent=district.contextStatus==='ready'?'Wider surroundings loaded · outside roads are visual clues only.':district.contextStatus==='failed'?'Wider roads unavailable. You can still explore all roads from the loaded map.':'Loading surrounding road context… you can pan and zoom now.';
}
async function ensureContext(){
  const loaded=district;
  if(loaded.contextStatus!=='idle'){updateContextNote();return;}
  loaded.contextStatus='loading';updateContextNote();
  try{loaded.contextRoads=await loadSurroundingRoadData(loaded.area,loaded.source);loaded.contextStatus='ready';}
  catch{loaded.contextStatus='failed';}
  if(district===loaded&&streetQuestion()){updateContextNote();draw();}
}
function resetView(){view={x:0,y:0,zoom:1};draw();}
function project(p){const b=district.bounds;return {x:(p.lon-b.west)/(b.east-b.west),y:(b.north-p.lat)/(b.north-b.south)};}
function transform(p,w,h){const size=Math.min(w,h)*.91*view.zoom,q=project(p);return {x:w/2+(q.x-.5)*size+view.x,y:h/2+(q.y-.5)*size+view.y};}
function focusStreet(key){
  const segs=district.roads.filter(r=>r.key===key).flatMap(r=>r.segments);
  if(!segs.length)return resetView();
  let minX=1,minY=1,maxX=0,maxY=0;
  for(const seg of segs)for(const p of seg){const q=project(p);minX=Math.min(minX,q.x);minY=Math.min(minY,q.y);maxX=Math.max(maxX,q.x);maxY=Math.max(maxY,q.y);}
  const size=Math.min(canvas.clientWidth,canvas.clientHeight)*.91;
  const zoom=streetQuestion()?Math.max(.5,Math.min(.85,.7/Math.max(maxX-minX,maxY-minY,.14))):Math.min(3,Math.max(1,.65/Math.max(maxX-minX,maxY-minY,.14)));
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
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#e8ede7';ctx.fillRect(0,0,w,h);
  const b=district.bounds,tl=transform({lat:b.north,lon:b.west},w,h),br=transform({lat:b.south,lon:b.east},w,h);
  ctx.fillStyle='#f5f5ec';ctx.fillRect(tl.x,tl.y,br.x-tl.x,br.y-tl.y);ctx.strokeStyle='#98aca0';ctx.lineWidth=1;ctx.strokeRect(tl.x,tl.y,br.x-tl.x,br.y-tl.y);
  const current=phase==='playing'?questions[index]?.target:null;
  const target=mode==='learn'?selected:current?.kind==='street'?current.key:null;
  const labels=new Map();
  function path(road){
    ctx.beginPath();
    for(const seg of road.segments){const a=transform(seg[0],w,h),z=transform(seg[1],w,h);ctx.moveTo(a.x,a.y);ctx.lineTo(z.x,z.y);
      if(road.key){const x=(a.x+z.x)/2,y=(a.y+z.y)/2,len=Math.hypot(z.x-a.x,z.y-a.y);if(x>6&&x<w-6&&y>25&&y<h-25&&len>(labels.get(road.key)?.len||0))labels.set(road.key,{x,y,len,label:road.label});}
    }
  }
  ctx.lineJoin='round';ctx.lineCap='round';
  for(const road of (streetQuestion()?[...(district.contextRoads||[]),...district.allRoads]:edit?.kind==='boundary'?district.allRoads:district.roads)){const major=/^(motorway|trunk|primary|secondary|tertiary)$/.test(road.kind);path(road);ctx.strokeStyle=major?'#a38b68':'#aebbb5';ctx.lineWidth=major?5:3.2;ctx.stroke();ctx.strokeStyle=major?'#f8d893':'#fff';ctx.lineWidth=major?3.3:1.8;ctx.stroke();}
  const poly=edit?.kind==='boundary'?edit.points:district.profile.polygon;
  if(poly.length){
    ctx.beginPath();poly.forEach((p,i)=>{const q=transform(p,w,h);i?ctx.lineTo(q.x,q.y):ctx.moveTo(q.x,q.y);});
    if(poly.length>=3){ctx.closePath();ctx.fillStyle='rgba(30,100,190,.06)';ctx.fill();}
    ctx.strokeStyle='#1559c5';ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.stroke();ctx.setLineDash([]);
    if(edit?.kind==='boundary')for(const p of poly){const q=transform(p,w,h);ctx.beginPath();ctx.arc(q.x,q.y,5,0,2*Math.PI);ctx.fillStyle='#1559c5';ctx.fill();}
  }
  if(target){for(const road of district.roads.filter(r=>r.key===target)){path(road);ctx.strokeStyle='#fff';ctx.lineWidth=8;ctx.stroke();ctx.strokeStyle='#1559c5';ctx.lineWidth=5.5;ctx.stroke();}}
  if(mode==='learn'||mode==='response'||streetQuestion()||(mode==='practice'&&answers[index]!==undefined)){
    const occupied=[];ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    const entries=[...labels].sort(([a,av],[z,zv])=>a===target?-1:z===target?1:zv.len-av.len);
    for(const [key,l] of entries){if(streetQuestion()&&!contextLabelVisible(key,target,mode==='practice'&&answers[index]!==undefined))continue;const width=ctx.measureText(l.label).width+10, rect={x:l.x-width/2,y:l.y-9,w:width,h:19};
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
    if(responseRevealed){
      ctx.beginPath();scenario.target.route.points.forEach((p,i)=>{const v=transform(p,w,h);i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y);});
      ctx.strokeStyle='#fff';ctx.lineWidth=8;ctx.stroke();ctx.strokeStyle='#1559c5';ctx.lineWidth=5;ctx.stroke();
    }
    marker(scenario.station.point,'START',false);marker(scenario.target.point,'DISPATCH',true);
  }else if(mode==='learn'){
    for(const mark of district.profile.landmarks)if(inside(mark,district.profile.polygon)||mark.id===selectedMark)marker(mark,mark.id===selectedMark?mark.name:'',mark.id===selectedMark);
    if(edit?.kind==='landmark'&&edit.point)marker(edit.point,'New location',true);
  }else if(streetQuestion()){
    for(const mark of district.profile.landmarks){
      if(mark.type==='Dispatch address'||mark.name.toLocaleLowerCase().includes(target))continue;
      const p=transform(mark,w,h);if(p.x<12||p.x>w-12||p.y<35||p.y>h-12)continue;
      marker(mark,mark.name,false);
    }
  }else if(current?.point)marker(current.point,mode==='practice'&&answers[index]!==undefined?current.label:'',true);
}
function zoom(factor){if(!canExploreMap())return;const old=view.zoom;view.zoom=Math.min(12,Math.max(streetQuestion()?0.4:1,old*factor));view.x*=view.zoom/old;view.y*=view.zoom/old;draw();}
$('zoom-in').onclick=()=>zoom(1.5);$('zoom-out').onclick=()=>zoom(1/1.5);$('reset-map').onclick=()=>{if(streetQuestion()){focusStreet(questions[index].target.key);return;}selected=null;selectedMark=null;resetView();configureImagery('road');};
canvas.addEventListener('keydown',e=>{if(!canExploreMap())return;const moves={ArrowLeft:[30,0],ArrowRight:[-30,0],ArrowUp:[0,30],ArrowDown:[0,-30]};if(moves[e.key]){e.preventDefault();view.x+=moves[e.key][0];view.y+=moves[e.key][1];draw();}});
canvas.addEventListener('pointerdown',e=>{if(!canExploreMap())return;pointer={x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!pointer)return;if(Math.hypot(e.clientX-pointer.startX,e.clientY-pointer.startY)>7)pointer.moved=true;if(pointer.moved){view.x+=e.clientX-pointer.x;view.y+=e.clientY-pointer.y;draw();}pointer.x=e.clientX;pointer.y=e.clientY;});
canvas.addEventListener('pointerup',e=>{if(edit&&pointer&&!pointer.moved){const r=canvas.getBoundingClientRect();placeEditPoint(fromCanvas(e.clientX-r.left,e.clientY-r.top));}pointer=null;});
for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{pointer=null;});
new ResizeObserver(()=>draw()).observe(canvas);
function button(label,action){const el=document.createElement('button');el.type='button';el.textContent=label;el.onclick=action;return el;}
function renderStreetList(){const value=$('search').value.trim().toLowerCase(),list=$('street-list');list.replaceChildren();const matches=district.streets.filter(s=>s.label.toLowerCase().includes(value));for(const street of matches)list.append(button(street.label,()=>{selected=street.key;selectedMark=null;configureImagery(imageryMode);}));if(!matches.length)list.textContent='No matching street names.';}
$('search').oninput=renderStreetList;
function lockSession(locked){
  for(const id of ['learn','practice','test','response'])$(id).disabled=locked||(['practice','test'].includes(id)&&!hasQuestions());
  $('setup').open=false;$('setup').style.display=locked?'none':'';
}
function selectMode(next){
  if(!district||phase==='playing'||edit||gpsPending)return;
  clearInterval(timerId);mode=next;phase='idle';selected=null;selectedMark=null;answers=[];questions=[];index=0;
  for(const id of ['learn','practice','test','response'])$(id).setAttribute('aria-pressed',String(id===mode));
  responseItems=[];responseAnswers=[];responseIndex=0;responseRevealed=false;deadline=0;
  canvas.style.touchAction=mode==='learn'||mode==='response'?'none':'pan-y';canvas.tabIndex=mode==='learn'||mode==='response'?0:-1;
  show('response-setup',mode==='response');show('response-dispatch',false);show('response-quiz',false);show('response-results',false);
  show('context-note',false);show('results',false);show('start-panel',mode==='practice'||mode==='test');show('activity',mode==='learn');show('learn-panel',mode==='learn');show('builder',mode==='learn');show('quiz',false);show('map-tools',mode==='learn');
  configureImagery('road');
  if(mode==='learn'){$('map-instructions').textContent='Street names are visible. Drag to pan, zoom or select a street below.';$('search').value='';renderStreetList();renderLandmarks();resetView();}
  else if(mode==='response'){prepareResponse();}
  else{renderQuestionType();}
}
for(const id of ['learn','practice','test','response'])$(id).onclick=()=>selectMode(id);
$('start').onclick=()=>{
  if(!district||phase!=='idle'||mode==='learn'||busy)return;
  questions=districtQuestions(district,$('question-type').value);if(!questions.length)return;
  answers=[];index=0;phase='playing';deadline=mode==='test'?Date.now()+questions.length*60000:0;
  lockSession(true);show('start-panel',false);show('activity',true);show('learn-panel',false);show('builder',false);show('map-tools',false);show('quiz',true);show('timer',mode==='test');
  $('map-instructions').textContent='Street names are hidden. Identify the road highlighted in blue.';
  renderQuestion();if(deadline){tick();timerId=setInterval(tick,250);}
};
function renderQuestion(){
  const question=questions[index];$('progress').textContent='Question '+(index+1)+' of '+questions.length;
  $('answers').replaceChildren();$('feedback').textContent='';$('next').disabled=true;$('next').textContent=index===questions.length-1?'Finish session':'Next question';
  for(const choice of question.choices){const el=button(choice.label,()=>choose(choice.key));el.dataset.key=choice.key;$('answers').append(el);}
  $('question-prompt').textContent=question.target.kind==='intersection'?'Which pair of roads meets at the blue marker?':question.target.kind==='landmark'?'Identify the station or landmark at the blue marker.':'Identify the blue highlighted street.';
  $('map-instructions').textContent=question.target.kind==='street'?'Identify the blue street. Nearby road names and saved landmarks are clues; only the answer street is hidden. Pan or zoom for context.':'Location labels are hidden. Identify the blue marker.';
  show('map-tools',streetQuestion());show('context-note',streetQuestion());
  canvas.style.touchAction=streetQuestion()?'none':'pan-y';canvas.tabIndex=streetQuestion()?0:-1;
  if(streetQuestion())ensureContext();
  if(question.target.point)focusPoint(question.target.point);else focusStreet(question.target.key);
}
function choose(key){
  if(phase!=='playing'||answers[index]!==undefined)return;
  if(deadline&&Date.now()>=deadline){end(true);return;}
  answers[index]=key;$('next').disabled=false;
  const right=questions[index].target.key;
  for(const el of $('answers').children){el.disabled=true;el.dataset.picked=String(el.dataset.key===key);if(mode==='practice'){el.dataset.correct=String(el.dataset.key===right);el.dataset.wrong=String(el.dataset.key===key&&key!==right);}}
  $('feedback').textContent=mode==='practice'?(key===right?'Correct! ':'Not quite. ')+(questions[index].target.kind==='street'?'The highlighted street is ':'The correct answer is ')+questions[index].target.label+'.':'Answer recorded.';
  if(mode==='practice')draw();
}
$('next').onclick=()=>{if(phase!=='playing'||answers[index]===undefined)return;if(deadline&&Date.now()>=deadline){end(true);return;}if(index+1===questions.length)end();else{index++;renderQuestion();}};
$('finish').onclick=()=>{if(confirm('End this session? Unanswered questions will count as incorrect.'))end();};
function tick(){if(phase!=='playing'||!deadline)return;const remaining=Math.max(0,Math.ceil((deadline-Date.now())/1000));$('timer').textContent=Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');if(!remaining)end(true);}
document.addEventListener('visibilitychange',tick);
function end(expired=false){
  if(phase!=='playing')return;
  phase='results';clearInterval(timerId);lockSession(false);show('activity',false);show('results',true);
  const result=score(questions,answers);$('score').textContent=result.percent+'%';$('score-detail').textContent=(expired?'Time expired. ':'')+result.correct+' of '+result.total+' correct · '+result.answered+' answered.';
  $('review').replaceChildren();questions.forEach((q,i)=>{const item=document.createElement('div');item.className='dm-review';const title=document.createElement('strong'),detail=document.createElement('small');title.textContent=(answers[i]===q.target.key?'✓ ':'✗ ')+q.target.label;detail.textContent='Your answer: '+(q.choices.find(c=>c.key===answers[i])?.label||'Not answered');item.append(title,detail);$('review').append(item);});$('results').focus();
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
      $('location-status').textContent='Location selected. Load district streets to continue.';$('location-results').replaceChildren();
    }));
  }catch(error){$('location-status').textContent=error.message+' You can still enter coordinates or use the Franktown preset.';}
  finally{locationBusy=false;$('find-city').disabled=$('find-address').disabled=false;$('use-gps').disabled=busy;}
}
// GPS is initiated only by this button. Lock controls while waiting so a late
// permission response cannot overwrite another location or interrupt a drill.
$('use-gps').onclick=async()=>{
  if(locationBusy||busy||edit||phase==='playing')return;
  const km=$('km').valueAsNumber;
  if(!Number.isFinite(km)||km<1||km>10){$('gps-status').textContent='Choose a map width from 1 to 10 km first.';return;}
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
$('location-query').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();findLocation(false);}};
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
  show('imagery-tools',false);show('learn-panel',false);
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
  show('learn-panel',true);configureImagery('road');renderLandmarks();refreshAvailability();draw();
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
  const blob=new Blob([JSON.stringify({version:1,area:district.area,profile:district.profile},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='fireops-district-setup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('import-profile').onchange=async e=>{
  const file=e.target.files[0];if(!file||!district||edit||mode!=='learn')return;
  const originalDistrict=district;
  try{
    if(file.size>100000)throw Error('District setup must be smaller than 100 KB.');
    const value=JSON.parse(await file.text());
    if(originalDistrict!==district||edit||mode!=='learn')throw Error('Return to the matching training area in Learn mode.');
    if(!value?.profile||!Array.isArray(value.profile.polygon)||!Array.isArray(value.profile.landmarks))throw Error('Invalid district setup file.');
    if(value.version!==1||!value.area||profileKey(value.area)!==profileKey(district.area))throw Error('Load the matching training area before importing this setup.');
    const next=validateProfile(value.profile,district.bounds);
    if(next.polygon.length&&!roadsWithin(district.allRoads,next.polygon).length)throw Error('Imported boundary contains no loaded roads.');
    if(!confirm('Replace the boundary and landmarks for this training area?'))return;
    district.profile=next;selected=null;selectedMark=null;saveProfile('District setup imported.');resetView();
  }catch(error){builderStatus(error.message,true);}finally{e.target.value='';}
};
function renderQuestionType(){
  const select=$('question-type');
  for(const o of select.options)o.disabled=districtQuestions(district,o.value,1).length===0;
  if(select.selectedOptions[0]?.disabled)select.value=[...select.options].find(o=>!o.disabled)?.value||'street';
  const n=districtQuestions(district,select.value).length;
  $('start').disabled=!n;
  $('start-title').textContent=mode==='practice'?'District knowledge practice':'Timed district knowledge test';
  $('start-info').textContent=n?(mode==='practice'?n+' randomized questions. Get feedback immediately after each answer.':n+' randomized questions · '+n+' minute'+(n===1?'':'s')+' total. Street answers and feedback remain hidden until completion; nearby road names are shown as clues.'):'Add more verified locations or load a larger training area. Each question type needs at least four distinct answers.';
}
$('question-type').onchange=renderQuestionType;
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
  phase='playing';responseIndex=0;responseAnswers=[];responseStarted=Date.now();responseRevealed=false;
  lockSession(true);show('response-setup',false);show('activity',true);show('response-dispatch',true);show('response-quiz',true);show('map-tools',true);
  renderResponse();
};
function renderResponse(){
  const q=responseItems[responseIndex];responseRevealed=false;
  $('response-progress').textContent='Dispatch '+(responseIndex+1)+' of '+responseItems.length;
  $('response-count').textContent=responseAnswers.filter(a=>a.correct).length+' correct';
  $('response-address').textContent=(q.target.address?'Training address: ':'Intersection: ')+q.target.name;
  $('response-origin').textContent='From '+q.station.name;
  $('response-feedback').textContent='';$('response-next').disabled=true;
  $('response-next').textContent=responseIndex===responseItems.length-1?'Finish drill':'Next dispatch';
  $('response-answers').replaceChildren();
  for(const option of q.options){const el=button(option.label,()=>answerResponse(option));el.dataset.route=option.label;$('response-answers').append(el);}
  $('map-instructions').textContent='Start is red; dispatch location is blue. Pan or zoom to inspect street names.';
  resetView();
}
function answerResponse(option){
  if(mode!=='response'||phase!=='playing'||responseRevealed)return;
  const q=responseItems[responseIndex],correct=option.label===q.correct;
  responseAnswers.push({correct,label:option.label});responseRevealed=true;
  for(const el of $('response-answers').children){el.disabled=true;el.dataset.picked=String(el.dataset.route===option.label);el.dataset.correct=String(el.dataset.route===q.correct);el.dataset.wrong=String(el.dataset.route===option.label&&!correct);}
  $('response-feedback').textContent=(correct?'Correct! ':'Not quite. ')+'Mapped route: '+q.correct+' · '+(q.target.route.meters/1000).toFixed(2)+' km on the road graph. The blue line shows the reference route.';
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
  $('response-results').focus();
}
$('response-retry').onclick=()=>selectMode('response');$('response-learn').onclick=()=>selectMode('learn');
try{const cached=JSON.parse(localStorage.getItem(CACHE)||'null');if(cached){status('Saved map restored from this device. Load again to refresh the road data.');setDistrict(cached.area,cached.raw,cached.loadedAt,false);}}catch{try{localStorage.removeItem(CACHE);}catch{}status('Saved map could not be restored. Load a training area again.',true);}
