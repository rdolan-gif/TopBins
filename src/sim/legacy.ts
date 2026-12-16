// The roguelike meta (DESIGN.md section 7): how a career ends, the career card, legacy points and
// what they unlock for the next one.

import { rng } from './math';
import type { Stats } from './player';
import { PUB_TIER } from './clubs';
import type { Fate } from './season';

export type EndReason = 'retired' | 'injury' | 'released';

export const RETIRE_FROM = 32; // you can choose to retire from this age
export const RETIRE_AT = 38; // ...and have to at this one

/** A season as the card sees it (the career's history rows). */
export interface SeasonRow {
  year: number;
  tier: number;
  club: string;
  pos: number;
  fate: Fate;
  played: number;
  goals: number;
  assists: number;
  avgRating: number;
}

export interface CareerCard {
  id: string;
  ended: EndReason;
  age: number;
  seasons: number; // professional seasons
  apps: number;
  goals: number;
  assists: number;
  avgRating: number;
  clubs: string[]; // in order, the pub first
  honours: string[]; // titles and promotions
  peakOvr: number;
  peakTier: number;
  bestSeason: string; // "Season 4: 22 goals for Cardiff Gritty"
  legacy: number; // points it earned
  date: string;
}

/** A small, growing chance each summer from 30 that the knee finally goes. */
export const injuryChance = (age: number) => (age < 30 ? 0 : 0.025 * (age - 29));
export const careerEndingInjury = (age: number, seed: number) => rng(seed * 101 + 77)() < injuryChance(age);

const LEAGUE = ['the pub league', 'League Two', 'League One', 'the Championship', 'the top flight'];

export function buildCard(p: { history: SeasonRow[]; ended: EndReason; age: number; peakOvr: number; date?: string }): CareerCard {
  const pro = p.history.filter((h) => h.tier !== PUB_TIER);
  const apps = p.history.reduce((a, h) => a + h.played, 0);
  const goals = p.history.reduce((a, h) => a + h.goals, 0);
  const assists = p.history.reduce((a, h) => a + h.assists, 0);
  const rated = p.history.filter((h) => h.played > 0);
  const avgRating = rated.length ? Math.round((rated.reduce((a, h) => a + h.avgRating * h.played, 0) / Math.max(1, apps)) * 10) / 10 : 0;
  const clubs: string[] = [];
  for (const h of p.history) if (clubs[clubs.length - 1] !== h.club) clubs.push(h.club);
  const honours = p.history
    .filter((h) => h.fate === 'champions' || h.fate === 'promoted')
    .map((h) => `${h.fate === 'champions' ? 'Champions of' : 'Promoted from'} ${LEAGUE[h.tier]} (${h.club}, season ${h.year})`);
  const best = [...p.history].sort((a, b) => b.goals - a.goals || b.avgRating - a.avgRating)[0];
  const card: CareerCard = {
    id: `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`,
    ended: p.ended,
    age: p.age,
    seasons: pro.length,
    apps,
    goals,
    assists,
    avgRating,
    clubs,
    honours,
    peakOvr: Math.round(p.peakOvr),
    peakTier: Math.max(0, ...p.history.map((h) => h.tier)),
    bestSeason: best ? `${best.year ? `Season ${best.year}` : 'The pub'}: ${best.goals} goal${best.goals === 1 ? '' : 's'} for ${best.club}` : '',
    legacy: 0,
    date: p.date ?? new Date().toISOString().slice(0, 10),
  };
  card.legacy = legacyPoints(card, p.history);
  return card;
}

/** What a career is worth to the next one. */
export function legacyPoints(card: CareerCard, history: SeasonRow[]) {
  const titles = history.filter((h) => h.fate === 'champions').length;
  const promotions = history.filter((h) => h.fate === 'promoted').length;
  const topFlight = history.filter((h) => h.tier === 4).length;
  return Math.round(card.goals + card.assists * 0.5 + promotions * 10 + titles * 25 + topFlight * 8 + Math.max(0, card.peakOvr - 50) + card.seasons * 2);
}

// ---------------------------------------------------------------------------
// Unlocks

export interface Unlock {
  id: string;
  kind: 'background' | 'perk';
  name: string;
  cost: number;
  blurb: string;
}

export const UNLOCKS: Unlock[] = [
  { id: 'street', kind: 'background', name: 'Street footballer', cost: 40, blurb: 'Grew up on the cages: +6 shooting, +4 power, −3 composure.' },
  { id: 'academy', kind: 'background', name: 'Academy graduate', cost: 40, blurb: 'Released at 16 but well coached: +5 passing, +5 composure.' },
  { id: 'wonderkid', kind: 'background', name: 'Wonderkid', cost: 150, blurb: 'Everyone’s heard of you: +8 to every stat and 15 fame.' },
  { id: 'nextgen', kind: 'background', name: 'Next generation', cost: 0, blurb: 'Your dad played: +3 to every stat and 10 fame. Needs a career in the Hall of Fame.' },
  { id: 'luckyboots', kind: 'perk', name: 'Lucky boots', cost: 80, blurb: 'A slightly bigger sweet spot on every kick, every career.' },
  { id: 'ironlegs', kind: 'perk', name: 'Iron legs', cost: 60, blurb: 'Drills cost 15 energy instead of 20.' },
  { id: 'agent', kind: 'perk', name: 'A proper agent', cost: 70, blurb: 'One more club bids for you every summer.' },
  { id: 'publegend', kind: 'perk', name: 'Pub legend', cost: 50, blurb: 'Start every career with 15 fame.' },
];

export const unlockById = (id: string) => UNLOCKS.find((u) => u.id === id) ?? null;

/** A new career's start from its background (and perks). */
export function startFor(background: string | null, perks: string[], base: Stats): { stats: Stats; fame: number } {
  const s = { ...base };
  let fame = perks.includes('publegend') ? 15 : 0;
  const add = (d: Partial<Stats>) => (Object.keys(d) as (keyof Stats)[]).forEach((k) => (s[k] = Math.max(1, Math.min(99, s[k] + (d[k] ?? 0)))));
  if (background === 'street') add({ shooting: 6, power: 4, composure: -3 });
  if (background === 'academy') add({ passing: 5, composure: 5 });
  if (background === 'wonderkid') {
    add({ shooting: 8, passing: 8, power: 8, composure: 8 });
    fame += 15;
  }
  if (background === 'nextgen') {
    add({ shooting: 3, passing: 3, power: 3, composure: 3 });
    fame += 10;
  }
  return { stats: s, fame: Math.min(100, fame) };
}

export const ENDINGS: Record<EndReason, string> = {
  retired: 'Hung up the boots',
  injury: 'Career ended by injury',
  released: 'Released, and nobody came calling',
};
