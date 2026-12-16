import { describe, expect, it } from 'vitest';
import { buildCard, injuryChance, SeasonRow, startFor, UNLOCKS } from './legacy';
import { START_STATS } from './player';

const row = (year: number, tier: number, club: string, fate: SeasonRow['fate'], goals: number): SeasonRow => ({ year, tier, club, pos: 5, fate, played: tier ? 23 : 10, goals, assists: 3, avgRating: 7 });

describe('career end and legacy', () => {
  const history = [row(0, 0, 'Red Lion', 'scouted', 8), row(1, 1, 'Cheltenham Twee', 'promoted', 14), row(2, 2, 'Cheltenham Twee', 'champions', 20), row(3, 4, 'Arsenull', 'stayed', 11)];
  it('the card adds up the career', () => {
    const c = buildCard({ history, ended: 'retired', age: 34, peakOvr: 78 });
    expect(c.goals).toBe(53);
    expect(c.apps).toBe(79);
    expect(c.seasons).toBe(3);
    expect(c.clubs).toEqual(['Red Lion', 'Cheltenham Twee', 'Arsenull']);
    expect(c.honours).toHaveLength(2);
    expect(c.peakTier).toBe(4);
    expect(c.bestSeason).toMatch(/20 goals/);
  });
  it('a bigger career is worth more legacy', () => {
    const big = buildCard({ history, ended: 'retired', age: 34, peakOvr: 78 });
    const small = buildCard({ history: history.slice(0, 2), ended: 'injury', age: 19, peakOvr: 48 });
    expect(big.legacy).toBeGreaterThan(small.legacy * 3);
    expect(small.legacy).toBeGreaterThan(0);
  });
  it('injuries only threaten older players, more each year', () => {
    expect(injuryChance(25)).toBe(0);
    expect(injuryChance(34)).toBeGreaterThan(injuryChance(31));
  });
  it('backgrounds and perks shape the start', () => {
    expect(startFor('wonderkid', [], START_STATS).stats.shooting).toBe(START_STATS.shooting + 8);
    expect(startFor('street', ['publegend'], START_STATS).fame).toBe(15);
    expect(startFor(null, [], START_STATS)).toEqual({ stats: START_STATS, fame: 0 });
    expect(UNLOCKS.every((u) => u.blurb.length > 10)).toBe(true);
  });
});
