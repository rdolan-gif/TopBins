import { describe, expect, it } from 'vitest';
import { CLUBS, MAX_TIER, PUB_TIER } from './clubs';
import { completed, generateClub, kitsClash, matchRating, Outcome, planMatch, scoreAt } from './match';

const outcomesFor = (p: ReturnType<typeof planMatch>, done: number): Outcome[] =>
  p.moments.map((m, i) => ({
    minute: m.minute,
    type: 'edge',
    tier: i < done ? 'goal' : 'miss',
    label: i < done ? 'GOAL!' : 'WIDE',
    team: i < done,
    goal: i < done && !m.mate,
    assist: false,
    mate: m.mate?.name ?? null,
    passes: 1,
  }));

describe('clubs', () => {
  it('every tier has clubs with unique names and 3-letter codes', () => {
    const names = new Set<string>();
    const codes = new Set<string>();
    for (let t = PUB_TIER; t <= MAX_TIER; t++) {
      expect(CLUBS[t].length).toBeGreaterThanOrEqual(8);
      for (const c of CLUBS[t]) {
        expect(names.has(c.name)).toBe(false);
        expect(codes.has(c.short)).toBe(false);
        names.add(c.name);
        codes.add(c.short);
        expect(c.short).toMatch(/^[A-Z]{3}$/);
      }
    }
  });

  it('opponents are deterministic, never you, and never in a clashing kit', () => {
    for (let t = PUB_TIER; t <= MAX_TIER; t++) {
      for (let y = 0; y < 12; y++) {
        const you = generateClub(y * 31 + 7, t);
        expect(generateClub(y * 31 + 7, t)).toEqual(you);
        for (let s = 1; s <= 40; s++) {
          const p = planMatch(s, you);
          expect(p.opp.name).not.toBe(you.name);
          expect(kitsClash(p.opp.kit, you.kit)).toBe(false);
        }
      }
    }
  });
});

describe('matchday', () => {
  const you = generateClub(42, 3);

  it('plans 2-4 moments in order, at most one penalty, teammates only take set pieces', () => {
    const counts = new Set<number>();
    let mates = 0;
    for (let s = 1; s <= 300; s++) {
      const p = planMatch(s, you);
      counts.add(p.moments.length);
      expect(p.moments.length).toBeGreaterThanOrEqual(2);
      expect(p.moments.length).toBeLessThanOrEqual(4);
      p.moments.forEach((m, i) => i && expect(m.minute).toBeGreaterThan(p.moments[i - 1].minute));
      expect(p.moments.filter((m) => m.start === 'penalty').length).toBeLessThanOrEqual(1);
      p.moments.forEach((m) => m.mate && expect(['freekick', 'corner', 'penalty', 'wideFreekick']).toContain(m.start));
      const m = p.moments.filter((x) => x.mate).length;
      expect(m).toBeLessThanOrEqual(Math.floor(p.moments.length / 2));
      mates += m;
      expect(planMatch(s, you)).toEqual(p);
    }
    expect(counts.size).toBeGreaterThan(1);
    expect(mates).toBeGreaterThan(20);
  });

  it('the target decides the result: e.g. 3/4 wins, 2/4 draws', () => {
    for (let s = 1; s <= 120; s++) {
      const p = planMatch(s, you);
      const n = p.moments.length;
      expect(p.oppGoals.length).toBe(Math.max(1, n - 2));
      expect(p.toDraw).toBe(p.oppGoals.length);
      expect(p.toWin).toBe(p.toDraw + 1);
      for (let done = 0; done <= n; done++) {
        const o = outcomesFor(p, done);
        expect(o.filter(completed).length).toBe(done);
        const r = matchRating(p, o);
        expect(r.result).toBe(done >= p.toWin ? 'win' : done === p.toDraw ? 'draw' : 'loss');
        const end = scoreAt(p, o, 90).score;
        expect(end.you).toBe(done);
        expect(end.opp).toBe(p.oppGoals.length);
        expect(scoreAt(p, o, 0).score).toEqual({ you: 0, opp: 0 });
      }
    }
  });

  it('ratings reward your own goals more than teammates', () => {
    let checked = 0;
    for (let s = 1; s <= 200 && checked < 10; s++) {
      const p = planMatch(s, you);
      if (!p.moments.some((m) => m.mate)) continue;
      checked++;
      const all = matchRating(p, outcomesFor(p, p.moments.length));
      const none = matchRating(p, outcomesFor(p, 0));
      expect(all.rating).toBeGreaterThan(none.rating);
      expect(all.goals).toBe(p.moments.filter((m) => !m.mate).length);
      expect(all.rating).toBeLessThanOrEqual(10);
      expect(none.rating).toBeGreaterThanOrEqual(3);
    }
    expect(checked).toBe(10);
  });
});
