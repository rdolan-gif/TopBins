import { BallState, Knuckle, knuckleFactor, stepBall } from './ball';
import {
  BALL_R,
  BAR_Y,
  DT,
  G,
  GOAL_H,
  GOAL_HALF_W,
  NET_DEPTH,
  POST_RESTITUTION,
  POST_X,
  POST_R,
  REC_FPS,
  SCREAMER_DIST,
  STEPS_PER_FRAME,
  TOPBINS_X,
  TOPBINS_Y,
  WALL_DIST,
  WALL_HALF_D,
  WALL_HALF_W,
  WALL_HEIGHT,
  WALL_RESTITUTION,
  WALL_SPACING,
  KEEPER_Z,
} from './constants';
import { Keeper, KeeperSetup } from './keeper';
import {
  add,
  clamp,
  closestOnSegment,
  copy,
  cross,
  DEG,
  dot,
  hashNums,
  len,
  norm,
  rng,
  scale,
  smoothstep,
  sub,
  v3,
  V3,
} from './math';

// ---------------------------------------------------------------------------
// Setup

export interface WallSetup {
  players: { x: number; z: number }[];
  lat: V3; // unit, horizontal, along the wall
  fwd: V3; // unit, horizontal, from ball toward the goal
  jumpStart: number;
  jumpDur: number;
  jumpH: number;
  jumps: boolean[]; // per player: does he jump? (one brave soul sometimes stays down)
}

export type MomentType = 'freekick' | 'penalty' | 'edge' | 'oneOnOne' | 'corner' | 'header' | 'volley' | 'pass';
/** shot: aim + contact + power meter (set pieces). timing: tap as the ball arrives. swipe: draw the shot (open play). */
/** 'drag': pull back to aim and set power, then tap the ball where the foot meets it (everything but
 * headers and volleys). 'timing': aim, then tap as the cross arrives. 'shot' / 'swipe': older controls. */
export type Controls = 'shot' | 'timing' | 'swipe' | 'drag';
export type Role = 'def' | 'mate' | 'crosser' | 'hero';

/** A player who moves on a straight line during the moment (defenders, teammates, you). */
export interface Mover {
  role: Role;
  from: V3;
  to: V3;
  speed: number;
  delay: number; // seconds before he sets off
  pre: boolean; // already moving while you line it up (open play pressure)
  block: boolean; // can block a shot
  contest: boolean; // can win the ball before a teammate
  // Passages of play: who this is, so the same player carries on from touch to touch.
  id?: number;
  look?: number; // look seed
  num?: number; // shirt number
  you?: boolean; // your own player (★)
}

export interface CrossSetup {
  kind: 'header' | 'volley';
  launch: BallState; // the delivery
  contact: V3; // where the ball should be met
  idealT: number; // when it gets there
  window?: number; // +- seconds of timing that still makes contact
}

export interface RushSetup {
  z0: number; // distance off his line at the start
  speed: number;
  stop: number; // stays this far from the ball
}

export interface ShotSetup {
  type: MomentType;
  title: string;
  controls: Controls;
  seed: number;
  ball: V3;
  distance: number; // to goal from where the shot is taken
  angleDeg: number;
  toGoal: V3; // unit, horizontal: the direction a zero aim points (goal, box or a teammate's run)
  wall: WallSetup;
  keeper: KeeperSetup;
  rush?: RushSetup;
  sweet: { center: number; width: number };
  difficulty: number;
  movers: Mover[];
  window: number | null; // seconds before you're closed down
  speed: [number, number]; // launch speed range over the power meter
  runup: number; // seconds of run-up
  aimElev: number;
  view: { from: V3; dir: V3; height?: number; back?: number }; // camera anchor
  cross?: CrossSetup;
  receive?: 'header' | 'feet' | 'control'; // teammates finish (corner / through ball) or control it (passage pass)
  target?: DrillTarget; // training: a rebounder board to hit (through a gate of cones)
  cone?: [number, number]; // open play in a shooting position: the yaws you may aim between
}

/** Training: a rebounder board facing the passer (+z side), and maybe a gate of cones to pass through first. */
export interface DrillTarget {
  x: number;
  z: number;
  halfW: number;
  h: number;
  gate?: { x: number; z: number; halfW: number };
}

export function generateSetup(seed: number, difficulty = 0): ShotSetup {
  return generateFreeKick(seed, difficulty);
}

export function generateFreeKick(seed: number, difficulty = 0): ShotSetup {
  const r = rng(seed);
  const diff = clamp(difficulty, 0, 1);
  let dist = 25;
  let ang = 0;
  let x = 0;
  let z = 25;
  for (let i = 0; i < 64; i++) {
    dist = 18 + r() * 17;
    const maxAng = 36;
    ang = (r() * 2 - 1) * maxAng;
    x = dist * Math.sin(ang * DEG);
    z = dist * Math.cos(ang * DEG);
    // Must be outside the penalty area (16.5 m deep, 20.16 m either side).
    if (z >= 17.5 || Math.abs(x) >= 20.9) break;
  }
  const ball = v3(x, BALL_R, z);
  const toGoal = norm(v3(-x, 0, -z));

  // Wall guards the near post.
  const side = x > 0.6 ? 1 : x < -0.6 ? -1 : r() < 0.5 ? -1 : 1;
  const post = v3(side * GOAL_HALF_W, BALL_R, 0);
  const fwd = norm(sub(post, ball));
  let lat = v3(fwd.z, 0, -fwd.x);
  if (Math.sign(lat.x) !== side) lat = scale(lat, -1);
  const count = dist < 21 ? 5 : dist < 25 ? 4 : dist < 30 ? 3 : 2;
  const w0 = add(add(ball, scale(fwd, WALL_DIST)), scale(lat, 0.3));
  const players = [];
  for (let i = 0; i < count; i++) {
    const p = sub(w0, scale(lat, i * WALL_SPACING));
    players.push({ x: p.x, z: p.z });
  }
  const wall: WallSetup = {
    players,
    lat,
    fwd,
    jumpStart: 0.03 + r() * 0.14,
    jumpDur: 0.62,
    jumpH: 0.38 + r() * 0.1,
    jumps: players.map(() => r() > 0.22),
  };
  if (!wall.jumps.some(Boolean)) wall.jumps[0] = true;

  const keeper: KeeperSetup = {
    x0: clamp(x * 0.045, -0.9, 0.9) - side * 0.35,
    z: KEEPER_Z,
    react: 0.3 - 0.07 * diff,
    reach: 1 + 0.07 * diff,
    readNoise: 0.38 - 0.14 * diff,
  };

  const sweetCenter = clamp(0.5 + ((dist - 18) / 17) * 0.32 + (r() * 2 - 1) * 0.04, 0.42, 0.88);
  return {
    type: 'freekick',
    title: 'FREE KICK',
    controls: 'shot',
    seed,
    ball,
    distance: dist,
    angleDeg: ang,
    toGoal,
    wall,
    keeper,
    sweet: { center: sweetCenter, width: 0.13 - 0.04 * diff },
    difficulty: diff,
    movers: [],
    window: null,
    speed: [19, 35],
    runup: 0.85,
    aimElev: 14 * DEG,
    view: { from: ball, dir: toGoal },
  };
}

export const NO_WALL = (toGoal: V3): WallSetup => ({ players: [], lat: v3(1, 0, 0), fwd: toGoal, jumpStart: 0, jumpDur: 1, jumpH: 0, jumps: [] });

