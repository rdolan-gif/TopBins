// Plays one of each match moment at phone size and screenshots aim / action / outcome.
// Usage: NODE_PATH=$(npm root -g) node scripts/moments-smoke.mjs [url] [outDir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const out = process.argv[3] ?? 'shots';
const types = (process.env.TYPES ?? 'penalty,edge,oneOnOne,corner,header,volley,pass').split(',');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url);
await page.waitForTimeout(2000);
for (const type of types) {
  await page.evaluate((t) => window.__topbins.useGame.getState().setPractice(t, 1), type);
  await page.waitForTimeout(1600);
  // Find an aim that scores (or assists), like a decent player would.
  const found = await page.evaluate(() => {
    const { useGame, simulateShot } = window.__topbins;
    const s = useGame.getState();
    const st = s.setup;
    const D = Math.PI / 180;
    for (let yaw = -14; yaw <= 14; yaw += 1)
      for (let el = -10; el <= 28; el += 1.5) {
        const inp = { yaw: yaw * D, elev: el * D, contact: s.contact, power: st.sweet.center, elapsed: 0.6 };
        if (st.controls === 'timing') inp.timing = st.cross.idealT;
        const r = simulateShot(st, inp);
        if (r.result.isGoal || r.result.assist) {
          useGame.setState({ yaw: inp.yaw, elev: inp.elev });
          window.__topbins.live.aimDirty = true;
          return { yaw, el, label: r.result.label };
        }
      }
    return null;
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${type}-1-aim.png` });
  const ctrl = await page.evaluate(() => window.__topbins.useGame.getState().setup.controls);
  if (ctrl === 'timing') {
    await page.evaluate(() => window.__topbins.useGame.getState().startPower());
    // Tap at the perfect moment.
    await page.waitForFunction(() => {
      const { useGame, live } = window.__topbins;
      const s = useGame.getState();
      if (live.t >= s.setup.cross.idealT - 0.004) {
        s.tapTiming();
        return true;
      }
      return false;
    }, null, { polling: 'raf', timeout: 15000 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${out}/${type}-2-action.png` });
  } else {
    await page.evaluate(() => {
      const { useGame } = window.__topbins;
      const s = useGame.getState();
      s.startPower();
      useGame.getState().lockPower(s.setup.sweet.center);
    });
    await page.waitForTimeout(type === 'corner' || type === 'pass' ? 1700 : 1100);
    await page.screenshot({ path: `${out}/${type}-2-action.png` });
  }
  await page.waitForFunction(() => ['result', 'replay', 'summary'].includes(window.__topbins.useGame.getState().phase), null, { timeout: 20000 });
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/${type}-3-result.png` });
  const res = await page.evaluate(() => window.__topbins.useGame.getState().banner);
  console.log(type, JSON.stringify(found), '->', res?.label, res?.lines?.join(' | '));
  await page.waitForFunction(() => window.__topbins.useGame.getState().phase === 'summary', null, { timeout: 20000 }).catch(() => {});
}
console.log('errors:', errors);
await browser.close();
