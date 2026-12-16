// Plays passages of play at phone size: swipe passes to the runners, then shoot.
// Usage: NODE_PATH=$(npm root -g) node scripts/passage-smoke.mjs [url] [outDir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const out = process.argv[3] ?? 'shots';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.addInitScript((v) => (window.__STARTS = v), process.env.STARTS ?? 'regain,throwin');
await page.goto(url);
await page.waitForTimeout(2500);
await page.click('text=Play match');
await page.waitForTimeout(500);
// Make every attack a passing move for this test.
await page.evaluate(() => {
  const { useGame } = window.__topbins;
  const m = useGame.getState().match;
  const starts = (window.__STARTS ?? 'regain,throwin').split(',');
  m.plan.moments.forEach((x, i) => ((x.start = starts[i % starts.length]), (x.mate = null)));
});
await page.screenshot({ path: `${out}/p-0-prematch.png` });
await page.click('text=Kick off');
const nMoves = Number(process.env.MOVES ?? 2);
for (let mv = 0; mv < nMoves; mv++) {
  await page.waitForSelector('.next-moment.ready', { timeout: 15000 });
  await page.screenshot({ path: `${out}/p-${mv}-interlude.png` });
  await page.click('.next-moment .btn');
  for (let step = 0; step < 5; step++) {
    await page.waitForFunction(() => window.__topbins.useGame.getState().phase === 'aim', null, { timeout: 15000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/p-${mv}-${step}-aim0.png` });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/p-${mv}-${step}-aim.png` });
    await page.waitForFunction(() => !window.__topbins.live.dribbleFrom, null, { timeout: 5000 });
    const info = await page.evaluate(() => {
      const { useGame } = window.__topbins;
      const s = useGame.getState();
      const st = s.setup;
      const yawTo = (x, z) => {
        const d = { x: x - st.ball.x, z: z - st.ball.z };
        return Math.atan2(st.toGoal.x * d.z - st.toGoal.z * d.x, st.toGoal.x * d.x + st.toGoal.z * d.z);
      };
      if (st.receive === 'control') {
        // Pass to a runner, preferring you if you're making a run.
        const mates = st.movers.filter((m) => m.role === 'mate');
        const m = mates.find((x) => x.you) ?? mates[0];
        const youK = m.you ? 0 : -1;
        const d = Math.hypot(m.to.x - st.ball.x, m.to.z - st.ball.z);
        const power = Math.min(1, Math.max(0, (9 + d * 0.35 - st.speed[0]) / (st.speed[1] - st.speed[0])));
        s.releaseAim(yawTo(m.to.x, m.to.z), power);
        useGame.getState().strike(useGame.getState().sweet);
        return { kind: 'pass', to: youK >= 0 ? 'YOU' : `#${m.num}`, from: s.cast.hero.name, ids: st.movers.map((x) => x.id).join(',') };
      }
      s.releaseAim(yawTo(st.ball.x > 0 ? -2.4 : 2.4, 0), 0.75);
      useGame.getState().strike(useGame.getState().sweet);
      return { kind: 'shot', by: s.cast.hero.name, type: st.type };
    });
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${out}/p-${mv}-${step}-flight.png` });
    const next = await page.waitForFunction(
      () => {
        const s = window.__topbins.useGame.getState();
        return s.phase === 'summary' ? 'end' : s.phase === 'aim' && s.record === null && s.passage && s.passage.done > 0 ? 'step' : false;
      },
      null,
      { timeout: 30000, polling: 100 },
    );
    const v = await next.jsonValue();
    const label = await page.evaluate(() => window.__topbins.useGame.getState().banner?.label ?? '(next step)');
    console.log('move', mv, 'step', step, JSON.stringify(info), '->', v, label);
    if (v === 'end') break;
  }
  await page.screenshot({ path: `${out}/p-${mv}-summary.png` });
  await page.click('text=Continue');
}
console.log('errors:', errors);
await browser.close();
