// Phone-sized smoke run: loads the game, plays one kick, saves screenshots.
// Usage: node scripts/smoke.mjs [url] [outDir]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // preinstalled globally; run with NODE_PATH=$(npm root -g)
const url = process.argv[2] ?? 'http://127.0.0.1:5173/';
const out = process.argv[3] ?? 'shots';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(url);
await page.waitForTimeout(2500);
await page.screenshot({ path: `${out}/01-aim.png` });
const seed = Number(process.env.SEED ?? 0);
const act = process.env.ACT ?? 'goal';
await page.evaluate(({ seed, act }) => {
  const { useGame } = window.__topbins;
  useGame.getState().setPractice('freekick', 1);
  if (seed) {
    useGame.setState({ seed });
    useGame.getState().retryKick();
  }
}, { seed, act });
await page.waitForTimeout(300);
await page.screenshot({ path: `${out}/02-aim.png` });
// Tap contact on the ball widget, start the meter.
const bw = await page.locator('.ballface').boundingBox();
await page.mouse.click(bw.x + bw.width * 0.75, bw.y + bw.height * 0.6);
await page.locator('.strike').dispatchEvent('pointerdown');
await page.waitForTimeout(400);
await page.screenshot({ path: `${out}/03-power.png` });
// Optionally search for an aim that produces the wanted tier (ACT=topbins|goal|saved|post|any).
const found = await page.evaluate((act) => {
  const { useGame, simulateShot } = window.__topbins;
  const s = useGame.getState();
  if (act !== 'any') {
    const D = Math.PI / 180;
    const want = act === 'goal' ? ['goal', 'topbins', 'screamer'] : act === 'topbins' ? ['topbins', 'screamer'] : [act];
    for (const cx of [0.7, -0.7, 0.4, -0.4, 0]) {
      for (let yaw = -16; yaw <= 16; yaw += 1) {
        for (let el = 6; el <= 24; el += 1) {
          const inp = { yaw: yaw * D, elev: el * D, contact: { x: cx, y: -0.2 }, power: s.setup.sweet.center };
          const r = simulateShot(s.setup, inp);
          if (want.includes(r.result.tier)) {
            useGame.setState({ yaw: inp.yaw, elev: inp.elev, contact: inp.contact });
            return { yaw, el, cx, tier: r.result.tier };
          }
        }
      }
    }
  }
  return null;
}, act);
console.log('aim search:', JSON.stringify(found));
await page.evaluate(() => (window.__topbins.live.aimDirty = true));
await page.waitForTimeout(200);
await page.screenshot({ path: `${out}/04-aimed.png` });
await page.evaluate(() => {
  const { useGame } = window.__topbins;
  const s = useGame.getState();
  s.lockPower(s.setup.sweet.center);
});
const stamps = (process.env.STAMPS ?? '300,900,1300,1900,2600,3600,5000,7000').split(',').map(Number);
let last = 0;
for (const [i, t] of stamps.entries()) {
  await page.waitForTimeout(t - last);
  last = t;
  await page.screenshot({ path: `${out}/1${i}-t${t}.png` });
}
const res = await page.evaluate(() => {
  const s = window.__topbins.useGame.getState();
  return { phase: s.phase, result: s.record?.result, banner: s.banner };
});
console.log(JSON.stringify(res, null, 1));
console.log('errors:', errors);
await browser.close();
