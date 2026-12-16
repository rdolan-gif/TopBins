import { describe, expect, it } from 'vitest';
import { generateMoment } from './moments';
import { applyStats, matchGrowth, seasonGrowth, START_AGE, START_STATS, Stats } from './player';

describe('player stats', () => {
  it('good games grow stats, faster when young, never past 99', () => {
    const good = { goals: 2, assists: 1, onTarget: 3, passes: 3, rating: 8.5 };
    const quiet = { goals: 0, assists: 0, onTarget: 0, passes: 0, rating: 5.5 };
    const a = matchGrowth(START_STATS, START_AGE, good);
    const b = matchGrowth(START_STATS, START_AGE, quiet);
    expect(a.shooting).toBeGreaterThan(b.shooting);
    expect(a.passing).toBeGreaterThan(b.passing);
    expect(a.composure).toBeGreaterThan(b.composure);
    const old = matchGrowth(START_STATS, 32, good);
    expect(old.shooting - START_STATS.shooting).toBeLessThan(a.shooting - START_STATS.shooting);
    let s: Stats = START_STATS;
    for (let i = 0; i < 2000; i++) s = matchGrowth(s, 18, good);
    Object.values(s).forEach((v) => expect(v).toBeLessThanOrEqual(99));
  });

  it('a season of decent games is worth a noticeable but not huge jump', () => {
    let s: Stats = START_STATS;
    for (let i = 0; i < 22; i++) s = matchGrowth(s, 16, { goals: 1, assists: 0, onTarget: 1, passes: 2, rating: 7 });
    s = seasonGrowth(s, 16);
    const gain = s.shooting - START_STATS.shooting;
    expect(gain).toBeGreaterThan(8);
    expect(gain).toBeLessThan(25);
    expect(s.power).toBeGreaterThan(START_STATS.power + 4);
  });

  it('stats widen the sweet spot and buy time on the ball', () => {
    const setup = generateMoment('edge', 3, 0.3);
    const weak = applyStats(setup, { shooting: 20, passing: 20, power: 20, composure: 20 });
    const strong = applyStats(setup, { shooting: 80, passing: 80, power: 80, composure: 80 });
    expect(strong.sweet.width).toBeGreaterThan(weak.sweet.width);
    expect(strong.speed[1]).toBeGreaterThan(weak.speed[1]);
    expect(strong.window!).toBeGreaterThan(weak.window!);
    // The closers arrive at the new window.
    const closer = (x: typeof setup) => x.movers.find((m) => m.role === 'def' && m.pre)!;
    const t = (x: typeof setup) => Math.hypot(closer(x).to.x - closer(x).from.x, closer(x).to.z - closer(x).from.z) / closer(x).speed;
    expect(t(strong)).toBeGreaterThan(t(weak));
  });
});
