// Game-only command tracking; readiness is an abstract workload index, not SCBA air.
export const PRIORITIES=[['occupant','Locate the reported occupant'],['fire','Control fire conditions'],['exposure','Monitor and protect exposures']];
export const POSTURES=[['coordinate','Coordinate active incident assignments'],['stabilize','Prioritize scene stabilization'],['reassess','Pause and reassess changing conditions']];
export const createCommand=ids=>({plan:null,planAt:null,planChanges:0,revision:0,checkedRevision:-1,lastCheck:null,checks:0,alerts:[],alertCount:0,reassessed:0,history:[],teams:Object.fromEntries(ids.map(id=>[id,{readiness:100,workTurns:0,restTurns:0,relief:false,low:100}]))});
const clamp=x=>Math.max(0,Math.min(100,x));
export function validPlan(primary,secondary,posture){return primary!==secondary&&PRIORITIES.some(p=>p[0]===primary)&&PRIORITIES.some(p=>p[0]===secondary)&&POSTURES.some(p=>p[0]===posture)}
export function teamActive(s,id){return !s.commandBoard.teams[id]?.relief}
export function tickTeams(s,isAvailable,emit){
 for(let [id,role] of Object.entries(s.crews)){if(!isAvailable(s,id))continue;let t=s.commandBoard.teams[id],was=t.relief;
  const rest=role==='Available'||role==='Rehab',load=role==='Attack'||role==='Search'?7+Math.floor(s.fire/14)+Math.floor(s.smoke/25):role==='Exposure protection'?8:role==='Water supply'?5:role==='Backup'?4:role==='Medical care'?4:3;
  if(rest){t.readiness=clamp(t.readiness+(role==='Rehab'?18:10));t.restTurns++;if(t.readiness>=60)t.relief=false}
  else {t.workTurns++;t.readiness=clamp(t.readiness-(was?0:load));if(t.readiness<=20)t.relief=true;if(t.readiness<=40&&t.readiness+load>40)emit(id,'Crew workload rising; consider a relief assignment.')}
  t.low=Math.min(t.low,t.readiness);if(!was&&t.relief)emit(id,'Crew at the game workload limit; task progress paused until readiness recovers.');if(was&&!t.relief)emit(id,'Crew readiness recovered in the game.')
 }
}
export function alertFor(message){
 if(/MAYDAY —|PASS alarm —|CRITICAL AIR/.test(message))return 'Crew safety';
 if(/LOW AIR alarm/.test(message))return 'Crew safety';
 if(/window has failed|roof failure indicated|Conditions deteriorating|Crew at the game workload limit/.test(message))return 'Critical condition';
 if(/fire has extended|exposure: rising/.test(message))return 'Fire spread / exposure';
 if(/temporary game supply restriction|temporary restriction cleared|reserve depleted|Crew workload rising/.test(message))return 'Resource change';
 if(/wind direction has shifted|caller reports a possible occupant/.test(message))return 'New information';
 return null;
}
export function captureHistory(s){let d=s.incident;let snap={time:s.time,fire:s.fire,smoke:s.smoke,water:s.water,occupant:s.occupant,structure:d.integrity,exposure:Math.max(...Object.values(d.exposure))};let h=s.commandBoard.history;if(h.at(-1)?.time===s.time)h[h.length-1]=snap;else h.push(snap)}
export function evaluateCommand(s){
 let c=s.commandBoard,finalAlerts=s.ended?c.alerts.filter(a=>a.time===s.time).length:0,scorable=c.alertCount-finalAlerts,items=[
  {label:'Command and size-up',done:s.flags.command&&s.flags.size,detail:s.flags.command&&s.flags.size?'All four sides inspected and command documented.':'Establish command and document the four-sided observation.'},
  {label:'Incident plan',done:!!c.plan,detail:c.plan?'Priorities and posture were recorded.':'Record two distinct game objectives and a command posture.'},
  {label:'Resource request',done:!!s.flags.aid,detail:s.flags.aid?'Additional units were requested.':'Request additional resources as conditions warrant.'},
  {label:'Crew accountability',done:c.checks>0&&c.checkedRevision===c.revision,detail:c.checks===0?'No crew accountability report recorded.':c.checkedRevision!==c.revision?'Assignments changed after the last crew report.':c.checks+' crew accountability report'+(c.checks===1?'':'s')+' recorded; latest assignments documented.'},
  {label:'Reassessment',done:scorable===0||c.reassessed===scorable,detail:(scorable===0?'No prior alerts required review.':c.reassessed+' of '+scorable+' prior condition alerts reviewed.')+(finalAlerts?' '+finalAlerts+' final-time alert(s) shown in the radio log but not scored.':'')},
  {label:'Crew workload',done:Object.values(c.teams).every(t=>t.low>20),detail:Object.values(c.teams).every(t=>t.low>20)?'No crew reached the game workload limit.':'At least one crew reached its workload limit; consider earlier rotation or rehab.'}
 ];return{items,score:Math.round(items.filter(x=>x.done).length/items.length*100),history:c.history.map(x=>({...x})),checks:c.checks,unreviewed:c.alerts.length,plan:c.plan}
}

