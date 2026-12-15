import { BallState, Knuckle, knuckleFactor, stepBall } from './ball';
import {
  BALL_R,
  BAR_Y,
  DT,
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

export interface ShotSetup {
  seed: number;
  ball: V3;
  distance: number;
  angleDeg: number;
  toGoal: V3; // unit, horizontal, ball -> goal centre
  wall: WallSetup;
  keeper: KeeperSetup;
  sweet: { center: number; width: number };
  difficulty: number;
}

export function generateSetup(seed: number, difficulty = 0): ShotSetup {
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
    seed,
    ball,
    distance: dist,
    angleDeg: ang,
    toGoal,
    wall,
    keeper,
    sweet: { center: sweetCenter, width: 0.13 - 0.04 * diff },
    difficulty: diff,
  };
}

// ---------------------------------------------------------------------------
// Input -> launch

export interface ShotInput {
  yaw: number; // radians, + = right of goal centre
  elev: number; // radians above horizontal
  contact: { x: number; y: number }; // unit disc: +x right of centre, +y above centre
  power: number; // 0..1, where the meter was stopped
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

export function speedForPower(power: number) {
  // Driven: even a soft strike has pace; full power is ~125 km/h.
  return 19 + 16 * power;
}

/** Turn the horizontal toGoal vector by yaw (positive = to the right as the taker sees it). */
export function yawDir(toGoal: V3, yaw: number): V3 {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return v3(toGoal.x * c - toGoal.z * s, 0, toGoal.x * s + toGoal.z * c);
}

export function launch(setup: ShotSetup, input: ShotInput): Launch {
  const { sweet } = setup;
  const off = Math.max(0, Math.abs(input.power - sweet.center) - sweet.width / 2);
  const perfect = off === 0;
  const spray = clamp(off / 0.2, 0, 1);
  const r = rng(hashNums(setup.seed, input.yaw, input.elev, input.contact.x, input.contact.y, input.power));
  const yawErr = (r() * 2 - 1) * spray * 6 * DEG;
  const elevErr = (r() * 2 - 1) * spray * 3.5 * DEG + (input.power > sweet.center ? spray * 2.5 * DEG : 0);
  const effPower = clamp(input.power + (perfect ? 0.03 : 0), 0, 1.05);
  const speed = speedForPower(effPower);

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

export type EventType = 'kick' | 'ground' | 'post' | 'bar' | 'wall' | 'keeper' | 'net' | 'sidenet' | 'goal';

export interface ShotEvent {
  t: number;
  type: EventType;
  x: number;
  y: number;
  z: number;
  strength: number;
}

export type Tier = 'miss' | 'saved' | 'post' | 'goal' | 'topbins' | 'screamer';

export interface ShotResult {
  tier: Tier;
  label: string;
  isGoal: boolean;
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
}

export interface ShotRecord {
  fps: number;
  frames: number;
  duration: number;
  ball: Float32Array; // xyz per frame
  spin: Float32Array; // xyz per frame
  keeper: Float32Array; // Fxyz Hxyz p mode per frame
  wallH: Float32Array; // jump height per frame
  events: ShotEvent[];
  result: ShotResult;
  launch: Launch;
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

const POINTS: Record<Tier, number> = { miss: 0, saved: 10, post: 25, goal: 100, topbins: 250, screamer: 500 };

export function simulateShot(setup: ShotSetup, input: ShotInput): ShotRecord {
  const L = launch(setup, input);
  const b: BallState = { p: copy(L.ball.p), v: copy(L.ball.v), w: copy(L.ball.w) };
  const keeper = new Keeper(setup.keeper, rng(hashNums(setup.seed * 7 + 3, input.yaw, input.power)));
  const events: ShotEvent[] = [];
  const ev = (t: number, type: EventType, p: V3, strength: number) =>
    events.push({ t, type, x: p.x, y: p.y, z: p.z, strength });

  const ballA: number[] = [];
  const spinA: number[] = [];
  const keepA: number[] = [];
  const wallA: number[] = [];
  const record = (t: number) => {
    ballA.push(b.p.x, b.p.y, b.p.z);
    spinA.push(b.w.x, b.w.y, b.w.z);
    const k = keeper.pose(t);
    keepA.push(k.F.x, k.F.y, k.F.z, k.H.x, k.H.y, k.H.z, k.p, k.mode);
    wallA.push(wallHeight(setup.wall, t));
  };

  ev(0, 'kick', b.p, L.speed);
  let t = 0;
  let step = 0;
  let endT = 5.5;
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
  const lastHit: Record<string, number> = {};
  const debounce = (key: string) => {
    const ok = !(key in lastHit) || t - lastHit[key] > 0.12;
    lastHit[key] = t;
    return ok;
  };
  const start = copy(b.p);
  const right0 = v3(-L.dir.z, 0, L.dir.x);

  record(0);
  while (t < endT) {
    const prev = copy(b.p);
    const bounced = stepBall(b, t, L.knuckle);
    t += DT;
    step++;
    if (knuckleFactor(b) > 0.3) knuckleSeen = true;
    if (bounced && grounds < 4) {
      grounds++;
      ev(t, 'ground', b.p, Math.abs(b.v.y));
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

    // Wall.
    const wh = collideWall(b, setup.wall, wallHeight(setup.wall, t));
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

    // Termination.
    if (goalT === null) {
      if (b.p.z < -0.5 && !inside) endT = Math.min(endT, t + 0.7);
      if (keeperTouched) endT = Math.min(endT, firstKeeperT + 1.6);
      if (hitWall && b.v.z > -3) endT = Math.min(endT, wallT + 1.3);
      if (b.p.y <= BALL_R + 1e-3 && Math.hypot(b.v.x, b.v.z) < 0.4) endT = Math.min(endT, t + 0.3);
      if (b.p.z > 48 || Math.abs(b.p.x) > 40) endT = Math.min(endT, t);
    }
    topSpeed = Math.max(topSpeed, len(b.v));
    if (step % STEPS_PER_FRAME === 0) record(t);
  }

  // Classify.
  const isGoal = goalT !== null;
  let tier: Tier;
  let label: string;
  if (isGoal && crossing) {
    const corner = Math.abs(crossing.x) >= TOPBINS_X && crossing.y >= TOPBINS_Y;
    tier = corner ? (setup.distance >= SCREAMER_DIST ? 'screamer' : 'topbins') : 'goal';
    label = tier === 'screamer' ? 'SCREAMER!' : tier === 'topbins' ? 'TOP BINS!' : wood ? 'POST & IN!' : 'GOAL!';
  } else if (keeperTouched) {
    tier = 'saved';
    label = keeper.target && Math.abs(keeper.target.x - setup.keeper.x0) > 1.8 ? 'WHAT A SAVE!' : 'SAVED!';
  } else if (wood) {
    tier = 'post';
    label = events.some((e) => e.type === 'bar') ? 'OFF THE BAR!' : 'OFF THE POST!';
  } else {
    tier = 'miss';
    const last = { x: ballA[ballA.length - 3], y: ballA[ballA.length - 2], z: ballA[ballA.length - 1] };
    if (hitWall) label = 'BLOCKED';
    else if (events.some((e) => e.type === 'sidenet')) label = 'SIDE NETTING';
    else if (lineT < 0) label = 'SHORT';
    else if (last.y > GOAL_H || ballA.some((_, i) => i % 3 === 1 && ballA[i] > GOAL_H + 0.5)) label = 'OVER THE BAR';
    else label = 'WIDE';
  }
  const goalSaveT = firstKeeperT >= 0 ? firstKeeperT : -1;
  const revealT = isGoal
    ? (goalT as number) + 0.3
    : tier === 'saved'
      ? goalSaveT + 0.35
      : tier === 'post'
        ? woodT + 0.35
        : lineT >= 0
          ? Math.min(t, lineT + 0.3)
          : hitWall
            ? wallT + 0.6
            : Math.max(0.5, t - 0.3);

  let points = POINTS[tier];
  if (isGoal) {
    points += Math.round(Math.max(0, setup.distance - 18) * 6);
    if (bend > 2) points += Math.round(bend * 15);
    if (knuckleSeen) points += 50;
    if (L.perfect) points += 25;
  }

  const result: ShotResult = {
    tier,
    label,
    isGoal,
    goalT,
    revealT: Math.min(revealT, t),
    crossing,
    keeperTouched,
    hitWoodwork: wood,
    hitWall,
    knuckle: knuckleSeen,
    bend,
    distance: setup.distance,
    topSpeed: topSpeed * 3.6,
    points,
  };

  const frames = wallA.length;
  return {
    fps: REC_FPS,
    frames,
    duration: (frames - 1) / REC_FPS,
    ball: new Float32Array(ballA),
    spin: new Float32Array(spinA),
    keeper: new Float32Array(keepA),
    wallH: new Float32Array(wallA),
    events,
    result,
    launch: L,
  };
}

/** Short preview of the first metres of flight (for the aim arrow). */
export function previewPath(setup: ShotSetup, input: ShotInput, metres = 7, n = 12): V3[] {
  const L = launch(setup, { ...input, power: setup.sweet.center });
  const b: BallState = { p: copy(L.ball.p), v: copy(L.ball.v), w: copy(L.ball.w) };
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
