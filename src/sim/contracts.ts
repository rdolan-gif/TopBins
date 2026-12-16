// The end of the prologue: three League Two clubs come in for you (DESIGN.md section 5).
// Wages are stored now and paid once money exists.

import { strengthIn } from './clubs';
import { clubDef } from './match';
import { rng } from './math';
import { CLUB_TOWNS, nearestClubs } from './places';
import type { World } from './season';

export interface Offer {
  club: string;
  wage: number; // £ a week
  years: number;
  outlook: string; // how the club's likely to do
  tier?: number; // their division next season
  town?: string; // where they play
  miles?: number; // from your pub
}

export function outlook(strength: number) {
  return strength >= 0.56 ? 'Pushing for promotion' : strength >= 0.46 ? 'Solid mid-table side' : 'Battling at the bottom';
}

/** Three different League Two clubs from near your pub (three of the four closest); a better pub
 * season earns a bigger first wage. */
export function contractOffers(world: World, seed: number, avgRating: number, goals: number, pub?: string): Offer[] {
  const r = rng(seed * 53 + 17);
  const local = pub ? nearestClubs(pub, world[1], 4) : [];
  const away = Object.fromEntries(local.map((l) => [l.club, l.miles]));
  const pool = local.length >= 3 ? local.map((l) => l.club) : [...world[1]];
  const out: Offer[] = [];
  while (out.length < 3 && pool.length) {
    const club = pool.splice(Math.floor(r() * pool.length), 1)[0];
    const s = strengthIn(clubDef(club), 1);
    // Bigger clubs pay more but you'll fight for a place; the wage nudges up with how you played.
    const wage = Math.max(100, Math.round((150 + 350 * s + 40 * (avgRating - 6) + 8 * goals) / 10) * 10);
    out.push({ club, wage, years: r() < 0.5 ? 2 : 3, outlook: outlook(s), town: CLUB_TOWNS[club]?.town, miles: away[club] });
  }
  return out.sort((a, b) => (a.miles ?? 0) - (b.miles ?? 0));
}
