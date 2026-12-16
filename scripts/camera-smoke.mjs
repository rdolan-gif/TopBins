// Look around while picking a pass, at phone size: one finger away from the ball pans, two fingers
// pinch-zoom, and a pull from the ball still aims.
// Usage: NODE_PATH=$(npm root -g) node scripts/camera-smoke.mjs [url] [outDir]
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
await page.evaluate(() => window.__topbins.useGame.getState().match.plan.moments.forEach((x) => ((x.start = 'regain'), (x.mate = null))));
await page.click('text=Kick off');
await page.waitForSelector('.next-moment.ready', { timeout: 20000 });
await page.click('.next-moment .btn');
await page.waitForFunction(() => window.__topbins.useGame.getState().phase === 'aim', null, { timeout: 30000 });
await page.waitForTimeout(1200);
await page.screenshot({ path: `${out}/c-0-default.png` });
const cdp = await page.context().newCDPSession(page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
const cam = () => page.evaluate(() => { const l = window.__topbins.live; return { orbit: { ...l.camOrbit }, zoom: l.camZoom, phase: window.__topbins.useGame.getState().phase }; });
const ballXY = () => page.evaluate(() => {
  const { live, useGame } = window.__topbins; const B = useGame.getState().setup.ball;
  const v = live.camera.position.clone(); v.set(B.x, B.y, B.z).project(live.camera);
  return [((v.x + 1) / 2) * 390, ((1 - v.y) / 2) * 844];
});
// One finger away from the ball, dragging across: the camera swings round the ball.
const before = await ballXY();
await touch('touchStart', [[60, 200]]);
for (let i = 1; i <= 10; i++) await touch('touchMove', [[60 + i * 14, 200]]);
await touch('touchEnd', []);
await page.waitForTimeout(1200);
console.log('after orbit', JSON.stringify(await cam()), 'ball on screen', before.map(Math.round), '->', (await ballXY()).map(Math.round));
await page.screenshot({ path: `${out}/c-1-orbit.png` });
// ...and dragging down tilts it.
await touch('touchStart', [[60, 200]]);
for (let i = 1; i <= 10; i++) await touch('touchMove', [[60, 200 + i * 20]]);
await touch('touchEnd', []);
await page.waitForTimeout(1200);
console.log('after tilt', JSON.stringify(await cam()));
await page.screenshot({ path: `${out}/c-1b-tilt.png` });
// Pinch out: zoom in.
await touch('touchStart', [[150, 450], [240, 450]]);
for (let i = 1; i <= 10; i++) await touch('touchMove', [[150 - i * 8, 450], [240 + i * 8, 450]]);
await touch('touchEnd', []);
await page.waitForTimeout(900);
console.log('after pinch out', JSON.stringify(await cam()));
await page.screenshot({ path: `${out}/c-2-zoomed-in.png` });
// Pinch in: zoom out.
await touch('touchStart', [[60, 450], [330, 450]]);
for (let i = 1; i <= 10; i++) await touch('touchMove', [[60 + i * 11, 450], [330 - i * 11, 450]]);
await touch('touchEnd', []);
await page.waitForTimeout(900);
console.log('after pinch in', JSON.stringify(await cam()));
await page.screenshot({ path: `${out}/c-3-zoomed-out.png` });
// Pull back from the ball: still aims.
const [bx, by] = await ballXY();
await touch('touchStart', [[bx, by]]);
for (let i = 1; i <= 10; i++) await touch('touchMove', [[bx - i * 2, by + i * 14]]);
await page.waitForTimeout(200);
await page.screenshot({ path: `${out}/c-4-pull.png` });
await touch('touchEnd', []);
await page.waitForTimeout(600);
console.log('after pull', JSON.stringify(await cam()));
console.log('errors:', JSON.stringify(errors));
await browser.close();
