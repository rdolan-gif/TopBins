import { describe, expect, it } from 'vitest';
import { firstStep, makeSquad, passStep, pickCast, randomStart, shotStep, START_NAMES, startBall } from './passage';
import { simulateShot, solveAim } from './shot';

const pass = (s: ReturnType<typeof passStep>, target: { x: number; z: number }, power: number) => {
  const { yaw, elev } = solveAim(s, { x: target.x, y: 0, z: target.z }, power, { x: 0, y: 0.35 }, true);
  return simulateShot(s, { yaw, elev, contact: { x: 0, y: 0.35 }, power, elapsed: 0.6 });
};

describe('passages of play', () => {
  it('you are always on the ball or making a run', () => {
    for (let s = 1; s <= 50; s++) {
      const squad = makeSquad(s, 10);
      expect(squad[0].you).toBe(true);
      expect(new Set(squad.map((p) => p.number)).size).toBe(5);
      for (let carrier = 0; carrier < 5; carrier++) {
        const cast = pickCast(s, squad, carrier, 2);
        expect(cast).not.toContain(carrier);
        expect(new Set(cast).size).toBe(2);
        if (carrier !== 0) expect(cast).toContain(0);
      }
    }
  });

  it('a pass into a runner is taken down; one smashed at him is lost', () => {
    let found = 0;
    let lost = 0;
    let tries = 0;
    for (let seed = 1; seed <= 16; seed++) {
      const s = firstStep(seed % 2 ? 'regain' : 'throwin', seed, 0.2, 2);
      const mates = s.movers.filter((m) => m.role === 'mate');
      for (const m of mates) {
        tries++;
        const d = Math.hypot(m.to.x - s.ball.x, m.to.z - s.ball.z);
        const r = pass(s, m.to, Math.min(1, Math.max(0, (8 + d * 0.45 - 7) / 20)));
        if (r.result.received) found++;
      }
      // Leathered at him: too hot to handle.
      const r = pass(s, mates[0].to, 1);
      if (!r.result.received) lost++;
    }
    expect(found / tries).toBeGreaterThan(0.7);
    expect(lost).toBeGreaterThanOrEqual(6); // some run on to a deeper teammate
  });

  it('a move ends in a chance on goal', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const s = passStep(seed, 0.3, startBall('regain', seed), 3, true, 'X');
      for (const m of s.movers.filter((x) => x.role === 'mate')) {
        expect(m.to.z).toBeLessThan(23);
        const shot = shotStep(seed, 0.3, m.to);
        expect(['edge', 'oneOnOne']).toContain(shot.type);
        expect(shot.controls).toBe('swipe');
      }
    }
    for (let s = 1; s < 200; s++) expect(START_NAMES[randomStart(s)]).toBeTruthy();
  });
});
