import { describe, expect, it } from 'vitest';
import { generateClub, matchRating, Outcome, planMatch, scoreAt } from './match';

describe('match', () => {
  const you = generateClub(42, 1);

  it('clubs are deterministic and opponents look different from you', () => {
    expect(generateClub(42, 1)).toEqual(you);
    for (let s = 1; s <= 100; s++) {
      const p = planMatch(s, you);
      expect(p.opp.kit.primary).not.toBe(you.kit.primary);
      expect(p.opp.short).toMatch(/^[A-Z]{3}$/);
    }
  });

  it('plans 3-6 moments in order, at most one penalty', () => {
    for (let s = 1; s <= 200; s++) {
      const p = planMatch(s, you);
      expect(p.moments.length).toBeGreaterThanOrEqual(3);
      expect(p.moments.length).toBeLessThanOrEqual(6);
      p.moments.forEach((m, i) => i && expect(m.minute).toBeGreaterThan(p.moments[i - 1].minute));
      expect(p.moments.filter((m) => m.type === 'penalty').length).toBeLessThanOrEqual(1);
      expect(planMatch(s, you)).toEqual(p);
    }
  });

  it('scores add up and ratings reward goals and wins', () => {
    const p = planMatch(7, you);
    const scored: Outcome[] = p.moments.map((m) => ({ minute: m.minute, type: m.type, tier: 'goal', label: 'GOAL!', goal: true, assist: false }));
    const missed: Outcome[] = p.moments.map((m) => ({ minute: m.minute, type: m.type, tier: 'miss', label: 'WIDE', goal: false, assist: false }));
    const end = scoreAt(p, scored, 90).score;
    const bgUs = p.bg.filter((g) => g.forYou).length;
    expect(end.you).toBe(bgUs + p.moments.length);
    expect(scoreAt(p, scored, 0).score.you).toBe(0);
    const good = matchRating(p, scored);
    const bad = matchRating(p, missed);
    expect(good.rating).toBeGreaterThan(bad.rating);
    expect(good.rating).toBeLessThanOrEqual(10);
    expect(bad.rating).toBeGreaterThanOrEqual(3);
    expect(good.goals).toBe(p.moments.length);
  });

  it('average results are sensible (no 7-6 thrillers every week)', () => {
    let goals = 0;
    for (let s = 1; s <= 400; s++) goals += planMatch(s, you).bg.length;
    expect(goals / 400).toBeGreaterThan(1);
    expect(goals / 400).toBeLessThan(2.6);
  });
});
