// Drag controls at phone size: pull back (real pointer events in the page), the close-up of the
// ball, a tap, and the result. Runs a practice free kick, an edge shot and a passage.
// Usage: NODE_PATH=$(npm root -g) node scripts/drag-smoke.mjs [url] [outDir]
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

/** Pull back from (x, y) by (dx, dy) pixels, in steps, then let go. */
async function pull(dx, dy) {
  await page.evaluate(
    async ({ dx, dy }) => {
      const el = document.querySelector('.gesture');
      const x0 = innerWidth / 2;
      const y0 = innerHeight * 0.55;
      const ev = (type, x, y) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, clientX: x, clientY: y, pointerType: 'touch', isPrimary: true }));
      ev('pointerdown', x0, y0);
      for (let i = 1; i <= 8; i++) {
        ev('pointermove', x0 + (dx * i) / 8, y0 + (dy * i) / 8);
        await new Promise((r) => setTimeout(r, 20));
      }
      ev('pointerup', x0 + dx, y0 + dy);
    },
    { dx, dy },
  );
}

/** Tap the close-up ball at (u, v) on its face (unit disc: +u right, +v up). */
async function tapBall(u, v) {
  return page.evaluate(
    ({ u, v }) => {
      const { useGame, live } = window.__topbins;
      const s = useGame.getState();
      const cam = live.camera;
      const V = cam.position.constructor;
      const B = s.setup.ball;
      const c = new V(B.x, B.y, B.z).project(cam);
      const e = new V(B.x, B.y + 0.15, B.z).project(cam);
      const R = Math.abs(e.y - c.y) * innerHeight * 0.5;
      const x = ((c.x + 1) / 2) * innerWidth + u * R * 0.8;
      const y = ((1 - c.y) / 2) * innerHeight - v * R * 0.8;
      const el = document.querySelector('.gesture');
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 8, clientX: x, clientY: y, pointerType: 'touch', isPrimary: true }));
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 8, clientX: x, clientY: y, pointerType: 'touch', isPrimary: true }));
      return { R: Math.round(R), phase: useGame.getState().phase, contact: useGame.getState().contact, sweet: s.sweet };
    },
    { u, v },
  );
}

const phase = () => page.evaluate(() => window.__topbins.useGame.getState().phase);

async function kick(name, dx, dy, u, v) {
  await page.waitForFunction(() => window.__topbins.useGame.getState().phase === 'aim', null, { timeout: 20000 });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/d-${name}-0-aim.png` });
  // Hold mid-pull for a screenshot of the arrow.
  await page.evaluate(() => {
    const el = document.querySelector('.gesture');
    const x0 = innerWidth / 2;
    const y0 = innerHeight * 0.55;
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 6, clientX: x0, clientY: y0, pointerType: 'touch' }));
    el.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 6, clientX: x0 + 10, clientY: y0 + 150, pointerType: 'touch' }));
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${out}/d-${name}-1-pull.png` });
  await page.evaluate(() => {
    const el = document.querySelector('.gesture');
    el.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 6, pointerType: 'touch' }));
    window.__topbins.live.pulling = false;
  });
  await pull(dx, dy);
  await page.waitForTimeout(700);
  const p1 = await phase();
  await page.screenshot({ path: `${out}/d-${name}-2-closeup.png` });
  const tap = await tapBall(u, v);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/d-${name}-3-strike.png` });
  await page.waitForTimeout(900);
  await page.screenshot({ path: `${out}/d-${name}-4-flight.png` });
  const end = await page
    .waitForFunction(
      () => {
        const s = window.__topbins.useGame.getState();
        return ['summary', 'celebrate', 'replay'].includes(s.phase) || (s.phase === 'aim' && s.passage && s.record === null) ? s.phase : false;
      },
      null,
      { timeout: 30000, polling: 100 },
    )
    .then((h) => h.jsonValue())
    .catch(() => 'timeout');
  const r = await page.evaluate(() => {
    const s = window.__topbins.useGame.getState();
    return { banner: s.banner?.label, perfect: s.perfect, power: s.power?.toFixed(2), yaw: s.yaw?.toFixed(2) };
  });
  console.log(name, 'after pull:', p1, 'tap:', JSON.stringify(tap), '->', end, JSON.stringify(r));
}

// Practice: free kick and edge of the box.
for (const mode of ['freekick', 'edge']) {
  await page.evaluate((mode) => window.__topbins.useGame.getState().setPractice(mode, 1), mode);
  await kick(mode, 0, 170, 0.1, -0.35);
  await page.evaluate(() => window.__topbins.useGame.getState().goHome());
  await page.waitForTimeout(500);
}
console.log('errors:', errors);
await browser.close();
