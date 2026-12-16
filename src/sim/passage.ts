// Passages of play (DESIGN.md section 3, "Matchday"): a move starts from a free kick, a corner,
// a throw-in or winning the ball back, you swipe passes between teammates, and it ends in a
// chance. Each step is an ordinary ShotSetup, generated from where the ball is.

import { DEG, add, clamp, len, norm, rng, scale, sub, v3, V3 } from './math';
import { ballAt, base, edgeAt, flat, generateMoment, keeperFor, oneOnOneAt, toDrag } from './moments';
import { MOVER_STRIDE, type MomentType, type Mover, type ShotRecord, type ShotSetup } from './shot';

export type PassageStart = 'freekick' | 'penalty' | 'corner' | 'throwin' | 'regain' | 'counter' | 'press' | 'shortCorner' | 'wideFreekick';

export const START_NAMES: Record<PassageStart, string> = {
  freekick: 'Free kick',
  penalty: 'Penalty',
  corner: 'Corner',
  throwin: 'Throw-in',
  regain: 'Won it back',
  counter: 'Counter-attack',
  press: 'Pressed high',
  shortCorner: 'Short corner',
  wideFreekick: 'Wide free kick',
};

/** Set pieces are one kick; the rest are passing moves. All in the opposition half. */
export const isMove = (s: PassageStart) => s === 'throwin' || s === 'regain' || s === 'counter' || s === 'press' || s === 'shortCorner';

const WEIGHTS: Record<PassageStart, number> = {
  regain: 2.2,
  throwin: 1.8,
  counter: 1.6,
  press: 1.3,
  shortCorner: 0.8,
  freekick: 1.4,
  wideFreekick: 0.9,
  corner: 1.0,
  penalty: 0.45,
};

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
  switch (start) {
    // Throw-in: taken short and quick, you pick it up just inside the touchline.
    case 'throwin':
      return ballAt(side * (30 + r() * 2), 26 + r() * 14);
    // Counter: you've broken from near halfway, runners flying.
    case 'counter':
      return ballAt(side * r() * 10, 40 + r() * 6);
    // Pressed high: nicked off a defender 25-30 m out.
    case 'press':
      return ballAt(side * r() * 12, 24 + r() * 6);
    // Short corner: rolled to you near the byline, to cut it back.
    case 'shortCorner':
      return ballAt(side * (27 + r() * 4), 2 + r() * 3);
    default:
      return ballAt(side * r() * 14, 30 + r() * 10);
  }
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

const MOVE_TITLES: Partial<Record<PassageStart, string>> = {
  throwin: 'THROW-IN',
  regain: 'WON IT BACK!',
  counter: 'COUNTER!',
  press: 'PRESSED HIGH!',
  shortCorner: 'SHORT CORNER',
};

export const moveTitle = (start: PassageStart) => MOVE_TITLES[start] ?? 'PASS!';

/** The first step of a passage. Set pieces reuse the dedicated moments. */
export function firstStep(start: PassageStart, seed: number, L: number, passes: number): ShotSetup {
  if (start === 'wideFreekick') return wideFreeKick(seed, L);
  if (!isMove(start)) return generateMoment(start as MomentType, seed, L);
  return passStep(seed, L, startBall(start, seed), passes === 1 ? 2 : 3, passes === 1, MOVE_TITLES[start]!);
}

/** A free kick out wide: whip it in for a header (the corner's runs, from a different spot). */
function wideFreeKick(seed: number, L: number): ShotSetup {
  const r = rng(seed * 19 + 7);
  const side = r() < 0.5 ? -1 : 1;
  const c = generateMoment('corner', seed, L);
  const ball = ballAt(side * (18 + r() * 10), 18 + r() * 10);
  const toGoal = norm(sub(v3(0, 0, 8), flat(ball)));
  return { ...c, title: 'WIDE FREE KICK', ball, toGoal, distance: Math.hypot(ball.x, ball.z), view: { from: ball, dir: toGoal } };
}

/** How many passes before the chance. */
export const passesFor = (seed: number, start?: PassageStart) =>
  start === 'press' || start === 'shortCorner' ? 1 : rng(seed * 3 + 11)() < 0.55 ? 2 : 1;

// ---------------------------------------------------------------------------
// One move, one set of players (DESIGN.md section 3, "Matchday"): about four of yours against
// three defenders and the keeper. Everyone carries on from where they were: each touch's runs,
// marking and pressing start from the positions the last one ended in.

export interface PitchPlayer {
  id: number;
  side: 'us' | 'them';
  squad: number; // ours: index into the squad (0 is you); theirs: -1
  x: number;
  z: number;
  look: number; // look seed
  num: number;
}

export interface PassageWorld {
  players: PitchPlayer[];
  carrier: number; // id of the player on the ball
}