// ---------------------------------------------------------------------------
// Input -> launch

export interface ShotInput {
  yaw: number; // radians, + = right of goal centre
  elev: number; // radians above horizontal
  contact: { x: number; y: number }; // unit disc: +x right of centre, +y above centre
  power: number; // 0..1, where the meter was stopped
  elapsed?: number; // seconds spent lining it up (open play: defenders keep coming)
  timing?: number | null; // header/volley: when you tapped (sim seconds)
  closed?: boolean; // you took too long and got closed down
  sweet?: { x: number; y: number }; // drag controls: the perfect contact point for this aim and power
  sweetR?: number; // ... and how close counts as perfect (stats widen it)
}

export interface Launch {
  ball: BallState;
  knuckle: Knuckle;
  speed: number;
  perfect: boolean;
  spray: number; // 0..1
  dir: V3; // initial horizontal direction
}

export const DEFAULT_ELEV = 14 * DEG;

export function speedForPower(power: number, range: [number, number] = [19, 35]) {
  // Driven: even a soft strike has pace; full power is ~125 km/h.
  return range[0] + (range[1] - range[0]) * power;
}

/** Turn the horizontal toGoal vector by yaw (positive = to the right as the taker sees it). */
export function yawDir(toGoal: V3, yaw: number): V3 {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return v3(toGoal.x * c - toGoal.z * s, 0, toGoal.x * s + toGoal.z * c);
}

/**
 * Drag controls: the ball leaves the foot according to where the foot meets it.
 * Below centre: lift and backspin. Centre: driven, low, little spin (knuckles at pace).
 * Above centre: driven into the ground with topspin (skids, bounces). Off to a side: sidespin
 * that curls it away from that side, and a nudge the other way off the foot.
 */
export function strikeLaunch(setup: ShotSetup, input: ShotInput): Launch {
  let cx = input.contact.x;
  let cy = input.contact.y;
  const m = Math.hypot(cx, cy);
  if (m > 1) {
    cx /= m;
    cy /= m;
  }
  const o = Math.min(1, Math.hypot(cx, cy));
  const sw = input.sweet ?? { x: 0, y: 0.05 };
  const R = input.sweetR ?? 0.16;
  const off = Math.max(0, Math.hypot(cx - sw.x, cy - sw.y) - R);
  const perfect = off === 0;
  const spray = clamp(off / 0.45, 0, 1);
  const r = rng(hashNums(setup.seed, input.yaw, input.power, cx, cy));
  const power = clamp(input.power, 0, 1);
  // Glancing blows lose pace; so does stubbing the top of the ball into the turf.
  const speed =
    speedForPower(power, setup.speed) * (1 - 0.28 * o * o) * (cy > 0.45 ? 1 - (cy - 0.45) * 0.6 : 1) * (perfect ? 1.03 : 1) * (1 - 0.08 * spray * r());
  const elev = clamp(Math.asin(clamp(-cy, -1, 1)) * 0.78 + 3 * DEG + (r() * 2 - 1) * spray * 3 * DEG, -14 * DEG, 58 * DEG);
  const dir = yawDir(setup.toGoal, input.yaw - cx * 6 * DEG + (r() * 2 - 1) * spray * 5 * DEG);
  const v = v3(dir.x * Math.cos(elev) * speed, Math.sin(elev) * speed, dir.z * Math.cos(elev) * speed);
  let w = v3();
  if (o > 1e-6) {
    const S = 72 * smoothstep(0.08, 1, o) * (0.55 + 0.45 * power) * (1 - 0.3 * spray);
    const right = norm(cross(dir, v3(0, 1, 0)));
    w = add(v3(0, (cx / o) * S, 0), scale(right, (-cy / o) * S * (cy < 0 ? 0.45 : 0.9)));
  }
  const knuckle: Knuckle = { f1: 8 + r() * 6, f2: 6 + r() * 6, p1: r() * Math.PI * 2, p2: r() * Math.PI * 2 };
  return { ball: { p: copy(setup.ball), v, w }, knuckle, speed, perfect, spray, dir };
}

/** What a strike is for: the goal, a teammate's feet or head, or space (no teammate near the aim). */
function strikeTarget(setup: ShotSetup, yaw: number): { kind: 'goal' | 'feet' | 'head' | 'space'; p: V3 } {
  const dir = yawDir(setup.toGoal, yaw);
  const B = setup.ball;
  // Training: a firm pass along the ground into the board.
  if (setup.target) return { kind: 'feet', p: v3(setup.target.x, 0, setup.target.z) };
  const passing = !!setup.receive || setup.type === 'pass' || setup.type === 'corner';
  if (!passing) {
    // Where the aim line meets the goal line, kept inside the posts.
    const t = dir.z < -1e-3 ? -B.z / dir.z : 0;
    return { kind: 'goal', p: v3(clamp(B.x + dir.x * t, -3.1, 3.1), 1.4, 0) };
  }
  let best: V3 | null = null;
  let bestAng = 20 * DEG;
  for (const m of setup.movers) {
    if (m.role !== 'mate' && m.role !== 'hero') continue;
    const d = v3(m.to.x - B.x, 0, m.to.z - B.z);
    const ang = Math.acos(clamp((d.x * dir.x + d.z * dir.z) / Math.max(1e-6, Math.hypot(d.x, d.z)), -1, 1));
    if (ang < bestAng) {
      bestAng = ang;
      best = m.to;
    }
  }
  if (!best) return { kind: 'space', p: v3() };
  return { kind: setup.receive === 'header' || setup.type === 'corner' ? 'head' : 'feet', p: best };
}

/**
 * The hidden sweet spot: of all the places you could strike the ball, the one that does best what
 * this aim and power are for (into the goal, onto a teammate's feet or head). Found by flying the
 * ball from a grid of contact points. Tapping close to it is a perfect strike.
 */
export function sweetSpot(setup: ShotSetup, yaw: number, power: number): { x: number; y: number } {
  const tgt = strikeTarget(setup, yaw);
  if (tgt.kind === 'space') return { x: 0, y: 0.05 };
  let best = { x: 0, y: 0.05 };
  let bestScore = Infinity;
  for (let x = -0.6; x <= 0.601; x += 0.15)
    for (let y = -0.75; y <= 0.601; y += 0.15) {
      if (x * x + y * y > 0.95) continue;
      const L = strikeLaunch(setup, { yaw, elev: 0, contact: { x, y }, power, sweet: { x, y }, sweetR: 1 });
      const b: BallState = { p: copy(L.ball.p), v: copy(L.ball.v), w: copy(L.ball.w) };
      let t = 0;
      let score = Infinity;
      while (t < 3.2) {
        const prevZ = b.p.z;
        stepBall(b, t, null);
        t += DT;
        if (tgt.kind === 'goal') {
          if (prevZ > 0 && b.p.z <= 0) {
            const inGoal = Math.abs(b.p.x) < 3.4 && b.p.y > 0.15 && b.p.y < 2.3;
            score = Math.abs(b.p.x - tgt.p.x) + Math.abs(b.p.y - tgt.p.y) * 0.5 + (inGoal ? 0 : 6);
            break;
          }
        } else if (step(t)) {
          const dh = Math.hypot(b.p.x - tgt.p.x, b.p.z - tgt.p.z);
          const hy = tgt.kind === 'head' ? Math.abs(b.p.y - 1.9) : Math.max(0, b.p.y - 0.7) * 2;
          // Feet: it has to arrive at a pace he can control.
          const pace = tgt.kind === 'feet' ? Math.max(0, len(b.v) - 16) * 0.3 : 0;
          score = Math.min(score, dh + hy + pace);
        }
      }
      score += Math.abs(x) * 0.4; // a clean, straight strike wins a tie
      if (score < bestScore) {
        bestScore = score;
        best = { x, y };
      }
    }
  return best;
}
/** Sample the flight every few steps (the sweet-spot search doesn't need every 1/480 s). */
const step = (t: number) => Math.round(t / DT) % 6 === 0;

