import { describe, expect, it } from 'vitest';
import { DEG } from './math';
import { generateMoment, MOMENT_TYPES } from './moments';
import { moverAt, ShotInput, ShotRecord, ShotSetup, simulateShot } from './shot';

/** Search the aim space for an input that produces a wanted outcome. */
function find(setup: ShotSetup, want: (r: ShotRecord) => boolean, extra: Partial<ShotInput> = {}) {
  const cxs = setup.controls === 'timing' ? [0] : [0.5, -0.5, 0];
  const powers = setup.controls === 'timing' ? [0] : setup.receive ? [setup.sweet.center, setup.sweet.center - 0.06, setup.sweet.center + 0.06] : [setup.sweet.center];
  for (const cx of cxs)
    for (const power of powers)
      for (let yaw = -20; yaw <= 20; yaw += 1)
        for (let el = -12; el <= 30; el += 1.5) {
          const input: ShotInput = { yaw: yaw * DEG, elev: el * DEG, contact: { x: cx, y: -0.1 }, power, ...extra };
          if (setup.controls === 'timing') input.timing = setup.cross!.idealT;
          const r = simulateShot(setup, input);
          if (want(r)) return { input, r };
        }
  return null;
}

describe('match moments', () => {
  for (const type of MOMENT_TYPES) {
    it(`${type}: deterministic and winnable`, () => {
      for (const seed of [3, 17]) {
        const s = generateMoment(type, seed, 0.2);
        expect(generateMoment(type, seed, 0.2)).toEqual(s);
        const assist = type === 'corner' || type === 'pass';
        const hit = find(s, (r) => (assist ? r.result.tier === 'assist' : r.result.isGoal));
        expect(hit, `${type} seed ${seed} should be scorable`).not.toBeNull();
        const again = simulateShot(s, hit!.input);
        expect(Array.from(again.ball)).toEqual(Array.from(hit!.r.ball));
        expect(again.result).toEqual(hit!.r.result);
        if (type === 'corner' || type === 'pass') expect(hit!.r.result.tier).toBe('assist');
      }
    }, 60000);
  }

  it('header/volley: tapping at the wrong time misses; the right time connects', () => {
    for (const type of ['header', 'volley'] as const) {
      const s = generateMoment(type, 5, 0);
      const base = { yaw: 0, elev: s.aimElev, contact: { x: 0, y: 0 }, power: 0 };
      const early = simulateShot(s, { ...base, timing: s.cross!.idealT - 0.6 });
      expect(early.result.contactT).toBe(-1);
      expect(early.result.label).toBe('MISTIMED');
      const none = simulateShot(s, { ...base, timing: null });
      expect(none.result.label).toBe('MISSED IT');
      const good = simulateShot(s, { ...base, timing: s.cross!.idealT });
      expect(good.result.contactT).toBeGreaterThan(0);
      expect(good.result.quality).toBeGreaterThan(0.9);
    }
  });

  it('open play: taking too long gets you closed down', () => {
    for (const type of ['edge', 'oneOnOne'] as const) {
      const s = generateMoment(type, 9, 0.3);
      expect(s.window).toBeGreaterThan(1);
      const r = simulateShot(s, { yaw: 0, elev: 8 * DEG, contact: { x: 0, y: 0 }, power: 0.6, elapsed: s.window!, closed: true });
      expect(r.result.label).toBe('CLOSED DOWN');
      // Defenders have advanced while you dithered.
      const d = s.movers.find((m) => m.role === 'def')!;
      const p0 = moverAt(d, 0, 0);
      const p1 = moverAt(d, 0, 1);
      expect(Math.hypot(p1.x - s.ball.x, p1.z - s.ball.z)).toBeLessThan(Math.hypot(p0.x - s.ball.x, p0.z - s.ball.z));
    }
  });

  it('penalty keepers read you more often at higher levels', () => {
    let low = 0;
    let high = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const input = { yaw: 7 * DEG, elev: 5 * DEG, contact: { x: 0, y: 0 }, power: 0.64 };
      if (simulateShot(generateMoment('penalty', seed, 0), input).result.keeperTouched) low++;
      if (simulateShot(generateMoment('penalty', seed, 1), input).result.keeperTouched) high++;
    }
    expect(high).toBeGreaterThan(low);
  });
});