const clampX = (x: number) => clamp(x, -30, 30);
const clampZ = (z: number) => clamp(z, 6, 46);

/** Kick-off of a move: you (or a teammate) on the ball, three teammates ahead, three defenders. */
export function newWorld(start: PassageStart, seed: number, squad: Player[], carrierSquad: number, others: number[]): PassageWorld {
  const r = rng(seed * 23 + 9);
  const ball = startBall(start, seed);
  const players: PitchPlayer[] = [];
  const us = (i: number, x: number, z: number) =>
    players.push({ id: players.length, side: 'us', squad: i, x: clampX(x), z: clampZ(z), look: squad[i].seed, num: squad[i].number });
  us(carrierSquad, ball.x, ball.z);
  const centre = clamp(ball.x * 0.45, -10, 10);
  const lanes = [-1, 1, 0];
  others.forEach((sq, k) => {
    const x = centre + lanes[k % 3] * (7 + r() * 3) + (r() * 2 - 1) * 2;
    const z = Math.min(ball.z - 4 - r() * 8, 40) - (k === 2 ? 4 : 0);
    us(sq, x, Math.max(z, start === 'shortCorner' ? 12 : 10));
  });
  // Theirs: one near the ball (goal-side), the others goal-side of our two furthest forward.
  const used = new Set<number>();
  const nums = () => {
    let n = 2 + Math.floor(r() * 22);
    while (used.has(n)) n = 2 + Math.floor(r() * 22);
    used.add(n);
    return n;
  };
  const them = (x: number, z: number) => players.push({ id: 10 + players.filter((p) => p.side === 'them').length, side: 'them', squad: -1, x: clampX(x), z: clampZ(z), look: Math.floor(r() * 1e9), num: nums() });
  const toG = norm(v3(-ball.x, 0, -ball.z));
  them(ball.x + toG.x * 4 + (r() * 2 - 1), ball.z + toG.z * 4);
  const forward = players.filter((p) => p.side === 'us' && p.squad !== carrierSquad).sort((a, b) => a.z - b.z);
  for (const p of forward.slice(0, 2)) them(p.x + (r() < 0.5 ? -1 : 1) * 1.2, p.z - 1.6);
  return { players, carrier: 0 };
}

const playerById = (w: PassageWorld, id: number) => w.players.find((p) => p.id === id)!;
export const carrierOf = (w: PassageWorld) => playerById(w, w.carrier);

const moverOf = (p: PitchPlayer, role: Mover['role'], to: V3, speed: number, extra: Partial<Mover> = {}): Mover => ({
  role,
  from: v3(p.x, 0, p.z),
  to,
  speed,
  delay: 0,
  pre: false,
  block: false,
  contest: false,
  id: p.id,
  look: p.look,
  num: p.num,
  you: p.side === 'us' && p.squad === 0,
  ...extra,
});

/** Whoever's nearest the ball closes in (he'll slide in as you strike); he can't be miles off. */
function presser(w: PassageWorld, ball: V3) {
  const them = w.players.filter((p) => p.side === 'them');
  const near = them.reduce((a, b) => (Math.hypot(a.x - ball.x, a.z - ball.z) < Math.hypot(b.x - ball.x, b.z - ball.z) ? a : b));
  const d = Math.hypot(near.x - ball.x, near.z - ball.z);
  const at = d > 3.6 ? v3(ball.x + ((near.x - ball.x) / d) * 3.6, 0, ball.z + ((near.z - ball.z) / d) * 3.6) : v3(near.x, 0, near.z);
  return { near, at };
}

