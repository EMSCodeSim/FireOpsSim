// Optional, original procedural incident sound. No network requests or music.
export function createIncidentAudio(){
 let ctx=null,enabled=false,water=null,master=null,lastState=null,lastEvent=null,noiseBuffer=null,voices=false;
 const events=s=>s.events||[];
 function makeContext(){if(ctx)return true;let C=window.AudioContext||window.webkitAudioContext;if(!C)return false;ctx=new C();master=ctx.createGain();master.gain.value=.32;master.connect(ctx.destination);let len=Math.floor(ctx.sampleRate*2);noiseBuffer=ctx.createBuffer(1,len,ctx.sampleRate);let data=noiseBuffer.getChannelData(0);for(let i=0;i<len;i++)data[i]=Math.random()*2-1;return true}
 function tone(freq,duration,at=0,to=freq,volume=.08){if(!ctx||!enabled)return;let o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+at;o.type='triangle';o.frequency.setValueAtTime(freq,t);o.frequency.linearRampToValueAtTime(to,t+duration);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+.025);g.gain.linearRampToValueAtTime(0,t+duration);o.connect(g);g.connect(master);o.start(t);o.stop(t+duration+.02)}
 function radio(){tone(1060,.09,0,880,.045);tone(680,.10,.12,680,.04)}
 function safetyAlarm(kind){let count=kind==='mayday'?4:kind==='pass'?3:2;for(let i=0;i<count;i++)tone(kind==='pass'?1550:kind==='mayday'?900:1250,.15,i*.23,kind==='mayday'?550:kind==='pass'?1850:950,.11)}
 function siren(){for(let i=0;i<3;i++){tone(530,.40,i*.80,1120,.05);tone(1120,.40,i*.80+.40,530,.05)}}
 function waterLoop(on){if(on&&!water&&ctx&&enabled){let source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();source.buffer=noiseBuffer;source.loop=true;filter.type='bandpass';filter.frequency.value=1050;filter.Q.value=.6;gain.gain.value=.045;source.connect(filter).connect(gain).connect(master);source.start();water=source}else if(!on&&water){try{water.stop()}catch{}water=null}}
 function speak(msg){if(!voices||!enabled||!msg)return;try{window.speechSynthesis.cancel();let u=new SpeechSynthesisUtterance(msg);u.rate=1.07;u.pitch=.89;u.volume=.45;window.speechSynthesis.speak(u)}catch{}}
 function sync(state){let es=events(state),top=es[0];if(lastState!==state){lastState=state;lastEvent=null}
 if(enabled&&top&&top!==lastEvent){let index=lastEvent?es.indexOf(lastEvent):-1;let newEvents=index>=0?es.slice(0,index):[top];if(newEvents.some(e=>e.msg.includes('on scene and available')))siren();if(newEvents.some(e=>e.msg.includes('MAYDAY —')))safetyAlarm('mayday');else if(newEvents.some(e=>e.msg.includes('PASS alarm —')))safetyAlarm('pass');else if(newEvents.some(e=>/LOW AIR alarm|CRITICAL AIR/.test(e.msg)))safetyAlarm('air');radio();speak(top.msg)}
 lastEvent=top;waterLoop(enabled&&!state.ended&&state.water>0&&state.fire>5&&Object.values(state.crews).includes('Attack'))}
 async function toggle(state){if(enabled){enabled=false;waterLoop(false);try{window.speechSynthesis?.cancel()}catch{}if(master)master.gain.value=0;return false}try{if(!makeContext())return false;await ctx.resume();enabled=true;master.gain.value=.32;voices='speechSynthesis' in window&&'SpeechSynthesisUtterance' in window;lastEvent=null;sync(state);return true}catch{return false}}
 return {toggle,sync,get enabled(){return enabled}};
}

