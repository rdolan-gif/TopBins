// Generators for every match moment (DESIGN.md section 3). Each returns a ShotSetup that the
// one deterministic simulation (shot.ts) plays out. `level` is 0..1: league level + form.

import { BallState, stepBall } from './ball';
import { BALL_R, DT, KEEPER_Z } from './constants';
import { KeeperSetup } from './keeper';
import { add, clamp, copy, DEG, len, norm, rng, scale, sub, v3, V3 } from './math';
import { CrossSetup, generateFreeKick, MomentType, Mover, NO_WALL, ShotSetup, yawDir } from './shot';

export const MOMENT_TYPES: MomentType[] = ['freekick', 'penalty', 'edge', 'oneOnOne', 'corner', 'header', 'volley', 'pass'];

export const MOMENT_NAMES: Record<MomentType, string> = {
  freekick: 'Free kick',
  penalty: 'Penalty',
  edge: 'Edge of the box',
  oneOnOne: 'One-on-one',
  corner: 'Corner',
  header: 'Header',
  volley: 'Volley',
  pass: 'Through ball',
};

const WEIGHTS: Record<MomentType, number> = { freekick: 2, penalty: 1, edge: 2, oneOnOne: 2, corner: 1.5, header: 1.5, volley: 1.5, pass: 1.5 };

export function randomMomentType(seed: number): MomentType {
  const r = rng(seed * 31 + 7)();
  const total = MOMENT_TYPES.reduce((s, t) => s + WEIGHTS[t], 0);
  let acc = 0;
  for (const t of MOMENT_TYPES) {
    acc += WEIGHTS[t] / total;
    if (r < acc) return t;
  }
  return 'freekick';
}

export function generateMoment(type: MomentType, seed: number, level = 0): ShotSetup {
  return toDrag(momentFor(type, seed, level));
}

/**
 * One control for everything but headers and volleys: pull back to aim, tap the ball (DESIGN.md
 * section 3, "Controls"). No countdown while you aim: whoever was closing you down is already
 * close, and slides in as you strike it. Runners wait for the pass, then burst onto it.
 */
export function toDrag(s: ShotSetup): ShotSetup {
  if (s.controls === 'timing') return s;
  const movers = s.movers.map((m) => {
    if (m.role === 'def' && m.pre && !m.contest) {
      const from = add(m.from, scale(sub(m.to, m.from), 0.8));
      return { ...m, from, pre: false };
    }
    if (m.pre) return { ...m, pre: false };
    return m;
  });
  return { ...s, controls: 'drag', window: null, movers, runup: Math.min(s.runup || 0.85, s.type === 'freekick' || s.type === 'penalty' || s.type === 'corner' ? 0.85 : 0.3) };
}

function momentFor(type: MomentType, seed: number, level = 0): ShotSetup {
  const L = clamp(level, 0, 1);
  switch (type) {
    case 'freekick':
      return generateFreeKick(seed, L);
    case 'penalty':
      return penalty(seed, L);
    case 'edge':
      return edge(seed, L);
    case 'oneOnOne':
      return oneOnOne(seed, L);
    case 'corner':
      return corner(seed, L);
    case 'header':
      return crossMoment(seed, L, 'header');
    case 'volley':
      return crossMoment(seed, L, 'volley');
    case 'pass':
      return throughBall(seed, L);
  }
}

// ---------------------------------------------------------------------------

export const keeperFor = (L: number, x0 = 0, extra: Partial<KeeperSetup> = {}): KeeperSetup => ({
  x0,
  z: KEEPER_Z,
  react: 0.3 - 0.07 * L,
  reach: 1 + 0.07 * L,
  readNoise: 0.38 - 0.14 * L,
  ...extra,
});

export const flat = (p: V3) => v3(p.x, 0, p.z);
export const ballAt = (x: number, z: number) => v3(x, BALL_R, z);

export function base(type: MomentType, seed: number, L: number, ball: V3, toGoal: V3): ShotSetup {
  const d = Math.hypot(ball.x, ball.z);
  return {
    type,
    title: type.toUpperCase(),
    controls: 'shot',
    seed,
    ball,
    distance: d,
    angleDeg: Math.atan2(ball.x, ball.z) / DEG,
    toGoal,
    wall: NO_WALL(toGoal),
    keeper: keeperFor(L),
    sweet: { center: 0.6, width: 0.13 - 0.04 * L },
    difficulty: L,
    movers: [],
    window: null,
    speed: [19, 35],
    runup: 0.85,
    aimElev: 10 * DEG,
    view: { from: ball, dir: toGoal },
  };
}

