import { describe, expect, it } from 'vitest';
import { startingWorld } from './season';
import { FAME_FOR_ELITE, marketScore, summerWindow, wageFor } from './transfers';
import { clubDef } from './match';
import { strengthIn } from './clubs';

const world = startingWorld();
const tierOf = (c: string) => Number(Object.keys(world).find((t) => world[Number(t)].includes(c)));
const base = { club: world[1][0], world, stats: { shooting: 55, passing: 50, power: 45, composure: 50 }, age: 18, fame: 10, yearsLeft: 1 };

describe('transfer market', () => {
  it('rates you on ability, form, fame and youth', () => {
    expect(marketScore(base.stats, 18, 7.8, 40)).toBeGreaterThan(marketScore(base.stats, 18, 6.0, 0));
    expect(marketScore(base.stats, 32, 7, 10)).toBeLessThan(marketScore(base.stats, 19, 7, 10));
  });
  it('pays more in higher divisions and at bigger clubs', () => {
    expect(wageFor(4, 0.5, 0.5)).toBeGreaterThan(wageFor(3, 0.5, 0.5) * 3);
    expect(wageFor(2, 0.8, 0.5)).toBeGreaterThan(wageFor(2, 0.2, 0.5));
  });
  it('an average season: bids from your own division or the one below, none from above', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const w = summerWindow({ ...base, club: world[2][0], seed, avgRating: 6.4, fame: 5 });
      for (const o of w.offers) expect(tierOf(o.club)).toBeLessThanOrEqual(2);
      expect(w.locked).toMatch(/rating/);
    }
  });
  it('a great season: bigger clubs come in, but the elite want fame', () => {
    let up = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const w = summerWindow({ ...base, club: world[3][0], seed, avgRating: 8.2, fame: 30, stats: { shooting: 80, passing: 75, power: 70, composure: 75 } });
      expect(w.offers.length).toBe(3);
      for (const o of w.offers) {
        if (tierOf(o.club) === 4) {
          up++;
          expect(strengthIn(clubDef(o.club), 4)).toBeLessThan(0.75);
        }
      }
      expect(w.locked).toMatch(String(FAME_FOR_ELITE));
    }
    expect(up).toBeGreaterThan(20);
  });
  it('contract up: a new deal if you did fine, released if you were poor, never without a club', () => {
    const fine = summerWindow({ ...base, seed: 3, avgRating: 6.8, yearsLeft: 0 });
    expect(fine.renewal?.club).toBe(base.club);
    expect(fine.released).toBe(false);
    const poor = summerWindow({ ...base, seed: 3, avgRating: 5.2, fame: 0, yearsLeft: 0, stats: { shooting: 35, passing: 35, power: 30, composure: 30 } });
    expect(poor.released).toBe(true);
    expect(poor.renewal).toBeNull();
    expect(poor.offers.length).toBeGreaterThan(0);
  });
});
