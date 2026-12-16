// Career season at phone size: home, table, one real match, then fast-forward to the season
// review and into season 2. Usage: NODE_PATH=$(npm root -g) node scripts/season-smoke.mjs [url] [outDir]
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
// Past the title screen: a career at a pub, tutorial done, on the hub (__skipToHub).
await page.evaluate(() => {
  const { useCareer, useGame } = window.__topbins;
  if (!useCareer.getState().begun) useCareer.getState().begin('Red Lion');
  useCareer.getState().finishTutorial();
  // This one's about a League Two season: get through the pub league and sign.
  const k = useCareer.getState;
  while (k().season.tier === 0 && k().season.round < k().season.rounds.length) k().recordMatch([2, 1], 7, { goals: 1, assists: 0, onTarget: 1, passes: 2, rating: 7 });
  if (k().season.tier === 0) k().signContract(k().offers()[0]);
  useCareer.setState({ week: { ...k().week, card: null } });
  useGame.getState().openHub('home');
});
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/s-0-home.png` });
await page.click('.tabbar >> text=Season');
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/s-1-table-start.png` });
await page.click('.tabbar >> text=Home');
// Play a match quickly: every attack scores (results injected), to see full time.
await page.click('text=Play match');
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/s-2-prematch.png` });
await page.evaluate(() => {
  const { useGame } = window.__topbins;
  const s = useGame.getState();
  const m = s.match;
  const outcomes = m.plan.moments.map((x) => ({ minute: x.minute, type: 'edge', tier: 'goal', label: 'GOAL!', team: true, goal: !x.mate, assist: false, mate: x.mate?.name ?? null, passes: 1 }));
  useGame.setState({ match: { ...m, outcomes, idx: m.plan.moments.length - 1, shownMinute: 90 } });
  useGame.getState().continueMatch();
});
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/s-3-fulltime.png` });
// Fast-forward the rest of the season with mixed results.
await page.evaluate(() => {
  const { useCareer } = window.__topbins;
  let i = 0;
  while (useCareer.getState().season.round < useCareer.getState().season.rounds.length) {
    const r = [[2, 0], [1, 1], [3, 1], [0, 1], [2, 1]][i++ % 5];
    useCareer.getState().recordMatch(r, 7.2, { goals: r[0] > 1 ? 1 : 0, assists: 0, onTarget: 1, passes: 2, rating: 7.2 });
  }
  useCareer.setState({ week: { ...useCareer.getState().week, card: null } }); // no event cards in the way
});
await page.click('text=Table');
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/s-4-table-end.png` });
await page.click('.tabbar >> text=Home');
await page.waitForTimeout(500);
await page.click('text=Season review');
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/s-5-season-end.png` });
await page.click('text=Summer transfer window');
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/s-5b-window.png` });
// Stay if the contract runs on, otherwise take the club's new deal (or the first bid).
await page.click((await page.$('.tw-stay')) ? '.tw-stay' : '.offer .btn >> nth=0');
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/s-6-home-season2.png` });
const c = await page.evaluate(() => {
  const s = window.__topbins.useCareer.getState();
  return { age: s.age, tier: s.season.tier, year: s.season.year, history: s.history, stats: s.stats };
});
console.log(JSON.stringify(c));
await page.reload();
await page.waitForTimeout(1500);
const persisted = await page.evaluate(() => window.__topbins.useCareer.getState().season.year);
console.log('after reload, season', persisted);
console.log('errors:', errors);
await browser.close();
