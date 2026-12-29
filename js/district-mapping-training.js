// Training settings, recall grading and self-contained instructor packages.
import {boundsFor,normalize,shuffle} from './district-mapping-core.js';
import {districtQuestions,validateProfile,roadsWithin,streetsFor} from './district-mapping-builder.js';
export const DEFAULT_SETTINGS=Object.freeze({category:'street',difficulty:'all',count:10,minutes:null,passing:80,landmarks:true});
const difficulties=['all','beginner','intermediate','advanced','expert'];
export function validateSettings(raw={}){
  const category=['street','intersection','landmark','mixed'].includes(raw.category)?raw.category:'street';
  const difficulty=difficulties.includes(raw.difficulty)?raw.difficulty:'all';
  const count=[10,20,25,50].includes(Number(raw.count))?Number(raw.count):10;
  const minutes=raw.minutes!==null&&raw.minutes!==undefined&&raw.minutes!==''&&Number.isInteger(Number(raw.minutes))&&Number(raw.minutes)>=1&&Number(raw.minutes)<=120?Number(raw.minutes):null;
  const passing=raw.passing!==''&&raw.passing!==null&&raw.passing!==undefined&&Number.isInteger(Number(raw.passing))&&Number(raw.passing)>=0&&Number(raw.passing)<=100?Number(raw.passing):80;
  return {category:difficulty==='expert'?'street':category,difficulty,count,minutes,passing,landmarks:raw.landmarks!==false};
}
export function trainingQuestions(district,raw={},random=Math.random){
  const settings=validateSettings(raw),stats=new Map();
  for(const road of district.roads){
    if(!road.key)continue;
    const v=stats.get(road.key)||{length:0,major:false};
    v.major||=/^(motorway|trunk|primary|secondary|tertiary)(_|$)/.test(road.kind);
    for(const [a,b] of road.segments)v.length+=Math.hypot((a.lon-b.lon)*Math.cos(a.lat*Math.PI/180),a.lat-b.lat);
    stats.set(road.key,v);
  }
  let streets=district.streets;
  if(settings.difficulty==='beginner') streets=streets.filter(s=>stats.get(s.key)?.major);
  if(settings.difficulty==='intermediate') streets=streets.filter(s=>!stats.get(s.key)?.major);
  if(settings.difficulty==='advanced'){
    const local=streets.filter(s=>!stats.get(s.key)?.major).sort((a,b)=>(stats.get(a.key)?.length||0)-(stats.get(b.key)?.length||0));
    streets=local.slice(0,Math.max(4,Math.ceil(local.length*.6)));
  }
  const eligible=new Set(streets.map(s=>s.key));
  const streetPool=districtQuestions(district,'street',district.streets.length,random).filter(q=>eligible.has(q.target.key));
  if(settings.category==='street')return streetPool.slice(0,settings.count);
  if(settings.category!=='mixed')return districtQuestions(district,settings.category,settings.count,random);
  return shuffle([...streetPool,...districtQuestions(district,'intersection',settings.count,random),...districtQuestions(district,'landmark',settings.count,random)],random).slice(0,settings.count);
}
const suffix={street:'st',road:'rd',avenue:'ave',drive:'dr',court:'ct',lane:'ln',trail:'trl',place:'pl',circle:'cir',boulevard:'blvd',highway:'hwy',north:'n',south:'s',east:'e',west:'w'};
export function recallKey(value){
  return String(value??'').normalize('NFKC').toLowerCase().replace(/[.,]/g,' ').trim().split(/\s+/).map(w=>suffix[w]||w).join(' ');
}
export function recallAnswer(text,target){return recallKey(text)===recallKey(target.label)?target.key:'typed-incorrect';}
export const MAX_PACKAGE=4_000_000;
export function districtPackage(area,raw,profile,settings){
  const contents={version:2,area,raw,profile,settings:validateSettings(settings)};
  if(new TextEncoder().encode(JSON.stringify(contents)).length>MAX_PACKAGE)throw Error('District package is too large. Choose a smaller map.');
  return contents;
}
export function validatePackage(value){
  if(value?.version!==2||!value.area||typeof value.area.name!=='string'||!value.area.name.trim()||value.area.name.length>90||!value.raw||!value.profile)throw Error('Invalid district setup package.');
  const area={name:value.area.name,lat:value.area.lat,lon:value.area.lon,km:value.area.km};
  const bounds=boundsFor(area),data=normalize(value.raw,bounds),profile=validateProfile(value.profile,bounds);
  if(!roadsWithin(data.roads,profile.polygon).length)throw Error('Imported boundary contains no loaded roads.');
  // Source values are used for public map requests/attribution, not executable URLs.
  const raw={elements:value.raw.elements,source:value.raw.source==='tiger'?'tiger':'osm',sourceDate:typeof value.raw.sourceDate==='string'?value.raw.sourceDate.slice(0,40):null};
  return {area,raw,profile,settings:validateSettings(value.settings),streetCount:streetsFor(roadsWithin(data.roads,profile.polygon)).length};
}
export function reportText(report){
  const totals=new Map();for(const item of report.items)if(item.category){const v=totals.get(item.category)||[0,0];v[1]++;if(item.correct)v[0]++;totals.set(item.category,v);}
  return ['FireOpsSim • District Mapping Academy', 'Training evidence — instructor review required',report.area,report.kind,report.category?'Category: '+report.category:'',report.difficulty?'Difficulty: '+report.difficulty:'',report.date,'Score: '+report.percent+'% ('+report.correct+'/'+report.total+')','Answered: '+report.answered,'Elapsed: '+report.seconds+' seconds',report.passing!==undefined?'Passing target: '+report.passing+'% • '+(report.correct*100>=report.passing*report.total?'Met':'Not met'):'',...[...totals].map(([kind,[correct,total]])=>kind+': '+correct+'/'+total),...report.items.map((x,i)=>(i+1)+'. '+(x.correct?'Correct':'Incorrect')+' — '+x.target+' | Answer: '+x.answer)].filter(Boolean).join('\n');
}
