// Plays the tutorial match (used by career-smoke.mjs): aims through the store, but strikes by
// tapping the sweet-spot marker on screen, and screenshots each new tip from the gaffer.
export async function playTutorial(page, out) {
  const seen = new Set();
  const snapTip = async () => {
    const tip = await page.evaluate(() => document.querySelector('.coach .coach-text')?.textContent ?? '');
    if (tip && !seen.has(tip)) {
      seen.add(tip);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${out}/t-tip-${seen.size}.png` });
      console.log('gaffer:', tip.slice(0, 70));
    }
  };
  await page.click('text=Kick off');
  for (let ch = 0; ch < 3; ch++) {
    await page.waitForSelector('.next-moment.ready', { timeout: 30000 });
    await page.click('.next-moment .btn');
    for (let step = 0; step < 40; step++) {
      const at = await page
        .waitForFunction(
          () => {
            const p = window.__topbins.useGame.getState().phase;
            return ['aim', 'contact', 'celebrate', 'summary', 'replay'].includes(p) ? p : false;
          },
          null,
          { timeout: 40000, polling: 100 },
        )
        .then((h) => h.jsonValue());
      await page.waitForTimeout(500);
      await snapTip();
      if (at === 'aim') {
        await page.evaluate(() => {
          const { useGame, live } = window.__topbins;
          const s = useGame.getState();
          const st = s.setup;
          const b = st.ball;
          const yawTo = (x, z) => {
            const dd = { x: x - b.x, z: z - b.z };
            return Math.atan2(st.toGoal.x * dd.z - st.toGoal.z * dd.x, st.toGoal.x * dd.x + st.toGoal.z * dd.z);
          };
          const play = live.play;
          if (!play || Math.hypot(b.x, b.z) < 24) return s.releaseAim(yawTo(b.x > 0 ? -3 : 3, 0), 0.78);
          const them = play.players.filter((p) => p.side !== 'us');
          const mates = play.players.filter((p) => p.side === 'us' && p.id !== play.owner);
          const room = (p) => Math.min(...them.map((q) => Math.hypot(q.x - p.x, q.z - p.z))) - p.z * 0.15;
          const m = mates.reduce((a, p) => (room(p) > room(a) ? p : a));
          const dist = Math.hypot(m.x - b.x, m.z - b.z);
          s.releaseAim(yawTo(m.x, m.z), Math.min(1, Math.max(0, (8 + dist * 0.38 - st.speed[0]) / (st.speed[1] - st.speed[0]))));
        });
      } else if (at === 'contact') {
        // Tap the glowing ring, like a player following the gaffer.
        const box = await page.waitForSelector('.sweet-marker', { timeout: 5000 }).then((h) => h.boundingBox());
        await page.waitForTimeout(150);
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForTimeout(300);
        const perfect = await page.evaluate(() => window.__topbins.useGame.getState().record?.launch?.perfect ?? window.__topbins.useGame.getState().perfect);
        console.log('  tapped sweet spot, perfect:', JSON.stringify(perfect));
      } else {
        if (at === 'celebrate') await page.waitForFunction(() => ['summary', 'replay'].includes(window.__topbins.useGame.getState().phase), null, { timeout: 30000 });
        await page.waitForTimeout(300);
        await snapTip();
        const label = await page.evaluate(() => window.__topbins.useGame.getState().banner?.label);
        console.log('attack', ch, 'ended:', label);
        await page.click('text=Continue');
        break;
      }
    }
  }
  await page.waitForFunction(() => window.__topbins.useGame.getState().screen === 'fulltime', null, { timeout: 30000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/t-9-fulltime.png` });
  const k = await page.evaluate(() => ({ tutorial: window.__topbins.useCareer.getState().tutorial, played: window.__topbins.useCareer.getState().log.length }));
  console.log('after tutorial', JSON.stringify(k));
}
