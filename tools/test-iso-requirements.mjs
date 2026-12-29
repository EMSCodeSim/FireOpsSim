import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const html = fs.readFileSync('iso-requirements.html', 'utf8');
const cards = Array.from(html.matchAll(/<article class="iso-card" data-topic="([^"]+)" data-keywords="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g), m => ({
  dataset: {topic:m[1],keywords:m[2]}, textContent:m[3].replace(/<[^>]+>/g,' '), hidden:false
}));
assert.equal(cards.length,17);
assert.equal((html.match(/Official Verisk reference/g)||[]).length,17);
for (const file of ['index.html','department-training.html','instructor-center.html','fire-service-training-library.html','sitemap.xml']) {
  assert.ok(fs.readFileSync(file,'utf8').includes('/iso-requirements.html'),file);
}
const el = (value='') => ({value,hidden:true,events:{},addEventListener(name,cb){this.events[name]=cb},focus(){this.focused=true}});
const search=el(), category=el('all'), count=el(), empty=el(), clear=el();
const ids={'iso-search':search,'iso-category':category,'iso-count':count,'iso-empty':empty,'iso-clear':clear};
vm.runInNewContext(fs.readFileSync('iso-requirements.js','utf8'),{document:{getElementById:id=>ids[id],querySelectorAll:()=>cards}});
const visible=()=>cards.filter(c=>!c.hidden);
assert.equal(visible().length,17);
search.value='16 hours';search.events.input();
assert.equal(visible().length,1);assert.match(visible()[0].textContent,/Company training/);
category.value='water';category.events.change();
assert.equal(visible().length,0);assert.equal(empty.hidden,false);
clear.events.click();assert.equal(visible().length,17);assert.ok(search.focused);
category.value='training';category.events.change();assert.equal(visible().length,9);
search.value='HaZMaT';search.events.input();assert.equal(visible().length,1);
search.value='nonexistent';search.events.input();assert.equal(count.textContent,'0 topics');assert.equal(empty.hidden,false);
clear.events.click();assert.equal(count.textContent,'17 topics');assert.equal(empty.hidden,true);
console.log('ISO lookup: topics, navigation, category filter, search, reset and empty state passed.');