/** A spot at distance/angle from goal centre, kept outside the box if asked. */
function spot(r: () => number, dMin: number, dMax: number, maxAng: number, outsideBox: boolean) {
  for (let i = 0; i < 64; i++) {
    const dist = dMin + r() * (dMax - dMin);
    const ang = (r() * 2 - 1) * maxAng * DEG;
    const x = dist * Math.sin(ang);
    const z = dist * Math.cos(ang);
    if (!outsideBox || z >= 16.8 || Math.abs(x) >= 20.6) return { x, z };
  }
  return { x: 0, z: dMax };
}

function penalty(seed: number, L: number): ShotSetup {
  const r = rng(seed);
  const s = base('penalty', seed, L, ballAt(0, 11), v3(0, 0, -1));
  s.title = 'PENALTY';
  s.keeper = keeperFor(L, 0, { z: 0.12, react: 0, reach: 1 + 0.05 * L, readNoise: 0.2, penalty: { read: 0.22 + 0.3 * L } });
  s.sweet = { center: 0.64 + (r() * 2 - 1) * 0.05, width: 0.14 - 0.04 * L };
  s.speed = [16, 32];
  s.aimElev = 5 * DEG;
  return s;
}

function edge(seed: number, L: number): ShotSetup {
  const r = rng(seed);
  const p = spot(r, 18.5, 23, 28, true);
  return edgeAt(seed, L, ballAt(p.x, p.z), r);
}

/** Shot with defenders closing in, from wherever the ball is (also ends a passage of play). */
export function edgeAt(seed: number, L: number, ball: V3, r = rng(seed)): ShotSetup {
  const toGoal = norm(v3(-ball.x, 0, -ball.z));
  const s = base('edge', seed, L, ball, toGoal);
  s.title = 'EDGE OF THE BOX';
  const n = L > 0.5 ? 3 : 2;
  const movers: Mover[] = [];
  let window = Infinity;
  for (let i = 0; i < n; i++) {
    const side = i % 2 ? 1 : -1;
    const ang = side * (25 + r() * 35 + i * 8) * DEG;
    const dir = yawDir(toGoal, ang);
    const from = flat(add(ball, scale(dir, 8.5 + r() * 3)));
    const approach = norm(sub(flat(ball), from));
    const to = sub(flat(ball), scale(approach, 0.9));
    // Paced so you get ~5 s at Sunday League, ~3 s in the Top Flight.
    const speed = (len(sub(sub(flat(ball), scale(approach, 0.9)), from)) / (5 - 2 * L)) * (0.95 + r() * 0.15);
    movers.push({ role: 'def', from, to, speed, delay: 0, pre: true, block: true, contest: false });
    window = Math.min(window, len(sub(to, from)) / speed);
  }
  s.movers = movers;
  s.window = Math.max(2.8, window);
  s.runup = 0.25;
  s.aimElev = 9 * DEG;
  s.controls = 'swipe';
  s.sweet = { center: 0.6 + (r() * 2 - 1) * 0.06, width: 0.3 - 0.08 * L };
  return s;
}

function oneOnOne(seed: number, L: number): ShotSetup {
  const r = rng(seed);
  const p = spot(r, 13, 19, 25, false);
  return oneOnOneAt(seed, L, ballAt(p.x, p.z), r);
}

/** Through on goal from wherever the ball is. */
export function oneOnOneAt(seed: number, L: number, ball: V3, r = rng(seed)): ShotSetup {
  const toGoal = norm(v3(-ball.x, 0, -ball.z));
  const s = base('oneOnOne', seed, L, ball, toGoal);
  s.title = 'ONE-ON-ONE';
  s.keeper = keeperFor(L, 0, { react: 0.24 - 0.06 * L, reach: 1.05 + 0.07 * L, readNoise: 0.32 - 0.12 * L, spread: 1.25 });
  s.rush = { z0: 1.5, speed: 2.2 + 1.6 * L, stop: 3.2 };
  const window = 5 - 2 * L;
  const lateral = v3(-toGoal.z, 0, toGoal.x);
  const from = flat(add(add(ball, scale(toGoal, -8.5)), scale(lateral, (r() < 0.5 ? -1 : 1) * 1.5)));
  const to = flat(sub(ball, scale(toGoal, 0.9)));
  s.movers = [{ role: 'def', from, to, speed: len(sub(to, from)) / window, delay: 0, pre: true, block: false, contest: false }];
  s.window = window;
  s.speed = [16, 33];
  s.runup = 0.25;
  s.aimElev = 7 * DEG;
  s.controls = 'swipe';
  s.sweet = { center: 0.5 + (r() * 2 - 1) * 0.05, width: 0.32 - 0.08 * L };
  return s;
}

