// Responder Business Center pilot: public content only.
(function () {
  if (location.protocol !== 'https:' || !['fireopssim.com','www.fireopssim.com'].includes(location.hostname)) return;
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true) return;
  if (!/^\/(?:index(?:\.html)?|drill-library(?:\.html)?|training(?:\.html)?|firefighter-daily-quiz(?:\.html)?|daily-fire-quiz(?:\.html)?|2027-department-training-starter-kit(?:\.html)?|2027-instructor-workbook(?:\.html)?|annual-firefighter-skills-evaluation-checklist(?:\.html)?|fire-service-training-library(?:\.html)?|instructor-center(?:\.html)?)?\/?$/.test(location.pathname)) return;
  if (window.__rbcPilotLoaded) return;
  window.__rbcPilotLoaded = true;
  const tagged = new URLSearchParams(location.search).get('rbc_campaign');
  const valid = value => typeof value === 'string' && (/^rbc[.](training_kit_2027)[.](instagram|facebook|linkedin|newsletter|classroom)$/.test(value) || /^rbc[.]fireopssim[.]c[0-9]{1,16}[.](instagram|facebook|linkedin|youtube|tiktok)$/.test(value));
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
  function send(event,eventDetail = null) {
    const payload = JSON.stringify({site:'fireopssim',event,path:location.pathname,sessionId,visitorId,referrer,campaign,eventDetail});
    fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',keepalive:true,headers:{'Content-Type':'text/plain;charset=UTF-8'},body:payload})
      .then(r => { if (!r.ok) console.warn('RBC collection status:',r.status); })
      .catch(() => console.warn('RBC collection unavailable'));
  }
  const site = 'fireopssim';
  const kitPath = /^\/2027-department-training-starter-kit(?:\.html)?\/?$/.test(location.pathname);
  const plannerPath = /^\/2027-ems-continuing-education-planner(?:\.html)?\/?$/.test(location.pathname);
  function trackLink(a,u) {
    if (u.protocol !== 'https:') return;
    const host = u.hostname.replace(/^www\./,'');
    if (host === 'apps.apple.com' || host === 'play.google.com') {
      send('download_click',host === 'apps.apple.com' ? 'app_store_ios' : 'app_store_android');
    } else if (a.hasAttribute('download')) {
      const kitFile = kitPath && u.origin === location.origin && /^\/2027-(training-calendar\.(csv|xlsx|pdf)|instructor-workbook\.(pdf|html)|skills-evaluation\.pdf)$/.test(u.pathname);
      send('download_click',kitFile ? 'starter_kit_download' : 'file_download');
    }
    if (site !== 'responderroadmap' && host === 'responderroadmap.com') {
      const expected = site === 'fireopssim' && kitPath ? 'starter-kit-2027' : site === 'emscodesim' && plannerPath ? 'ems-ce-planner-2027' : null;
      const department = expected && /^\/register\/?$/.test(u.pathname) && u.searchParams.get('source') === expected;
      send('roadmap_referral',department ? 'department_referral' : 'general_roadmap_referral');
    }
  }
  if (site === 'emscodesim' && plannerPath) document.addEventListener('rbc:ce-planner-export',()=>send('download_click','ce_planner_export'));
  send('page_view','classified_page_view');
  document.addEventListener('click',e => {
    const a = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!a) return;
    let u; try { u = new URL(a.href); } catch { return; }
    trackLink(a,u);
  },true);
})();

