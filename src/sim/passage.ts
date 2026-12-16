// Passages of play (DESIGN.md section 3, "Matchday"): a move starts from a free kick, a corner,
// a throw-in or winning the ball back, you swipe passes between teammates, and it ends in a
// chance. Each step is an ordinary ShotSetup, generated from where the ball is.

import { DEG, add, clamp, len, norm, rng, scale, sub, v3, V3 } from './math';
import { ballAt, base, edgeAt, flat, generateMoment, keeperFor, oneOnOneAt, toDrag } from './moments';
import type { MomentType, Mover, ShotSetup } from './shot';

export type PassageStart = 'freekick' | 'penalty' | 'corner' | 'throwin' | 'regain';

export const START_NAMES: Record<PassageStart, string> = {
  freekick: 'Free kick',
  penalty: 'Penalty',
  corner: 'Corner',
  throwin: 'Throw-in',
  regain: 'Won it back',
};

/** Set pieces are one kick; throw-ins and turnovers are passing moves. */
export const isMove = (s: PassageStart) => s === 'throwin' || s === 'regain';

const WEIGHTS: Record<PassageStart, number> = { regain: 3, throwin: 2.5, freekick: 1.5, corner: 1.2, penalty: 0.5 };

export function randomStart(seed: number): PassageStart {
  const r = rng(seed * 31 + 7)();
  const keys = Object.keys(WEIGHTS) as PassageStart[];
  const total = keys.reduce((s, k) => s + WEIGHTS[k], 0);
  let acc = 0;
  for (const k of keys) {
    acc += WEIGHTS[k] / total;
    if (r < acc) return k;
  }
  return 'regain';
}

// ---------------------------------------------------------------------------
// The players in a move

export const FIRST = ['Jake', 'Tom', 'Ollie', 'Kai', 'Marcus', 'Leon', 'Danny', 'Ryan', 'Theo', 'Sami', 'Luca', 'Ben', 'Callum', 'Jordan', 'Ade', 'Reece', 'Mo', 'Harvey'];
export const LAST = ['Pike', 'Hollins', 'Mbeki', 'Doyle', 'Varga', 'Okafor', 'Price', 'Sato', 'Lund', 'Quinn', 'Ferris', 'Abara', 'Kowal', 'Brannigan', 'Nyland', 'Tully', 'Castell', 'Mercer'];

export interface Player {
  name: string;
  number: number;
  seed: number; // look
  you: boolean;
}

/** You plus four teammates (index 0 is you). */
export function makeSquad(seed: number, yourNumber: number): Player[] {
  const r = rng(seed * 61 + 29);
  const used = new Set([yourNumber]);
  const squad: Player[] = [{ name: 'You', number: yourNumber, seed: 0, you: true }];
  for (let i = 0; i < 4; i++) {
    let number = 2 + Math.floor(r() * 22);
    while (used.has(number)) number = 2 + Math.floor(r() * 22);
    used.add(number);
    squad.push({ name: `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`, number, seed: Math.floor(r() * 1e9), you: false });
  }
  return squad;
}

