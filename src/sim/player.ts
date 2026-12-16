// Your footballer's stats and how they grow (DESIGN.md section 4). Pure data.
// Stats are 0..100 and nudge the controls: a wider sweet spot, more power, more time on the ball.

import type { ShotSetup } from './shot';

export interface Stats {
  shooting: number; // sweet spot on shots
  passing: number; // sweet spot on passes and deliveries
  power: number; // top speed of your strikes
  composure: number; // extra time before you're closed down
}

export const STAT_NAMES: Record<keyof Stats, string> = { shooting: 'Shooting', passing: 'Passing', power: 'Power', composure: 'Composure' };
export const STAT_SHORT: Record<keyof Stats, string> = { shooting: 'SHO', passing: 'PAS', power: 'POW', composure: 'COM' };
export const STAT_KEYS = Object.keys(STAT_NAMES) as (keyof Stats)[];

/** A skinny 16-year-old: decent touch, not much power yet. */
export const START_STATS: Stats = { shooting: 40, passing: 40, power: 30, composure: 35 };
export const START_AGE = 16;

const cap = (v: number) => Math.max(1, Math.min(99, v));
/** Young players learn faster; gains slow as a stat gets high. */
const learn = (age: number) => (age <= 20 ? 1 : age <= 24 ? 0.8 : age <= 29 ? 0.5 : 0.25);
const grow = (v: number, gain: number) => cap(v + gain * (1 - v / 110));

export interface MatchContribution {
  goals: number;
  assists: number;
  onTarget: number;
  passes: number; // completed in moves
  rating: number;
}

/** What one match teaches you. Small steps: a season of decent games is worth ~10-15 points. */
export function matchGrowth(stats: Stats, age: number, c: MatchContribution): Stats {
  const k = learn(age);
  return {
    shooting: grow(stats.shooting, k * (0.3 + 0.9 * c.goals + 0.3 * c.onTarget)),
    passing: grow(stats.passing, k * (0.3 + 0.35 * c.passes + 0.8 * c.assists)),
    power: grow(stats.power, k * 0.25),
    composure: grow(stats.composure, k * (0.15 + Math.max(0, c.rating - 6) * 0.6)),
  };
}

/** A birthday at season's end: growing into your body as a teenager, slowing down after 30. */
export function seasonGrowth(stats: Stats, age: number): Stats {
  const body = age < 19 ? 4 : age < 23 ? 2 : age < 30 ? 0 : -2;
  const fade = age < 31 ? 0 : -(age - 30) * 0.8;
  return {
    shooting: cap(stats.shooting + fade * 0.5),
    passing: cap(stats.passing + fade * 0.3),
    power: cap(stats.power + body + fade),
    composure: cap(stats.composure + (age < 30 ? 1 : 0)),
  };
}

export const overall = (s: Stats) => Math.round((s.shooting + s.passing + s.power + s.composure) / 4);

/** Muscle on the character model follows power (0.1 skinny .. 0.9 strong). */
export const muscleFor = (s: Stats) => Math.max(0.1, Math.min(0.9, 0.1 + ((s.power - 30) / 60) * 0.8));

/** Your stats applied to a moment you're taking. 50 is neutral. (With drag controls the sweet-spot
 * radius comes from shooting/passing too: see sweetRadius.) */
export function applyStats(setup: ShotSetup, s: Stats): ShotSetup {
  const pass = setup.receive === 'control' || setup.type === 'pass' || setup.type === 'corner';
  const touch = pass ? s.passing : s.shooting;
  const out: ShotSetup = { ...setup, sweet: { ...setup.sweet, width: setup.sweet.width * (0.7 + (0.6 * touch) / 100) } };
  if (!pass) out.speed = [setup.speed[0], setup.speed[1] + (s.power - 50) * 0.06];
  // Composure: more room before whoever's closing you down gets there (and, with the old
  // countdown controls, a little longer to shoot).
  const room = 1 + ((s.composure - 50) / 100) * 0.4;
  out.movers = setup.movers.map((m) => {
    if (m.role !== 'def' || m.contest) return m;
    const B = setup.ball;
    return { ...m, from: { x: B.x + (m.from.x - B.x) * room, y: 0, z: B.z + (m.from.z - B.z) * room } };
  });
  if (setup.window != null) out.window = Math.max(1.6, setup.window + ((s.composure - 50) / 100) * 1.2);
  return out;
}

/** Drag controls: how close to the sweet spot counts as perfect. Better touch, bigger target. */
export const sweetRadius = (pass: boolean, s: Stats, difficulty: number) => (0.12 + 0.1 * ((pass ? s.passing : s.shooting) / 100)) * (1 - 0.2 * difficulty);
