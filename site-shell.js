(function(){
  const core=document.createElement('script');
  core.src='/site-shell-core.js';
  core.onload=function(){
    if(/\/focus-drills(?:\.html)?\/?$/.test(location.pathname)){
      const depth=document.createElement('script');
      depth.src='/js/focus-drill-depth.js';
      depth.defer=true;
      document.head.appendChild(depth);
    }
  };
  document.head.appendChild(core);
})();

// Responder Business Center pilot: public content only.
(function () {
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true) return;
  if (!/^\/(?:index(?:\.html)?|drill-library(?:\.html)?|training(?:\.html)?|firefighter-daily-quiz(?:\.html)?|daily-fire-quiz(?:\.html)?|2027-department-training-starter-kit(?:\.html)?|2027-instructor-workbook(?:\.html)?|annual-firefighter-skills-evaluation-checklist(?:\.html)?|fire-service-training-library(?:\.html)?|instructor-center(?:\.html)?)?\/?$/.test(location.pathname)) return;
  if (window.__rbcPilotLoaded) return;
  window.__rbcPilotLoaded = true;
  const tagged = new URLSearchParams(location.search).get('rbc_campaign');
  const valid = value => typeof value === 'string' && /^rbc[.](training_kit_2027)[.](instagram|facebook|linkedin|newsletter|classroom)$/.test(value) || (typeof value === 'string' && new RegExp('^rbc[.]fireopssim[.]c[0-9]{1,16}[.](instagram|facebook|linkedin|youtube|tiktok)
  let campaign = valid(tagged) ? tagged : null;
  try {
    const key = 'rbc-campaign-'+'fireopssim';
    if (campaign) sessionStorage.setItem(key,campaign);
    else { const saved = sessionStorage.getItem(key); if (valid(saved)) campaign = saved; }
  } catch {}
  function freshId() { return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join(''); }
  function getId(key) { try { let id = sessionStorage.getItem(key); if (!id || !/^[a-f0-9-]{16,64}$/i.test(id)) { id = freshId(); sessionStorage.setItem(key,id); } return id; } catch { return freshId(); } }
  const sessionId = getId('rbc-session');
  const visitorId = getId('rbc-visitor-'+new Date().toISOString().slice(0,10));
  let referrer = ''; try { referrer = new URL(document.referrer).origin; } catch {}
  const endpoint = 'https://responderbusinesscenter.netlify.app/api/collect';
  function send(event) {
    const payload = JSON.stringify({site:'fireopssim',event,path:location.pathname,sessionId,visitorId,referrer,campaign});
    fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',keepalive:true,headers:{'Content-Type':'text/plain;charset=UTF-8'},body:payload})
      .then(r => { if (!r.ok) console.warn('RBC collection status:',r.status); })
      .catch(() => console.warn('RBC collection unavailable'));
  }
  send('page_view');
  document.addEventListener('click',e => {
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!a) return;
    let u; try { u = new URL(a.href); } catch { return; }
    const host = u.hostname.replace(/^www\./,'');
    if (a.hasAttribute('download') || host === 'apps.apple.com' || host === 'play.google.com') send('download_click');
    if (host === 'responderroadmap.com') send('roadmap_referral');
  },true);
})();
).test(value));
  let campaign = valid(tagged) ? tagged : null;
  try {
    const key = 'rbc-campaign-'+'fireopssim';
    if (campaign) sessionStorage.setItem(key,campaign);
    else { const saved = sessionStorage.getItem(key); if (valid(saved)) campaign = saved; }
  } catch {}
  function freshId() { return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join(''); }
  function getId(key) { try { let id = sessionStorage.getItem(key); if (!id || !/^[a-f0-9-]{16,64}$/i.test(id)) { id = freshId(); sessionStorage.setItem(key,id); } return id; } catch { return freshId(); } }
  const sessionId = getId('rbc-session');
  const visitorId = getId('rbc-visitor-'+new Date().toISOString().slice(0,10));
  let referrer = ''; try { referrer = new URL(document.referrer).origin; } catch {}
  const endpoint = 'https://responderbusinesscenter.netlify.app/api/collect';
  function send(event) {
    const payload = JSON.stringify({site:'fireopssim',event,path:location.pathname,sessionId,visitorId,referrer,campaign});
    fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',keepalive:true,headers:{'Content-Type':'text/plain;charset=UTF-8'},body:payload})
      .then(r => { if (!r.ok) console.warn('RBC collection status:',r.status); })
      .catch(() => console.warn('RBC collection unavailable'));
  }
  send('page_view');
  document.addEventListener('click',e => {
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!a) return;
    let u; try { u = new URL(a.href); } catch { return; }
    const host = u.hostname.replace(/^www\./,'');
    if (a.hasAttribute('download') || host === 'apps.apple.com' || host === 'play.google.com') send('download_click');
    if (host === 'responderroadmap.com') send('roadmap_referral');
  },true);
})();
