import {createSafety,activeMayday,assignmentLocked,anyMayday,tickSafety,acknowledgeMayday,dispatchRescue,safetySummary} from './crew-safety.js';
import {createCommand,validPlan,teamActive,tickTeams,alertFor,captureHistory,evaluateCommand,PRIORITIES,POSTURES} from './command-model.js';
import {createIncident,simulateTurn,conditionSummary,sideCondition,roomById} from './incident-model.js';
import {SIDES,DEFAULT_SPOTS,spotById,pointById,defaultPoint,occupied} from './tactics.js';
export const CREWS=[{id:'e1',name:'Engine 1',type:'Engine · 3 personnel',roles:['Attack','Water supply','Exposure check','Exposure protection','Rehab']},{id:'t1',name:'Truck 1',type:'Truck · 4 personnel',roles:['Search','Exposure check','Backup','Rehab']},{id:'e2',name:'Engine 2',type:'Engine · 3 personnel',roles:['Attack','Water supply','Backup','Exposure protection','Rehab']},{id:'m1',name:'Medic 1',type:'Medic · 2 personnel',roles:['Medical care','Rehab']}];
export const ACTIONS=[['command','Establish command'],['size','Complete size-up'],['aid','Request additional units'],['risk','Set incident plan']];
export const GOALS=[['command','Command established'],['size','Size-up documented'],['risk','Priorities communicated'],['water','Sustained water established'],['backup','Backup crew assigned'],['search','Occupant located'],['medical','Occupant transferred to medical'],['control','Fire conditions controlled']];
export const clamp=(x,a=0,b=100)=>Math.max(a,Math.min(b,x));
export function time(t){return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')}
export function create(seed=Math.random()){
 let s={time:0,fire:48+Math.floor(seed*12),smoke:64,water:75,occupant:100,search:0,treatment:0,flags:{},incident:createIncident(seed),commandBoard:createCommand(CREWS.map(c=>c.id)),safety:createSafety(CREWS.map(c=>c.id)),inspections:[],placements:{...DEFAULT_SPOTS},targets:{},interior:{targets:{},positions:{},reports:{},operations:0,flow:{},searchActivity:{},rescue:null},crews:Object.fromEntries(CREWS.map(c=>[c.id,'Available'])),events:[{t:0,msg:'Dispatch: Engine 1 and Truck 1 on scene. Possible occupant; smoke visible.'}],ended:false,reason:'',aidAt:null,exposure:0,seed};captureHistory(s);return s;
}
export function log(s,msg){s.events.unshift({t:s.time,msg});let kind=alertFor(msg);if(kind&&!s.commandBoard.alerts.some(a=>a.msg===msg)){s.commandBoard.alerts.push({kind,msg,time:s.time});s.commandBoard.alertCount++}}
export function available(s,id){return id==='e1'||id==='t1'||(s.aidAt!==null&&s.time>=s.aidAt)}
export function inspectSide(s,id){let side=SIDES.find(x=>x.id===id);if(s.ended||!side||s.inspections.includes(id))return false;s.inspections.push(id);log(s,side.label+' inspection: '+side.finding+' '+sideCondition(s,id));return true}
export function action(s,id){if(s.ended||id==='risk'||s.flags[id]||!ACTIONS.some(a=>a[0]===id)||(id==='size'&&s.inspections.length!==SIDES.length))return false;s.flags[id]=true;const msgs={command:'Command established. All units report to incident command.',size:'Size-up: two-story residence, smoke showing, possible occupant. Conditions subject to change.',aid:'Dispatch: Engine 2 and Medic 1 en route; estimated game arrival 60 seconds.',risk:'Incident priorities communicated to crews.'};if(id==='aid')s.aidAt=s.time+60;log(s,msgs[id]);return true}
export function assign(s,id,role,target=null){let c=CREWS.find(x=>x.id===id);if(s.ended||!c||!available(s,id)||assignmentLocked(s,id)||!['Available',...c.roles].includes(role))return false;let p=role==='Available'?null:target?pointById(target):defaultPoint(role);if(role!=='Available'&&(!p||p.role!==role))return false;if(s.crews[id]===role&&(s.targets[id]||null)===(p?.id||null)&&!s.interior.targets[id])return false;delete s.interior.targets[id];delete s.interior.positions[id];delete s.interior.flow[id];delete s.interior.searchActivity[id];s.crews[id]=role;if(role==='Rehab'||role==='Available'){s.safety.teams[id].pass=false;s.safety.teams[id].inactive=0;}s.commandBoard.revision++;if(p)s.targets[id]=p.id;else delete s.targets[id];log(s,c.name+': '+role+(p?' — '+p.label:'')+'.');return true}
// Room-level orders supplement the existing exterior assignments.
export function assignRoom(s,id,role,roomId){
 let c=CREWS.find(x=>x.id===id),room=roomById(roomId);
 if(s.ended||!room||!c||!available(s,id)||assignmentLocked(s,id)||s.safety.teams[id].air<=15||!['Attack','Search'].includes(role)||!c.roles.includes(role)||s.commandBoard.teams[id].relief||role==='Search'&&s.incident.rooms[roomId].searched)return false;
 if(s.crews[id]===role&&s.interior.targets[id]===roomId)return false;
 let side=room.zone==='west'?'alpha':room.zone==='east'?'bravo':'charlie',point=role.toLowerCase()+'-'+side;
 if(s.crews[id]!==role||s.targets[id]!==point){assign(s,id,role,point)}else{s.commandBoard.revision++;}
 s.interior.targets[id]=roomId;delete s.interior.positions[id];delete s.interior.flow[id];delete s.interior.searchActivity[id];s.interior.operations++;log(s,c.name+': room order — '+role+' · '+room.name+'.');return true;
}
export function placeApparatus(s,id,spot){let unit=CREWS.find(x=>x.id===id),p=spotById(spot);if(s.ended||!unit||!p||!available(s,id)||s.crews[id]!=='Available'||s.placements[id]===spot||occupied(s,id,spot))return false;s.placements[id]=spot;s.commandBoard.revision++;log(s,unit.name+': apparatus repositioned to '+p.label+'.');return true}
export function setPlan(s,primary,secondary,posture){if(s.ended||!validPlan(primary,secondary,posture))return false;let c=s.commandBoard,old=c.plan;if(old&&old.primary===primary&&old.secondary===secondary&&old.posture===posture)return false;c.plan={primary,secondary,posture};c.planAt=s.time;c.planChanges++;s.flags.risk=true;log(s,'Incident plan: '+PRIORITIES.find(p=>p[0]===primary)[1]+'; '+PRIORITIES.find(p=>p[0]===secondary)[1]+'; '+POSTURES.find(p=>p[0]===posture)[1]+'.');return true}
export function recordAccountability(s){if(s.ended)return false;let c=s.commandBoard;c.lastCheck=s.time;c.checkedRevision=c.revision;c.checks++;let text=CREWS.filter(u=>available(s,u.id)).map(u=>u.name+' '+s.crews[u.id]+(s.interior.targets[u.id]?' ordered to '+roomById(s.interior.targets[u.id]).name:'')+' ('+c.teams[u.id].readiness+'% game readiness)').join('; ');log(s,'Crew accountability: '+text+'.');return true}
export function reassess(s){if(s.ended||!s.commandBoard.alerts.length)return false;let c=s.commandBoard,n=c.alerts.length;c.reassessed+=n;c.alerts=[];log(s,'Reassessment recorded: '+n+' condition alert'+(n===1?'':'s')+' reviewed; fire '+s.fire+'%, water '+Math.round(s.water)+'%, structural index '+Math.round(s.incident.integrity)+'%.');return true}
export function advance(s){if(s.ended)return false;s.time+=30;
 tickTeams(s,available,(id,msg)=>log(s,CREWS.find(c=>c.id===id).name+': '+msg));const roles=Object.entries(s.crews).filter(([id])=>available(s,id)&&teamActive(s,id)).map(([,r])=>r),has=r=>roles.includes(r);
 if(s.aidAt===s.time){s.commandBoard.revision++;log(s,'Dispatch: Engine 2 and Medic 1 are on scene and available.')}
 if(has('Water supply')&&!s.flags.water){s.flags.water=true;log(s,'Water supply established.')}
 if(has('Backup'))s.flags.backup=true;
 if(has('Exposure check'))s.exposure++;
 let before=s.fire,failure=simulateTurn(s,msg=>log(s,msg));tickSafety(s,available,(id,msg)=>log(s,CREWS.find(c=>c.id===id).name+': '+msg),id=>{delete s.interior.targets[id];delete s.interior.positions[id];delete s.interior.flow[id];delete s.interior.searchActivity[id];s.crews[id]='Rehab';s.targets[id]=defaultPoint('Rehab').id;s.commandBoard.revision++});captureHistory(s);let coordinated=s.flags.command&&s.flags.size&&s.flags.risk;
 if(s.fire>=80&&before<80)log(s,'Conditions deteriorating. Reassess assignments and resources.');
 if(s.water===0)log(s,'Engine: Game water reserve depleted; suppression effect reduced.');
 if(!anyMayday(s)&&s.flags.control&&s.flags.medical&&s.flags.backup&&s.flags.water&&coordinated){s.ended=true;s.reason='Incident objectives completed';log(s,'Command: Exercise complete.');}
 else if(s.time>=600||failure){s.ended=true;s.reason=failure||'Exercise time limit reached';log(s,'Exercise concluded; review your performance.');}
 return true;
}
export function finish(s){if(!s.ended){s.ended=true;s.reason='Exercise ended by player';log(s,'Command: Exercise ended by player.');}}
export function review(s){const items=GOALS.map(([id,label])=>({id,label,done:!!s.flags[id]}));return {safety:safetySummary(s),items,score:Math.round(items.filter(x=>x.done).length/items.length*100),reason:s.reason,conditions:conditionSummary(s),command:evaluateCommand(s),interior:{orders:s.interior.operations,rooms:Object.values(s.incident.rooms).filter(r=>r.searched).length,total:6}}}



const safetyEmit=(s,id,msg)=>log(s,CREWS.find(c=>c.id===id).name+': '+msg);
export function confirmMayday(s,id){return acknowledgeMayday(s,id,(i,msg)=>safetyEmit(s,i,msg))}
export function assignMaydayRescue(s,id,rescuer){return dispatchRescue(s,id,rescuer,available,(i,msg)=>safetyEmit(s,i,msg))}
