// Contracts and the summer transfer window (DESIGN.md section 5). Your contract runs down a year
// every summer; when it's up your club offers a new deal (or lets you go), and every summer clubs
// that rate you can bid. How far up the pyramid you can go depends on how you played and your fame.

import { CLUBS, MAX_TIER, strengthIn } from './clubs';
import { outlook, type Offer } from './contracts';
import { clubDef } from './match';
import { rng } from './math';
import { overall, type Stats } from './player';
import { CLUB_TOWNS } from './places';
import type { World } from './season';

/** Weekly wage scale by division: League Two .. top flight. */
const BASE_WAGE = [20, 450, 1400, 5000, 25000];

export const RATING_TO_STEP_UP = 7.2;
export const FAME_TO_STEP_UP = 35;
export const FAME_FOR_ELITE = 50;
const ELITE = 0.75; // a top-flight club this strong wants a name

/** How much clubs rate you, 0..1: your ability, this season's form, fame and youth. */
export function marketScore(stats: Stats, age: number, avgRating: number, fame: number) {
  const ability = (overall(stats) - 35) / 55;
  const form = Math.max(-0.4, Math.min(0.6, (avgRating - 6) / 2.5));
  const youth = age <= 20 ? 0.05 : age >= 31 ? -0.1 : 0;
  return Math.max(0, Math.min(1, ability * 0.6 + form * 0.4 + (fame / 100) * 0.25 + youth));
}

export function wageFor(tier: number, strength: number, score: number) {
  return Math.max(20, Math.round((BASE_WAGE[tier] * (0.7 + 0.6 * strength) * (0.6 + score)) / 10) * 10);
}

const tierOf = (world: World, club: string) => Number(Object.keys(world).find((t) => world[Number(t)].includes(club)) ?? 1);

function offerFrom(world: World, club: string, score: number, years: number): Offer {
  const tier = tierOf(world, club);
  const s = strengthIn(clubDef(club), tier);
  return { club, tier, wage: wageFor(tier, s, score), years, outlook: outlook(s), town: CLUB_TOWNS[club]?.town };
}

export interface SummerInput {
  club: string;
  world: World; // next season's divisions (after promotion and relegation)
  seed: number;
  stats: Stats;
  age: number;
  avgRating: number;
  fame: number;
  yearsLeft: number; // on your contract after this summer (0: it's up)
  extraBids?: number; // a proper agent finds one more
  noFallback?: boolean; // late in a career nobody takes a punt
  trust?: number; // the manager's faith in you: no new deal without some
}

export interface Summer {
  renewal: Offer | null; // your club's new deal (only when your contract's up)
  released: boolean; // ...or they're letting you go
  offers: Offer[]; // other clubs bidding
  locked: string | null; // what it would take to get the bigger clubs interested
}

/** Who wants you this summer. */
export function summerWindow(p: SummerInput): Summer {
  const r = rng(p.seed * 41 + 9);
  const score = marketScore(p.stats, p.age, p.avgRating, p.fame);
  const home = tierOf(p.world, p.club);
  const stepUp = p.avgRating >= RATING_TO_STEP_UP || p.fame >= FAME_TO_STEP_UP || score > 0.5;
  const bigLeap = score > 0.72 && p.fame >= FAME_FOR_ELITE;
  const top = Math.min(MAX_TIER, home + (stepUp ? 1 : 0) + (bigLeap ? 1 : 0));
  const bottom = Math.max(1, home - 1);
  // Bidders: clubs in reach, the stronger the more you've impressed (and the elite only for a name).
  let eliteShut = false;
  const pool: { club: string; w: number }[] = [];
  for (let t = bottom; t <= top; t++)
    for (const club of p.world[t] ?? []) {
      if (club === p.club) continue;
      const s = strengthIn(clubDef(club), t);
      if (t === MAX_TIER && s >= ELITE && p.fame < FAME_FOR_ELITE) {
        eliteShut = true;
        continue;
      }
      const up = t - home;
      // Doing well: bigger clubs come in. Struggling: it's the ones below.
      const w = Math.max(0.05, 1 + up * (score - 0.35) * 3 + (s - 0.5) * (score - 0.4) * 2);
      pool.push({ club, w });
    }
  const n = (p.avgRating >= 7 ? 3 : p.avgRating >= 6.3 ? 2 : 1) + (p.extraBids ?? 0);
  const offers: Offer[] = [];
  while (offers.length < n && pool.length) {
    const total = pool.reduce((a, x) => a + x.w, 0);
    let pick = r() * total;
    let i = 0;
    while (i < pool.length - 1 && (pick -= pool[i].w) > 0) i++;
    const [{ club }] = pool.splice(i, 1);
    offers.push(offerFrom(p.world, club, score, r() < 0.5 ? 2 : 3));
  }
  offers.sort((a, b) => (b.tier ?? 0) - (a.tier ?? 0) || b.wage - a.wage);
  // Contract up: a new deal, unless you've been poor.
  let renewal: Offer | null = null;
  let released = false;
  if (p.yearsLeft <= 0) {
    released = (p.avgRating < 5.8 && score < 0.3) || (p.trust ?? 60) < 30;
    if (!released) {
      const o = offerFrom(p.world, p.club, score, 2 + Math.floor(r() * 3));
      renewal = { ...o, wage: Math.round((o.wage * 1.1) / 10) * 10 };
    }
  }
  // Nobody's ever left without a club: someone in the division below takes a punt.
  if (released && !offers.length && !p.noFallback) {
    const below = p.world[Math.max(1, home - 1)].filter((c) => c !== p.club);
    offers.push(offerFrom(p.world, below[Math.floor(r() * below.length)], score, 1));
  }
  const locked = !stepUp
    ? `Bigger clubs will come in with an average rating of ${RATING_TO_STEP_UP}+ or ${FAME_TO_STEP_UP}+ fame.`
    : eliteShut
      ? `The giants of the top flight want a name: ${FAME_FOR_ELITE}+ fame.`
      : null;
  return { renewal, released, offers, locked };
}

/** Every club the market knows about (for tests). */
export const allClubs = () => Object.entries(CLUBS).filter(([t]) => Number(t) >= 1).flatMap(([, l]) => l.map((c) => c.name));
