import { describe, expect, it } from 'vitest';
import { generateMoment } from './moments';
import { simulateShot, solveAim } from './shot';

describe('swipe shots', () => {
  it('the ball goes where you drew it, with or without curl', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = generateMoment(seed % 2 ? 'edge' : 'oneOnOne', seed, 0.2);
      for (const curl of [-0.8, 0, 0.8]) {
        const target = { x: 2.6 * (seed % 3 === 0 ? -1 : 1), y: 1.9, z: 0 };
        const contact = { x: curl, y: 0.35 }; // swipes are struck with a touch of topspin (no accidental knuckleballs)
        const { yaw, elev } = solveAim(s, target, s.sweet.center, contact);
        // A clean strike (in the sweet band), defenders and keeper removed to check pure accuracy.
        const clean = { ...s, movers: [], keeper: { ...s.keeper, x0: 40 }, rush: undefined };
        const r = simulateShot(clean, { yaw, elev, contact, power: s.sweet.center, elapsed: 0 });
        expect(r.result.crossing, `seed ${seed} curl ${curl}`).not.toBeNull();
        expect(Math.abs(r.result.crossing!.x - target.x)).toBeLessThan(0.25);
        expect(Math.abs(r.result.crossing!.y - target.y)).toBeLessThan(0.25);
      }
    }
  });

  it('a through ball swiped into the runner finds him', () => {
    let assists = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = generateMoment('pass', seed, 0);
      const mate = s.movers.find((m) => m.role === 'mate')!;
      const { yaw, elev } = solveAim(s, { x: mate.to.x, y: 0, z: mate.to.z }, s.sweet.center, { x: 0, y: 0 }, true);
      const r = simulateShot(s, { yaw, elev, contact: { x: 0, y: 0 }, power: s.sweet.center });
      if (r.result.contactT >= 0) assists++;
    }
    expect(assists).toBeGreaterThanOrEqual(8);
  });
});
