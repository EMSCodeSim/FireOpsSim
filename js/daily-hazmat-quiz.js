import { questions, facts } from './daily-hazmat-bank.js';
export const tracks = ['mixed','Awareness','Operations'];
export const localDay = (d=new Date()) => [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const ordinal = day => Math.floor(Date.parse(day+'T00:00:00Z')/86400000);
const mod = (n,m) => ((n%m)+m)%m;
function hash(s){let h=2166136261;for(const c of s){h=Math.imul(h^c.charCodeAt(0),16777619)}return h>>>0}
function sorted(pool,seed){return [...pool].sort((a,b)=>hash(seed+'-'+a.id)-hash(seed+'-'+b.id)||a.id-b.id)}
export function dailyQuestions(day,track='mixed'){
 const n=ordinal(day), role=(section,count)=>{const pool=sorted(questions.filter(q=>q.section===section),section+'-'+track);return Array.from({length:count},(_,i)=>pool[mod(n*count+i,pool.length)])};
 const picked=track==='mixed'?[...role('Awareness',2),...role('Operations',3)]:role(track,5);
 return sorted(picked,day+'-'+track).map(q=>({...q,order:[0,1,2,3].sort((a,b)=>hash(day+'-'+q.id+'-'+a)-hash(day+'-'+q.id+'-'+b))}));
}
export function getStats(days,day){
 const completed=Object.keys(days).filter(d=>d<=day&&days[d]?.complete&&Number.isInteger(days[d].score)&&days[d].score>=0&&days[d].score<=5);
 let n=ordinal(day),streak=0;const toDay=n=>new Date(n*86400000).toISOString().slice(0,10);
 if(!completed.includes(day))n--;
 while(completed.includes(toDay(n))){streak++;n--}
 return {streak,days:completed.length,best:completed.length?Math.max(...completed.map(d=>days[d].score)):null,accuracy:completed.length?Math.round(completed.reduce((s,d)=>s+days[d].score,0)/completed.length/5*100):null};
}
export function scoreQuiz(picks,answers){return picks.reduce((sum,q,i)=>sum+Number(answers[i]===q.correct),0)}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id), day=localDay(), key='fos-daily-hazmat-v1';
 const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;if(cls)x.className=cls;return x};
 let data={};try{const raw=JSON.parse(localStorage.getItem(key));if(raw&&typeof raw==='object'&&!Array.isArray(raw))data=raw}catch{}
 let track='mixed',picks=[],today;
 const labels={mixed:'Mixed review',Awareness:'Awareness',Operations:'Operations'};
 function save(){try{localStorage.setItem(key,JSON.stringify(data))}catch{$('storage').textContent='Browser storage is unavailable. Progress lasts for this visit only.'}}
 function stats(){const s=getStats(data[track],day);$('streak').textContent=s.streak;$('days').textContent=s.days;$('best').textContent=s.best===null?'—':s.best+'/5';$('accuracy').textContent=s.accuracy===null?'—':s.accuracy+'%'}
 function render(focus){
  $('quiz').replaceChildren();
  picks.forEach((q,i)=>{
   const article=el('section',undefined,'hm-question');article.append(el('p',q.section+' · '+q.topic,'hm-topic'),el('h3',(i+1)+'. '+q.q));
   const group=el('div');group.setAttribute('role','group');group.setAttribute('aria-label','Question '+(i+1));
   q.order.forEach(j=>{const b=el('button',q.choices[j],'hm-option');b.type='button';b.id='choice-'+i+'-'+j;b.setAttribute('aria-pressed',String(today.answers[i]===j));
    if(today.complete){b.disabled=true;if(j===q.correct){b.classList.add('correct');b.append(el('span','Correct answer','hm-marker'))}else if(today.answers[i]===j){b.classList.add('wrong');b.append(el('span','Your answer','hm-marker'))}}
    b.onclick=()=>{today.answers[i]=j;save();render(b.id)};group.append(b);
   });article.append(group);
   if(today.complete){const explanation=el('div',undefined,'hm-explain');explanation.append(el('strong',today.answers[i]===q.correct?'Correct':'Review this concept'),el('p',q.why));article.append(explanation)}
   $('quiz').append(article);
  });
  const count=picks.filter((q,i)=>Number.isInteger(today.answers[i])&&today.answers[i]>=0&&today.answers[i]<4).length;
  $('progress').value=count;$('score').textContent=today.complete?today.score+' / 5 correct':count+' / 5 answered';$('submit').disabled=today.complete||count!==5;$('submit').hidden=today.complete;
  $('result').textContent=today.complete?'Daily quiz complete — '+today.score+'/5 ('+today.score*20+'%). Review the explanations below or choose another track.':'';
  if(focus)$(focus)?.focus();
 }
 function choose(role){
  track=role; data[track] ||= {};picks=dailyQuestions(day,track);
  const signature=picks.map(q=>q.id).join(',');today=data[track][day];
  if(!today||today.signature!==signature||!today.answers||typeof today.answers!=='object')today=data[track][day]={signature,answers:{},complete:false,score:0};
  $('quiz-title').textContent=labels[track]+' quiz';document.querySelectorAll('[data-track]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.track===track)));render();stats();
 }
 document.querySelectorAll('[data-track]').forEach(b=>b.addEventListener('click',()=>choose(b.dataset.track)));
 $('submit').addEventListener('click',()=>{if(today.complete||$('submit').disabled)return;today.score=scoreQuiz(picks,today.answers);today.complete=true;save();render();stats();$('result').focus()});
 $('date').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
 const fact=facts[mod(ordinal(day),facts.length)];$('fact-title').textContent=fact[0];$('fact').textContent=fact[1];$('fact-source').href=fact[2];
 const requested=new URLSearchParams(location.search).get('track');choose(tracks.includes(requested)?requested:'mixed');
}