/** Who's on the ball and who's making runs. You're always one or the other. */
export function pickCast(seed: number, squad: Player[], carrier: number, n: number): number[] {
  const r = rng(seed * 13 + 5);
  const pool = squad.map((_, i) => i).filter((i) => i !== carrier);
  const out: number[] = [];
  if (carrier !== 0) out.push(0);
  while (out.length < n) {
    const k = pool.filter((i) => !out.includes(i));
    out.push(k[Math.floor(r() * k.length)]);
  }
  // Shuffle so you're not always the same runner.
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------------------------------------------------------------------------
// Steps

/** Where a move starts. */
export function startBall(start: PassageStart, seed: number): V3 {
  const r = rng(seed * 7 + 1);
  const side = r() < 0.5 ? -1 : 1;
  // Throw-in: taken short and quick, you pick it up just inside the touchline.
  if (start === 'throwin') return ballAt(side * (30 + r() * 2), 26 + r() * 14);
  return ballAt(side * r() * 14, 30 + r() * 10);
}

/**
 * A pass: 2-3 teammates make runs, each tracked by a marker who'll cut out a poor ball, and
 * someone closes you down. `final`: the runs go towards goal, to set up the shot.
 */
export function passStep(seed: number, L: number, ball: V3, nMates: number, final: boolean, title: string): ShotSetup {
  const r = rng(seed * 17 + 3);
  const toGoal = norm(v3(-ball.x * 0.5, 0, -ball.z));
  const s = base('pass', seed, L, ball, toGoal);
  s.title = title;
  s.receive = 'control';
  s.controls = 'swipe';
  const movers: Mover[] = [];
  const spread = [-1, 1, 0];
  const centre = clamp(ball.x * 0.45, -12, 12);
  const window = Math.max(2.6, 4.6 - 1.6 * L);
  // Runs start as soon as you have the ball and last a bit longer than you have to pick a pass.
  const runFor = window + 1.2;
  for (let i = 0; i < nMates; i++) {
    const lane = centre + spread[i] * (6 + r() * 2.5) + (r() * 2 - 1) * 1.5;
    const x = clamp(lane, -29, 29);
    // Runs: in behind into shooting range at the end of a move, otherwise showing for it.
    const to = final ? v3(clamp(x * 0.6, -14, 14), 0, 12 + r() * 10) : v3(x, 0, clamp(ball.z - 6 - r() * 10, 18, 40));
    const from = add(to, final ? v3((r() * 2 - 1) * 3, 0, 9 + r() * 5) : v3((r() < 0.5 ? -1 : 1) * (2 + r() * 2), 0, 3 + r() * 3));
    const speed = len(sub(to, from)) / runFor;
    movers.push({ role: 'mate', from, to, speed, delay: 0, pre: true, block: false, contest: false });
    // One runner is always free; the others have a marker goal-side who tracks the run.
    if (i === nMates - 1 && nMates > 1) continue;
    const gap = 1.5 - 0.5 * L;
    const off = v3((r() < 0.5 ? -1 : 1) * gap, 0, -gap);
    const mFrom = add(from, off);
    const mTo = add(to, scale(off, 0.6));
    movers.push({ role: 'def', from: mFrom, to: mTo, speed: (len(sub(mTo, mFrom)) / runFor) * (0.92 + 0.16 * L), delay: 0.15, pre: true, block: false, contest: true });
  }
  // Someone close to you, who'll slide in as you play it.
  const press = add(flat(ball), scale(norm(v3(r() * 2 - 1, 0, -1)), 3.4 + r() * 1.5));
  const at = sub(flat(ball), scale(norm(sub(flat(ball), press)), 0.9));
  movers.push({ role: 'def', from: press, to: at, speed: len(sub(at, press)) / window, delay: 0, pre: true, block: true, contest: false });
  s.movers = movers;
  s.window = window;
  s.speed = [7, 27];
  s.sweet = { center: 0.45, width: 0.6 };
  s.keeper = keeperFor(L);
  s.aimElev = 2 * DEG;
  s.runup = 0.25;
  // Look over the runs.
  const mid = movers.filter((m) => m.role === 'mate').reduce((a, m) => add(a, scale(m.to, 1 / nMates)), v3());
  s.view = { from: ball, dir: norm(add(scale(norm(sub(mid, flat(ball))), 0.6), scale(toGoal, 0.4))), height: 7.5, back: 8 };
  return toDrag(s);
}

/** The chance at the end of a move: through on goal, or a shot with defenders closing. */
export function shotStep(seed: number, L: number, at: { x: number; z: number }): ShotSetup {
  const ball = ballAt(at.x, Math.max(9, at.z));
  const s = ball.z < 17 && Math.abs(ball.x) < 11 ? oneOnOneAt(seed, L, ball) : edgeAt(seed, L, ball);
  if (s.type === 'edge') s.title = ball.z > 26 ? 'LONG RANGE' : 'SHOOT!';
  return toDrag(s);
}

/** The first step of a passage. Set pieces reuse the dedicated moments. */
export function firstStep(start: PassageStart, seed: number, L: number, passes: number): ShotSetup {
  if (!isMove(start)) return generateMoment(start as MomentType, seed, L);
  return passStep(seed, L, startBall(start, seed), passes === 1 ? 2 : 3, passes === 1, start === 'throwin' ? 'THROW-IN' : 'WON IT BACK!');
}

/** How many passes before the chance. */
export const passesFor = (seed: number) => (rng(seed * 3 + 11)() < 0.55 ? 2 : 1);
