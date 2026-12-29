import assert from 'node:assert/strict';
import {day,date,onDuty,validSchedule,monthDays,makeICS,readShared,shareData} from '../responder-shift/core.mjs';
const s={id:'test-1',name:'A Shift',anchor:'2026-12-29',pattern:'110000'};
assert(validSchedule(s));assert(!validSchedule({...s,pattern:'111'}));assert(!validSchedule({...s,anchor:'2026-02-30'}));
assert(onDuty(s,'2026-12-29'));assert(onDuty(s,'2026-12-30'));assert(!onDuty(s,'2026-12-31'));assert(onDuty(s,'2027-01-04'));assert(onDuty(s,'2026-12-23'));assert(!onDuty(s,'2026-12-28'));
assert.equal(date(day('2028-02-29')),'2028-02-29');assert.equal(monthDays(2028,1).end-monthDays(2028,1).start,29);
assert.deepEqual(readShared('#s='+shareData([s])),[s]);assert.equal(readShared('#s=bad'),null);
const ics=makeICS([s],{'2027-01-01':{type:'Overtime',note:'a,b'}},2027);assert(ics.includes('DTSTART;VALUE=DATE:20270104'));assert(ics.includes('DTEND;VALUE=DATE:20270105'));assert(ics.includes('Overtime — a\\,b'));assert(ics.endsWith('END:VCALENDAR\r\n'));
console.log('Responder Shift: rotation, dates, sharing and calendar export passed');
