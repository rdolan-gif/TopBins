// The end of a career and what it leaves, at phone size: a veteran's last season, hanging up the
// boots in the summer window, the career card, spending legacy, and a new career with the unlock.
// Usage: NODE_PATH=$(npm root -g) node scripts/legacy-smoke.mjs [url] [outDir]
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
  while (k().season.tier === 0 && k().season.round < k().season.rounds.length) k().recordMatch([2, 1], 7.4, { goals: 1, assists: 1, onTarget: 2, passes: 2, rating: 7.4 });
  k().signContract(k().offers()[0]);
  // Fast-forward to a 31-year-old veteran in his last season.
  useCareer.setState({ age: 31, contract: { wage: 900, years: 2 } });
  let i = 0;
  while (k().season.round < k().season.rounds.length) {
    const r = [[2, 1], [1, 1], [3, 0]][i++ % 3];
    k().recordMatch(r, 7.3, { goals: 1, assists: 1, onTarget: 2, passes: 3, rating: 7.3 });
  }
  useCareer.setState({ week: { ...k().week, card: null } });
  useGame.getState().openHub('home');
});
await page.waitForTimeout(500);
await page.click('text=Season review');
await page.waitForTimeout(500);
await page.click('text=Summer transfer window');
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/lg-0-window.png` });
const sm = await page.evaluate(() => { const s = window.__topbins.useCareer.getState().summer; return { canRetire: s.canRetire, mustRetire: s.mustRetire, injured: s.injured }; });
console.log('summer', JSON.stringify(sm));
await page.click(sm.mustRetire ? 'text=See your career' : 'text=Hang up your boots');
await page.waitForTimeout(900);
await page.screenshot({ path: `${out}/lg-1-card.png` });
const card = await page.evaluate(() => window.__topbins.useCareer.getState().ended);
console.log('ended', card.reason, 'age', card.age, 'goals', card.card.goals, 'legacy', card.card.legacy);
await page.click('text=Legacy ▸');
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/lg-2-legacy.png` });
await page.click('.lg-item:has-text("Street footballer") .btn');
await page.waitForTimeout(300);
await page.click('.lg-item:has-text("Street footballer") .btn'); // pick it
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/lg-3-bought.png` });
await page.click('text=New career ▸');
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/lg-4-pubs.png` });
await page.click('.pub:has-text("The Anchor")');
await page.click('.pub-sign');
await page.waitForTimeout(800);
const fresh = await page.evaluate(() => { const k = window.__topbins.useCareer.getState(); return { club: k.club, stats: k.stats, ended: !!k.ended, contract: k.contract, tutorial: k.tutorial }; });
console.log('new career', JSON.stringify(fresh));
await page.evaluate(() => window.__topbins.useGame.getState().openTitle());
await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/lg-5-title.png` });
await page.click('text=Hall of Fame');
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/lg-6-hall.png` });
console.log('errors:', JSON.stringify(errors));
await browser.close();
