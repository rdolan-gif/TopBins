// The end of the prologue: three League Two clubs come in for you (DESIGN.md section 5).
// Wages are stored now and paid once money exists.

import { strengthIn } from './clubs';
import { clubDef } from './match';
import { rng } from './math';
import type { World } from './season';

export interface Offer {
  club: string;
  wage: number; // £ a week
  years: number;
  outlook: string; // how the club's likely to do
}

export function outlook(strength: number) {
  return strength >= 0.56 ? 'Pushing for promotion' : strength >= 0.46 ? 'Solid mid-table side' : 'Battling at the bottom';
}

/** Three different League Two clubs; a better pub season earns a bigger first wage. */
export function contractOffers(world: World, seed: number, avgRating: number, goals: number): Offer[] {
  const r = rng(seed * 53 + 17);
  const pool = [...world[1]];
  const out: Offer[] = [];
  while (out.length < 3 && pool.length) {
    const club = pool.splice(Math.floor(r() * pool.length), 1)[0];
    const s = strengthIn(clubDef(club), 1);
    // Bigger clubs pay more but you'll fight for a place; the wage nudges up with how you played.
    const wage = Math.max(100, Math.round((150 + 350 * s + 40 * (avgRating - 6) + 8 * goals) / 10) * 10);
    out.push({ club, wage, years: r() < 0.5 ? 2 : 3, outlook: outlook(s) });
  }
  return out;
}
