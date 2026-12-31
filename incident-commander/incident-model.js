// Turn-based, fictional compartment model. All values are abstract game indices,
// not heat release, tenability, hydraulic, or structural predictions.
export const ROOMS=[
 {id:'uw',name:'Upper west',floor:2,zone:'west',side:'alpha',xyz:[-3.68,1.58,3.15],neighbors:['ue','ur','lw']},
 {id:'ue',name:'Upper east',floor:2,zone:'east',side:'alpha',xyz:[3.01,1.58,3.15],neighbors:['uw','ur','le']},
 {id:'ur',name:'Upper rear',floor:2,zone:'rear',side:'charlie',xyz:[-.9,-5.08,3.15],neighbors:['uw','ue','lr']},
 {id:'lw',name:'Lower west',floor:1,zone:'west',side:'alpha',xyz:[-3.68,1.58,1.43],neighbors:['le','lr','uw']},
 {id:'le',name:'Lower east',floor:1,zone:'east',side:'alpha',xyz:[3.01,1.58,1.43],neighbors:['lw','lr','ue']},
 {id:'lr',name:'Lower rear',floor:1,zone:'rear',side:'charlie',xyz:[-.9,-5.08,1.43],neighbors:['lw','le','ur']}
];
const clamp=x=>Math.max(0,Math.min(100,x)),round=x=>Math.round(clamp(x)*10)/10;
const rs=(seed,n)=>{let x=Math.sin((seed+.137)*811.13+n*79.14)*43758.5453;return x-Math.floor(x)};
const origins=['uw','ue','lr','ur','lw','le'];
export const roomById=id=>ROOMS.find(r=>r.id===id);
export const roomObservable=(inspections,r)=>r.zone==='rear'?inspections.includes('charlie'):r.zone==='west'?inspections.includes('alpha')||inspections.includes('delta'):inspections.includes('alpha')||inspections.includes('bravo');
export function createIncident(seed){
 const origin=origins[Math.min(5,Math.floor(seed*6))],occupants=ROOMS.filter(r=>r.id!==origin),occupantRoom=occupants[Math.floor(rs(seed,2)*occupants.length)].id;
 const rooms=Object.fromEntries(ROOMS.map(r=>[r.id,{fire:r.id===origin?48+Math.floor(seed*12):0,smoke:r.id===origin?64:roomById(origin).neighbors.includes(r.id)?25+Math.floor(rs(seed,r.floor)*12):10,heat:0,windowFailed:false,searched:false,searchProgress:0,everBurned:r.id===origin}]));
 return {origin,occupantRoom,rooms,integrity:100,roofFailed:false,exposure:{west:0,east:0},exposureWarnings:{},waterRate:seed>=.72?18:28,supplyDipUntil:0,supplyDipUsed:false,wind:rs(seed,4)<.5?'east':'west',windShifted:false,clueGiven:false,peakFire:rooms[origin].fire,peakExposure:0,failedWindows:0,spreadCount:0,peakRooms:1};
}
export const attackZone=point=>point==='attack-bravo'?'east':point==='attack-charlie'?'rear':'west';
export const searchZone=point=>point==='search-bravo'?'east':point==='search-charlie'?'rear':'west';
function coverage(zone,room){return zone===room.zone?1:zone==='rear'&&room.zone!=='rear'?.44:room.zone==='rear'?.40:.56}
export function simulateTurn(s,emit){
 const d=s.incident,roles=Object.entries(s.crews).filter(([id])=>!s.commandBoard?.teams[id]?.relief&&!((s.safety?.teams[id]?.mayday)&&s.safety.teams[id].mayday.resolvedAt===null)),attack=roles.filter(([,r])=>r==='Attack').map(([id])=>({id,zone:attackZone(s.targets[id]),room:roomById(s.interior.targets[id])})),protect=roles.filter(([,r])=>r==='Exposure protection').map(([id])=>s.targets[id]==='protect-east'?'east':'west'),waterCrew=roles.some(([,r])=>r==='Water supply');
 const coord=s.flags.command&&s.flags.size&&s.flags.risk;
 if(waterCrew&&s.seed>=.72&&!d.supplyDipUsed&&s.time>=120){d.supplyDipUsed=true;d.supplyDipUntil=s.time+60;emit('Water supply: temporary game supply restriction. Reassess reserve and assignments.')}
 if(d.supplyDipUntil&&s.time===d.supplyDipUntil){emit('Water supply: temporary restriction cleared.');d.supplyDipUntil=0}
 if(s.time>=90&&s.seed>=.45&&!d.windShifted){d.windShifted=true;d.wind=d.wind==='east'?'west':'east';emit('Conditions update: wind direction has shifted; observe the smoke and exposures.')}
 if(s.time>=60&&!d.clueGiven&&!s.flags.search){d.clueGiven=true;let r=roomById(d.occupantRoom);emit('Dispatch update: caller reports a possible occupant on the '+(r.floor===2?'upper':'lower')+' floor, '+r.zone+' area. Information unconfirmed.')}
 const inflow=waterCrew?(d.supplyDipUntil?Math.floor(d.waterRate*.45):d.waterRate):0,demand=attack.length*(18+(s.fire>75?4:0))+protect.length*12,available=s.water+inflow,factor=demand?Math.min(1,available/demand):0;
 s.water=round(available-demand);s.interior.flow={};s.interior.searchActivity={};const old=Object.fromEntries(ROOMS.map(r=>[r.id,{...d.rooms[r.id]}]));
 for(let r of ROOMS){
  let v=d.rooms[r.id],before=old[r.id],adj=r.neighbors.map(id=>old[id]),neighbor=Math.max(...adj.map(x=>x.fire)),adjSmoke=Math.max(...adj.map(x=>x.smoke)),growth=before.fire>0?5+before.fire*.065:0;
  let spread=Math.max(0,neighbor-44)*.17;if(before.fire===0&&spread<3)spread=0;
  let suppression=attack.reduce((sum,a)=>sum+(a.room?(a.room.id===r.id?1.2:a.room.neighbors.includes(r.id)?(a.room.floor===r.floor?.3:.17):.08):coverage(a.zone,r))*(coord?26:17),0)*factor;
  v.fire=round(before.fire+growth+spread-suppression);if(v.fire<2.5)v.fire=0;
  v.smoke=round(before.smoke+(v.fire>0?5+v.fire*.13:-9)+Math.max(0,adjSmoke-before.smoke)*.19-suppression*.31);
  v.heat+=Math.max(0,v.fire-48);if(!v.windowFailed&&(v.fire>=84||v.heat>=125)){v.windowFailed=true;d.failedWindows++;emit(r.name+': a window has failed in the game. Conditions have changed.')}
  if(!v.everBurned&&v.fire>=7){v.everBurned=true;d.spreadCount++;emit('Conditions: fire has extended into '+r.name.toLowerCase()+'.')}
 }
 let upper=Math.max(...ROOMS.filter(r=>r.floor===2).map(r=>d.rooms[r.id].fire)),maxFire=Math.max(...Object.values(d.rooms).map(r=>r.fire));
 d.integrity=round(d.integrity-Object.values(d.rooms).reduce((n,r)=>n+Math.max(0,r.fire-58)*.080,0));
 if(!d.roofFailed&&d.integrity<=50&&upper>=72){d.roofFailed=true;emit('Critical condition change: localized roof failure indicated. Reassess the incident.')}
 for(let zone of ['west','east']){
  const edge=Math.max(...ROOMS.filter(r=>r.zone===zone).map(r=>d.rooms[r.id].fire)),wind=d.wind===zone?1.25:.8;
  const protection=protect.filter(p=>p===zone).length*20*factor;
  d.exposure[zone]=round(d.exposure[zone]+(edge>48?(edge-48)*.25*wind:-9)-protection);
  if(d.exposure[zone]>=55&&!d.exposureWarnings[zone]){d.exposureWarnings[zone]=true;emit(zone[0].toUpperCase()+zone.slice(1)+' exposure: rising game heat indication at the neighboring residence.')}
 }
 d.peakFire=Math.max(d.peakFire,maxFire);d.peakExposure=Math.max(d.peakExposure,...Object.values(d.exposure));d.peakRooms=Math.max(d.peakRooms,Object.values(d.rooms).filter(r=>r.fire>=7).length);
 s.fire=Math.round(maxFire);s.smoke=Math.round(Math.max(...Object.values(d.rooms).map(r=>r.smoke)));
 // A targeted room order is reported after the next simulation turn. Exterior
 // orders retain their original automatic compartment behavior.
 for(let a of attack){if(a.room){let id=a.room.id;if(s.interior.positions[a.id]!==id)emit('Room report: '+a.room.name+' — attack crew working in assigned game compartment.');s.interior.positions[a.id]=id;s.interior.reports[id]=true;s.interior.flow[a.id]={room:id,factor:old[id].fire>0?factor:0,time:s.time}}}
 function completeSearch(r,id){let v=d.rooms[r.id];v.searched=true;v.searchProgress=100;s.interior.reports[r.id]=true;s.interior.positions[id]=r.id;s.search=Math.round(Object.values(d.rooms).filter(r=>r.searched).length/ROOMS.length*100);let located=r.id===d.occupantRoom&&!s.flags.search;s.interior.searchActivity[id]={room:r.id,time:s.time,progress:100};if(located){s.flags.search=true;s.interior.rescue={room:r.id,crew:id,time:s.time}}emit('Search update: '+r.name+'. '+(located?'Occupant located; exterior transfer initiated.':'No reported occupant located.'));return located}
 for(let [id,role] of roles.filter(([,role])=>role==='Search')){
  if(!coord)continue;
  let target=roomById(s.interior.targets[id]);
  if(target){let v=d.rooms[target.id];if(v.searched)continue;s.interior.positions[id]=target.id;s.interior.reports[target.id]=true;v.searchProgress=Math.min(100,v.searchProgress+(v.smoke>=70?50:100));s.interior.searchActivity[id]={room:target.id,time:s.time,progress:v.searchProgress};
   if(v.searchProgress>=100)completeSearch(target,id);else emit('Search update: '+target.name+' — search in progress.');}
  else if(!s.flags.search){let remaining=ROOMS.filter(r=>!d.rooms[r.id].searched),z=searchZone(s.targets[id]);remaining.sort((a,b)=>(b.zone===z)-(a.zone===z)||a.floor-b.floor);let budget=s.fire>80?1:2;
   for(let r of remaining.slice(0,budget)){if(completeSearch(r,id))break}}
 }
 if(!s.flags.search){let r=d.rooms[d.occupantRoom];s.occupant=round(s.occupant-2-r.smoke*.06-r.fire*.035)}
 if(s.flags.search&&roles.some(([,r])=>r==='Medical care')&&!s.flags.medical){s.treatment+=50;if(s.treatment>=100){s.flags.medical=true;emit('Medic 1: Occupant assessed and transferred to medical care.')}}
 if(s.fire<=5&&Math.max(...Object.values(d.exposure))<55&&!s.flags.control){s.flags.control=true;emit('Crews report fire conditions controlled in the game.')}
 else if(s.fire>5||Math.max(...Object.values(d.exposure))>=55)s.flags.control=false;
 return d.integrity<=12?'Game structural condition limit reached':s.occupant<=0?'Occupant condition limit reached':null;
}
export function conditionSummary(s){let d=s.incident;return {origin:roomById(d.origin).name,occupant:roomById(d.occupantRoom).name,peakFire:Math.round(d.peakFire),peakExposure:Math.round(d.peakExposure),integrity:Math.round(d.integrity),failedWindows:d.failedWindows,roofFailed:d.roofFailed,spreadCount:d.spreadCount,peakRooms:d.peakRooms,waterRestriction:d.supplyDipUsed}}

export function sideCondition(s,side){let r=ROOMS.filter(r=>side==='alpha'?r.side==='alpha':side==='charlie'?r.zone==='rear':side==='bravo'?r.zone==='east':r.zone==='west'),v=r.reduce((a,b)=>s.incident.rooms[a.id].fire>=s.incident.rooms[b.id].fire?a:b),data=s.incident.rooms[v.id],smoke=Math.max(...r.map(q=>s.incident.rooms[q.id].smoke)),broken=r.filter(q=>s.incident.rooms[q.id].windowFailed).length;return (data.fire>=15?'Visible fire indication: '+v.name.toLowerCase()+'.':smoke>=28?'Smoke visible in this area.':'No strong exterior fire indication in this area.')+(broken?' '+broken+' modeled window failure'+(broken===1?'':'s')+'.':'')}

