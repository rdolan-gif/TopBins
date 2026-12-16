// The week between matches (DESIGN.md section 4): two sessions to fill with training drills or
// rest, energy that matches and drills use up, and wages paid each week.

import type { MomentType, ShotSetup, Tier } from './shot';
import type { Stats } from './player';
import { base, generateMoment } from './moments';
import { BALL_R } from './constants';
import { norm, rng, v3 } from './math';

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
  { id: 'finishing', name: 'Finishing', stat: 'shooting', types: ['oneOnOne', 'edge'], kicks: 3, blurb: 'One-on-one, then two from the edge of the box. Find the corners.' },
  { id: 'passing', name: 'Passing', stat: 'passing', types: ['pass'], kicks: 3, blurb: 'Through the cones into the rebounder. The gate gets tighter.' },
  { id: 'freekicks', name: 'Free kicks', stat: 'power', types: ['freekick'], kicks: 3, blurb: 'Three free kicks over the wall, each one trickier.' },
  { id: 'penalties', name: 'Penalties', stat: 'composure', types: ['penalty'], kicks: 3, blurb: 'Three from the spot. The keeper gets sharper every time.' },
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

// ---------------------------------------------------------------------------
// The three attempts of each drill: the same idea, set up a little differently each time and
// getting harder.

/** The setup for one attempt at a drill. */
export function drillSetup(id: Drill['id'], attempt: number, seed: number): ShotSetup {
  const a = Math.max(0, Math.min(2, attempt));
  if (id === 'passing') return boardPass(a, seed);
  seed += a * 7919; // a different spot each attempt
  const s =
    id === 'finishing'
      ? generateMoment((['oneOnOne', 'edge', 'edge'] as const)[a], seed, 0.1 * a)
      : id === 'freekicks'
        ? generateMoment('freekick', seed, 0.15 * a)
        : generateMoment('penalty', seed, 0.3 * a);
  return { ...s, title: `${drillById(id).name.toUpperCase()} ${a + 1}/3` };
}

/** Passing: through a gate of cones into a rebounder board, from further and wider each time. */
function boardPass(a: number, seed: number): ShotSetup {
  const r = rng(seed * 13 + a);
  const side = r() < 0.5 ? -1 : 1;
  const spots = [
    { x: 0, z: 26, gate: 1.5 },
    { x: side * 6, z: 28, gate: 1.25 },
    { x: -side * 8, z: 31, gate: 1.05 },
  ];
  const sp = spots[a];
  const board = { x: (r() * 2 - 1) * 1.2, z: 14 };
  const ball = v3(sp.x, BALL_R, sp.z);
  const toBoard = norm(v3(board.x - ball.x, 0, board.z - ball.z));
  // The gate sits 40% of the way along, square to the pass.
  const gate = { x: ball.x + (board.x - ball.x) * 0.6, z: ball.z + (board.z - ball.z) * 0.6, halfW: sp.gate };
  const s = base('pass', seed, 0, ball, toBoard);
  return {
    ...s,
    title: `PASSING ${a + 1}/3`,
    controls: 'drag',
    speed: [7, 30],
    runup: 0.3,
    aimElev: 0,
    distance: Math.hypot(board.x - ball.x, board.z - ball.z),
    target: { x: board.x, z: board.z, halfW: 0.95, h: 0.85, gate },
    keeper: { ...s.keeper },
    view: { from: ball, dir: toBoard },
  };
}
