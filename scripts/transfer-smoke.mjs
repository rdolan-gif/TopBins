// The summer transfer window, at phone size: a strong League Two season with the contract running
// out, the season review, the window (renewal + bids), and a move.
// Usage: NODE_PATH=$(npm root -g) node scripts/transfer-smoke.mjs [url] [outDir]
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
const before = await page.evaluate(() => {
  const { useCareer, useGame } = window.__topbins;
  const k = useCareer.getState;
  k().begin('Red Lion');
  k().finishTutorial();
  while (k().season.tier === 0 && k().season.round < k().season.rounds.length) k().recordMatch([2, 1], 7.5, { goals: 1, assists: 0, onTarget: 2, passes: 2, rating: 7.5 });
  k().signContract(k().offers()[0]);
  useCareer.setState({ contract: { ...k().contract, years: 1 } }); // up this summer
  let i = 0;
  while (k().season.round < k().season.rounds.length) {
    const r = [[3, 1], [2, 0], [1, 1], [2, 1]][i++ % 4];
    k().recordMatch(r, 7.9, { goals: 2, assists: 1, onTarget: 3, passes: 3, rating: 7.9 });
  }
  useCareer.setState({ week: { ...k().week, card: null } });
  useGame.getState().openHub('home');
  return { club: k().club, tier: k().season.tier, fame: Math.round(k().fame), contract: k().contract };
});
console.log('end of season', JSON.stringify(before));
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/tr-0-hub.png` });
await page.click('text=Season review');
await page.waitForTimeout(700);
await page.click('text=Summer transfer window');
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/tr-1-window.png` });
const win = await page.evaluate(() => {
  const sm = window.__topbins.useCareer.getState().summer;
  return { yearsLeft: sm.yearsLeft, renewal: sm.window.renewal?.wage, offers: sm.window.offers.map((o) => `${o.club} (T${o.tier}) £${o.wage}`), locked: sm.window.locked };
});
console.log('window', JSON.stringify(win));
await page.click('.offers >> nth=1 >> .offer >> nth=0 >> .btn');
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/tr-2-moved.png` });
const after = await page.evaluate(() => {
  const k = window.__topbins.useCareer.getState();
  return { club: k.club, tier: k.season.tier, year: k.season.year, age: k.age, contract: k.contract, screen: window.__topbins.useGame.getState().screen };
});
console.log('after', JSON.stringify(after));
console.log('errors:', JSON.stringify(errors));
await browser.close();
