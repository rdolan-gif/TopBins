// The goal moment in a match, at phone size: a move played out in the engine, a shot searched for
// a goal, then the boards, the objective panel (big, then tucked away), teammates running to the
// scorer, and the looping replay's camera angles.
// Usage: NODE_PATH=$(npm root -g) node scripts/goal-smoke.mjs [url] [outDir]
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
await page.evaluate(() => window.__topbins.useGame.getState().match.plan.moments.forEach((x) => ((x.start = 'press'), (x.mate = null))));
await page.click('text=Kick off');
let scored = false;
for (let ch = 0; ch < 3 && !scored; ch++) {
  await page.waitForSelector('.next-moment.ready', { timeout: 20000 });
  await page.click('.next-moment .btn');
  for (let d = 0; d < 8; d++) {
    const at = await page
      .waitForFunction(() => {
        const s = window.__topbins.useGame.getState();
        return ['aim', 'summary', 'celebrate'].includes(s.phase) ? s.phase : false;
      }, null, { timeout: 30000, polling: 100 })
      .then((h) => h.jsonValue());
    if (at !== 'aim') break;
    await page.waitForTimeout(300);
    const what = await page.evaluate(() => {
      const { useGame, live, simulateShot, sweetSpot, Play } = window.__topbins;
      const s = useGame.getState();
      const st = s.setup;
      const play = live.play;
      const b = st.ball;
      const rel = (g, dx, dz) => Math.atan2(g.x * dz - g.z * dx, g.x * dx + g.z * dz);
      if (Math.hypot(b.x, b.z) < 30) {
        // Find a goal from here with the shot sim, then pull back that way.
        const shot = Play.shotSetup(play);
        for (const power of [0.75, 0.9, 0.6])
          for (let yaw = -14; yaw <= 14; yaw += 1) {
            const y = (yaw * Math.PI) / 180;
            const sw = sweetSpot(shot, y, power);
            const r = simulateShot(shot, { yaw: y, elev: 0, contact: sw, power, sweet: sw, sweetR: 0.2 });
            if (r.result.isGoal) {
              const c = Math.cos(y);
              const sn = Math.sin(y);
              const g = shot.toGoal;
              const dir = { x: g.x * c - g.z * sn, z: g.x * sn + g.z * c };
              const yy = rel(st.toGoal, dir.x, dir.z);
              const isShot = Play.aimsAtGoal(play, st, yy);
              s.releaseAim(yy, power);
              const after = useGame.getState().setup.type;
              useGame.getState().strike(useGame.getState().sweet);
              return `shot yaw=${yy.toFixed(2)} aims=${isShot} setup=${after} ball=${b.x.toFixed(1)},${b.z.toFixed(1)} dir=${dir.x.toFixed(2)},${dir.z.toFixed(2)}`;
            }
          }
      }
      const them = play.players.filter((p) => p.side !== 'us');
      const mates = play.players.filter((p) => p.side === 'us' && p.id !== play.owner);
      const room = (p) => Math.min(...them.map((q) => Math.hypot(q.x - p.x, q.z - p.z))) - p.z * 0.2;
      const m = mates.reduce((a, p) => (room(p) > room(a) ? p : a));
      const dd = Math.hypot(m.x - b.x, m.z - b.z);
      s.releaseAim(rel(st.toGoal, m.x - b.x, m.z - b.z), Math.min(1, Math.max(0, (8 + dd * 0.38 - st.speed[0]) / (st.speed[1] - st.speed[0]))));
      useGame.getState().strike(useGame.getState().sweet);
      return 'pass';
    });
    console.log('chance', ch, 'decision', d, what);
    if (what.startsWith('shot')) {
      const got = await page
        .waitForFunction(() => {
          const s = window.__topbins.useGame.getState();
          return s.phase === 'celebrate' || s.phase === 'summary' || s.phase === 'replay' ? s.phase : false;
        }, null, { timeout: 20000, polling: 50 })
        .then((h) => h.jsonValue())
        .catch(async () => {
          const st = await page.evaluate(() => {
            const { useGame, live } = window.__topbins;
            const s = useGame.getState();
            return { phase: s.phase, rec: !!s.record, t: live.t, runT: live.runT, dur: s.record?.duration, goal: s.record?.result.label };
          });
          console.log('STUCK', JSON.stringify(st), errors.slice(0, 3));
          return 'stuck';
        });
      const lab = await page.evaluate(() => window.__topbins.useGame.getState().banner?.label + ' ' + window.__topbins.useGame.getState().phase);
      console.log('after shot:', got, lab);
      if (got === 'celebrate' || got === 'replay') {
        scored = true;
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${out}/g-1-panel-big.png` });
        await page.waitForTimeout(1300);
        await page.screenshot({ path: `${out}/g-2-teammates.png` });
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${out}/g-3-panel-small.png` });
        for (let a = 0; a < 3; a++) {
          await page.waitForFunction((a) => window.__topbins.live.replayAngle === a && window.__topbins.useGame.getState().phase === 'replay', a, { timeout: 20000 });
          await page.waitForTimeout(1200);
          await page.screenshot({ path: `${out}/g-4-replay-${a}.png` });
        }
      }
      break;
    }
  }
  if (!scored) {
    await page.waitForFunction(() => window.__topbins.useGame.getState().phase === 'summary', null, { timeout: 20000 });
    await page.click('text=Continue');
  }
}
console.log('scored:', scored, 'errors:', errors);
await browser.close();
