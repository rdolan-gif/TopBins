// The shop and lifestyle, at phone size: buying a house, a car and a dog; the week panel; and the
// dog's retry on a missed free kick in a real match.
// Usage: NODE_PATH=$(npm root -g) node scripts/shop-smoke.mjs [url] [outDir]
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
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForTimeout(2500);
await page.evaluate(() => {
  const { useCareer, useGame } = window.__topbins;
  const k = useCareer.getState;
  k().begin('Red Lion');
  k().finishTutorial();
  while (k().season.tier === 0 && k().season.round < k().season.rounds.length) k().recordMatch([2, 1], 7.4, { goals: 1, assists: 0, onTarget: 2, passes: 2, rating: 7.4 });
  k().signContract(k().offers()[0]);
  useCareer.setState({ money: 21000, week: { ...k().week, card: null } });
  useGame.getState().openHub('home');
});
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/sh-0-hub.png` });
await page.click('.tabbar >> text=Shop');
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/sh-1-shop.png` });
await page.click('.shop-item:has-text("Semi in the suburbs") .btn');
await page.click('.shop-item:has-text("Used hatchback") .btn');
await page.click('.shop-item:has-text("Dog") .btn');
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/sh-2-bought.png` });
const after = await page.evaluate(() => { const k = window.__topbins.useCareer.getState(); return { money: k.money, owned: k.owned }; });
console.log('bought', JSON.stringify(after));
// A week with the semi: recovery should include its +5 (and the hatchback's +3).
const wk = await page.evaluate(() => {
  const k = window.__topbins.useCareer;
  k.setState({ energy: 50 });
  k.getState().recordMatch([1, 0], 7, { goals: 0, assists: 0, onTarget: 1, passes: 1, rating: 7 });
  return { energy: k.getState().energy, money: k.getState().money };
});
console.log('after a week', JSON.stringify(wk), '(50 - 25 + 15 + 8 = 48)');
// The dog's retry: a match whose first attack is our own free kick, struck wide on purpose.
await page.evaluate(() => { const { useCareer, useGame } = window.__topbins; useCareer.setState({ week: { ...useCareer.getState().week, card: null } }); useGame.getState().openHub('home'); });
await page.click('text=Play match');
await page.waitForTimeout(500);
await page.evaluate(() => {
  const m = window.__topbins.useGame.getState().match;
  m.plan.moments.forEach((x) => ((x.start = 'freekick'), (x.mate = null)));
});
await page.click('text=Kick off');
await page.waitForSelector('.next-moment.ready', { timeout: 20000 });
await page.click('.next-moment .btn');
await page.waitForFunction(() => window.__topbins.useGame.getState().phase === 'aim', null, { timeout: 20000 });
await page.evaluate(() => { const s = window.__topbins.useGame.getState(); s.releaseAim(0.7, 0.9); const g = window.__topbins.useGame.getState(); g.strike({ x: 0, y: -0.8 }); });
await page.waitForFunction(() => window.__topbins.useGame.getState().phase === 'summary', null, { timeout: 30000 });
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/sh-3-dog.png` });
const before = await page.evaluate(() => ({ label: window.__topbins.useGame.getState().banner?.label, outcomes: window.__topbins.useGame.getState().match.outcomes.length }));
await page.click('text=Retry');
await page.waitForTimeout(800);
const retried = await page.evaluate(() => { const g = window.__topbins.useGame.getState(); return { phase: g.phase, outcomes: g.match.outcomes.length, dogUsed: g.match.dogUsed, idx: g.match.idx }; });
console.log('missed', JSON.stringify(before), '-> dog retry', JSON.stringify(retried));
console.log('errors:', JSON.stringify(errors));
await browser.close();
