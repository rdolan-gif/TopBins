// The pub-league prologue at phone size: hub, one match, the rest fast-forwarded,
// the three contract offers, signing, and the hub at your League Two club.
// Usage: NODE_PATH=$(npm root -g) node scripts/prologue-smoke.mjs [url] [outDir]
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
await page.waitForTimeout(3000);
// Past the title screen: a career at a pub, tutorial done, on the hub (__skipToHub).
await page.evaluate(() => {
  const { useCareer, useGame } = window.__topbins;
  if (!useCareer.getState().begun) useCareer.getState().begin('Red Lion');
  useCareer.getState().finishTutorial();
  useGame.getState().openHub('home');
});
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/p-0-hub.png` });
await page.click('text=Play match');
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/p-1-prematch.png` });
await page.evaluate(() => {
  const { useGame } = window.__topbins;
  const m = useGame.getState().match;
  const outcomes = m.plan.moments.map((x) => ({ minute: x.minute, type: 'edge', tier: 'goal', label: 'GOAL!', team: true, goal: !x.mate, assist: false, mate: x.mate?.name ?? null, passes: 1 }));
  useGame.setState({ match: { ...m, outcomes, idx: m.plan.moments.length - 1, shownMinute: 90 } });
  useGame.getState().continueMatch();
});
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/p-2-fulltime.png` });
const games = await page.evaluate(() => {
  const { useCareer } = window.__topbins;
  let n = 1;
  while (useCareer.getState().season.round < useCareer.getState().season.rounds.length) {
    useCareer.getState().recordMatch([2, 1], 7.6, { goals: 1, assists: 0, onTarget: 2, passes: 2, rating: 7.6 });
    n++;
  }
  useCareer.setState({ week: { ...useCareer.getState().week, card: null } }); // no event cards in the way
  return n;
});
console.log('pub games played:', games);
await page.click('text=Table');
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/p-3-table.png` });
await page.click('.tabbar >> text=Home');
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/p-4-hub-done.png` });
await page.click('text=See your offers');
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/p-5-offers.png` });
const first = await page.evaluate(() => document.querySelector('.offer-name')?.textContent);
await page.click('.offer .btn >> nth=0');
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/p-6-signed-hub.png` });
const c = await page.evaluate(() => {
  const s = window.__topbins.useCareer.getState();
  return { club: s.club, tier: s.season.tier, year: s.season.year, age: s.age, contract: s.contract, history: s.history.map((h) => [h.year, h.tier, h.fate]) };
});
console.log('signed for', first, JSON.stringify(c));
console.log('errors:', errors);
await browser.close();
