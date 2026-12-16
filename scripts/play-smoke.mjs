// Open play in the match engine, at phone size: each chance runs as one continuous mini-match.
// At every decision: shoot if in range, otherwise pass to the teammate with the most room.
// Usage: NODE_PATH=$(npm root -g) node scripts/play-smoke.mjs [url] [outDir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const out = process.argv[3] ?? 'shots';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.addInitScript((v) => (window.__STARTS = v), process.env.STARTS ?? 'counter,regain,throwin,press');
await page.goto(url);
await page.waitForTimeout(2500);
// Past the title screen: a career at a pub, tutorial done, on the hub (__skipToHub).
await page.evaluate(() => {
  const { useCareer, useGame } = window.__topbins;
  if (!useCareer.getState().begun) useCareer.getState().begin('Red Lion');
  useCareer.getState().finishTutorial();
  useGame.getState().openHub('home');
});
await page.waitForTimeout(300);
await page.click('text=Play match');
await page.waitForTimeout(500);
await page.evaluate(() => {
  const m = window.__topbins.useGame.getState().match;
  const starts = window.__STARTS.split(',');
  m.plan.moments.forEach((x, i) => ((x.start = starts[i % starts.length]), (x.mate = null)));
});
await page.click('text=Kick off');
const chances = Number(process.env.CHANCES ?? 2);
for (let ch = 0; ch < chances; ch++) {
  await page.waitForSelector('.next-moment.ready', { timeout: 20000 });
  await page.click('.next-moment .btn');
  for (let d = 0; d < 8; d++) {
    const at = await page
      .waitForFunction(
        () => {
          const s = window.__topbins.useGame.getState();
          return s.phase === 'aim' || s.phase === 'summary' || s.phase === 'celebrate' ? s.phase : false;
        },
        null,
        { timeout: 30000, polling: 100 },
      )
      .then((h) => h.jsonValue());
    if (at !== 'aim') break;
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}/e-${ch}-${d}-decide.png` });
    const what = await page.evaluate(() => {
      const { useGame, live } = window.__topbins;
      const s = useGame.getState();
      const st = s.setup;
      const play = live.play;
      const yawTo = (x, z) => {
        const dd = { x: x - st.ball.x, z: z - st.ball.z };
        return Math.atan2(st.toGoal.x * dd.z - st.toGoal.z * dd.x, st.toGoal.x * dd.x + st.toGoal.z * dd.z);
      };
      const b = st.ball;
      if (Math.hypot(b.x, b.z) < 24) {
        s.releaseAim(yawTo(b.x > 0 ? -2.3 : 2.3, 0), 0.78);
        useGame.getState().strike(useGame.getState().sweet);
        return `shot from ${Math.hypot(b.x, b.z).toFixed(0)}m`;
      }
      const them = play.players.filter((p) => p.side !== 'us');
      const mates = play.players.filter((p) => p.side === 'us' && p.id !== play.owner);
      const room = (p) => Math.min(...them.map((q) => Math.hypot(q.x - p.x, q.z - p.z))) - p.z * 0.15;
      const m = mates.reduce((a, p) => (room(p) > room(a) ? p : a));
      const dist = Math.hypot(m.x - b.x, m.z - b.z);
      const power = Math.min(1, Math.max(0, (8 + dist * 0.38 - st.speed[0]) / (st.speed[1] - st.speed[0])));
      s.releaseAim(yawTo(m.x, m.z), power);
      useGame.getState().strike(useGame.getState().sweet);
      return `pass ${dist.toFixed(0)}m to #${m.num}${m.you ? ' (you)' : ''}`;
    });
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${out}/e-${ch}-${d}-live.png` });
    const after = await page.evaluate(() => {
      const { live } = window.__topbins;
      return live.play ? `${live.play.mode} t=${live.play.t.toFixed(1)} passes=${live.play.passes}` : 'shot sim';
    });
    console.log('chance', ch, 'decision', d, what, '->', after);
  }
  const end = await page
    .waitForFunction(() => ['summary'].includes(window.__topbins.useGame.getState().phase), null, { timeout: 40000, polling: 100 })
    .then(() => window.__topbins)
    .catch(() => null);
  const label = await page.evaluate(() => window.__topbins.useGame.getState().banner?.label);
  await page.screenshot({ path: `${out}/e-${ch}-end.png` });
  console.log('chance', ch, 'ended:', label);
  await page.click('text=Continue');
}
console.log('errors:', errors);
await browser.close();