/** Skill moves your players pull out to beat a challenge (picked by the engine, not you). */
export const SKILLS = ['BODY FEINT!', 'ROULETTE!', 'STEP-OVER!', 'CHOP!', 'DRAG-BACK!', 'NUTMEG!'];

export function launch(setup: ShotSetup, input: ShotInput): Launch {
  if (setup.controls === 'drag') return strikeLaunch(setup, input);
  const { sweet } = setup;
  const off = Math.max(0, Math.abs(input.power - sweet.center) - sweet.width / 2);
  const perfect = off === 0;
  const spray = clamp(off / 0.2, 0, 1);
  const r = rng(hashNums(setup.seed, input.yaw, input.elev, input.contact.x, input.contact.y, input.power));
  const yawErr = (r() * 2 - 1) * spray * 6 * DEG;
  const elevErr = (r() * 2 - 1) * spray * 3.5 * DEG + (input.power > sweet.center ? spray * 2.5 * DEG : 0);
  const effPower = clamp(input.power + (perfect ? 0.03 : 0), 0, 1.05);
  const speed = speedForPower(effPower, setup.speed);

  const cx = clamp(input.contact.x, -1, 1);
  const cy = clamp(input.contact.y, -1, 1);
  const o = Math.min(1, Math.hypot(cx, cy));
  const elev = clamp(input.elev - cy * 3 * DEG + elevErr, -2 * DEG, 50 * DEG);
  const dir = yawDir(setup.toGoal, input.yaw + yawErr);
  const v = v3(dir.x * Math.cos(elev) * speed, Math.sin(elev) * speed, dir.z * Math.cos(elev) * speed);

  const S = 82 * smoothstep(0.1, 1, o) * (0.6 + 0.4 * input.power) * (1 - 0.35 * spray);
  let w = v3();
  if (o > 1e-6) {
    const side = (cx / o) * S; // about vertical: +x contact curls left
    // About the horizontal right-axis: below centre = backspin (lift), above = topspin (dip).
    // Backspin is damped hard: a professional strike doesn't balloon.
    const back = (-cy / o) * S * (cy < 0 ? 0.35 : 0.8);
    const right = norm(cross(dir, v3(0, 1, 0)));
    w = add(v3(0, side, 0), scale(right, back));
  }
  const knuckle: Knuckle = {
    f1: 8 + r() * 6,
    f2: 6 + r() * 6,
    p1: r() * Math.PI * 2,
    p2: r() * Math.PI * 2,
  };
  return {
    ball: { p: copy(setup.ball), v, w },
    knuckle,
    speed,
    perfect,
    spray,
    dir,
  };
}

// ---------------------------------------------------------------------------
// Simulation

export type EventType =
  | 'kick'
  | 'ground'
  | 'post'
  | 'bar'
  | 'wall'
  | 'keeper'
  | 'net'
  | 'sidenet'
  | 'goal'
  | 'contact' // you / a teammate meet the ball (header, volley, finish)
  | 'clear' // a defender wins it
  | 'tackle';

export interface ShotEvent {
  t: number;
  type: EventType;
  x: number;
  y: number;
  z: number;
  strength: number;
}

export type Tier = 'miss' | 'saved' | 'post' | 'goal' | 'topbins' | 'screamer' | 'assist' | 'pass';

export interface ShotResult {
  tier: Tier;
  label: string;
  note: string | null; // one extra line for the banner
  isGoal: boolean;
  assist: boolean;
  goalT: number | null;
  revealT: number;
  crossing: { x: number; y: number } | null;
  keeperTouched: boolean;
  hitWoodwork: boolean;
  hitWall: boolean;
  knuckle: boolean;
  bend: number; // metres of curve at the goal line
  distance: number;
  topSpeed: number; // km/h
  points: number;
  contactT: number; // header/volley/teammate contact time (-1 if none)
  contactBy: number; // mover index who made contact (-1: none)
  quality: number; // 0..1 contact/delivery quality
  received: { x: number; z: number } | null; // passage pass: where your teammate took it
  beat: string | null; // drag controls: the skill move that beat a challenge on the kick
  beatBy: number; // ...and who it beat (mover index)
}

export interface ShotRecord {
  fps: number;
  frames: number;
  duration: number;
  ball: Float32Array; // xyz per frame
  spin: Float32Array; // xyz per frame
  keeper: Float32Array; // Fxyz Hxyz p mode per frame
  wallH: Float32Array; // jump height per frame
  movers: Float32Array; // per frame, per mover: x, jumpY, z, facing, running, action
  events: ShotEvent[];
  result: ShotResult;
  launch: Launch;
}

export const MOVER_STRIDE = 6;
export const ACT = { none: 0, header: 2, kick: 3, tackle: 4 } as const;

/** Where a mover is at sim time t (open-play movers have already been going for `elapsed`). */
export function moverAt(m: Mover, t: number, elapsed = 0) {
  const tm = Math.max(0, (m.pre ? elapsed : 0) + t - m.delay);
  const dx = m.to.x - m.from.x;
  const dz = m.to.z - m.from.z;
  const L = Math.hypot(dx, dz);
  const travel = L > 1e-6 ? Math.min(L, m.speed * tm) : 0;
  const k = L > 1e-6 ? travel / L : 0;
  return {
    x: m.from.x + dx * k,
    z: m.from.z + dz * k,
    face: L > 1e-6 ? Math.atan2(dx, dz) : 0,
    running: tm > 0 && travel < L - 1e-3,
  };
}

/** Keeper position for a 1-on-1: off his line and closing the angle. */
export function rushKeeperAt(setup: ShotSetup, elapsed: number, t = 0) {
  const r = setup.rush!;
  const d = norm(v3(setup.ball.x, 0, setup.ball.z));
  const maxS = Math.hypot(setup.ball.x, setup.ball.z) - r.stop;
  const sAlong = Math.min(maxS, r.z0 + r.speed * (elapsed + t));
  return { x0: d.x * sAlong, z: Math.max(setup.keeper.z, d.z * sAlong) };
}

export const KEEPER_STRIDE = 8;

export function wallHeight(w: WallSetup, t: number) {
  const p = (t - w.jumpStart) / w.jumpDur;
  if (p <= 0 || p >= 1) return 0;
  return w.jumpH * 4 * p * (1 - p);
}

