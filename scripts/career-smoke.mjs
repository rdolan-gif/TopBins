// A new career from the title screen, at phone size: pick a pub, play the tutorial match
// (following the coach), and land on the hub.
// Usage: NODE_PATH=$(npm root -g) node scripts/career-smoke.mjs [url] [outDir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const out = process.argv[3] ?? 'shots';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url);
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/t-0-title.png` });
await page.click('text=New career');
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/t-1-pubs.png` });
await page.click('.pub:has-text("Red Lion")');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/t-2-picked.png` });
await page.click('.pub-sign');
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/t-3-prematch.png` });
const c = await page.evaluate(() => {
  const { useCareer, useGame } = window.__topbins;
  const k = useCareer.getState();
  const g = useGame.getState();
  return { club: k.club, begun: k.begun, tutorial: k.tutorial, screen: g.screen, plan: g.match?.plan.tutorial, moments: g.match?.plan.moments.map((m) => m.start) };
});
console.log('career', JSON.stringify(c));
if (process.env.TUTORIAL !== '0') await (await import('./tutorial-steps.mjs')).playTutorial(page, out);
console.log('errors:', JSON.stringify(errors));
await browser.close();
