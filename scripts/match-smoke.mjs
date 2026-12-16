// Plays a whole match at phone size: home -> prematch -> moments -> full time.
// Each moment is played by searching for a scoring input (like a good player would).
// Usage: NODE_PATH=$(npm root -g) node scripts/match-smoke.mjs [url] [outDir]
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
await page.screenshot({ path: `${out}/match-0-home.png` });
await page.click('text=Play match');
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/match-1-prematch.png` });
await page.click('text=Kick off');
let i = 0;
while (true) {
  const screen = await page.evaluate(() => window.__topbins.useGame.getState().screen);
  if (screen === 'fulltime') break;
  await page.waitForSelector('.next-moment.ready', { timeout: 15000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/match-2-interlude-${i}.png` });
  await page.click('.next-moment .btn');
  await page.waitForTimeout(1200);
  const score = process.env.MISS ? false : i !== 1; // miss the second moment only
  await page.screenshot({ path: `${out}/match-2b-play-${i}.png` });
  for (let step = 0; step < 6; step++) {
    await page.waitForFunction(() => !window.__topbins.live.dribbleFrom, null, { timeout: 5000 });
    const ctrl = await page.evaluate(() => window.__topbins.useGame.getState().setup.controls);
    if (ctrl === 'drag') {
      // Search pull-backs (yaw, power) with a sweet-spot tap for one that does what we want.
      await page.evaluate((score) => {
        const { useGame, simulateShot, sweetSpot } = window.__topbins;
        const s = useGame.getState();
        const st = s.setup;
        const D = Math.PI / 180;
        const want = (r) => (st.receive === 'control' ? !!r.result.received : r.result.isGoal || r.result.assist) === (st.receive === 'control' ? true : score);
        let pick = { yaw: 0, power: 0.6 };
        outer: for (const power of [0.6, 0.75, 0.45, 0.9, 0.3])
          for (let yaw = -40; yaw <= 40; yaw += 2) {
            const sw = sweetSpot(st, yaw * D, power);
            const r = simulateShot(st, { yaw: yaw * D, elev: 0, contact: sw, power, sweet: sw, sweetR: s.sweetR });
            if (want(r)) {
              pick = { yaw: yaw * D, power };
              break outer;
            }
          }
        s.releaseAim(pick.yaw, pick.power);
        useGame.getState().strike(useGame.getState().sweet);
      }, score);
    } else {
      await page.evaluate((score) => {
        const { useGame, simulateShot } = window.__topbins;
        const s = useGame.getState();
        const st = s.setup;
        const D = Math.PI / 180;
        for (let yaw = -14; yaw <= 14; yaw += 1)
          for (let el = -10; el <= 28; el += 1.5) {
            const inp = { yaw: yaw * D, elev: el * D, contact: s.contact, power: st.sweet.center, elapsed: 0.5 };
            if (st.controls === 'timing') inp.timing = st.cross.idealT;
            const r = simulateShot(st, inp);
            if ((r.result.isGoal || r.result.assist) === score) {
              useGame.setState({ yaw: inp.yaw, elev: inp.elev });
              return;
            }
          }
      }, score);
      if (ctrl === 'timing') {
        await page.evaluate(() => window.__topbins.useGame.getState().startPower());
        await page.waitForFunction(() => {
          const { useGame, live } = window.__topbins;
          const s = useGame.getState();
          if (live.t >= s.setup.cross.idealT - 0.004) {
            s.tapTiming();
            return true;
          }
          return false;
        }, null, { polling: 'raf', timeout: 15000 });
      }
    }
    const v = await (
      await page.waitForFunction(
        (step) => {
          const s = window.__topbins.useGame.getState();
          if (s.phase === 'celebrate' || s.phase === 'summary' || s.phase === 'replay') return 'end';
          if (s.phase === 'result' && s.record && !s.record.result.received) return 'end';
          return s.phase === 'aim' && s.record === null && s.passage && s.passage.done > step ? 'step' : false;
        },
        step,
        { timeout: 30000, polling: 100 },
      )
    ).jsonValue();
    if (v === 'end') break;
    await page.waitForTimeout(600);
  }
  // Wait for a celebration if there is one, then the summary.
  const cel = await page.waitForFunction(() => window.__topbins.useGame.getState().phase === 'celebrate', null, { timeout: 9000 }).then(() => true).catch(() => false);
  if (cel) {
    await page.waitForTimeout(1900);
    await page.screenshot({ path: `${out}/match-3-celebrate-${i}.png` });
  }
  await page.waitForFunction(() => window.__topbins.useGame.getState().phase === 'summary', null, { timeout: 30000 });
  await page.screenshot({ path: `${out}/match-4-summary-${i}.png` });
  const b = await page.evaluate(() => window.__topbins.useGame.getState().banner?.label);
  console.log('moment', i, b);
  await page.click('text=Continue');
  i++;
}
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/match-5-fulltime.png` });
console.log('errors:', errors);
await browser.close();