function corner(seed: number, L: number): ShotSetup {
  const r = rng(seed);
  const side = r() < 0.5 ? -1 : 1;
  const ball = ballAt(side * 33.6, 0.6);
  const aimAt = v3(0, 0, 8.5);
  const toGoal = norm(sub(aimAt, flat(ball)));
  const s = base('corner', seed, L, ball, toGoal);
  s.title = 'CORNER';
  s.receive = 'header';
  s.keeper = keeperFor(L, side * 0.6, { react: 0.32 - 0.06 * L });
  const targets = [v3(side * 2.6, 0, 4.8), v3(side * 0.3, 0, 7.6), v3(-side * 2.8, 0, 6.3)];
  const movers: Mover[] = [];
  targets.forEach((tgt, i) => {
    const from = v3((r() * 2 - 1) * 4, 0, 13 + r() * 2.5);
    const t2 = add(tgt, v3((r() * 2 - 1) * 0.6, 0, (r() * 2 - 1) * 0.6));
    movers.push({ role: 'mate', from, to: t2, speed: 6.5, delay: 0.1 * i, pre: false, block: false, contest: false });
    const lat = i % 2 ? 0.75 : -0.75;
    movers.push({
      role: 'def',
      from: add(from, v3(lat, 0, -0.9)),
      to: add(t2, v3(lat, 0, -0.85)),
      speed: 6.5 * (0.85 + 0.25 * L),
      delay: 0.1 * i,
      pre: false,
      block: false,
      contest: true,
    });
  });
  s.movers = movers;
  s.speed = [14, 30];
  s.aimElev = 20 * DEG;
  s.sweet = { center: 0.55 + (r() * 2 - 1) * 0.06, width: 0.15 - 0.04 * L };
  s.distance = 30;
  // High broadcast angle from behind the flag, looking into the box.
  s.view = { from: add(ball, scale(toGoal, 6)), dir: toGoal, height: 6.5, back: 7 };
  return s;
}

/** Find a delivery from `from` that meets point P at height hP (simulated, so drag is included). */
function solveCross(from: V3, P: V3, hP: number, speed: number, maxElev: number): { launch: BallState; t: number } {
  const dirH = norm(v3(P.x - from.x, 0, P.z - from.z));
  let best = { err: Infinity, launch: null as BallState | null, t: 1 };
  for (let e = 0; e <= maxElev; e += 0.5) {
    const el = e * DEG;
    const launch: BallState = { p: copy(from), v: v3(dirH.x * Math.cos(el) * speed, Math.sin(el) * speed, dirH.z * Math.cos(el) * speed), w: v3() };
    const b: BallState = { p: copy(launch.p), v: copy(launch.v), w: v3() };
    let t = 0;
    let bestD = Infinity;
    let atY = 0;
    let atT = 0;
    while (t < 3) {
      stepBall(b, t, null);
      t += DT;
      const d = Math.hypot(b.p.x - P.x, b.p.z - P.z);
      if (d < bestD) {
        bestD = d;
        atY = b.p.y;
        atT = t;
      } else if (d > bestD + 1) break;
    }
    const err = Math.abs(atY - hP) + bestD;
    if (err < best.err) best = { err, launch, t: atT };
  }
  return { launch: best.launch!, t: best.t };
}

