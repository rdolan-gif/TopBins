// Real pointer swipes at phone size: from the ball, curling into a top corner / into a runner.
// Usage: NODE_PATH=$(npm root -g) node scripts/swipe-smoke.mjs [url] [outDir]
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
await page.waitForTimeout(1500);
const project = (x, y, z) =>
  page.evaluate(([x, y, z]) => {
    const cam = window.__topbins.live.camera;
    const v = new cam.position.constructor(x, y, z).project(cam);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }, [x, y, z]);
for (const [type, seed] of [['edge', 11], ['oneOnOne', 12], ['pass', 13]]) {
  await page.evaluate(([t, sd]) => {
    const { useGame } = window.__topbins;
    useGame.getState().setPractice(t, 1);
  }, [type, seed]);
  await page.waitForTimeout(1300);
  const s = await page.evaluate(() => {
    const st = window.__topbins.useGame.getState().setup;
    return { ball: st.ball, mate: st.movers.find((m) => m.role === 'mate')?.to ?? null };
  });
  const a = await project(s.ball.x, s.ball.y, s.ball.z);
  const target = type === 'pass' ? await project(s.mate.x, 0, s.mate.z) : await project(s.ball.x > 0 ? -2.9 : 2.9, 2.1, 0);
  // A curved swipe: bow out to one side, finish on the target. ~250 ms.
  const bow = type === 'pass' ? 0 : (s.ball.x > 0 ? 1 : -1) * 55;
  // Dispatch the swipe inside the page with ~20 ms between points, like a real thumb (~200 ms).
  await page.evaluate(async ([a, target, bow]) => {
    const el = document.querySelector('.gesture');
    const fire = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 7, bubbles: true, isPrimary: true, pointerType: 'touch' }));
    fire('pointerdown', a.x, a.y);
    const N = 10;
    for (let i = 1; i <= N; i++) {
      await new Promise((r) => setTimeout(r, 20));
      const u = i / N;
      fire('pointermove', a.x + (target.x - a.x) * u + Math.sin(u * Math.PI) * bow, a.y + (target.y - a.y) * u);
    }
    fire('pointerup', target.x, target.y);
  }, [a, target, bow]);
  await page.screenshot({ path: `${out}/swipe-${type}-1.png` });
  await page.waitForTimeout(type === 'pass' ? 1800 : 1000);
  await page.screenshot({ path: `${out}/swipe-${type}-2.png` });
  await page.waitForFunction(() => ['result', 'celebrate', 'replay', 'summary'].includes(window.__topbins.useGame.getState().phase), null, { timeout: 20000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/swipe-${type}-3.png` });
  const r = await page.evaluate(() => {
    const s = window.__topbins.useGame.getState();
    return { label: s.record?.result.label, crossing: s.record?.result.crossing, contact: s.contact, power: s.record?.launch.speed };
  });
  console.log(type, JSON.stringify(r));
}
console.log('errors:', errors);
await browser.close();
