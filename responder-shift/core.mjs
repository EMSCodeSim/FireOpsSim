export const presets = { "24/48":"100", "48/96":"110000", "24/72":"1000", "Kelly (3/4)":"101010000", "12-hour 2-2-3":"11001110011000" };
export const MAX_SCHEDULES=8;
export function day(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return NaN;
  const n=Date.parse(s+'T00:00:00Z');
  return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===s ? n/86400000 : NaN;
}
export function date(n){return new Date(n*86400000).toISOString().slice(0,10)}
export function localToday(d=new Date()){return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
export function validSchedule(s){return s && typeof s.id==='string' && /^[a-zA-Z0-9-]{1,80}$/.test(s.id) && typeof s.name==='string' && s.name.trim().length>0 && s.name.length<=60 && Number.isFinite(day(s.anchor)) && typeof s.pattern==='string' && /^[01]{2,60}$/.test(s.pattern) && s.pattern.includes('1') && s.pattern.includes('0')}
export function onDuty(s,d){const offset=day(d)-day(s.anchor);return s.pattern[((offset%s.pattern.length)+s.pattern.length)%s.pattern.length]==='1'}
export function monthDays(year,month){const start=Math.floor(Date.UTC(year,month,1)/86400000);const end=Math.floor(Date.UTC(year,month+1,1)/86400000);return {start,end,leading:new Date(start*86400000).getUTCDay()}}
export function escapeICS(s){return String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,m=>'\\'+m)}
export function makeICS(schedules,events,year){
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//FireOpsSim//Responder Shift//EN','CALSCALE:GREGORIAN'];
 const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');const fmt=s=>s.replace(/-/g,'');
 function add(d,title,id){lines.push('BEGIN:VEVENT','UID:'+id+'-'+fmt(d)+'@fireopssim.com','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+fmt(d),'DTEND;VALUE=DATE:'+fmt(date(day(d)+1)),'SUMMARY:'+escapeICS(title),'END:VEVENT')}
 for(let n=day(year+'-01-01');n<day((year+1)+'-01-01');n++){const d=date(n); for(const s of schedules)if(onDuty(s,d))add(d,s.name+' — On duty',s.id);const e=events[d];if(e)add(d,e.type+(e.note?' — '+e.note:''),'personal')}
 return lines.concat('END:VCALENDAR','').join('\r\n');
}
export function shareData(schedules){return encodeURIComponent(JSON.stringify(schedules.map(({id,name,anchor,pattern})=>({id,name,anchor,pattern}))))}
export function readShared(hash){try{if(!hash.startsWith('#s=')||hash.length>16000)return null;const a=JSON.parse(decodeURIComponent(hash.slice(3)));return Array.isArray(a)&&a.length>0&&a.length<=MAX_SCHEDULES&&a.every(validSchedule)&&new Set(a.map(s=>s.id)).size===a.length?a:null}catch{return null}}
