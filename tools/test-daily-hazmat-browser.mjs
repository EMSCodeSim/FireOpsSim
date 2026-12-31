import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
const server = spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try {
  const url='http://127.0.0.1:8765/daily-hazmat-quiz.html';
  for(let i=0;i<50;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,100))}
  browser=await chromium.launch({headless:true});
  for(const viewport of [{width:390,height:844},{width:1280,height:900}]){
    const page=await browser.newPage({viewport});const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>localStorage.setItem('fos-stage-prompt-seen-v1','1'));
    await page.goto(url);await page.locator('.hm-question').first().waitFor();
    assert.equal(await page.locator('.hm-question').count(),5);
    assert.equal(await page.locator('#submit').isDisabled(),true);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    const columns=await page.locator('.hm-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
    assert.equal(columns,viewport.width===390?1:2);
    for(let i=0;i<5;i++)await page.locator('.hm-question').nth(i).locator('button').first().click();
    assert.equal(await page.locator('#score').innerText(),'5 / 5 answered');
    await page.locator('#submit').click();
    assert.equal(await page.locator('.hm-explain').count(),5);
    assert.equal(await page.locator('.hm-option.correct').count(),5);
    assert.equal(await page.locator('#days').innerText(),'1');
    const score=await page.locator('#score').innerText();
    await page.reload();await page.locator('.hm-explain').first().waitFor();
    assert.equal(await page.locator('#score').innerText(),score);
    for(const level of ['Awareness','Operations']){
      await page.locator('[data-track="'+level+'"]').click();
      const topics=await page.locator('.hm-question .hm-topic').allTextContents();
      assert.equal(topics.length,5);assert.ok(topics.every(t=>t.startsWith(level)));
      assert.equal(await page.locator('#days').innerText(),'0');
      for(let i=0;i<5;i++)await page.locator('.hm-question').nth(i).locator('button').first().click();
      await page.locator('#submit').click();assert.equal(await page.locator('.hm-explain').count(),5);
      assert.equal(await page.locator('#days').innerText(),'1');
    }
    await page.locator('[data-track="mixed"]').click();
    assert.equal(await page.locator('#score').innerText(),score);
    assert.deepEqual(errors,[]);
    console.log(viewport.width+'px: three tracks, scoring, feedback, persistence, responsive layout passed.');
    await page.close();
  }
}finally{await browser?.close();server.kill()}
