import {SIDES,DEFAULT_SPOTS,spotById,pointById,defaultPoint,occupied} from './tactics.js';
export const CREWS=[{id:'e1',name:'Engine 1',type:'Engine · 3 personnel',roles:['Attack','Water supply','Exposure check']},{id:'t1',name:'Truck 1',type:'Truck · 4 personnel',roles:['Search','Exposure check','Backup']},{id:'e2',name:'Engine 2',type:'Engine · 3 personnel',roles:['Attack','Water supply','Backup']},{id:'m1',name:'Medic 1',type:'Medic · 2 personnel',roles:['Medical care','Rehab']}];
export const ACTIONS=[['command','Establish command'],['size','Complete size-up'],['aid','Request additional units'],['risk','Set incident priorities']];
export const GOALS=[['command','Command established'],['size','Size-up documented'],['risk','Priorities communicated'],['water','Sustained water established'],['backup','Backup crew assigned'],['search','Occupant located'],['medical','Occupant transferred to medical'],['control','Fire conditions controlled']];
export const clamp=(x,a=0,b=100)=>Math.max(a,Math.min(b,x));
export function time(t){return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')}
export function create(seed=Math.random()){
 return {time:0,fire:48+Math.floor(seed*12),smoke:64,water:75,occupant:100,search:0,treatment:0,flags:{},inspections:[],placements:{...DEFAULT_SPOTS},targets:{},crews:Object.fromEntries(CREWS.map(c=>[c.id,'Available'])),events:[{t:0,msg:'Dispatch: Engine 1 and Truck 1 on scene. Possible occupant; smoke visible.'}],ended:false,reason:'',aidAt:null,exposure:0,seed};
}
export function log(s,msg){s.events.unshift({t:s.time,msg});}
export function available(s,id){return id==='e1'||id==='t1'||(s.aidAt!==null&&s.time>=s.aidAt)}
export function inspectSide(s,id){let side=SIDES.find(x=>x.id===id);if(s.ended||!side||s.inspections.includes(id))return false;s.inspections.push(id);log(s,side.label+' inspection: '+side.finding);return true}
export function action(s,id){if(s.ended||s.flags[id]||!ACTIONS.some(a=>a[0]===id)||(id==='size'&&s.inspections.length!==SIDES.length))return false;s.flags[id]=true;const msgs={command:'Command established. All units report to incident command.',size:'Size-up: two-story residence, smoke showing, possible occupant. Conditions subject to change.',aid:'Dispatch: Engine 2 and Medic 1 en route; estimated game arrival 60 seconds.',risk:'Incident priorities communicated to crews.'};if(id==='aid')s.aidAt=s.time+60;log(s,msgs[id]);return true}
export function assign(s,id,role,target=null){let c=CREWS.find(x=>x.id===id);if(s.ended||!c||!available(s,id)||!['Available',...c.roles].includes(role))return false;let p=role==='Available'?null:target?pointById(target):defaultPoint(role);if(role!=='Available'&&(!p||p.role!==role))return false;if(s.crews[id]===role&&(s.targets[id]||null)===(p?.id||null))return false;s.crews[id]=role;if(p)s.targets[id]=p.id;else delete s.targets[id];log(s,c.name+': '+role+(p?' — '+p.label:'')+'.');return true}
export function placeApparatus(s,id,spot){let unit=CREWS.find(x=>x.id===id),p=spotById(spot);if(s.ended||!unit||!p||!available(s,id)||s.crews[id]!=='Available'||s.placements[id]===spot||occupied(s,id,spot))return false;s.placements[id]=spot;log(s,unit.name+': apparatus repositioned to '+p.label+'.');return true}
export function advance(s){if(s.ended)return false;s.time+=30;
 const roles=Object.values(s.crews), has=r=>roles.includes(r), count=r=>roles.filter(x=>x===r).length;
 if(s.aidAt===s.time)log(s,'Dispatch: Engine 2 and Medic 1 are on scene and available.');
 if(has('Water supply')&&!s.flags.water){s.flags.water=true;log(s,'Water supply established.')}
 if(has('Backup'))s.flags.backup=true;
 const coordinated=s.flags.command&&s.flags.size&&s.flags.risk;
 const attack=count('Attack'), activeAttack=attack>0&&s.water>0;
 s.water=clamp(s.water+(has('Water supply')?24:0)-(activeAttack?18*attack:0));
 s.fire=clamp(s.fire+(activeAttack?-(coordinated?14:8)*attack:6+Math.floor(s.seed*3)));
 s.smoke=clamp(s.smoke+(s.fire>45?5:-9)-(activeAttack?5:0));
 if(has('Exposure check'))s.exposure++; 
 if(has('Search')&&coordinated&&!s.flags.search){s.search+=s.fire>75?12:34;if(s.search>=100){s.flags.search=true;log(s,'Truck 1: Occupant located and transferred to the exterior. Medical assessment needed.');}}
 if(!s.flags.search)s.occupant=clamp(s.occupant-(s.smoke>80?8:4));
 if(s.flags.search&&has('Medical care')&&!s.flags.medical){s.treatment+=50;if(s.treatment>=100){s.flags.medical=true;log(s,'Medic 1: Occupant assessed and transferred to medical care.');}}
 if(s.fire<=5&&!s.flags.control){s.flags.control=true;log(s,'Crews report improved conditions; fire controlled in this scenario.');}
 if(s.fire>5)s.flags.control=false;
 if(s.fire>=80&&s.fire-(activeAttack?0:6)<80)log(s,'Conditions deteriorating. Reassess assignments and resources.');
 if(s.water===0)log(s,'Engine: Game water reserve depleted; attack effectiveness reduced.');
 if(s.flags.control&&s.flags.medical&&s.flags.backup&&s.flags.water&&coordinated){s.ended=true;s.reason='Incident objectives completed';log(s,'Command: Exercise complete.');}
 else if(s.time>=600||s.occupant===0){s.ended=true;s.reason='Exercise time or condition limit reached';log(s,'Exercise concluded; review your performance.');}
 return true;
}
export function finish(s){if(!s.ended){s.ended=true;s.reason='Exercise ended by player';log(s,'Command: Exercise ended by player.');}}
export function review(s){const items=GOALS.map(([id,label])=>({id,label,done:!!s.flags[id]}));return {items,score:Math.round(items.filter(x=>x.done).length/items.length*100),reason:s.reason}}

