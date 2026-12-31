import assert from 'node:assert/strict';
import { questions, facts } from '../js/daily-hazmat-bank.js';
import { dailyQuestions, getStats, scoreQuiz, tracks, localDay } from '../js/daily-hazmat-quiz.js';
import {readFileSync} from 'node:fs';
assert.equal(new Set(questions.map(q=>q.id)).size,questions.length);
for(const q of questions){assert.equal(q.choices.length,4);assert.equal(new Set(q.choices).size,4);assert.ok(q.correct>=0&&q.correct<4&&q.why&&q.q)}
assert.ok(facts.every(f=>f.length===3&&f[2].startsWith('https://')));
for(const track of tracks){
 let previous=[];
 for(let i=0;i<366;i++){
  const day=new Date(Date.UTC(2027,0,1+i)).toISOString().slice(0,10);
  const picks=dailyQuestions(day,track);assert.deepEqual(picks,dailyQuestions(day,track));
  assert.equal(picks.length,5);assert.equal(new Set(picks.map(q=>q.id)).size,5);
  assert.ok(picks.every(q=>new Set(q.order).size===4));
  assert.ok(picks.every(q=>!previous.includes(q.id)));previous=picks.map(q=>q.id);
  if(track==='mixed')assert.equal(picks.filter(q=>q.section==='Awareness').length,2);
  else assert.ok(picks.every(q=>q.section===track));
  assert.equal(scoreQuiz(picks,picks.map(q=>q.correct)),5);
  assert.equal(scoreQuiz(picks,picks.map(q=>(q.correct+1)%4)),0);
 }
}
assert.equal(localDay(new Date(2027,0,2,0,0)),'2027-01-02');
assert.deepEqual(getStats({'2026-12-31':{complete:true,score:4},'2027-01-01':{complete:true,score:5}},'2027-01-02'),{streak:2,days:2,best:5,accuracy:90});
assert.equal(getStats({'2027-01-01':{complete:true,score:5}},'2027-01-04').streak,0);
for(const path of ['index.html','daily-fire-quiz.html','hazmat-tools.html','hazmat-awareness-operations.html','training.html','fire-service-training-library.html','sitemap.xml'])assert.ok(readFileSync(new URL('../'+path,import.meta.url),'utf8').includes('/daily-hazmat-quiz.html'),path);
console.log('Daily HazMat: question integrity, 1,098 daily selections, scoring, streaks and discovery links passed.');