/** Sphere vs capsule. Mutates the ball; returns normal impact speed (0 = no contact). */
function collideCapsule(b: BallState, a: V3, c: V3, rad: number, e: number, tangKeep: number): number {
  const q = closestOnSegment(b.p, a, c);
  const d = sub(b.p, q);
  const dist = len(d);
  const minD = rad + BALL_R;
  if (dist >= minD || dist < 1e-9) return 0;
  const n = scale(d, 1 / dist);
  b.p = add(q, scale(n, minD));
  const vn = dot(b.v, n);
  if (vn >= 0) return 0;
  const vt = sub(b.v, scale(n, vn));
  b.v = add(scale(vt, tangKeep), scale(n, -vn * e));
  b.w = scale(b.w, 0.5);
  return -vn;
}

function collideWall(b: BallState, w: WallSetup, h: number): number {
  const up = v3(0, 1, 0);
  let hit = 0;
  for (let i = 0; i < w.players.length; i++) {
    const pl = w.players[i];
    const c = v3(pl.x, (w.jumps[i] ? h : 0) + WALL_HEIGHT / 2, pl.z);
    const rel = sub(b.p, c);
    const lx = dot(rel, w.lat);
    const ly = rel.y;
    const lz = dot(rel, w.fwd);
    const hy = WALL_HEIGHT / 2;
    const cx = clamp(lx, -WALL_HALF_W, WALL_HALF_W);
    const cy = clamp(ly, -hy, hy);
    const cz = clamp(lz, -WALL_HALF_D, WALL_HALF_D);
    const dx = lx - cx;
    const dy = ly - cy;
    const dz = lz - cz;
    const dist = Math.hypot(dx, dy, dz);
    if (dist >= BALL_R) continue;
    let n: V3;
    if (dist < 1e-6) n = scale(w.fwd, -1);
    else n = add(add(scale(w.lat, dx / dist), scale(up, dy / dist)), scale(w.fwd, dz / dist));
    b.p = add(b.p, scale(n, BALL_R - dist));
    const vn = dot(b.v, n);
    if (vn < 0) {
      const vt = sub(b.v, scale(n, vn));
      b.v = add(scale(vt, 0.7), scale(n, -vn * WALL_RESTITUTION));
      b.w = scale(b.w, 0.4);
      hit = Math.max(hit, -vn);
    }
  }
  return hit;
}

/** Net: absorbs balls inside the goal, deflects balls hitting it from outside. Returns [kind, strength, normal axis]. */
function collideNet(b: BallState, prev: V3, inside: boolean): { kind: 'net' | 'sidenet' | null; s: number } {
  const p = b.p;
  if (inside) {
    let s = 0;
    if (p.z < -NET_DEPTH + BALL_R) {
      p.z = -NET_DEPTH + BALL_R;
      s = Math.max(s, -b.v.z);
      b.v = v3(b.v.x * 0.45, b.v.y * 0.45, Math.abs(b.v.z) * 0.08);
    }
    const lim = POST_X - BALL_R;
    if (p.z < 0 && Math.abs(p.x) > lim) {
      const sg = Math.sign(p.x);
      p.x = sg * lim;
      s = Math.max(s, Math.abs(b.v.x));
      b.v = v3(-sg * Math.abs(b.v.x) * 0.08, b.v.y * 0.6, b.v.z * 0.6);
    }
    if (p.z < 0 && p.y > BAR_Y - BALL_R) {
      p.y = BAR_Y - BALL_R;
      s = Math.max(s, b.v.y);
      b.v = v3(b.v.x * 0.6, -Math.abs(b.v.y) * 0.08, b.v.z * 0.6);
    }
    if (s > 0) b.w = scale(b.w, 0.3);
    return { kind: s > 0 ? 'net' : null, s };
  }
  const inBox =
    p.z < 0 && p.z > -NET_DEPTH - BALL_R && Math.abs(p.x) < POST_X + BALL_R && p.y < BAR_Y + BALL_R;
  if (!inBox) return { kind: null, s: 0 };
  if (Math.abs(prev.x) >= POST_X + BALL_R - 1e-6 || (prev.z >= 0 && Math.abs(prev.x) >= GOAL_HALF_W)) {
    const sg = Math.sign(p.x) || 1;
    p.x = sg * (POST_X + BALL_R);
    const s = Math.abs(b.v.x);
    b.v = v3(sg * Math.abs(b.v.x) * 0.12, b.v.y * 0.5, b.v.z * 0.4);
    return { kind: 'sidenet', s };
  }
  if (prev.y >= BAR_Y + BALL_R - 1e-6 || prev.y >= GOAL_H) {
    p.y = BAR_Y + BALL_R;
    const s = Math.abs(b.v.y);
    b.v = v3(b.v.x * 0.5, Math.abs(b.v.y) * 0.12, b.v.z * 0.5);
    return { kind: 'sidenet', s };
  }
  // From behind (shouldn't happen): push back.
  p.z = -NET_DEPTH - BALL_R;
  b.v = scale(b.v, 0.2);
  return { kind: 'sidenet', s: 0 };
}

/**
 * Teammates read your delivery: the first one who can get to a playable ball near his run
 * adjusts to meet it, and his marker follows. Too far from anyone and nobody's there.
 */
function attackTheBall(setup: ShotSetup, ball0: BallState, elapsed = 0): Mover[] {
  // Movers already on the move while you lined it up: restart their paths from where they are now.
  const movers = setup.movers.map((m) => {
    // A pass played into a move: runners burst onto it, their markers chase.
    const burst = setup.receive === 'control' ? (m.role === 'mate' ? 7.2 : m.contest ? 7.2 * (0.86 + 0.14 * setup.difficulty) : 0) : 0;
    if (!m.pre || elapsed <= 0) return { ...m, speed: Math.max(m.speed, burst) };
    const p = moverAt(m, 0, elapsed);
    return { ...m, from: v3(p.x, 0, p.z), pre: false, delay: Math.max(0, m.delay - elapsed), speed: Math.max(m.speed, burst) };
  });
  const header = setup.receive === 'header';
  const g: BallState = { p: copy(ball0.p), v: copy(ball0.v), w: copy(ball0.w) };
  const reach = header ? 4.5 : 4.5;
  let t = 0;
  let best: { i: number; p: V3 } | null = null;
  while (t < 3.5 && !best) {
    stepBall(g, t, null);
    t += DT;
    if (Math.round(t / DT) % 4) continue;
    const ok = header ? g.p.y > 1.35 && g.p.y < 2.45 : g.p.y < 0.6 && len(g.v) < 22;
    if (!ok) continue;
    for (let i = 0; i < movers.length && !best; i++) {
      const m = movers[i];
      if (m.role !== 'mate') continue;
      const p = v3(g.p.x, 0, g.p.z);
      if (Math.hypot(p.x - m.to.x, p.z - m.to.z) > reach) continue;
      const tm = t - m.delay;
      if (tm > 0 && Math.hypot(p.x - m.from.x, p.z - m.from.z) <= m.speed * tm) best = { i, p };
    }
  }
  if (!best) return movers;
  const mate = movers[best.i];
  const oldTo = mate.to;
  mate.to = best.p;
  for (const d of movers) {
    if (d.role !== 'def' || !d.contest) continue;
    if (Math.hypot(d.to.x - oldTo.x, d.to.z - oldTo.z) < 2.2) {
      // Tighter markers at a higher level.
      const k = 1 - 0.45 * setup.difficulty;
      d.to = v3(best.p.x + (d.to.x - oldTo.x) * k, 0, best.p.z + (d.to.z - oldTo.z) * k);
    }
  }
  return movers;
}

