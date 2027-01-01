import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';

const root = new URL('../', import.meta.url);
const html = fs.readFileSync(new URL('2027-department-training-starter-kit.html', root), 'utf8');
const workbook = fs.readFileSync(new URL('2027-instructor-workbook.html', root), 'utf8');
const csv = fs.readFileSync(new URL('2027-training-calendar.csv', root));
const week1 = 'https://fireopssim.com/2027-instructor-workbook.html#week-1-accountability';
const analytics = fs.readFileSync(new URL('business-kit-analytics.js', root), 'utf8');
const kit = 'https://fireopssim.com/2027-department-training-starter-kit.html';
const destination = 'https://responderroadmap.com/register?source=starter-kit-2027&utm_source=fireopssim&utm_medium=referral&utm_campaign=starter_kit_2027';
const browser = await chromium.launch();
try {
  for (const width of [1440, 390, 320]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
    try {
      const page = await context.newPage();
      let navigations = 0;
      // Every network request is intercepted, including all GA4/Business Center traffic.
      await page.route('**/*', async route => {
        const url = route.request().url();
        if (url === kit) return route.fulfill({ contentType: 'text/html', body: html });
        if (url === 'https://fireopssim.com/business-kit-analytics.js') return route.fulfill({ contentType: 'text/javascript', body: analytics });
        if (url === week1.split('#')[0]) return route.fulfill({ contentType: 'text/html', body: workbook });
        if (url === destination) {
          navigations++;
          return route.fulfill({ contentType: 'text/html', body: '<h1>Simulated registration destination</h1>' });
        }
        if (url === 'https://fireopssim.com/2027-training-calendar.csv') {
          return route.fulfill({ headers: { 'Content-Disposition': 'attachment; filename="2027-training-calendar.csv"' }, body: csv });
        }
        if (url === 'https://responderbusinesscenter.netlify.app/api/collect') {
          return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, body: 'ok' });
        }
        return route.abort();
      });
      await page.goto(kit);
      const button = page.getByRole('link', { name: 'Start Your Free 5-Member Department', exact: true });
      assert.equal(await button.getAttribute('href'), destination);
      const rect = await button.boundingBox();
      assert.ok(rect && rect.height >= 44 && rect.x >= 0 && rect.x + rect.width <= width + 1, 'CTA must fit within the viewport and be touch-friendly');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Page must not overflow horizontally');
      assert.equal(await page.locator('tbody tr').count(), 52);
      assert.equal(await page.locator('a[download]').count(), 6);
      const drill = page.getByRole('link', { name: 'Week 1 accountability tabletop', exact: true });
      assert.equal(await drill.getAttribute('href'), week1);
      await Promise.all([page.waitForURL(week1), drill.click()]);
      const first = page.locator('#week-1-accountability');
      assert.ok(await first.isVisible());
      assert.match(await first.innerText(), /Simulate crew arrival and reassignment/);
      assert.doesNotMatch(await first.innerText(), /gross.decon/i);
      await page.goBack();

      await button.focus();
      await page.keyboard.press('Tab');
      await page.keyboard.press('Shift+Tab');
      assert.ok(await button.evaluate(a => a === document.activeElement && getComputedStyle(a).outlineStyle === 'solid'), 'CTA must be keyboard accessible with visible focus');
      await Promise.all([page.waitForURL(destination), width === 1440 ? button.press('Enter') : button.click()]);
      assert.equal(navigations, 1);
      await page.goBack();
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', {name:'Download editable 52-week calendar (CSV)'}).click()]);
      assert.equal(download.suggestedFilename(), '2027-training-calendar.csv');
      assert.ok(csv.toString('utf8').split(/\r?\n/)[1].includes(week1));

      await page.emulateMedia({ media: 'print' });
      assert.equal(await button.isVisible(), false, 'Promotional CTA must be hidden in print');
      assert.equal(await page.locator('tbody tr').count(), 52);
      console.log(width + 'px viewport: CTA, focus, navigation, free download and print checks passed (offline).');
    } finally { await context.close(); }
  }
} finally { await browser.close(); }
