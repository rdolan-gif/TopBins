// Match boosters, at phone size: picking them on the pre-match screen, used up at kick-off, the
// Aiming Line while you pull back, and a Rewind after a chance fails.
// Usage: NODE_PATH=$(npm root -g) node scripts/booster-smoke.mjs [url] [outDir]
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
  useCareer.getState().begin('Red Lion');
  useCareer.getState().finishTutorial();
  useCareer.setState({ money: 500 });
  useGame.getState().openHub('home');
});
await page.waitForTimeout(500);
await page.click('text=Play match');
await page.waitForTimeout(600);
await page.click('.bst:has-text("Aiming Line")');
await page.click('.bst:has-text("Rewind")');
await page.click('.bst:has-text("Extra Chance")'); // none owned: buys one
await page.click('.bst:has-text("Extra Chance")'); // now pick it
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/bo-0-prematch.png`, fullPage: false });
const before = await page.evaluate(() => ({ bag: window.__topbins.useCareer.getState().boosters, picked: window.__topbins.useGame.getState().picked, chances: window.__topbins.useGame.getState().match.plan.moments.length }));
await page.evaluate(() => window.__topbins.useGame.getState().match.plan.moments.forEach((x) => ((x.start = 'regain'), (x.mate = null))));
await page.click('text=Kick off');
await page.waitForTimeout(400);
const after = await page.evaluate(() => ({ bag: window.__topbins.useCareer.getState().boosters, used: window.__topbins.useGame.getState().match.boosters, chances: window.__topbins.useGame.getState().match.plan.moments.length }));
console.log('before', JSON.stringify(before), '\nafter kick-off', JSON.stringify(after));
await page.waitForSelector('.next-moment.ready', { timeout: 20000 });
await page.click('.next-moment .btn');
await page.waitForFunction(() => window.__topbins.useGame.getState().phase === 'aim', null, { timeout: 30000 });
await page.waitForTimeout(800);
// Hold a pull so the Aiming Line draws.
await page.evaluate(() => { const { live } = window.__topbins; live.pulling = true; live.pullYaw = 0.15; live.pullPower = 0.6; });
await page.waitForTimeout(600);
await page.screenshot({ path: `${out}/bo-1-aimline.png` });
await page.evaluate(() => { window.__topbins.live.pulling = false; });
// Fail on purpose: a feeble pass backwards (or a shot well wide).
for (let i = 0; i < 8; i++) {
  const ph = await page.evaluate(() => window.__topbins.useGame.getState().phase);
  if (ph === 'summary' || ph === 'celebrate') break;
  if (ph === 'aim') {
    await page.evaluate(() => {
      const { useGame } = window.__topbins; const s = useGame.getState();
      if (s.setup.cone) s.releaseAim(s.setup.cone[1], 1); else s.releaseAim(Math.PI, 0.02);
      const g = useGame.getState(); g.strike({ x: 0, y: -0.85 });
    });
  }
  await page.waitForTimeout(2500);
}
await page.waitForFunction(() => ['summary'].includes(window.__topbins.useGame.getState().phase), null, { timeout: 30000 });
const fail = await page.evaluate(() => ({ label: window.__topbins.useGame.getState().banner?.label, outcomes: window.__topbins.useGame.getState().match.outcomes.length }));
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/bo-2-failed.png` });
await page.click('text=Rewind');
await page.waitForTimeout(1200);
const rew = await page.evaluate(() => { const g = window.__topbins.useGame.getState(); return { phase: g.phase, outcomes: g.match.outcomes.length, used: g.match.rewindUsed, play: !!window.__topbins.live.play }; });
await page.screenshot({ path: `${out}/bo-3-rewound.png` });
console.log('failed', JSON.stringify(fail), '-> rewind', JSON.stringify(rew));
console.log('errors:', JSON.stringify(errors));
await browser.close();
