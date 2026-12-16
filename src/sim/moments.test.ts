import { describe, expect, it } from 'vitest';
import { DEG } from './math';
import { generateMoment, MOMENT_TYPES } from './moments';
import { ShotInput, ShotRecord, ShotSetup, simulateShot } from './shot';

/** Search the aim space for an input that produces a wanted outcome. */
function find(setup: ShotSetup, want: (r: ShotRecord) => boolean, extra: Partial<ShotInput> = {}) {
  if (setup.controls === 'drag') {
    // Pull back (yaw, power) and tap (contact); a clean strike so there's no spray.
    for (const power of [0.55, 0.7, 0.85, 0.4, 1, 0.25])
      for (const cy of [-0.15, -0.3, 0, -0.45, 0.15, -0.6])
        for (const cx of [0, 0.4, -0.4])
          for (let yaw = -24; yaw <= 24; yaw += 2) {
            const contact = { x: cx, y: cy };
            const input: ShotInput = { yaw: yaw * DEG, elev: 0, contact, power, sweet: contact, sweetR: 0.16, ...extra };
            const r = simulateShot(setup, input);
            if (want(r)) return { input, r };
          }
    return null;
  }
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

  it('open play: no countdown, but a scuffed strike next to a defender can be tackled; a clean one never is', () => {
    let scuffTackles = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = generateMoment('edge', seed, 0.5);
      expect(s.window).toBeNull();
      const sw = { x: 0, y: -0.2 };
      const clean = simulateShot(s, { yaw: 0, elev: 0, contact: sw, power: 0.7, sweet: sw, sweetR: 0.16 });
      expect(clean.result.label).not.toBe('TACKLED');
      const scuff = simulateShot(s, { yaw: 0, elev: 0, contact: { x: 0.7, y: 0.6 }, power: 0.7, sweet: sw, sweetR: 0.16 });
      if (scuff.result.label === 'TACKLED') scuffTackles++;
    }
    expect(scuffTackles).toBeGreaterThan(3);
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
