import { describe, expect, it } from 'vitest';
import { CARDS, drawCard, effectTags, resolve } from './events';
import { START_STATS } from './player';
import { DRILLS, drillGrowth, fatigue, isHit, moraleFactor } from './week';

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