const POINTS: Record<Tier, number> = { miss: 0, saved: 10, post: 25, goal: 100, topbins: 250, screamer: 500, assist: 150, pass: 20 };

/** Launch angle (no drag) that reaches height yt at horizontal distance d with speed s. */
function solveElev(d: number, y0: number, yt: number, s: number) {
  const a = (G * d * d) / (2 * s * s);
  const disc = d * d - 4 * a * (a + yt - y0);
  if (disc < 0) return 40 * DEG;
  return Math.atan((d - Math.sqrt(disc)) / (2 * a));
}

/** Velocity for a meet-the-ball contact (your header/volley, or a teammate's finish). */
function strikeFrom(pos: V3, aimDir: V3, elev: number, speed: number, spin: V3 = v3()): BallState {
  return {
    p: copy(pos),
    v: v3(aimDir.x * Math.cos(elev) * speed, Math.sin(elev) * speed, aimDir.z * Math.cos(elev) * speed),
    w: spin,
  };
}

/** Your header/volley: aim relative to the goal from the contact point; timing sets quality. */
export function contactLaunch(setup: ShotSetup, input: ShotInput, pos: V3, q: number, late: number, r: () => number) {
  const kind = setup.cross!.kind;
  const toGoal = norm(v3(-pos.x, 0, -pos.z));
  const sprayAng = (1 - q) * 9 * DEG;
  const dir = yawDir(toGoal, input.yaw + (r() * 2 - 1) * sprayAng);
  // Late = skied (volley) / looped (header); early = into the ground.
  const elevErr = late > 0 ? late * (1 - q) * 8 * DEG : -Math.abs(late) * (1 - q) * 6 * DEG;
  const elev = clamp(input.elev + elevErr, -25 * DEG, 45 * DEG);
  if (kind === 'header') {
    const speed = 11 + 9 * q;
    const right = norm(cross(dir, v3(0, 1, 0)));
    return strikeFrom(pos, dir, elev, speed, scale(right, -18)); // a little topspin off the forehead
  }
  const speed = 17 + 15 * q;
  const cx = clamp(input.contact.x, -1, 1);
  const cy = clamp(input.contact.y, -1, 1);
  const o = Math.min(1, Math.hypot(cx, cy));
  let w = v3();
  if (o > 1e-6) {
    const S = 60 * smoothstep(0.1, 1, o) * q;
    const right = norm(cross(dir, v3(0, 1, 0)));
    w = add(v3(0, (cx / o) * S, 0), scale(right, (-cy / o) * S * (cy < 0 ? 0.35 : 0.8)));
  }
  return strikeFrom(pos, dir, elev - cy * 3 * DEG, speed, w);
}

