// A league season (DESIGN.md sections 4-5): fixtures, simulated results for the other games,
// the table, and promotion / relegation. Pure data, deterministic from a seed.

import { CLUBS, MAX_TIER, PUB_TIER, strengthIn } from './clubs';
import { clubDef } from './match';
import { rng } from './math';

// The English pyramid: League Two (1) to the top flight (4), the real clubs in each division
// (parody names). Each club plays every other once a season: 19 or 23 matchdays.
export const LEAGUE_NAMES = ['League Two', 'League One', 'Championship', 'Top Flight'];
export const PUB_LEAGUE = 'Sunday Pub League';
/** The pub league's prologue: 10 games against 10 other pubs, then the scouts come calling. */
export const PUB_GAMES = 10;
/** The division's name; the pub league takes your town's name when we know it. */
export const leagueName = (tier: number, town?: string | null) => (tier === PUB_TIER ? (town ? `${town} Sunday League` : PUB_LEAGUE) : LEAGUE_NAMES[tier - 1]);
/** "Season 3", or "Prologue" for the pub league. */
export const seasonLabel = (year: number) => (year === 0 ? 'Prologue' : `Season ${year}`);
/** "in League Two", "in the Championship". */
export const inLeague = (tier: number, town?: string | null) => (tier >= 3 || tier === PUB_TIER ? 'the ' : '') + leagueName(tier, town);
export const UP = 3; // promoted (not from the top tier)
export const DOWN = 3; // relegated (not from League Two: there's nowhere below yet)

/** Who's in which division: tier -> club names. Changes every summer. */
export type World = Record<number, string[]>;

export const startingWorld = (): World => Object.fromEntries(Object.entries(CLUBS).map(([t, list]) => [t, list.map((c) => c.name)]));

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

/** Round robin by the circle method: everyone plays everyone once (`twice`: home and away). */
export function roundRobin(n: number, seed: number, twice = false): Fixture[][] {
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
  if (!twice) return half;
  const second = half.map((round) => round.map((f) => ({ home: f.away, away: f.home, score: null })));
  return [...half, ...second];
}

/** A new season in `tier` for your club: you plus everyone else in that division. */
export function newSeason(you: string, tier: number, year: number, seed: number, world: World): Season {
  const r = rng(seed * 7 + 3);
  const others = world[tier].filter((n) => n !== you);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  // The pub league: you and ten others. The real divisions: everyone (20 or 24).
  const clubs = [you, ...(tier === PUB_TIER ? others.slice(0, PUB_GAMES) : others)];
  // An odd number: a dummy side makes the rounds, and whoever it's drawn against has a week off.
  const n = clubs.length + (clubs.length % 2);
  const rounds = roundRobin(n, seed).map((round) => round.filter((f) => f.home < clubs.length && f.away < clubs.length));
  return skipByes({ year, tier, seed, clubs, rounds, round: 0 });
}

/** Rounds you sit out are played without you. */
function skipByes(s: Season): Season {
  while (!seasonOver(s) && !s.rounds[s.round].some((f) => f.home === 0 || f.away === 0)) s = simulateRound(s);
  return s;
}

function simulateRound(s: Season, yourScore: [number, number] | null = null): Season {
  const rounds = s.rounds.map((round) => round.map((f) => ({ ...f })));
  rounds[s.round].forEach((f, i) => {
    if (f.score) return;
    const mine = f.home === 0 || f.away === 0;
    f.score = mine && yourScore ? yourScore : simulateResult(s.clubs[f.home], s.clubs[f.away], s.seed * 1000 + s.round * 31 + i, s.tier);
  });
  return { ...s, rounds, round: s.round + 1 };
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
export function simulateResult(home: string, away: string, seed: number, tier = clubDef(home).tier): [number, number] {
  const r = rng(seed * 2654435761 + 1);
  const sh = strengthIn(clubDef(home), tier);
  const sa = strengthIn(clubDef(away), tier);
  const share = sh / (sh + sa);
  return [poisson(r, 2.6 * share + 0.12), poisson(r, 2.6 * (1 - share) - 0.05)];
}

/** Your match goes in; the rest of the round is simulated; on to the next round. */
export function playRound(s: Season, yourScore: [number, number] | null): Season {
  return skipByes(simulateRound(s, yourScore));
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

export type Fate = 'champions' | 'promoted' | 'stayed' | 'relegated' | 'scouted';

export function fate(s: Season): Fate {
  if (s.tier === PUB_TIER) return 'scouted';
  const pos = position(s);
  const n = s.clubs.length;
  if (pos === 1 && s.tier === MAX_TIER) return 'champions';
  if (pos <= UP && s.tier < MAX_TIER) return 'promoted';
  if (pos > n - DOWN && s.tier > 1) return 'relegated';
  return 'stayed';
}

/** Which zone a table position is in, for colouring. */
export function zone(s: Season, pos: number): 'up' | 'down' | '' {
  if (s.tier === PUB_TIER) return '';
  const n = s.clubs.length;
  if (s.tier < MAX_TIER ? pos <= UP : pos === 1) return 'up';
  if (s.tier > 1 && pos > n - DOWN) return 'down';
  return '';
}

/** A whole season for a division you're not in, for promotion and relegation. */
export function simulateTable(tier: number, clubs: string[], seed: number): string[] {
  let s: Season = { year: 0, tier, seed, clubs: clubs.length % 2 ? [...clubs, '(bye)'] : clubs, rounds: [], round: 0 };
  s = { ...s, rounds: roundRobin(s.clubs.length, seed) };
  // A bye: the dummy side's games just don't count.
  const bye = s.clubs.indexOf('(bye)');
  s.rounds = s.rounds.map((round) => round.filter((f) => f.home !== bye && f.away !== bye));
  while (!seasonOver(s)) {
    const rounds = s.rounds.map((round) => round.map((f) => ({ ...f })));
    rounds[s.round].forEach((f, i) => (f.score = simulateResult(s.clubs[f.home], s.clubs[f.away], seed * 1000 + s.round * 31 + i, tier)));
    s = { ...s, rounds, round: s.round + 1 };
  }
  return table(s).map((r) => r.name).filter((n) => n !== '(bye)');
}

/** The summer: three up and three down between each pair of divisions (your league from its real table). */
export function nextWorld(world: World, yours: Season, seed: number): World {
  const finals: Record<number, string[]> = {};
  for (let t = 1; t <= MAX_TIER; t++) finals[t] = t === yours.tier && yours.tier !== PUB_TIER ? table(yours).map((r) => r.name) : simulateTable(t, world[t], seed * 17 + t);
  // Anyone left out of your league to make the numbers even sits mid-table.
  if (yours.tier !== PUB_TIER && yours.clubs.length < world[yours.tier].length) {
    const missing = world[yours.tier].filter((n) => !yours.clubs.includes(n));
    const mid = Math.floor(finals[yours.tier].length / 2);
    finals[yours.tier].splice(mid, 0, ...missing);
  }
  const out: World = { [PUB_TIER]: world[PUB_TIER] };
  for (let t = 1; t <= MAX_TIER; t++) {
    const f = finals[t];
    const up = t < MAX_TIER ? f.slice(0, UP) : [];
    const down = t > 1 ? f.slice(-DOWN) : [];
    const stay = f.filter((n) => !up.includes(n) && !down.includes(n));
    const fromBelow = t > 1 ? finals[t - 1].slice(0, UP) : [];
    const fromAbove = t < MAX_TIER ? finals[t + 1].slice(-DOWN) : [];
    out[t] = [...stay, ...fromBelow, ...fromAbove];
  }
  return out;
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
