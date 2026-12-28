import {FRANKTOWN,boundsFor,queryFor,normalize,questionsFor,score} from './district-mapping-core.js';
import {imageryPoint,imageryUrls} from './district-mapping-imagery.js';
import {loadRoadData} from './district-mapping-sources.js';
import {embedKey} from './district-mapping-imagery-config.js';
const $=id=>document.getElementById(id), show=(id,value)=>{$(id).hidden=!value;};
const CACHE='fos-district-map-v1', MAX_SIZE=4_000_000;
let district=null, mode='learn', phase='idle', questions=[], answers=[], index=0, deadline=0, timerId, selected=null, busy=false;
let view={x:0,y:0,zoom:1}, pointer=null, imageryMode='road';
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
  show('imagery-tools',isLearn);show('road-map',!embedded);show('imagery-frame-container',embedded);show('map-tools',isLearn&&!embedded);
  show('map-instructions',!embedded);
  show('satellite-view',!!embedKey);show('street-view',!!embedKey);
  show('satellite-link',!embedKey);show('street-link',!embedKey);
  for(const [id,value] of [['road-view','road'],['satellite-view','satellite'],['street-view','street']])$(id).setAttribute('aria-pressed',String(imageryMode===value));
  if(!isLearn||!district){$('imagery-frame').removeAttribute('src');return;}
  const point=imageryPoint(district.area,district.roads,selected),urls=imageryUrls(point,embedKey);
  const selectedName=district.streets.find(street=>street.key===selected)?.label;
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
    if(selected)focusStreet(selected);else draw();
  }
}
$('road-view').onclick=()=>configureImagery('road');
$('satellite-view').onclick=()=>configureImagery('satellite');
$('street-view').onclick=()=>configureImagery('street');
function setBusy(value){busy=value;for(const id of ['load','preset','clear','import','export-query']) $(id).disabled=value;}
function setDistrict(area,raw,loadedAt=new Date().toISOString(),save=true){
  const bounds=boundsFor(area), data=normalize(raw,bounds);
  district={area,bounds,...data,loadedAt};
  if(save){try{const serialized=JSON.stringify({area,raw,loadedAt});if(serialized.length>MAX_SIZE)throw Error();localStorage.setItem(CACHE,serialized);}catch{try{localStorage.removeItem(CACHE);}catch{} status('Map loaded, but could not be saved on this device.');}}
  fill(area); $('district').textContent=area.name;
  const census=raw.source==='tiger';
  $('data-note').textContent=data.streets.length+' named streets / route references · '+(census?'U.S. Census TIGERweb'+(raw.sourceDate?' ('+raw.sourceDate+')':''):'OpenStreetMap')+' · loaded '+new Date(loadedAt).toLocaleDateString();
  $('map-attribution').textContent=census?'Source: U.S. Census Bureau · TIGERweb':'© OpenStreetMap contributors · ODbL';
  $('map-attribution').href=census?'https://tigerweb.geo.census.gov/tigerweb/':'https://www.openstreetmap.org/copyright';
  show('work',true);$('setup').open=false;
  ['practice','test'].forEach(id=>{$(id).disabled=data.streets.length<4;});
  if(data.streets.length<4)status('Map loaded. Learn is available; Practice and Test need at least four distinct street names.');
  selectMode('learn');
}
async function load(){
  if(busy||phase==='playing')return;
  let area;try{area=formArea();}catch(error){status(error.message,true);return;}
  setBusy(true);status('Loading district road geometry…');
  try{
    const raw=await loadRoadData(area,fetch,status);status('District map loaded. Your previous map is replaced on this device.');
    setDistrict(area,raw);
  }catch(error){status('Unable to load map: '+error.message+' Try again later, reduce the area, or import a saved Overpass JSON file. Any previous map remains available.',true);}
  finally{setBusy(false);}
}
$('area-form').addEventListener('submit',e=>{e.preventDefault();load();});
$('preset').onclick=()=>{fill(FRANKTOWN);status('Franktown preset selected. Load district streets to apply it.');};
$('clear').onclick=()=>{
  if(phase==='playing')return;
  try{localStorage.removeItem(CACHE);}catch{}
  district=null;$('imagery-frame').removeAttribute('src');show('work',false);$('setup').open=true;status('Saved map cleared.');
};
$('export-query').onclick=()=>{try{const query=queryFor(boundsFor(formArea()));window.open('https://overpass-turbo.eu/?Q='+encodeURIComponent(query),'_blank','noopener,noreferrer');}catch(error){status(error.message,true);}};
$('import').onchange=async e=>{
  const file=e.target.files[0];if(!file||busy||phase==='playing')return;
  setBusy(true);
  try{if(file.size>MAX_SIZE)throw Error('Choose a JSON file smaller than 4 MB.');const area=formArea(), raw=JSON.parse(await file.text());status('Imported map loaded. Verify its coverage matches the selected area.');setDistrict(area,raw);}
  catch(error){status('Import failed: '+error.message,true);}
  finally{setBusy(false);e.target.value='';}
};
function resetView(){view={x:0,y:0,zoom:1};draw();}
function project(p){const b=district.bounds;return {x:(p.lon-b.west)/(b.east-b.west),y:(b.north-p.lat)/(b.north-b.south)};}
function transform(p,w,h){const size=Math.min(w,h)*.91*view.zoom,q=project(p);return {x:w/2+(q.x-.5)*size+view.x,y:h/2+(q.y-.5)*size+view.y};}
function focusStreet(key){
  const segs=district.roads.filter(r=>r.key===key).flatMap(r=>r.segments);
  if(!segs.length)return resetView();
  let minX=1,minY=1,maxX=0,maxY=0;
  for(const seg of segs)for(const p of seg){const q=project(p);minX=Math.min(minX,q.x);minY=Math.min(minY,q.y);maxX=Math.max(maxX,q.x);maxY=Math.max(maxY,q.y);}
  const size=Math.min(canvas.clientWidth,canvas.clientHeight)*.91;
  const zoom=Math.min(3,Math.max(1,.65/Math.max(maxX-minX,maxY-minY,.14)));
  view={zoom,x:(.5-(minX+maxX)/2)*size*zoom,y:(.5-(minY+maxY)/2)*size*zoom};draw();
}
function draw(){
  if(!district||!canvas.clientWidth)return;
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.fillStyle='#e8ede7';ctx.fillRect(0,0,w,h);
  const b=district.bounds,tl=transform({lat:b.north,lon:b.west},w,h),br=transform({lat:b.south,lon:b.east},w,h);
  ctx.fillStyle='#f5f5ec';ctx.fillRect(tl.x,tl.y,br.x-tl.x,br.y-tl.y);ctx.strokeStyle='#98aca0';ctx.lineWidth=1;ctx.strokeRect(tl.x,tl.y,br.x-tl.x,br.y-tl.y);
  const target=mode==='learn'?selected:phase==='playing'?questions[index]?.target.key:null;
  const labels=new Map();
  function path(road){
    ctx.beginPath();
    for(const seg of road.segments){const a=transform(seg[0],w,h),z=transform(seg[1],w,h);ctx.moveTo(a.x,a.y);ctx.lineTo(z.x,z.y);
      if(road.key){const x=(a.x+z.x)/2,y=(a.y+z.y)/2,len=Math.hypot(z.x-a.x,z.y-a.y);if(x>6&&x<w-6&&y>25&&y<h-25&&len>(labels.get(road.key)?.len||0))labels.set(road.key,{x,y,len,label:road.label});}
    }
  }
  ctx.lineJoin='round';ctx.lineCap='round';
  for(const road of district.roads){const major=/^(motorway|trunk|primary|secondary|tertiary)$/.test(road.kind);path(road);ctx.strokeStyle=major?'#a38b68':'#aebbb5';ctx.lineWidth=major?5:3.2;ctx.stroke();ctx.strokeStyle=major?'#f8d893':'#fff';ctx.lineWidth=major?3.3:1.8;ctx.stroke();}
  if(target){for(const road of district.roads.filter(r=>r.key===target)){path(road);ctx.strokeStyle='#fff';ctx.lineWidth=8;ctx.stroke();ctx.strokeStyle='#1559c5';ctx.lineWidth=5.5;ctx.stroke();}}
  if(mode==='learn'||(mode==='practice'&&answers[index]!==undefined)){
    const occupied=[];ctx.font='600 12px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    const entries=[...labels].sort(([a,av],[z,zv])=>a===target?-1:z===target?1:zv.len-av.len);
    for(const [key,l] of entries){const width=ctx.measureText(l.label).width+10, rect={x:l.x-width/2,y:l.y-9,w:width,h:19};
      if(rect.x<3||rect.x+width>w-3||occupied.some(r=>r.x<rect.x+rect.w&&r.x+r.w>rect.x&&r.y<rect.y+rect.h&&r.y+r.h>rect.y))continue;
      occupied.push(rect);ctx.fillStyle=key===target?'#1559c5':'rgba(255,255,255,.94)';ctx.fillRect(rect.x,rect.y,rect.w,rect.h);ctx.fillStyle=key===target?'#fff':'#23384b';ctx.fillText(l.label,l.x,l.y);
    }
  }
}
function zoom(factor){if(mode!=='learn')return;const old=view.zoom;view.zoom=Math.min(12,Math.max(1,old*factor));view.x*=view.zoom/old;view.y*=view.zoom/old;draw();}
$('zoom-in').onclick=()=>zoom(1.5);$('zoom-out').onclick=()=>zoom(1/1.5);$('reset-map').onclick=()=>{selected=null;resetView();configureImagery('road');};
canvas.addEventListener('keydown',e=>{if(mode!=='learn')return;const moves={ArrowLeft:[30,0],ArrowRight:[-30,0],ArrowUp:[0,30],ArrowDown:[0,-30]};if(moves[e.key]){e.preventDefault();view.x+=moves[e.key][0];view.y+=moves[e.key][1];draw();}});
canvas.addEventListener('pointerdown',e=>{if(mode!=='learn')return;pointer={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!pointer)return;view.x+=e.clientX-pointer.x;view.y+=e.clientY-pointer.y;pointer={x:e.clientX,y:e.clientY};draw();});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{pointer=null;});
new ResizeObserver(()=>draw()).observe(canvas);
function button(label,action){const el=document.createElement('button');el.type='button';el.textContent=label;el.onclick=action;return el;}
function renderStreetList(){const value=$('search').value.trim().toLowerCase(),list=$('street-list');list.replaceChildren();const matches=district.streets.filter(s=>s.label.toLowerCase().includes(value));for(const street of matches)list.append(button(street.label,()=>{selected=street.key;configureImagery(imageryMode);}));if(!matches.length)list.textContent='No matching street names.';}
$('search').oninput=renderStreetList;
function lockSession(locked){
  for(const id of ['learn','practice','test'])$(id).disabled=locked||(id!=='learn'&&district.streets.length<4);
  $('setup').open=false;$('setup').style.display=locked?'none':'';
}
function selectMode(next){
  if(!district||phase==='playing')return;
  clearInterval(timerId);mode=next;phase='idle';selected=null;answers=[];questions=[];index=0;
  for(const id of ['learn','practice','test'])$(id).setAttribute('aria-pressed',String(id===mode));
  canvas.style.touchAction=mode==='learn'?'none':'pan-y';canvas.tabIndex=mode==='learn'?0:-1;show('results',false);show('start-panel',mode!=='learn');show('activity',mode==='learn');show('learn-panel',mode==='learn');show('quiz',false);show('map-tools',mode==='learn');
  configureImagery('road');
  if(mode==='learn'){$('map-instructions').textContent='Street names are visible. Drag to pan, zoom or select a street below.';$('search').value='';renderStreetList();resetView();}
  else{const n=Math.min(district.streets.length,10);$('start-title').textContent=mode==='practice'?'Street identification practice':'Timed district knowledge test';$('start-info').textContent=mode==='practice'?n+' randomized street questions. Get feedback immediately after each answer.':n+' randomized street questions · '+n+' minute'+(n===1?'':'s')+' total. Names and feedback remain hidden until completion.';}
}
for(const id of ['learn','practice','test'])$(id).onclick=()=>selectMode(id);
$('start').onclick=()=>{
  if(!district||phase!=='idle'||mode==='learn')return;
  questions=questionsFor(district.streets);if(!questions.length)return;
  answers=[];index=0;phase='playing';deadline=mode==='test'?Date.now()+questions.length*60000:0;
  lockSession(true);show('start-panel',false);show('activity',true);show('learn-panel',false);show('map-tools',false);show('quiz',true);show('timer',mode==='test');
  $('map-instructions').textContent='Street names are hidden. Identify the road highlighted in blue.';
  renderQuestion();if(deadline){tick();timerId=setInterval(tick,250);}
};
function renderQuestion(){
  const question=questions[index];$('progress').textContent='Question '+(index+1)+' of '+questions.length;
  $('answers').replaceChildren();$('feedback').textContent='';$('next').disabled=true;$('next').textContent=index===questions.length-1?'Finish session':'Next question';
  for(const choice of question.choices){const el=button(choice.label,()=>choose(choice.key));el.dataset.key=choice.key;$('answers').append(el);}
  focusStreet(question.target.key);
}
function choose(key){
  if(phase!=='playing'||answers[index]!==undefined)return;
  if(deadline&&Date.now()>=deadline){end(true);return;}
  answers[index]=key;$('next').disabled=false;
  const right=questions[index].target.key;
  for(const el of $('answers').children){el.disabled=true;el.dataset.picked=String(el.dataset.key===key);if(mode==='practice'){el.dataset.correct=String(el.dataset.key===right);el.dataset.wrong=String(el.dataset.key===key&&key!==right);}}
  $('feedback').textContent=mode==='practice'?(key===right?'Correct! ':'Not quite. ')+'The highlighted street is '+questions[index].target.label+'.':'Answer recorded.';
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
try{const cached=JSON.parse(localStorage.getItem(CACHE)||'null');if(cached){status('Saved map restored from this device. Load again to refresh the road data.');setDistrict(cached.area,cached.raw,cached.loadedAt,false);}}catch{try{localStorage.removeItem(CACHE);}catch{}status('Saved map could not be restored. Load a training area again.',true);}
