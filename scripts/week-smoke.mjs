// The week between matches, at phone size: an event card, a rest, a full training drill (kicks
// played through the store), its results, and the energy line before the match.
// Usage: NODE_PATH=$(npm root -g) node scripts/week-smoke.mjs [url] [outDir]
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
// A career one game in, with something waiting this week.
const after = await page.evaluate(() => {
  const { useCareer, useGame } = window.__topbins;
  const k = useCareer.getState;
  k().begin('Red Lion');
  k().finishTutorial();
  k().recordMatch([2, 1], 7.2, { goals: 1, assists: 0, onTarget: 2, passes: 3, rating: 7.2 });
  useCareer.setState({ week: { ...k().week, card: 'viral' } });
  useGame.getState().openHub('home');
  return { energy: k().energy, money: k().money, sessions: k().week.sessions };
});
console.log('after a match', JSON.stringify(after));
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/w-0-card.png` });
await page.click('.ec-choice >> nth=0');
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/w-1-card-result.png` });
console.log('card:', await page.evaluate(() => document.querySelector('.ec-text')?.textContent));
await page.click('.event-card .btn');
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/w-2-week.png` });
await page.click('.wp-actions >> text=Train');
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/w-3-train.png` });
const before = await page.evaluate(() => window.__topbins.useCareer.getState().stats.shooting);
const which = process.env.DRILL ?? 'Passing';
await page.click(`.dl-drill:has-text("${which}") .btn`);
for (let k = 0; k < 3; k++) {
  await page.waitForFunction(() => window.__topbins.useGame.getState().phase === 'aim', null, { timeout: 20000 });
  await page.waitForTimeout(500);
  if (k === 0) await page.screenshot({ path: `${out}/w-4-drill.png` });
  await page.evaluate(() => {
    const { useGame } = window.__topbins;
    const s = useGame.getState();
    const st = s.setup;
    const b = st.ball;
    const T = st.target;
    const tx = T ? T.x : b.x > 0 ? -3.2 : 3.2;
    const dd = { x: tx - b.x, z: (T ? T.z : 0) - b.z };
    const yaw = Math.atan2(st.toGoal.x * dd.z - st.toGoal.z * dd.x, st.toGoal.x * dd.x + st.toGoal.z * dd.z);
    s.releaseAim(yaw, T ? 0.45 : 0.7);
    useGame.getState().strike(useGame.getState().sweet);
  });
  await page.waitForFunction(() => ['summary'].includes(window.__topbins.useGame.getState().phase), null, { timeout: 30000 });
  const label = await page.evaluate(() => window.__topbins.useGame.getState().banner?.label);
  if (k === 1) await page.screenshot({ path: `${out}/w-5-drill-result.png` });
  console.log('  kick', k + 1, label);
  await page.click('.summary .btn.go');
}
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/w-6-drill-end.png` });
const res = await page.evaluate(() => ({ r: window.__topbins.useGame.getState().drillResult, shooting: window.__topbins.useCareer.getState().stats.shooting, energy: window.__topbins.useCareer.getState().energy, sessions: window.__topbins.useCareer.getState().week.sessions }));
console.log('drill', JSON.stringify(res), 'shooting before', before.toFixed(2));
await page.click('text=Back to the week');
await page.waitForTimeout(500);
await page.click('.wp-actions >> text=Rest');
await page.waitForTimeout(300);
console.log('after rest', JSON.stringify(await page.evaluate(() => ({ e: window.__topbins.useCareer.getState().energy, s: window.__topbins.useCareer.getState().week.sessions }))));
await page.screenshot({ path: `${out}/w-7-week-done.png` });
await page.click('text=Play match');
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/w-8-prematch.png` });
console.log('errors:', JSON.stringify(errors));
await browser.close();
