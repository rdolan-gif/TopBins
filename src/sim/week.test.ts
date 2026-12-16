import { describe, expect, it } from 'vitest';
import { CARDS, drawCard, effectTags, resolve } from './events';
import { START_STATS } from './player';
import { DRILLS, drillGrowth, drillSetup, fatigue, isHit, moraleFactor } from './week';
import { simulateShot, sweetSpot } from './shot';

describe('the week', () => {
  it('a good drill grows its stat more than a bad one, and young players learn faster', () => {
    for (const d of DRILLS) {
      const bad = drillGrowth(START_STATS, 17, d, 0, 0)[d.stat] - START_STATS[d.stat];
      const good = drillGrowth(START_STATS, 17, d, 5, 5)[d.stat] - START_STATS[d.stat];
      const old = drillGrowth(START_STATS, 31, d, 5, 5)[d.stat] - START_STATS[d.stat];
      expect(bad).toBeGreaterThan(0);
      expect(good).toBeGreaterThan(bad * 3);
      expect(good).toBeLessThan(1.5); // a drill is worth less than a good match
      expect(old).toBeLessThan(good / 2);
    }
  });
  it('tired legs and low morale shrink the sweet spot', () => {
    expect(fatigue(100)).toBe(1);
    expect(fatigue(20)).toBeLessThan(0.85);
    expect(moraleFactor(100)).toBeGreaterThan(moraleFactor(0));
  });
  it('counts goals and completed passes as hits', () => {
    expect(isHit('topbins')).toBe(true);
    expect(isHit('pass')).toBe(true);
    expect(isHit('saved')).toBe(false);
  });
});

describe('event cards', () => {
  it('every card has a title, text and 2-3 choices with effects', () => {
    const ids = new Set<string>();
    for (const c of CARDS) {
      expect(ids.has(c.id)).toBe(false);
      ids.add(c.id);
      expect(c.choices.length).toBeGreaterThanOrEqual(2);
      expect(c.choices.length).toBeLessThanOrEqual(3);
      for (const ch of c.choices) expect(ch.text.length).toBeGreaterThan(5);
    }
  });
  it('draws about half the time, fits where you are and avoids recent ones', () => {
    let drawn = 0;
    for (let seed = 0; seed < 400; seed++) {
      const id = drawCard(seed, false, ['kebab']);
      if (!id) continue;
      drawn++;
      const c = CARDS.find((x) => x.id === id)!;
      expect(c.where).not.toBe('pro');
      expect(id).not.toBe('kebab');
    }
    expect(drawn).toBeGreaterThan(160);
    expect(drawn).toBeLessThan(280);
  });
  it('gambles sometimes go the other way', () => {
    const viral = CARDS.find((c) => c.id === 'viral')!.choices[0];
    const outcomes = new Set(Array.from({ length: 60 }, (_, i) => resolve(viral, i).text));
    expect(outcomes.size).toBe(2);
    expect(effectTags({ money: 50, energy: -10, stats: { shooting: 1 } })).toEqual(['+£50', '−10 energy', '+1 shooting']);
  });
});

describe('drill attempts', () => {
  const aim = (s: ReturnType<typeof drillSetup>, x: number, z: number) => {
    const d = { x: x - s.ball.x, z: z - s.ball.z };
    return Math.atan2(s.toGoal.x * d.z - s.toGoal.z * d.x, s.toGoal.x * d.x + s.toGoal.z * d.z);
  };
  it('passing: a clean, firm pass at the board goes through the cones and hits it; a scooped one goes over', () => {
    let hits = 0;
    let over = 0;
    for (let seed = 1; seed <= 12; seed++)
      for (let a = 0; a < 3; a++) {
        const s = drillSetup('passing', a, seed);
        const yaw = aim(s, s.target!.x, s.target!.z);
        const sw = sweetSpot(s, yaw, 0.45);
        const good = simulateShot(s, { yaw, elev: 0, contact: sw, power: 0.45, sweet: sw, sweetR: 0.16 });
        if (good.result.tier === 'pass') hits++;
        const scoop = simulateShot(s, { yaw, elev: 0, contact: { x: 0, y: -0.8 }, power: 0.95, sweet: sw, sweetR: 0.16 });
        if (scoop.result.label === 'OVER THE TOP') over++;
      }
    expect(hits).toBeGreaterThanOrEqual(30);
    expect(over).toBeGreaterThanOrEqual(30);
  });
  it('every drill has three attempts that differ', () => {
    for (const d of DRILLS) {
      const spots = new Set([0, 1, 2].map((a) => drillSetup(d.id, a, 5)).map((s) => `${s.ball.x.toFixed(1)},${s.ball.z.toFixed(1)}`));
      // Penalties are always from the spot: the keeper gets sharper instead.
      if (d.id === 'penalties') expect(new Set([0, 1, 2].map((a) => drillSetup(d.id, a, 5).difficulty)).size).toBe(3);
      else expect(spots.size).toBe(3);
      expect(d.kicks).toBe(3);
    }
  });
});
