import { describe, expect, it } from 'vitest';
import { MAX_TIER } from './clubs';
import { fate, newSeason, nextFixture, nextTier, nextWorld, playRound, position, roundRobin, seasonOver, simulateResult, startingWorld, table } from './season';

describe('season', () => {
  it('round robin (home and away version): everyone meets twice, once at home, one game a round', () => {
    for (const n of [20, 24]) {
      const rounds = roundRobin(n, 5, true);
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

  it('the pyramid: 20 in the top flight, 24 in each EFL division, all different', () => {
    const w = startingWorld();
    expect(w[MAX_TIER].length).toBe(20);
    for (let t = 1; t < MAX_TIER; t++) expect(w[t].length).toBe(24);
    const all = [1, 2, 3, 4].flatMap((t) => w[t]);
    expect(new Set(all).size).toBe(92);
    expect(w[0].length).toBe(20); // the pubs
    for (let t = 1; t <= MAX_TIER; t++) {
      const s = newSeason(w[t][3], t, 1, 42, w);
      expect(s.clubs[0]).toBe(w[t][3]);
      expect(s.clubs.length).toBe(w[t].length);
      expect(s.rounds.length).toBe(s.clubs.length - 1);
      expect(new Set(s.clubs).size).toBe(s.clubs.length);
    }
  });

  it('the summer: three up and three down, division sizes kept, your club where its finish says', () => {
    let w = startingWorld();
    for (let year = 1; year <= 4; year++) {
      const you = w[2][0];
      let s = newSeason(you, 2, year, year * 11, w);
      let i = 0;
      while (!seasonOver(s)) s = playRound(s, i++ % 2 ? [3, 0] : null);
      const next = nextWorld(w, s, year);
      for (let t = 1; t <= MAX_TIER; t++) expect(next[t].length).toBe(w[t].length);
      expect(new Set([1, 2, 3, 4].flatMap((t) => next[t])).size).toBe(92);
      expect(next[0]).toEqual(w[0]);
      const at = Number(Object.keys(next).find((t) => next[Number(t)].includes(you)));
      expect(at).toBe(nextTier(s));
      // Exactly three clubs changed between each pair of neighbouring divisions.
      for (let t = 1; t < MAX_TIER; t++) expect(next[t + 1].filter((n) => w[t].includes(n)).length).toBe(3);
      w = next;
    }
  });

  it('a full season: table adds up, and fates follow the final position', () => {
    const w = startingWorld();
    let s = newSeason(w[3][0], 3, 1, 7, w);
    let mine = 0;
    while (!seasonOver(s)) {
      expect(nextFixture(s)).not.toBeNull();
      s = playRound(s, mine++ % 3 === 0 ? [2, 1] : null);
    }
    const t = table(s);
    const games = s.clubs.length - 1;
    t.forEach((r) => {
      expect(r.p).toBe(games);
      expect(r.w + r.d + r.l).toBe(games);
      expect(r.pts).toBe(3 * r.w + r.d);
    });
    expect(t.reduce((a, r) => a + r.gf, 0)).toBe(t.reduce((a, r) => a + r.ga, 0));
    for (let i = 1; i < t.length; i++) expect(t[i - 1].pts).toBeGreaterThanOrEqual(t[i].pts);
    const pos = position(s);
    const f = fate(s);
    if (pos <= 3) expect(f).toBe('promoted');
    if (pos > s.clubs.length - 3) expect(f).toBe('relegated');
    expect(nextTier(s)).toBe(f === 'promoted' ? 4 : f === 'relegated' ? 2 : 3);
  });

  it('simulated results are sensible and deterministic', () => {
    let goals = 0;
    let favWins = 0;
    let dogWins = 0;
    for (let i = 0; i < 2000; i++) {
      const [h, a] = simulateResult('Manchester Pity', 'West Spam United', i, 4);
      expect(simulateResult('Manchester Pity', 'West Spam United', i, 4)).toEqual([h, a]);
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

describe('prologue: the pub league', () => {
  it('ten games against ten pubs, byes skipped, then three League Two offers', async () => {
    const { contractOffers } = await import('./contracts');
    const { PUB_TIER } = await import('./clubs');
    const { PUB_GAMES } = await import('./season');
    const w = startingWorld();
    for (let seed = 1; seed <= 20; seed++) {
      let s = newSeason(w[PUB_TIER][seed % w[PUB_TIER].length], PUB_TIER, 0, seed, w);
      expect(s.clubs.length).toBe(PUB_GAMES + 1);
      let games = 0;
      while (!seasonOver(s)) {
        expect(nextFixture(s)).not.toBeNull();
        s = playRound(s, [1, 0]);
        games++;
      }
      expect(games).toBe(PUB_GAMES);
      expect(table(s).find((r) => r.club === 0)!.p).toBe(PUB_GAMES);
      expect(fate(s)).toBe('scouted');
      const offers = contractOffers(w, seed, 7, 5);
      expect(offers.length).toBe(3);
      expect(new Set(offers.map((o) => o.club)).size).toBe(3);
      offers.forEach((o) => expect(w[1]).toContain(o.club));
    }
  });

  it('a better pub season earns a bigger wage', async () => {
    const { contractOffers } = await import('./contracts');
    const w = startingWorld();
    const good = contractOffers(w, 3, 8.5, 12);
    const poor = contractOffers(w, 3, 5.5, 0);
    good.forEach((o, i) => expect(o.wage).toBeGreaterThan(poor[i].wage));
  });
});
