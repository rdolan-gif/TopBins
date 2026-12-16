import { describe, expect, it } from 'vitest';
import { CLUBS } from './clubs';
import { fate, LEAGUE_SIZE, newSeason, nextFixture, nextTier, playRound, position, roundRobin, seasonOver, simulateResult, table } from './season';

describe('season', () => {
  it('double round robin: everyone meets twice, once at home, one game a round', () => {
    for (const n of [10, 12]) {
      const rounds = roundRobin(n, 5);
      expect(rounds.length).toBe(2 * (n - 1));
      const met = new Map<string, number>();
      for (const round of rounds) {
        const seen = new Set<number>();
        for (const f of round) {
          expect(seen.has(f.home) || seen.has(f.away)).toBe(false);
          seen.add(f.home);
          seen.add(f.away);
          met.set(`${f.home}-${f.away}`, (met.get(`${f.home}-${f.away}`) ?? 0) + 1);
        }
        expect(seen.size).toBe(n);
      }
      for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b) expect(met.get(`${a}-${b}`)).toBe(1);
      // Nobody stuck at home or away for long.
      for (let c = 0; c < n; c++) {
        let run = 0;
        let last = '';
        for (const round of rounds) {
          const f = round.find((x) => x.home === c || x.away === c)!;
          const ha = f.home === c ? 'h' : 'a';
          run = ha === last ? run + 1 : 1;
          last = ha;
          expect(run).toBeLessThanOrEqual(3);
        }
      }
    }
  });

  it('every league has an even number of clubs, you first, no duplicates', () => {
    for (let t = 1; t <= 5; t++) {
      for (const you of [CLUBS[t][0].name, CLUBS[Math.max(1, t - 1)][0].name]) {
        const s = newSeason(you, t, 1, 42);
        expect(s.clubs[0]).toBe(you);
        expect(s.clubs.length % 2).toBe(0);
        expect(s.clubs.length).toBeLessThanOrEqual(LEAGUE_SIZE);
        expect(new Set(s.clubs).size).toBe(s.clubs.length);
      }
    }
  });

  it('a full season: table adds up, and fates follow the final position', () => {
    let s = newSeason(CLUBS[3][0].name, 3, 1, 7);
    let mine = 0;
    while (!seasonOver(s)) {
      expect(nextFixture(s)).not.toBeNull();
      s = playRound(s, mine++ % 3 === 0 ? [2, 1] : null);
    }
    const t = table(s);
    const games = 2 * (s.clubs.length - 1);
    t.forEach((r) => {
      expect(r.p).toBe(games);
      expect(r.w + r.d + r.l).toBe(games);
      expect(r.pts).toBe(3 * r.w + r.d);
    });
    expect(t.reduce((a, r) => a + r.gf, 0)).toBe(t.reduce((a, r) => a + r.ga, 0));
    for (let i = 1; i < t.length; i++) expect(t[i - 1].pts).toBeGreaterThanOrEqual(t[i].pts);
    const pos = position(s);
    const f = fate(s);
    if (pos <= 2) expect(f).toBe('promoted');
    if (pos > s.clubs.length - 2) expect(f).toBe('relegated');
    expect(nextTier(s)).toBe(f === 'promoted' ? 4 : f === 'relegated' ? 2 : 3);
  });

  it('simulated results are sensible and deterministic', () => {
    let goals = 0;
    let favWins = 0;
    let dogWins = 0;
    for (let i = 0; i < 2000; i++) {
      const [h, a] = simulateResult('Manchester Pity', 'West Spam United', i);
      expect(simulateResult('Manchester Pity', 'West Spam United', i)).toEqual([h, a]);
      goals += h + a;
      if (h > a) favWins++;
      if (a > h) dogWins++;
    }
    expect(goals / 2000).toBeGreaterThan(2);
    expect(goals / 2000).toBeLessThan(3.4);
    expect(favWins).toBeGreaterThan(dogWins * 2);
    expect(dogWins).toBeGreaterThan(100); // upsets happen
  });
});