export function simulateShot(setup: ShotSetup, input: ShotInput): ShotRecord {
  const elapsed = Math.round((input.elapsed ?? 0) * 20) / 20;
  const timingMode = setup.controls === 'timing';
  const r = rng(hashNums(setup.seed * 13 + 5, input.yaw, input.elev, input.power, input.timing ?? -1, input.contact.x, input.contact.y));
  // Who/where the keeper is when the ball is struck.
  const kSetup = setup.rush ? { ...setup.keeper, ...rushKeeperAt(setup, elapsed) } : setup.keeper;
  const keeper = new Keeper(kSetup, rng(hashNums(setup.seed * 7 + 3, input.yaw, input.power)));

  let L: Launch;
  if (timingMode) {
    const c = setup.cross!.launch;
    L = {
      ball: { p: copy(c.p), v: copy(c.v), w: copy(c.w) },
      knuckle: { f1: 9, f2: 7, p1: 0, p2: 1 },
      speed: len(c.v),
      perfect: false,
      spray: 0,
      dir: norm(v3(c.v.x, 0, c.v.z)),
    };
  } else {
    L = launch(setup, input);
  }
  const b: BallState = { p: copy(L.ball.p), v: copy(L.ball.v), w: copy(L.ball.w) };
  let knuckle: Knuckle | null = timingMode ? null : L.knuckle;
  const events: ShotEvent[] = [];
  const ev = (t: number, type: EventType, p: V3, strength: number) => events.push({ t, type, x: p.x, y: p.y, z: p.z, strength });

  const movers = setup.receive && !input.closed ? attackTheBall(setup, b, elapsed) : setup.movers;
  const nm = movers.length;
  const ballA: number[] = [];
  const spinA: number[] = [];
  const keepA: number[] = [];
  const wallA: number[] = [];
  const movA: number[] = [];
  const record = (t: number) => {
    ballA.push(b.p.x, b.p.y, b.p.z);
    spinA.push(b.w.x, b.w.y, b.w.z);
    const k = keeper.pose(t);
    keepA.push(k.F.x, k.F.y, k.F.z, k.H.x, k.H.y, k.H.z, k.p, k.mode);
    wallA.push(wallHeight(setup.wall, t));
    for (let i = 0; i < nm; i++) {
      const m = moverAt(movers[i], t, elapsed);
      movA.push(m.x, 0, m.z, m.face, m.running ? 1 : 0, movers[i].role === 'crosser' ? ACT.kick : 0);
    }
  };

  let t = 0;
  let step = 0;
  let endT = 6.5;
  let inside = false;
  let goalT: number | null = null;
  let crossing: { x: number; y: number } | null = null;
  let bend = 0;
  let keeperTouched = false;
  let firstKeeperT = -1;
  let wood = false;
  let woodT = -1;
  let hitWall = false;
  let wallT = -1;
  let lineT = -1;
  let grounds = 0;
  let netEvents = 0;
  let knuckleSeen = false;
  let topSpeed = L.speed;
  let contactT = -1;
  let contactBy = -1;
  let received: { x: number; z: number } | null = null;
  let quality = timingMode ? 0 : L.perfect ? 1 : 1 - L.spray;
  let cleared = false;
  let clearT = -1;
  let boardT = -1; // training: when it hit the board
  let gateOk: boolean | null = null; // ...and whether it went through the cones
  let tackled = false;
  let beat: string | null = null; // a skill move to beat the challenge on the kick
  let beatBy = -1;
  let shotFrom = copy(setup.ball);
  let maxY = 0;
  let mistimed = false;
  const lastHit: Record<string, number> = {};
  const debounce = (key: string) => {
    const ok = !(key in lastHit) || t - lastHit[key] > 0.12;
    lastHit[key] = t;
    return ok;
  };
  let start = copy(b.p);
  let right0 = v3(-L.dir.z, 0, L.dir.x);
  const heroIdx = movers.findIndex((m) => m.role === 'hero');

  if (input.closed) {
    // Took too long: the nearest defender nicks it away.
    let best = -1;
    let bd = Infinity;
    movers.forEach((m, i) => {
      if (m.role !== 'def') return;
      const p = moverAt(m, 0, elapsed);
      const d = Math.hypot(p.x - b.p.x, p.z - b.p.z);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    const p = best >= 0 ? moverAt(movers[best], 0, elapsed) : { x: b.p.x, z: b.p.z + 1 };
    const away = norm(v3(b.p.x - p.x + 0.3, 0, b.p.z - p.z));
    b.v = v3(away.x * 5, 1.2, away.z * 5);
    b.w = v3();
    knuckle = null;
    tackled = true;
    contactBy = best;
    ev(0, 'tackle', b.p, 5);
    endT = 1.6;
  } else {
    ev(0, 'kick', b.p, L.speed);
    if (setup.controls === 'drag') {
      // Someone close slides in as you strike it. A clean contact gets it away (or your man
      // beats him with a skill); a scuffed one can be nicked off your toe.
      let best = -1;
      let bd = 3.2;
      movers.forEach((m, i) => {
        if (m.role !== 'def') return;
        const p = moverAt(m, 0, elapsed);
        const d = Math.hypot(p.x - b.p.x, p.z - b.p.z);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      if (best >= 0) {
        const near = (3.2 - bd) / 3.2;
        if (!L.perfect && r() < near * (0.3 + 0.7 * L.spray)) {
          const p = moverAt(movers[best], 0, elapsed);
          const away = norm(v3(b.p.x - p.x + 0.3, 0, b.p.z - p.z));
          b.v = v3(away.x * 5, 1.2, away.z * 5);
          b.w = v3();
          knuckle = null;
          tackled = true;
          contactBy = best;
          ev(0.05, 'tackle', b.p, 5);
          endT = 1.6;
        } else {
          beat = L.perfect || r() < 0.5 ? SKILLS[Math.floor(r() * SKILLS.length)] : null;
          beatBy = best;
        }
      }
    }
  }

  const finishMate = (i: number, kind: 'header' | 'feet') => {
    // A teammate meets your delivery: quality of the ball decides how clean his finish is.
    const sp = len(b.v);
    const q =
      kind === 'header'
        ? clamp(1 - Math.abs(sp - 17) / 14, 0, 1) * Math.sqrt(clamp(1 - Math.abs(b.p.y - 1.9) / 1.2, 0, 1))
        : clamp(1 - Math.abs(sp - 10) / 12, 0, 1);
    quality = 0.3 + 0.7 * q;
    const sideAway = keeper.s.x0 > 0 ? -1 : 1;
    const side = r() < 0.75 ? sideAway : -sideAway;
    const tx = side * (1.5 + r() * 1.7);
    const ty = kind === 'header' ? 0.3 + r() * 1.0 : 0.25 + r() * 1.3;
    const speed = kind === 'header' ? 12 + 6 * quality : 20 + 9 * quality;
    const d = Math.hypot(tx - b.p.x, b.p.z);
    const elev = solveElev(d, b.p.y, ty, speed) + 1.5 * DEG + (r() * 2 - 1) * (1 - quality) * 6 * DEG;
    const dir = yawDir(norm(v3(tx - b.p.x, 0, -b.p.z)), (r() * 2 - 1) * (1 - quality) * 7 * DEG);
    const nb = strikeFrom(b.p, dir, elev, speed);
    b.v = nb.v;
    b.w = v3();
    knuckle = null;
    contactT = t;
    contactBy = i;
    shotFrom = copy(b.p);
    start = copy(b.p);
    right0 = v3(-dir.z, 0, dir.x);
    keeper.replan(t);
    ev(t, 'contact', b.p, speed);
  };

  record(0);
  while (t < endT) {
    const prev = copy(b.p);
    const bounced = stepBall(b, t, knuckle);
    t += DT;
    step++;
    if (knuckle && knuckleFactor(b) > 0.3) knuckleSeen = true;
    if (bounced && grounds < 4) {
      grounds++;
      ev(t, 'ground', b.p, Math.abs(b.v.y));
    }

    // Your header / volley.
    if (timingMode && contactT < 0 && input.timing != null && t >= input.timing) {
      const cr = setup.cross!;
      const late = input.timing - cr.idealT;
      const W = cr.window ?? 0.22;
      if (Math.abs(late) <= W) {
        const q = 1 - Math.abs(late) / W;
        const nb = contactLaunch(setup, input, b.p, q, late / W, r);
        b.v = nb.v;
        b.w = nb.w;
        knuckle = cr.kind === 'volley' ? L.knuckle : null;
        contactT = t;
        contactBy = heroIdx;
        quality = q;
        shotFrom = copy(b.p);
        start = copy(b.p);
        const d0 = norm(v3(b.v.x, 0, b.v.z));
        right0 = v3(-d0.z, 0, d0.x);
        keeper.replan(t);
        ev(t, 'contact', b.p, len(b.v));
      } else {
        mistimed = true; // swung at thin air
        input = { ...input, timing: null };
      }
    }

    // Teammates attacking your delivery, defenders contesting it.
    if (setup.receive && contactT < 0 && !cleared && !tackled) {
      const maxH = setup.receive === 'header' ? 2.6 : 0.9;
      for (let i = 0; i < nm && !cleared; i++) {
        const m = movers[i];
        if (!m.contest) continue;
        const p = moverAt(m, t, elapsed);
        if (Math.hypot(b.p.x - p.x, b.p.z - p.z) < 0.62 && b.p.y < maxH) {
          cleared = true;
          clearT = t;
          contactBy = i;
          b.v = v3((r() * 2 - 1) * 6, 5 + r() * 4, 9 + r() * 6);
          b.w = v3();
          knuckle = null;
          ev(t, 'clear', b.p, 10);
          endT = Math.min(endT, t + 1.3);
        }
      }
      for (let i = 0; i < nm && !cleared && contactT < 0; i++) {
        const m = movers[i];
        if (m.role !== 'mate') continue;
        const p = moverAt(m, t, elapsed);
        const dh = Math.hypot(b.p.x - p.x, b.p.z - p.z);
        if (setup.receive === 'control' && dh < 1.0 && b.p.y < 1.1 && len(b.v) < 17) {
          // Passage pass: he takes it down and play goes on from here.
          const sp = len(b.v);
          quality = clamp(1 - Math.abs(sp - 10) / 9, 0.2, 1);
          contactT = t;
          contactBy = i;
          received = { x: p.x, z: p.z };
          b.v = scale(norm(v3(b.v.x, 0, b.v.z)), 1.2);
          b.p.y = Math.min(b.p.y, BALL_R + 0.01);
          b.w = v3();
          knuckle = null;
          ev(t, 'contact', b.p, 4);
          endT = Math.min(endT, t + 0.45);
        } else if (setup.receive === 'header' && dh < 0.6 && b.p.y > 1.2 && b.p.y < 2.6) finishMate(i, 'header');
        else if (setup.receive === 'feet' && dh < 0.9 && b.p.y < 0.8 && len(b.v) < 24) finishMate(i, 'feet');
      }
    }

    keeper.update(t, b);

    // Woodwork.
    const lp = collideCapsule(b, v3(-POST_X, 0, 0), v3(-POST_X, BAR_Y, 0), POST_R, POST_RESTITUTION, 0.85);
    const rp = collideCapsule(b, v3(POST_X, 0, 0), v3(POST_X, BAR_Y, 0), POST_R, POST_RESTITUTION, 0.85);
    const bar = collideCapsule(b, v3(-POST_X, BAR_Y, 0), v3(POST_X, BAR_Y, 0), POST_R, POST_RESTITUTION, 0.85);
    if ((lp > 0.5 || rp > 0.5) && debounce('post')) {
      ev(t, 'post', b.p, Math.max(lp, rp));
      wood = true;
      woodT = t;
    }
    if (bar > 0.5 && debounce('bar')) {
      ev(t, 'bar', b.p, bar);
      wood = true;
      woodT = t;
    }

    // Wall, and defenders throwing themselves in the way.
    let wh = collideWall(b, setup.wall, wallHeight(setup.wall, t));
    const shotLive = !timingMode || contactT >= 0;
    if (shotLive && !tackled) {
      for (let i = 0; i < nm; i++) {
        const m = movers[i];
        if (!m.block) continue;
        const p = moverAt(m, t, elapsed);
        wh = Math.max(wh, collideCapsule(b, v3(p.x, 0.1, p.z), v3(p.x, 1.75, p.z), 0.27, 0.35, 0.7));
      }
    }
    // Training: through the cones and into the rebounder board.
    const T = setup.target;
    if (T) {
      if (T.gate && gateOk === null && prev.z >= T.gate.z && b.p.z < T.gate.z) gateOk = Math.abs(b.p.x - T.gate.x) < T.gate.halfW - BALL_R && b.p.y < 1.4;
      const face = T.z + 0.06 + BALL_R;
      if (boardT < 0 && prev.z >= face && b.p.z < face && Math.abs(b.p.x - T.x) < T.halfW + BALL_R * 0.5 && b.p.y - BALL_R < T.h) {
        b.p.z = face;
        b.v = v3(b.v.x * 0.7, b.v.y * 0.5, -b.v.z * 0.5);
        b.w = scale(b.w, 0.3);
        knuckle = null;
        boardT = t;
        ev(t, 'wall', b.p, Math.min(12, len(b.v) * 1.5));
        endT = Math.min(endT, t + 1.1);
      }
    }
    if (wh > 0.5 && debounce('wall')) {
      ev(t, 'wall', b.p, wh);
      if (!hitWall) wallT = t;
      hitWall = true;
    }

    // Keeper.
    const k = keeper.pose(t);
    const kh1 = collideCapsule(b, k.F, k.H, k.bodyR, 0.32, 0.7);
    const kh2 = collideCapsule(b, k.H, k.H, k.handR, 0.38, 0.7);
    const kh = Math.max(kh1, kh2);
    if (kh > 0.5 && debounce('keeper')) {
      ev(t, 'keeper', b.p, kh);
      if (!keeperTouched) firstKeeperT = t;
      keeperTouched = true;
    }

    // Goal line.
    if (prev.z >= 0 && b.p.z < 0) {
      if (lineT < 0) lineT = t;
      if (!inside && Math.abs(b.p.x) < GOAL_HALF_W && b.p.y < GOAL_H) {
        inside = true;
        crossing = { x: b.p.x, y: b.p.y };
        bend = Math.abs(dot(sub(b.p, start), right0));
      }
    }
    const net = collideNet(b, prev, inside);
    if (net.kind === 'net' && net.s > 1.5 && netEvents < 3 && debounce('net')) {
      netEvents++;
      ev(t, 'net', b.p, net.s);
    } else if (net.kind === 'sidenet' && debounce('sidenet') && net.s > 0.5) {
      ev(t, 'sidenet', b.p, net.s);
    }
    if (inside && goalT === null && b.p.z < -BALL_R) {
      goalT = t;
      ev(t, 'goal', b.p, len(b.v));
      endT = Math.min(endT, t + 1.8);
    }
    if (contactT >= 0 || !setup.receive) maxY = Math.max(maxY, b.p.y);

    // Termination.
    if (goalT === null) {
      if (b.p.z < -0.5 && !inside) endT = Math.min(endT, t + 0.7);
      if (keeperTouched) endT = Math.min(endT, firstKeeperT + 1.6);
      if (hitWall && b.v.z > -3) endT = Math.min(endT, wallT + 1.3);
      if (b.p.y <= BALL_R + 1e-3 && Math.hypot(b.v.x, b.v.z) < 0.4) endT = Math.min(endT, t + 0.3);
      if (b.p.z > 52 || Math.abs(b.p.x) > 40) endT = Math.min(endT, t);
      // A header/volley chance that's gone past you.
      if (timingMode && contactT < 0 && t > setup.cross!.idealT + 0.5) endT = Math.min(endT, t + 0.4);
    }
    topSpeed = Math.max(topSpeed, len(b.v));
    if (step % STEPS_PER_FRAME === 0) record(t);
  }
  const frames = wallA.length;

  // Jumps and strikes for whoever met the ball (now we know when).
  const actor = contactT >= 0 ? contactBy : timingMode && input.timing != null ? heroIdx : -1;
  const actT = contactT >= 0 ? contactT : (input.timing ?? -1);
  if (actor >= 0 && nm > 0) {
    const kind = timingMode ? setup.cross!.kind : setup.receive;
    for (let f = 0; f < frames; f++) {
      const ft = f / REC_FPS - actT;
      const o = (f * nm + actor) * MOVER_STRIDE;
      if (kind === 'header' && Math.abs(ft) < 0.35) {
        movA[o + 1] = 0.45 * (1 - (ft / 0.35) ** 2);
        movA[o + 5] = ACT.header;
      } else if ((kind === 'volley' || kind === 'feet') && ft > -0.2) {
        movA[o + 5] = ACT.kick;
      }
    }
  }
  if (tackled && contactBy >= 0) for (let f = 0; f < frames; f++) movA[(f * nm + contactBy) * MOVER_STRIDE + 5] = ACT.tackle;

  // Classify.
  const isGoal = goalT !== null;
  const assistMoment = !!setup.receive;
  const shotDist = Math.hypot(shotFrom.x, shotFrom.z);
  let tier: Tier;
  let label: string;
  let note: string | null = null;
  const T = setup.target;
  if (T) {
    // Training: on target or not.
    const through = !T.gate || gateOk === true;
    if (boardT >= 0 && through) {
      tier = 'pass';
      label = quality > 0.85 ? 'BULLSEYE!' : 'ON TARGET!';
    } else {
      tier = 'miss';
      label = boardT >= 0 ? 'OUTSIDE THE CONES' : maxY > T.h + 0.4 ? 'OVER THE TOP' : 'MISSED THE BOARD';
      note = boardT >= 0 ? 'Thread it between the cones' : maxY > T.h + 0.4 ? 'Keep it on the ground: strike higher on the ball' : 'Aim at the middle of the board';
    }
  } else if (tackled) {
    tier = 'miss';
    label = setup.controls === 'drag' ? 'TACKLED' : 'CLOSED DOWN';
    note = setup.controls === 'drag' ? 'A cleaner contact gets it away' : 'Get your shot away quicker';
  } else if (received) {
    tier = 'pass';
    label = quality > 0.8 ? 'SLICK!' : quality > 0.5 ? 'GOOD!' : 'NICE!';
  } else if (assistMoment && contactT < 0 && !isGoal) {
    tier = 'miss';
    label = cleared ? (setup.receive === 'header' ? 'CLEARED' : 'INTERCEPTED') : setup.receive === 'header' ? 'NOBODY THERE' : 'MISPLACED';
    note = cleared ? 'A defender got there first' : 'Put it where your teammate is running';
  } else if (timingMode && contactT < 0) {
    tier = 'miss';
    label = mistimed ? 'MISTIMED' : 'MISSED IT';
    note = 'Tap as the ball reaches you';
  } else if (isGoal && crossing) {
    if (assistMoment && contactT >= 0) {
      tier = 'assist';
      label = quality > 0.85 ? 'WHAT A BALL!' : 'ASSIST!';
      note = setup.receive === 'header' ? 'Headed home from your delivery' : 'Finished off your pass';
    } else {
      const corner = Math.abs(crossing.x) >= TOPBINS_X && crossing.y >= TOPBINS_Y;
      tier = corner ? (shotDist >= SCREAMER_DIST ? 'screamer' : 'topbins') : 'goal';
      label = tier === 'screamer' ? 'SCREAMER!' : tier === 'topbins' ? 'TOP BINS!' : wood ? 'POST & IN!' : 'GOAL!';
      if (setup.type === 'corner') label = 'STRAIGHT IN!';
      if (tier === 'goal') {
        if (setup.type === 'header') label = 'HEADER!';
        else if (setup.type === 'volley') label = 'FIRST TIME!';
        else if (setup.type === 'oneOnOne' && maxY > 2.3) label = 'CHIPPED HIM!';
        else if (setup.type === 'penalty' && Math.abs(crossing.x) < 1 && keeper.target && Math.abs(keeper.target.x) > 1.2) label = 'SENT HIM THE WRONG WAY!';
      }
    }
  } else if (keeperTouched) {
    tier = 'saved';
    label = keeper.target && Math.abs(keeper.target.x - kSetup.x0) > 1.8 ? 'WHAT A SAVE!' : 'SAVED!';
    if (assistMoment) note = "Your teammate's effort was kept out";
  } else if (wood) {
    tier = 'post';
    label = events.some((e) => e.type === 'bar') ? 'OFF THE BAR!' : 'OFF THE POST!';
  } else {
    tier = 'miss';
    const last = { y: ballA[ballA.length - 2] };
    if (hitWall) label = 'BLOCKED';
    else if (events.some((e) => e.type === 'sidenet')) label = 'SIDE NETTING';
    else if (lineT < 0) label = assistMoment ? 'OFF TARGET' : 'SHORT';
    else if (last.y > GOAL_H || ballA.some((_, i) => i % 3 === 1 && ballA[i] > GOAL_H + 0.5)) label = 'OVER THE BAR';
    else label = 'WIDE';
    if (assistMoment && label !== 'OFF TARGET') note = 'Your teammate missed the chance';
  }
  const ends = t;
  const decisive = contactT >= 0 ? contactT : 0;
  const revealT = received
    ? contactT + 0.2
    : isGoal
    ? (goalT as number) + 0.3
    : tackled
      ? 0.45
      : cleared
        ? clearT + 0.4
        : tier === 'saved'
          ? firstKeeperT + 0.35
          : tier === 'post'
            ? woodT + 0.35
            : lineT >= 0
              ? Math.min(ends, lineT + 0.3)
              : hitWall
                ? wallT + 0.6
                : Math.max(decisive + 0.5, ends - 0.3);

  let points = POINTS[tier];
  if (isGoal && !assistMoment) {
    points += Math.round(Math.max(0, shotDist - 18) * 6);
    if (bend > 2) points += Math.round(bend * 15);
    if (knuckleSeen) points += 50;
    if (L.perfect && !timingMode) points += 25;
    if (timingMode) points += Math.round(quality * 60);
    if (setup.type === 'penalty') points = Math.round(points * 0.6);
  }
  if (tier === 'assist') points += Math.round(quality * 100);

  const result: ShotResult = {
    tier,
    label,
    note,
    isGoal,
    assist: tier === 'assist',
    goalT,
    revealT: Math.min(revealT, ends),
    crossing,
    keeperTouched,
    hitWoodwork: wood,
    hitWall,
    knuckle: knuckleSeen,
    bend,
    distance: shotDist,
    topSpeed: topSpeed * 3.6,
    points,
    contactT,
    contactBy,
    quality,
    received,
    beat,
    beatBy,
  };

  return {
    fps: REC_FPS,
    frames,
    duration: (frames - 1) / REC_FPS,
    ball: new Float32Array(ballA),
    spin: new Float32Array(spinA),
    keeper: new Float32Array(keepA),
    wallH: new Float32Array(wallA),
    movers: new Float32Array(movA),
    events,
    result,
    launch: L,
  };
}

/**
 * Swipe shots: find the aim (yaw, elevation) that sends the ball through `target` (on the goal
 * plane for shots, on the ground for passes) with the swipe's power and curl. Solved by
 * re-simulating the clean flight a few times, so curl and dip are allowed for.
 */
export function solveAim(setup: ShotSetup, target: { x: number; y: number; z: number }, power: number, contact: { x: number; y: number }, onGround = false) {
  const clean: ShotSetup = { ...setup, sweet: { center: power, width: 2 } };
  const B = setup.ball;
  const dist = Math.max(1, Math.hypot(target.x - B.x, target.z - B.z));
  const toT = norm(v3(target.x - B.x, 0, target.z - B.z));
  const g = setup.toGoal;
  let yaw = Math.atan2(g.x * toT.z - g.z * toT.x, g.x * toT.x + g.z * toT.z);
  let elev = onGround ? setup.aimElev : Math.atan2(target.y - B.y, dist) + 3 * DEG;
  for (let it = 0; it < 10; it++) {
    const L = launch(clean, { yaw, elev, contact, power });
    const b: BallState = { p: copy(L.ball.p), v: copy(L.ball.v), w: copy(L.ball.w) };
    let t = 0;
    let hit: V3 | null = null;
    let prevD = Infinity;
    while (t < 4) {
      stepBall(b, t, null);
      t += DT;
      // Closest pass by the target along the line of the swipe.
      const d = Math.hypot(b.p.x - target.x, b.p.z - target.z);
      if (onGround ? d > prevD : b.p.z <= target.z) {
        hit = copy(b.p);
        break;
      }
      prevD = d;
      if (b.v.z > 0 && b.p.z > B.z + 1 && !onGround) break;
    }
    if (!hit) {
      elev += 4 * DEG;
      continue;
    }
    // Lateral miss measured across the line to the target.
    const right = v3(-toT.z, 0, toT.x);
    const lat = (target.x - hit.x) * right.x + (target.z - hit.z) * right.z;
    yaw = clamp(yaw + lat / dist, -60 * DEG, 60 * DEG);
    if (!onGround) elev = clamp(elev + ((target.y - hit.y) / dist) * 1.1, -8 * DEG, 50 * DEG);
    if (Math.abs(lat) < 0.03 && (onGround || Math.abs(target.y - hit.y) < 0.03)) break;
  }
  return { yaw, elev };
}

/** Short preview of the first metres of flight (for the aim arrow). */
export function previewPath(setup: ShotSetup, input: ShotInput, metres = 7, n = 12): V3[] {
  let b: BallState;
  if (setup.controls === 'timing') {
    const c = contactLaunch(setup, input, setup.cross!.contact, 1, 0, () => 0.5);
    b = { p: copy(c.p), v: copy(c.v), w: copy(c.w) };
  } else {
    const L = launch(setup, { ...input, power: setup.sweet.center });
    b = { p: copy(L.ball.p), v: copy(L.ball.v), w: copy(L.ball.w) };
  }
  const out: V3[] = [];
  const start = copy(b.p);
  let t = 0;
  let next = 0;
  const stepLen = metres / n;
  while (out.length < n && t < 1) {
    stepBall(b, t, null);
    t += DT;
    const d = len(sub(b.p, start));
    if (d >= next) {
      out.push(copy(b.p));
      next += stepLen;
    }
  }
  return out;
}
