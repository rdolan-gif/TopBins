import { describe, expect, it } from 'vitest';
import { stepBall } from './ball';
import { DT } from './constants';
import { generateMoment } from './moments';
import { firstStep } from './passage';
import { ShotSetup, simulateShot, strikeLaunch, sweetSpot, yawDir } from './shot';

/** Fly a strike: apex height, where it first lands, and how far it bent off its starting line. */
function fly(setup: ShotSetup, contact: { x: number; y: number }, power: number) {
  const L = strikeLaunch(setup, { yaw: 0, elev: 0, contact, power, sweet: contact, sweetR: 1 });
  const b = { p: { ...L.ball.p }, v: { ...L.ball.v }, w: { ...L.ball.w } };
  const d0 = yawDir(setup.toGoal, 0);
  const right = { x: -d0.z, z: d0.x };
  let apex = 0;
  let land = -1;
  let t = 0;
  let side = 0;
  while (t < 2) {
    stepBall(b, t, null);
    t += DT;
    apex = Math.max(apex, b.p.y);
    if (land < 0 && t > 0.05 && b.p.y < 0.2) land = Math.hypot(b.p.x - setup.ball.x, b.p.z - setup.ball.z);
    side = (b.p.x - setup.ball.x) * right.x + (b.p.z - setup.ball.z) * right.z;
  }
  return { apex, land, side };
}

describe('contact physics (drag controls)', () => {
  const s = generateMoment('edge', 5, 0.2);

  it('every scenario but headers and volleys uses the new controls, with no countdown', () => {
    for (const t of ['freekick', 'penalty', 'edge', 'oneOnOne', 'corner', 'pass'] as const) {
      const m = generateMoment(t, 3, 0.3);
      expect(m.controls).toBe('drag');
      expect(m.window).toBeNull();
    }
    expect(generateMoment('header', 3, 0.3).controls).toBe('timing');
  });

  it('low on the ball lifts it; the top drives it into the ground', () => {
    const low = fly(s, { x: 0, y: -0.6 }, 0.6);
    const mid = fly(s, { x: 0, y: 0 }, 0.6);
    const top = fly(s, { x: 0, y: 0.4 }, 0.6);
    expect(low.apex).toBeGreaterThan(mid.apex + 2);
    expect(top.apex).toBeLessThan(1); // a bounce off the turf, not a lofted ball
  });

  it('striking one side curls it the other way', () => {
    const right = fly(s, { x: 0.5, y: -0.2 }, 0.7);
    const left = fly(s, { x: -0.5, y: -0.2 }, 0.7);
    expect(right.side).toBeLessThan(-1);
    expect(left.side).toBeGreaterThan(1);
  });

  it('the sweet spot for a shot finds the goal; a perfect strike scores more than a scuffed one', () => {
    let perfectGoals = 0;
    let scuffGoals = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const m = generateMoment('edge', seed, 0.1);
      const yaw = (seed % 2 ? 1 : -1) * 0.05;
      const sw = sweetSpot(m, yaw, 0.75);
      const good = simulateShot(m, { yaw, elev: 0, contact: sw, power: 0.75, sweet: sw, sweetR: 0.16 });
      const bad = simulateShot(m, { yaw, elev: 0, contact: { x: sw.x + 0.5, y: sw.y + 0.45 }, power: 0.75, sweet: sw, sweetR: 0.16 });
      expect(good.launch.perfect).toBe(true);
      expect(bad.launch.perfect).toBe(false);
      if (good.result.isGoal || good.result.tier === 'saved' || good.result.tier === 'post') perfectGoals++;
      if (bad.result.isGoal || bad.result.tier === 'saved' || bad.result.tier === 'post') scuffGoals++;
    }
    expect(perfectGoals).toBeGreaterThan(scuffGoals);
    expect(perfectGoals).toBeGreaterThanOrEqual(10); // on target
  });

  it('a pass aimed at a teammate with the sweet-spot contact usually reaches him', () => {
    let found = 0;
    let n = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const st = firstStep('regain', seed, 0.2, 2);
      for (const m of st.movers.filter((x) => x.role === 'mate')) {
        n++;
        const d = { x: m.to.x - st.ball.x, z: m.to.z - st.ball.z };
        const yaw = Math.atan2(st.toGoal.x * d.z - st.toGoal.z * d.x, st.toGoal.x * d.x + st.toGoal.z * d.z);
        const dist = Math.hypot(d.x, d.z);
        const power = Math.min(1, Math.max(0, (9 + dist * 0.35 - st.speed[0]) / (st.speed[1] - st.speed[0])));
        const sw = sweetSpot(st, yaw, power);
        const r = simulateShot(st, { yaw, elev: 0, contact: sw, power, sweet: sw, sweetR: 0.16 });
        if (r.result.received) found++;
      }
    }
    expect(found / n).toBeGreaterThan(0.6);
  });
});
