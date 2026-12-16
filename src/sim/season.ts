// A league season (DESIGN.md sections 4-5): fixtures, simulated results for the other games,
// the table, and promotion / relegation. Pure data, deterministic from a seed.

import { clubDef, clubsInTier } from './match';
import { rng } from './math';

export const LEAGUE_NAMES = ['Sunday League', 'Non-League', 'League Two', 'Championship', 'Top Flight'];
/** Clubs in a league (even, so nobody sits a week out). */
export const LEAGUE_SIZE = 12;
export const UP = 2; // promoted (not from the top tier)
export const DOWN = 2; // relegated (not from the bottom tier)

export interface Fixture {
  home: number; // index into Season.clubs
  away: number;
  score: [number, number] | null; // played
}

export interface Season {
  year: number; // 1, 2, ...
  tier: number; // 1..5
  seed: number;
  clubs: string[]; // club names; your club is clubs[0]
  rounds: Fixture[][];
  round: number; // next round to play
}

export interface Row {
  club: number;
  name: string;
  p: number;
  w: number;
  d: number;
  l: number;
  gf: number;
  ga: number;
  pts: number;
}

/** Double round robin by the circle method: everyone plays everyone home and away. */
export function roundRobin(n: number, seed: number): Fixture[][] {
  const r = rng(seed * 41 + 9);
  const ids = Array.from({ length: n }, (_, i) => i);
  // Shuffle who's where so your fixture list differs season to season.
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const half: Fixture[][] = [];
  const rot = ids.slice(1);
  for (let k = 0; k < n - 1; k++) {
    const order = [ids[0], ...rot];
    const round: Fixture[] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = order[i];
      const b = order[n - 1 - i];
      // Swap every pair each round: a team alternates home and away while it stays in its row.
      const flip = k % 2 === 1;
      round.push({ home: flip ? b : a, away: flip ? a : b, score: null });
    }
    half.push(round);
    rot.unshift(rot.pop()!);
  }
  const second = half.map((round) => round.map((f) => ({ home: f.away, away: f.home, score: null })));
  return [...half, ...second];
}

/** A new season in `tier` for your club: you plus the rest of that league. */
export function newSeason(you: string, tier: number, year: number, seed: number): Season {
  const r = rng(seed * 7 + 3);
  const others = clubsInTier(tier)
    .map((c) => c.name)
    .filter((n) => n !== you);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  const n = Math.min(LEAGUE_SIZE, (others.length + 1) % 2 ? others.length : others.length + 1);
  const clubs = [you, ...others.slice(0, n - 1)];
  return { year, tier, seed, clubs, rounds: roundRobin(clubs.length, seed), round: 0 };
}

const poisson = (r: () => number, lam: number) => {
  const L = Math.exp(-lam);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= r();
  } while (p > L && k < 12);
  return k - 1;
};

/** A result for a game you're not in: the stronger side usually wins, not always. */
export function simulateResult(home: string, away: string, seed: number): [number, number] {
  const r = rng(seed * 2654435761 + 1);
  const sh = clubDef(home).strength;
  const sa = clubDef(away).strength;
  const share = sh / (sh + sa);
  return [poisson(r, 2.6 * share + 0.12), poisson(r, 2.6 * (1 - share) - 0.05)];
}

/** Your match goes in; the rest of the round is simulated; on to the next round. */
export function playRound(s: Season, yourScore: [number, number] | null): Season {
  const rounds = s.rounds.map((round) => round.map((f) => ({ ...f })));
  const round = rounds[s.round];
  round.forEach((f, i) => {
    if (f.score) return;
    if (f.home === 0 || f.away === 0) f.score = yourScore ?? simulateResult(s.clubs[f.home], s.clubs[f.away], s.seed * 1000 + s.round * 31 + i);
    else f.score = simulateResult(s.clubs[f.home], s.clubs[f.away], s.seed * 1000 + s.round * 31 + i);
  });
  return { ...s, rounds, round: s.round + 1 };
}

export const seasonOver = (s: Season) => s.round >= s.rounds.length;

/** Your fixture in the next round. */
export function nextFixture(s: Season): { opp: string; home: boolean; round: number } | null {
  if (seasonOver(s)) return null;
  const f = s.rounds[s.round].find((x) => x.home === 0 || x.away === 0)!;
  return { opp: s.clubs[f.home === 0 ? f.away : f.home], home: f.home === 0, round: s.round };
}

/** The table: points, then goal difference, then goals scored. */
export function table(s: Season): Row[] {
  const rows: Row[] = s.clubs.map((name, club) => ({ club, name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }));
  for (const round of s.rounds)
    for (const f of round) {
      if (!f.score) continue;
      const [hg, ag] = f.score;
      const h = rows[f.home];
      const a = rows[f.away];
      h.p++;
      a.p++;
      h.gf += hg;
      h.ga += ag;
      a.gf += ag;
      a.ga += hg;
      if (hg > ag) (h.w++, (h.pts += 3), a.l++);
      else if (hg < ag) (a.w++, (a.pts += 3), h.l++);
      else (h.d++, a.d++, h.pts++, a.pts++);
    }
  return rows.sort((x, y) => y.pts - x.pts || y.gf - y.ga - (x.gf - x.ga) || y.gf - x.gf || x.name.localeCompare(y.name));
}

/** 1-based league position of your club. */
export const position = (s: Season) => table(s).findIndex((r) => r.club === 0) + 1;

export type Fate = 'champions' | 'promoted' | 'stayed' | 'relegated';

export function fate(s: Season): Fate {
  const pos = position(s);
  const n = s.clubs.length;
  if (pos === 1 && s.tier === 5) return 'champions';
  if (pos <= UP && s.tier < 5) return 'promoted';
  if (pos > n - DOWN && s.tier > 1) return 'relegated';
  return 'stayed';
}

/** Which zone a table position is in, for colouring. */
export function zone(s: Season, pos: number): 'up' | 'down' | '' {
  const n = s.clubs.length;
  if (s.tier < 5 ? pos <= UP : pos === 1) return 'up';
  if (s.tier > 1 && pos > n - DOWN) return 'down';
  return '';
}

export const nextTier = (s: Season) => {
  const f = fate(s);
  return f === 'promoted' ? s.tier + 1 : f === 'relegated' ? s.tier - 1 : s.tier;
};

export function ordinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
