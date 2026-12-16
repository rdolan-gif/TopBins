// The week between matches (DESIGN.md section 4): two sessions to fill with training drills or
// rest, energy that matches and drills use up, and wages paid each week.

import type { MomentType, Tier } from './shot';
import type { Stats } from './player';

export const SESSIONS = 2; // per week
export const ENERGY = {
  max: 100,
  match: 25, // a game takes it out of you
  drill: 20,
  rest: 35,
  weekly: 15, // you recover a bit anyway
};

export interface Drill {
  id: 'finishing' | 'passing' | 'freekicks' | 'penalties';
  name: string;
  stat: keyof Stats;
  types: MomentType[]; // the kicks it's made of (in turn)
  kicks: number;
  blurb: string;
}

export const DRILLS: Drill[] = [
  { id: 'finishing', name: 'Finishing', stat: 'shooting', types: ['edge', 'oneOnOne'], kicks: 5, blurb: 'Five chances in and around the box. Find the corners.' },
  { id: 'passing', name: 'Passing', stat: 'passing', types: ['pass'], kicks: 5, blurb: 'Five passes into runners. Weight them into their stride.' },
  { id: 'freekicks', name: 'Free kicks', stat: 'power', types: ['freekick'], kicks: 5, blurb: 'Five free kicks over the wall. Strike through the ball.' },
  { id: 'penalties', name: 'Penalties', stat: 'composure', types: ['penalty'], kicks: 5, blurb: 'Five from the spot with the keeper trying to put you off.' },
];

export const drillById = (id: string) => DRILLS.find((d) => d.id === id) ?? DRILLS[0];

/** Did that kick count? Goals, assists and passes that found their man. */
export const isHit = (tier: Tier | undefined) => !!tier && ['goal', 'topbins', 'screamer', 'assist', 'pass'].includes(tier);

const learn = (age: number) => (age <= 20 ? 1 : age <= 24 ? 0.8 : age <= 29 ? 0.5 : 0.25);

/** What a drill teaches you: mostly its own stat, a touch of composure for doing it well. Smaller
 * steps than a match: two good sessions a week is worth a match or so. */
export function drillGrowth(stats: Stats, age: number, drill: Drill, hits: number, perfects: number): Stats {
  const k = learn(age);
  const score = hits / drill.kicks;
  const gain = k * (0.15 + 0.75 * score + 0.06 * perfects);
  const grow = (v: number, g: number) => Math.max(1, Math.min(99, v + g * (1 - v / 110)));
  const out = { ...stats };
  out[drill.stat] = grow(out[drill.stat], gain);
  if (drill.stat !== 'composure' && score >= 0.6) out.composure = grow(out.composure, 0.1 * k);
  return out;
}

/** Tired legs: a smaller sweet spot (energy 60+ is fully fresh). */
export const fatigue = (energy: number) => 0.7 + 0.3 * Math.min(1, Math.max(0, energy / 60));
/** Morale nudges it too: up to 8% either way. */
export const moraleFactor = (morale: number) => 0.92 + 0.16 * (Math.max(0, Math.min(100, morale)) / 100);

export const energyWord = (e: number) => (e >= 75 ? 'Fresh' : e >= 50 ? 'Fine' : e >= 30 ? 'Tired' : 'Exhausted');

/** Weekly pay: the contract wage, or petrol money from the landlord at the pub. */
export const weeklyPay = (wage: number | undefined) => wage ?? 20;
