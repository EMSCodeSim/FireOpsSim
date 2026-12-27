import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const kit = fs.readFileSync(new URL('2027-department-training-starter-kit.html', root), 'utf8');
const analytics = fs.readFileSync(new URL('business-kit-analytics.js', root), 'utf8');
const href = kit.match(/<a class="department-cta-link" href="([^"]+)">Start Your Free 5-Member Department<\/a>/)?.[1];
assert.ok(href, 'Missing direct registration button');
const destination = new URL(href.replaceAll('&amp;', '&'));
assert.equal(destination.origin, 'https://responderroadmap.com');
assert.equal(destination.pathname, '/register');
assert.deepEqual(Object.fromEntries(destination.searchParams), {
  source: 'starter-kit-2027',
  utm_source: 'fireopssim',
  utm_medium: 'referral',
  utm_campaign: 'starter_kit_2027',
});
assert.ok(kit.indexOf('department-cta-title') < kit.indexOf('Download the free kit'));
assert.match(kit, /<section class="department-cta no-print"/);
assert.match(kit, /The Starter Kit downloads below are free without an account/);
for (const file of ['2027-training-calendar.xlsx', '2027-training-calendar.pdf',
  '2027-instructor-workbook.pdf', '2027-skills-evaluation.pdf',
  '2027-training-calendar.csv', '2027-instructor-workbook.html']) {
  assert.ok(kit.includes('href="/' + file + '" download>'), 'Missing free download: ' + file);
}
assert.equal([...kit.matchAll(/<tr><td>\d+<br>2027-/g)].length, 52);

// Run the unchanged real analytics handlers in memory. Never send network requests.
const location = new URL('https://fireopssim.com/2027-department-training-starter-kit.html?rbc_campaign=rbc.training_kit_2027.classroom');
class TestAnchor {
  constructor(href, download = false) { this.href = href; this.download = download; }
  closest() { return this; }
  hasAttribute(name) { return name === 'download' && this.download; }
}
const listeners = [];
const storage = new Map();
const collected = [];
const sandbox = {
  URL, URLSearchParams, location, Element: TestAnchor,
  navigator: {}, crypto: globalThis.crypto, console,
  document: { referrer: '', addEventListener: (event, fn) => { if (event === 'click') listeners.push(fn); } },
  sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
  fetch: (_url, opts) => { collected.push(JSON.parse(opts.body)); return Promise.resolve({ok:true}); },
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(kit.match(/<script>([\s\S]*?)<\/script>/)[1], sandbox);
vm.runInContext(analytics, sandbox);
const click = anchor => listeners.forEach(fn => fn({ target: anchor }));
click(new TestAnchor(destination.href));
const referrals = collected.filter(event => event.event === 'roadmap_referral');
assert.equal(referrals.length, 1);
assert.equal(referrals[0].eventDetail, 'department_referral');
assert.equal(referrals[0].campaign, 'rbc.training_kit_2027.classroom');
assert.equal(sandbox.dataLayer.filter(event => event[1] === 'starter_kit_referral').length, 1);
click(new TestAnchor('https://fireopssim.com/2027-training-calendar.csv', true));
assert.equal(collected.filter(event => event.eventDetail === 'starter_kit_download').length, 1);
assert.equal(sandbox.dataLayer.filter(event => event[1] === 'starter_kit_download').length, 1);
console.log('Starter Kit registration link, attribution, free downloads, 52 weeks, and offline analytics checks passed.');
