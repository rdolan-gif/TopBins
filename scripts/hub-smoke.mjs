// The career hub at phone size: each tab, and back from a practice drill.
// Usage: NODE_PATH=$(npm root -g) node scripts/hub-smoke.mjs [url] [outDir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const out = process.argv[3] ?? 'shots';
const scale = Number(process.env.DSF ?? 1);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url);
await page.waitForTimeout(1500);
// Past the title screen: a career at a pub, tutorial done, on the hub (__skipToHub).
await page.evaluate(() => {
  const { useCareer, useGame } = window.__topbins;
  if (!useCareer.getState().begun) useCareer.getState().begin('Red Lion');
  useCareer.getState().finishTutorial();
  useGame.getState().openHub('home');
});
await page.waitForTimeout(300);
if (process.env.PLAYED) {
  // A few games in, so the table, form and fixtures have something in them.
  await page.evaluate(() => {
    const { useCareer } = window.__topbins;
    [[2, 1], [0, 0], [3, 1], [1, 2], [2, 0]].forEach((r) => useCareer.getState().recordMatch(r, 7.1, { goals: 1, assists: 0, onTarget: 1, passes: 2, rating: 7.1 }));
  });
}
await page.waitForTimeout(3000);
await page.screenshot({ path: `${out}/h-0-home.png` });
await page.click('.tabbar >> text=Season');
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/h-1-table.png` });
await page.click('.seg >> text=Fixtures');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/h-2-fixtures.png` });
await page.click('.seg >> text=You');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/h-3-you.png` });
await page.click('.tabbar >> text=Train');
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/h-4-train.png` });
await page.click('.drill >> text=Free kick');
await page.waitForTimeout(1500);
await page.click('text=Menu');
await page.waitForTimeout(800);
const tab = await page.evaluate(() => window.__topbins.useGame.getState().hubTab);
console.log('back from drill on tab:', tab);
await page.click('.tabbar >> text=Home');
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/h-5-home-again.png` });
console.log('errors:', errors);
await browser.close();
