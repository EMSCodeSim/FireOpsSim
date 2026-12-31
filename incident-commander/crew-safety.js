// Fictional, accelerated crew-level game mechanic. Percentages, alarm timing and
// rescue resolution are intentionally NOT equipment specifications or procedures.
import {roomById} from './incident-model.js';
export const AIR_LOW=35,AIR_CRITICAL=15;
export const createSafety=ids=>({teams:Object.fromEntries(ids.map(id=>[id,{air:100,lowest:100,lowWarned:false,criticalWarned:false,pass:false,inactive:0,mayday:null}])),history:[],lowAlarms:0,passAlarms:0});
export const activeMayday=(s,id)=>s.safety?.teams[id]?.mayday?.resolvedAt==null?s.safety?.teams[id]?.mayday||null:null;
export const rescueBusy=(s,id)=>Object.keys(s.safety?.teams||{}).some(k=>activeMayday(s,k)?.rescuer===id);
export const assignmentLocked=(s,id)=>!!activeMayday(s,id)||rescueBusy(s,id);
export const airLevel=t=>t.air<=AIR_CRITICAL?'Critical air':t.air<=AIR_LOW?'Low air':'Normal';
export const anyMayday=s=>Object.keys(s.safety.teams).some(id=>activeMayday(s,id));
export function eligibleRescuers(s,distressed,isAvailable){
 return Object.keys(s.crews).filter(id=>id!==distressed&&isAvailable(s,id)&&s.crews[id]==='Backup'&&!s.commandBoard.teams[id].relief&&!assignmentLocked(s,id)&&s.safety.teams[id].air>AIR_LOW);
}
export function acknowledgeMayday(s,id,emit){let m=activeMayday(s,id);if(s.ended||!m||m.ackAt!==null)return false;m.ackAt=s.time;emit(id,'MAYDAY acknowledged by command.');return true}
export function dispatchRescue(s,id,rescuer,isAvailable,emit){let m=activeMayday(s,id);if(s.ended||!m||m.ackAt===null||m.rescuer||!eligibleRescuers(s,id,isAvailable).includes(rescuer))return false;m.rescuer=rescuer;m.assignedAt=s.time;m.rescueTurns=0;s.commandBoard.revision++;emit(id,'MAYDAY: '+rescuer.toUpperCase()+' assigned to simulated crew rescue.');return true}
function beginMayday(s,id,t,room,reason,emit){if(activeMayday(s,id))return;let m={id,room,reason,startedAt:s.time,ackAt:null,rescuer:null,assignedAt:null,rescueTurns:0,resolvedAt:null};t.mayday=m;s.safety.history.push(m);s.commandBoard.revision++;delete s.interior.flow[id];delete s.interior.searchActivity[id];emit(id,'MAYDAY — '+roomById(room).name+'; '+reason+'.');}
export function tickSafety(s,isAvailable,emit,withdraw){
 // Resolve assigned rescue after two game turns, unless backup becomes unavailable.
 for(let [id,t] of Object.entries(s.safety.teams)){let m=activeMayday(s,id);if(!m?.rescuer)continue;let rescuer=m.rescuer;if(!isAvailable(s,rescuer)||s.commandBoard.teams[rescuer].relief||s.safety.teams[rescuer].air<=AIR_CRITICAL){emit(id,'MAYDAY: rescue crew unavailable; select another backup crew.');m.rescuer=null;m.assignedAt=null;m.rescueTurns=0;continue}if(s.time>m.assignedAt){m.rescueTurns++;let rt=s.safety.teams[rescuer];rt.air=Math.max(0,rt.air-12);rt.lowest=Math.min(rt.lowest,rt.air);warnAir(s,rescuer,rt,emit);if(m.rescueTurns>=2){m.resolvedAt=s.time;t.pass=false;t.inactive=0;withdraw(id);emit(id,'MAYDAY resolved in the game; crew transferred to exterior rehab.')}}}
 for(let [id,t] of Object.entries(s.safety.teams)){
  if(!isAvailable(s,id))continue;let role=s.crews[id],room=s.interior.positions[id],m=activeMayday(s,id);
  if(role==='Rehab'&&!m){if(t.mayday?.resolvedAt===s.time)continue;let prior=t.air;t.air=Math.min(100,t.air+50);t.pass=false;t.inactive=0;if(t.air===100&&prior<100){t.lowWarned=false;t.criticalWarned=false;delete t.criticalSince;emit(id,'Game air reserve restored in rehab.')}continue}
  if(!room){t.pass=false;t.inactive=0;continue}
  let cond=s.incident.rooms[room],paused=!!s.commandBoard.teams[id].relief||!!m;
  let use=paused?5:9+Math.round(cond.smoke/20)+Math.round(cond.fire/20);
  t.air=Math.max(0,t.air-use);t.lowest=Math.min(t.lowest,t.air);warnAir(s,id,t,emit);
  t.inactive=paused?t.inactive+1:0;
  if(t.inactive>=1&&!t.pass){t.pass=true;s.safety.passAlarms++;emit(id,'PASS alarm — simulated inactivity at '+roomById(room).name+'.')}
  if(t.air===0||t.inactive>=2||t.air<=AIR_CRITICAL&&t.criticalSince!==undefined&&t.criticalSince<s.time)beginMayday(s,id,t,room,t.air===0?'game air reserve depleted':t.inactive>=2?'persistent simulated PASS alarm':'critical game air reserve',emit);
 }
}
function warnAir(s,id,t,emit){
 if(t.air<=AIR_LOW&&!t.lowWarned){t.lowWarned=true;s.safety.lowAlarms++;emit(id,'LOW AIR alarm — '+t.air+'% simulated reserve.')}
 if(t.air<=AIR_CRITICAL&&!t.criticalWarned){t.criticalWarned=true;t.criticalSince=s.time;emit(id,'CRITICAL AIR — '+t.air+'% simulated reserve.')}
 if(t.air>AIR_CRITICAL)delete t.criticalSince;
}
export function safetySummary(s){let h=s.safety.history;return{lowAlarms:s.safety.lowAlarms,passAlarms:s.safety.passAlarms,maydays:h.length,acknowledged:h.filter(m=>m.ackAt!==null).length,resolved:h.filter(m=>m.resolvedAt!==null).length,unresolved:h.filter(m=>m.resolvedAt===null).length,events:h.map(m=>({...m})),teams:Object.entries(s.safety.teams).map(([id,t])=>({id,lowest:t.lowest,air:t.air}))}}