/** A pass in a move, from where everyone is now. `final`: the runs go into shooting range. */
export function worldStep(w: PassageWorld, seed: number, L: number, final: boolean, title: string): ShotSetup {
  const r = rng(seed * 17 + 3);
  const c = carrierOf(w);
  const ball = ballAt(c.x, c.z);
  const toGoal = norm(v3(-ball.x * 0.5, 0, -ball.z));
  const s = base('pass', seed, L, ball, toGoal);
  s.title = title;
  s.receive = 'control';
  const movers: Mover[] = [];
  const mates = w.players.filter((p) => p.side === 'us' && p.id !== w.carrier);
  const them = w.players.filter((p) => p.side === 'them');
  const { near, at } = presser(w, ball);
  const runTo = new Map<number, V3>();
  for (const p of mates) {
    // Away from the nearest defender, and forward.
    const d = them.reduce((a, b) => (Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b));
    const away = Math.sign(p.x - d.x) || (r() < 0.5 ? -1 : 1);
    const to = final
      ? v3(clamp(p.x * 0.6 + away * 2 + (r() * 2 - 1) * 2, -14, 14), 0, clamp(Math.min(p.z - 4 - r() * 4, 12 + r() * 10), 8, 24))
      : v3(clampX(p.x + away * (1.5 + r() * 2)), 0, clampZ(Math.min(p.z - 3 - r() * 5, ball.z + 2)));
    runTo.set(p.id, to);
    movers.push(moverOf(p, 'mate', to, 5));
  }
  // The rest of theirs mark the nearest of ours, goal-side of his run.
  const marked = new Set<number>();
  for (const d of them) {
    if (d === near) continue;
    let man: PitchPlayer | null = null;
    for (const p of mates) if (!marked.has(p.id) && (!man || Math.hypot(p.x - d.x, p.z - d.z) < Math.hypot(man.x - d.x, man.z - d.z))) man = p;
    if (!man) {
      movers.push(moverOf(d, 'def', v3(d.x, 0, d.z), 3));
      continue;
    }
    marked.add(man.id);
    const to = runTo.get(man.id)!;
    const g = norm(v3(-to.x, 0, -to.z));
    const gap = 1.4 - 0.5 * L;
    movers.push(moverOf(d, 'def', v3(to.x + g.x * gap + (d.x > man.x ? 0.5 : -0.5), 0, to.z + g.z * gap), 5 * (0.9 + 0.15 * L), { contest: true, delay: 0.15 }));
  }
  movers.push({ ...moverOf(near, 'def', v3(ball.x, 0, ball.z), 4, { block: true }), from: at });
  s.movers = movers;
  s.window = null;
  s.speed = [7, 27];
  s.sweet = { center: 0.45, width: 0.6 };
  s.keeper = keeperFor(L);
  s.aimElev = 2 * DEG;
  s.runup = 0.3;
  const mid = mates.reduce((a, p) => add(a, scale(runTo.get(p.id)!, 1 / mates.length)), v3());
  s.view = { from: ball, dir: norm(add(scale(norm(sub(mid, flat(ball))), 0.6), scale(toGoal, 0.4))), height: 7.5, back: 8 };
  return toDrag(s);
}

/** The chance at the end of a move, with the same players: through on goal, or a shot through traffic. */
export function worldShot(w: PassageWorld, seed: number, L: number): ShotSetup {
  const c = carrierOf(w);
  const ball = ballAt(c.x, Math.max(9, c.z));
  const them = w.players.filter((p) => p.side === 'them');
  const toG = norm(v3(-ball.x, 0, -ball.z));
  // Anyone between you and goal?
  const blocking = them.some((p) => {
    const rel = v3(p.x - ball.x, 0, p.z - ball.z);
    const along = rel.x * toG.x + rel.z * toG.z;
    const off = Math.abs(rel.x * toG.z - rel.z * toG.x);
    return along > 0 && along < Math.hypot(ball.x, ball.z) && off < 4;
  });
  const s = ball.z < 18 && Math.abs(ball.x) < 11 && !blocking ? oneOnOneAt(seed, L, ball) : edgeAt(seed, L, ball);
  s.title = s.type === 'oneOnOne' ? 'ONE-ON-ONE' : ball.z > 26 ? 'LONG RANGE' : 'SHOOT!';
  const movers: Mover[] = [];
  const { near, at } = presser(w, ball);
  movers.push({ ...moverOf(near, 'def', v3(ball.x, 0, ball.z), 4, { block: true }), from: at });
  them
    .filter((p) => p !== near)
    .forEach((p, i) => {
      // Back towards the line of the shot to block it.
      const k = 0.35 + 0.2 * i;
      movers.push(moverOf(p, 'def', v3(ball.x * (1 - k) + (i ? 1.2 : -1.2), 0, ball.z * (1 - k)), 5, { block: true }));
    });
  for (const p of w.players.filter((q) => q.side === 'us' && q.id !== w.carrier)) {
    // Teammates follow it in.
    const to = v3(p.x * 0.85, 0, Math.max(7, p.z - 2.5));
    movers.push(moverOf(p, 'mate', to, 4));
  }
  s.movers = movers;
  return toDrag(s);
}

/** After a pass is taken: everyone where the play left them, the receiver on the ball. */
export function updateWorld(w: PassageWorld, setup: ShotSetup, rec: ShotRecord, receiverId: number, at: { x: number; z: number }): PassageWorld {
  const nm = setup.movers.length;
  const f = rec.frames - 1;
  const players = w.players.map((p) => {
    const i = setup.movers.findIndex((m) => m.id === p.id);
    if (p.id === receiverId) return { ...p, x: at.x, z: at.z };
    if (i < 0) return p;
    const o = (f * nm + i) * MOVER_STRIDE;
    return { ...p, x: rec.movers[o], z: rec.movers[o + 2] };
  });
  return { players, carrier: receiverId };
}

export const moveCarrier = (w: PassageWorld, x: number, z: number): PassageWorld => ({
  ...w,
  players: w.players.map((p) => (p.id === w.carrier ? { ...p, x, z } : p)),
});