function crossMoment(seed: number, L: number, kind: 'header' | 'volley'): ShotSetup {
  const r = rng(seed);
  const side = r() < 0.5 ? -1 : 1;
  let crosser: V3;
  let P: V3;
  let hP: number;
  let speed: number;
  if (kind === 'header') {
    crosser = ballAt(side * (20 + r() * 4), 4 + r() * 5);
    P = v3(-side * (0.3 + r() * 2), 0, 7 + r() * 3.5);
    hP = 2.0;
    speed = 21 + r() * 2;
  } else {
    // Cut back from the byline to the edge of the six-yard box / penalty spot.
    crosser = ballAt(side * (9 + r() * 4), 1.2 + r());
    P = v3(-side * r() * 1.5, 0, 10.5 + r() * 3);
    hP = 0.35;
    speed = 13.5 + r() * 2;
  }
  const sol = solveCross(crosser, P, hP, speed, kind === 'header' ? 30 : 12);
  // Where the ball actually is at its closest pass: that's the contact point.
  const b: BallState = { p: copy(sol.launch.p), v: copy(sol.launch.v), w: v3() };
  for (let t = 0; t < sol.t - 1e-9; t += DT) stepBall(b, t, null);
  const contact = copy(b.p);
  const toGoal = norm(v3(-contact.x, 0, -contact.z));
  const s = base(kind, seed, L, crosser, toGoal);
  s.title = kind === 'header' ? 'HEADER' : 'VOLLEY';
  s.controls = 'timing';
  const window = 0.22 - 0.06 * L;
  const cross: CrossSetup = { kind, launch: sol.launch, contact, idealT: sol.t, window };
  s.cross = cross;
  const heroFrom = add(flat(contact), v3(side * 1.2, 0, 4.2));
  const heroTo = flat(contact);
  const movers: Mover[] = [
    { role: 'crosser', from: flat(crosser), to: flat(crosser), speed: 0, delay: 0, pre: false, block: false, contest: false },
    { role: 'hero', from: heroFrom, to: heroTo, speed: len(sub(heroTo, heroFrom)) / sol.t, delay: 0, pre: false, block: false, contest: false },
  ];
  // A defender tracking the run (and, for a volley, trying to get in the way of the shot).
  const defFrom = add(heroFrom, v3(-side * 1.1, 0, -0.8));
  const defTo = kind === 'header' ? add(heroTo, v3(-side * 0.9, 0, -0.5)) : add(heroTo, scale(toGoal, 2.6 + 0.6 * (1 - L)));
  movers.push({ role: 'def', from: defFrom, to: defTo, speed: len(sub(defTo, defFrom)) / (sol.t * (1.15 - 0.15 * L)), delay: 0, pre: false, block: kind === 'volley', contest: false });
  s.movers = movers;
  s.keeper = keeperFor(L, clamp(contact.x * 0.2, -0.8, 0.8));
  s.aimElev = kind === 'header' ? -6 * DEG : 4 * DEG;
  s.distance = Math.hypot(contact.x, contact.z);
  s.view = { from: contact, dir: toGoal };
  s.runup = 0;
  // The timing meter fills to 0.8 at the perfect moment.
  s.sweet = { center: 0.8, width: ((2 * window) / sol.t) * 0.8 };
  return s;
}

function throughBall(seed: number, L: number): ShotSetup {
  const r = rng(seed);
  const side = r() < 0.5 ? -1 : 1;
  const ball = ballAt(side * (2 + r() * 6), 33 + r() * 5);
  const mateFrom = v3(side * (10 + r() * 4), 0, 29 + r() * 2);
  const mateTo = v3(side * (4 + r() * 4), 0, 10 + r() * 3);
  const mateSpeed = 7.2;
  const toTarget = norm(sub(mateTo, flat(ball)));
  const s = base('pass', seed, L, ball, toTarget);
  s.title = 'THROUGH BALL';
  s.receive = 'feet';
  const defFrom = add(mateFrom, v3(-side * 2.5, 0, -1.5));
  const defTo = add(mateTo, v3(-side * 1.3, 0, 0.9));
  s.movers = [
    { role: 'mate', from: mateFrom, to: mateTo, speed: mateSpeed, delay: 0, pre: false, block: false, contest: false },
    { role: 'def', from: defFrom, to: defTo, speed: 6.6 + 1.2 * L, delay: 0.15, pre: false, block: false, contest: true },
  ];
  // Ideal weight: the pass reaches the run's end as the runner does.
  const tMate = len(sub(mateTo, mateFrom)) / mateSpeed;
  const dist = len(sub(mateTo, flat(ball)));
  let bestS = 14;
  let bestErr = Infinity;
  for (let sp = 8; sp <= 26; sp += 0.25) {
    const el = 2 * DEG;
    const b: BallState = { p: copy(ball), v: v3(toTarget.x * Math.cos(el) * sp, Math.sin(el) * sp, toTarget.z * Math.cos(el) * sp), w: v3() };
    let t = 0;
    while (t < 5 && Math.hypot(b.p.x - ball.x, b.p.z - ball.z) < dist) {
      stepBall(b, t, null);
      t += DT;
    }
    const err = Math.abs(t - tMate);
    if (err < bestErr) {
      bestErr = err;
      bestS = sp;
    }
  }
  s.speed = [8, 26];
  s.sweet = { center: clamp((bestS - 8) / 18, 0.15, 0.9), width: 0.24 - 0.06 * L };
  s.controls = 'swipe';
  s.keeper = keeperFor(L, clamp(mateTo.x * 0.25, -0.9, 0.9));
  s.aimElev = 2 * DEG;
  s.runup = 0.25;
  s.distance = Math.hypot(ball.x, ball.z);
  s.view = { from: ball, dir: norm(v3(-ball.x * 0.6 + mateTo.x * 0.4, 0, -ball.z)) };
  return s;
}
