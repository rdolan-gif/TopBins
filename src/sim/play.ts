// Open play as one continuous mini-match (DESIGN.md section 3, "Matchday"): a few of yours against
// a few of theirs and the keeper, in real time. Teammates make runs into space, defenders press
// and mark, the man on the ball dribbles. The game stops only when it's your decision: pull back,
// tap, and the ball goes into the same world, where it can be taken in stride, cut out or run out
// of play. It plays on until a shot (handed to the shot simulation) or the move breaks down.
// Deterministic: same seed, same inputs, same match. No React, no Three.js.

import { BallState, Knuckle, stepBall } from './ball';
import { BALL_R, DT } from './constants';
import { clamp, copy, DEG, norm, rng, v3, V3 } from './math';
import { base, keeperFor, toDrag } from './moments';
import { newWorld, PassageStart, pickCast, Player } from './passage';
import { Launch, Mover, ShotSetup, yawDir } from './shot';

export type PlayerState = 'idle' | 'run' | 'dribble' | 'kick' | 'tackle' | 'beaten';

export interface PlayPlayer {
  id: number;
  side: 'us' | 'them' | 'gk';
  squad: number; // ours: squad index (0 is you); -1 otherwise
  look: number;
  num: number;
  you: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  face: number; // heading (radians, atan2(dx, dz))
  state: PlayerState;
  stateT: number; // seconds in this state
  tx: number; // where he's heading
  tz: number;
  retarget: number; // seconds until he picks a new run
  speed: number; // how fast he wants to go
  role?: RunRole; // ours off the ball: the run he's making
  skill?: { name: string; t: number; side: number }; // on the ball: a skill move in progress
  wins?: boolean; // a defender who's going to win his challenge on this carry
}

/** The runs teammates make (DESIGN.md section 3): in behind the line, holding the width, overlapping
 * the man on the ball, or showing short for it. */
export type RunRole = 'behind' | 'width' | 'overlap' | 'support';

/** Skill moves, each with its own animation (and the ball moving with it). */
export const SKILL_MOVES = ['BODY FEINT!', 'STEP-OVER!', 'DRAG-BACK!', 'ROULETTE!', 'ELASTICO!', 'NUTMEG!'];
export const SKILL_TIME = 0.7;

export type PlayMode = 'carry' | 'decide' | 'flight' | 'over';

export interface PlayEvent {
  t: number;
  type: 'receive' | 'skill' | 'tackle' | 'intercept' | 'kick' | 'out' | 'claim';
  id: number;
  text: string;
}

export interface PlayState {
  seed: number;
  L: number; // difficulty 0..1
  t: number;
  r: () => number;
  players: PlayPlayer[];
  ball: BallState;
  knuckle: Knuckle | null;
  owner: number; // id on the ball, -1 when it's loose
  intended: number; // who a pass in flight is going to (-1: nobody in particular)
  support: number; // a second teammate attacking a loose ball (-1)
  readT: number; // next time they re-read the ball's flight
  hunter: number; // a defender going for it (-1)
  lastKicker: number;
  kickT: number;
  lastPasser: number; // squad index of whoever made the last completed pass (-1)
  passes: number; // completed passes in the move
  yours: number; // ...made by you
  mode: PlayMode;
  carryT: number; // auto-dribble left before it's your decision
  composure: number; // 0..100: your carrier's skill against a challenge
  ended: { label: string; reason: 'turnover' | 'out' | 'claim' | 'timeout' } | null;
  events: PlayEvent[];
}

export const PITCH = { halfW: 33.5, maxZ: 52 };
const ATTACK_SPRINT = 6.6;
const ATTACK_JOG = 3.6;
const CARRY = 2.6; // seconds of jogging with it after a reception before it's your call (Mini Soccer Star: ~2.5-3.5 s), so the runs develop
const CARRY_SPEED = 3.6; // a jog with the ball, so it's easy to read
const MAX_T = 600; // a safety net only: a move ends on a turnover, the ball going out or a shot

const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);
export const byId = (st: PlayState, id: number) => st.players.find((p) => p.id === id)!;
export const carrier = (st: PlayState) => (st.owner >= 0 ? byId(st, st.owner) : null);

/** A move from scratch: the start's ball position, you and three teammates, three of theirs, their keeper. */
export function newPlay(start: PassageStart, seed: number, squad: Player[], carrierSquad: number, L: number, composure = 50): PlayState {
  const w = newWorld(start, seed, squad, carrierSquad, pickCast(seed, squad, carrierSquad, 3));
  const r = rng(seed * 101 + 13);
  const players: PlayPlayer[] = w.players.map((p) => ({
    id: p.id,
    side: p.side,
    squad: p.squad,
    look: p.look,
    num: p.num,
    you: p.side === 'us' && p.squad === 0,
    x: p.x,
    z: p.z,
    vx: 0,
    vz: 0,
    face: Math.PI,
    state: 'idle',
    stateT: 0,
    tx: p.x,
    tz: p.z,
    retarget: r() * 0.5,
    speed: 0,
  }));
  // Same keeper look as the shot simulation's, so he's the same man when you shoot.
  players.push({ id: 20, side: 'gk', squad: -1, look: 4242, num: 1, you: false, x: 0, z: 1, vx: 0, vz: 0, face: 0, state: 'idle', stateT: 0, tx: 0, tz: 1, retarget: 0, speed: 0 });
  const c = players[0];
  const st: PlayState = {
    seed,
    L,
    t: 0,
    r,
    players,
    ball: { p: v3(c.x, BALL_R, c.z - 0.5), v: v3(), w: v3() },
    knuckle: null,
    owner: c.id,
    intended: -1,
    support: -1,
    readT: 0,
    hunter: -1,
    lastKicker: -1,
    kickT: -1,
    lastPasser: -1,
    passes: 0,
    yours: 0,
    mode: 'decide',
    carryT: 0,
    composure,
    ended: null,
    events: [],
  };
  // Everyone faces the play.
  for (const p of players) p.face = Math.atan2(c.x - p.x, c.z - 0.5 - p.z);
  assignRoles(st);
  return st;
}

// ---------------------------------------------------------------------------
// Thinking

/** Hand out the runs: whoever's nearest goal goes in behind, the widest holds the width (or overlaps
 * if he's behind the ball), the nearest shows short for it. Called when the ball changes hands. */
function assignRoles(st: PlayState) {
  const c = carrier(st);
  const ref = c ?? { x: st.ball.p.x, z: st.ball.p.z };
  const mates = st.players.filter((p) => p.side === 'us' && p.id !== st.owner);
  if (!mates.length) return;
  const left = new Set(mates);
  const take = (score: (p: PlayPlayer) => number, role: RunRole) => {
    let best: PlayPlayer | null = null;
    for (const p of left) if (!best || score(p) < score(best)) best = p;
    if (best) {
      best.role = role;
      best.retarget = 0;
      left.delete(best);
    }
  };
  take((p) => p.z, 'behind');
  take((p) => -Math.abs(p.x - ref.x), Math.abs(ref.x) > 14 ? 'width' : 'overlap');
  take((p) => dist(p.x, p.z, ref.x, ref.z), 'support');
  for (const p of left) p.role = 'width';
}

/** Where an attacker should run, by his role, scored for space and an open lane from the ball. */
function pickRun(st: PlayState, p: PlayPlayer) {
  const them = st.players.filter((q) => q.side !== 'us');
  const outfield = them.filter((q) => q.side === 'them');
  const mates = st.players.filter((q) => q.side === 'us' && q.id !== p.id);
  const c = carrier(st);
  const bx = c ? c.x : st.ball.p.x;
  const bz = c ? c.z : st.ball.p.z;
  // Their last line (the deepest outfield man) and which side we're attacking down.
  const line = Math.min(...outfield.map((q) => q.z), bz);
  const side = Math.sign(p.x - bx || p.x || 1);
  const role = p.role ?? 'support';
  let best = { x: p.x, z: p.z, s: -Infinity };
  for (let i = 0; i < 14; i++) {
    let x: number;
    let z: number;
    if (role === 'behind') {
      // On the shoulder of the last man, then beyond him, in a channel.
      x = clamp(bx * 0.4 + (st.r() * 2 - 1) * 12, -16, 16);
      z = clamp(line - 2 - st.r() * 6, 6, bz - 2);
    } else if (role === 'width') {
      x = side * (21 + st.r() * 6);
      z = clamp(bz - 3 - st.r() * 9, 7, 46);
    } else if (role === 'overlap') {
      // Round the outside of the man on the ball and on past him.
      x = clamp(bx + side * (7 + st.r() * 6), -28, 28);
      z = clamp(bz - 6 - st.r() * 8, 7, 46);
    } else {
      // Show for it: a short angle off the ball, a pass away.
      const a = (st.r() * 2 - 1) * 1.6;
      const r = 7 + st.r() * 5;
      x = clamp(bx + Math.sin(a) * r, -29, 29);
      z = clamp(bz - Math.cos(a) * r * 0.6 + 2, 7, 48);
    }
    const space = Math.min(8, ...them.map((q) => dist(x, z, q.x, q.z)));
    const spread = Math.min(8, ...mates.map((q) => dist(x, z, q.tx, q.tz)));
    let lane = 5;
    for (const q of them) {
      const dx = x - bx;
      const dz = z - bz;
      const l2 = dx * dx + dz * dz || 1;
      const u = clamp(((q.x - bx) * dx + (q.z - bz) * dz) / l2, 0, 1);
      lane = Math.min(lane, dist(q.x, q.z, bx + dx * u, bz + dz * u));
    }
    const s = space + lane * 0.9 + spread * 0.6 + (role === 'behind' ? (bz - z) * 0.2 : 0);
    if (s > best.s) best = { x, z, s };
  }
  p.tx = best.x;
  p.tz = best.z;
  // In behind and overlapping are sprints; holding width and showing are a jog until it's on.
  p.speed = role === 'behind' || role === 'overlap' ? ATTACK_SPRINT : dist(p.x, p.z, best.x, best.z) > 5 ? ATTACK_SPRINT - 1 : ATTACK_JOG;
  p.retarget = 1.2 + st.r() * 1;
}

/** The ball's path over the next few seconds (sampled), for receivers and interceptors. */
function predictPath(st: PlayState, secs = 3) {
  const b: BallState = { p: copy(st.ball.p), v: copy(st.ball.v), w: copy(st.ball.w) };
  const out: { t: number; x: number; y: number; z: number; v: number }[] = [];
  let t = 0;
  let n = 0;
  while (t < secs) {
    stepBall(b, st.t + t, st.knuckle);
    t += DT;
    if (++n % 24 === 0) out.push({ t, x: b.p.x, y: b.p.y, z: b.p.z, v: Math.hypot(b.v.x, b.v.y, b.v.z) });
  }
  return out;
}

/** The earliest point on the path he can get to while it's playable. */
function earliestMeet(p: PlayPlayer, path: ReturnType<typeof predictPath>, speed: number, maxV: number, slack = 0.15) {
  for (const s of path) {
    if (s.y > 1.5 || s.v > maxV) continue;
    if (dist(p.x, p.z, s.x, s.z) / speed <= s.t + slack) return s;
  }
  return null;
}

function think(st: PlayState, dt: number) {
  const ball = st.ball.p;
  const c = carrier(st);
  const us = st.players.filter((p) => p.side === 'us');
  const them = st.players.filter((p) => p.side === 'them');
  const gk = st.players.find((p) => p.side === 'gk')!;
  const pace = 0.9 + 0.2 * st.L;

  // A ball in the air or rolling: teammates keep reading it and attack it.
  if (!c && st.t >= st.readT) {
    st.readT = st.t + 0.12;
    readBall(st);
  }

  // Ours off the ball: runs into space (the intended receiver goes to meet the ball).
  for (const p of us) {
    if (p.id === st.owner || p.state === 'kick') continue;
    if (p.id === st.intended || p.id === st.support) continue;
    p.retarget -= dt;
    if (p.retarget <= 0 || dist(p.x, p.z, p.tx, p.tz) < 0.8) pickRun(st, p);
  }

  // Theirs: the nearest presses the ball, the rest mark goal-side.
  const target = c ?? { x: ball.x, z: ball.z };
  let presser: PlayPlayer | null = null;
  for (const q of them) if (q.state !== 'beaten' && (!presser || dist(q.x, q.z, target.x, target.z) < dist(presser.x, presser.z, target.x, target.z))) presser = q;
  const marked = new Set<number>();
  for (const q of them) {
    if (q.state === 'beaten' || q.id === st.hunter) continue;
    if (q === presser && st.mode !== 'flight') {
      // Close him down, then jockey at arm's length.
      const d = dist(q.x, q.z, target.x, target.z);
      const k = d > 1.1 ? (d - 1.0) / d : 0;
      q.tx = q.x + (target.x - q.x) * k;
      q.tz = q.z + (target.z - q.z) * k;
      q.speed = 5.4 * pace;
      continue;
    }
    let man: PlayPlayer | null = null;
    for (const p of us) {
      if (p.id === st.owner || marked.has(p.id)) continue;
      if (!man || dist(q.x, q.z, p.x, p.z) < dist(q.x, q.z, man.x, man.z)) man = p;
    }
    if (!man) continue;
    marked.add(man.id);
    const g = norm(v3(-man.x, 0, -man.z));
    const gap = 1.6 - 0.6 * st.L;
    q.tx = man.x + g.x * gap;
    q.tz = man.z + g.z * gap;
    q.speed = 6 * pace;
  }

  // Keeper: on the line between ball and goal; comes for a loose ball in his box.
  const toBall = Math.hypot(ball.x, ball.z);
  gk.tx = clamp(ball.x * 0.1, -2.4, 2.4);
  gk.tz = clamp(0.8 + toBall * 0.06, 0.8, 3);
  gk.speed = 4.5;
  if (st.owner < 0 && ball.z < 16 && Math.abs(ball.x) < 18 && ball.y < 1.5) {
    gk.tx = ball.x;
    gk.tz = ball.z;
    gk.speed = 6.5;
  }

  // The man on the ball dribbles: forward, drifting away from whoever's closing him.
  if (c && st.mode === 'carry') {
    const press = presser ? dist(presser.x, presser.z, c.x, c.z) : 99;
    let dx = -c.x * 0.15;
    if (presser && press < 6) dx += Math.sign(c.x - presser.x || 1) * 0.6;
    c.tx = clamp(c.x + dx * 4, -29, 29);
    c.tz = clamp(c.z - 4, 7, 50);
    c.speed = CARRY_SPEED;
    // Mid-skill he shifts the ball and goes the other way.
    if (c.skill) {
      const f = { x: Math.sin(c.face), z: Math.cos(c.face) };
      const k = c.skill.t / SKILL_TIME;
      c.speed = k < 0.5 ? 1.2 : CARRY_SPEED + 1.5;
      c.tx = clamp(c.x + f.z * c.skill.side * 3 + f.x * 2, -29, 29);
      c.tz = clamp(c.z - f.x * c.skill.side * 3 + f.z * 2, 7, 50);
    }
  }
}

// ---------------------------------------------------------------------------
// Moving

function move(st: PlayState, p: PlayPlayer, dt: number) {
  p.stateT += dt;
  if (p.state === 'beaten') {
    // Sold a dummy: stumbles on for a second.
    p.vx *= 0.92;
    p.vz *= 0.92;
    if (p.stateT > 1.1) {
      p.state = 'idle';
      p.stateT = 0;
    }
  } else if (p.state === 'tackle') {
    p.vx *= 0.9;
    p.vz *= 0.9;
  } else if (p.state === 'kick') {
    p.vx *= 0.85;
    p.vz *= 0.85;
    if (p.stateT > 0.45) {
      p.state = 'idle';
      p.stateT = 0;
    }
  } else {
    const dx = p.tx - p.x;
    const dz = p.tz - p.z;
    const d = Math.hypot(dx, dz);
    const want = d < 0.3 ? 0 : Math.min(p.speed, d * 2.2);
    const wx = d > 1e-6 ? (dx / d) * want : 0;
    const wz = d > 1e-6 ? (dz / d) * want : 0;
    const acc = 16 * dt;
    p.vx += clamp(wx - p.vx, -acc, acc);
    p.vz += clamp(wz - p.vz, -acc, acc);
    const sp = Math.hypot(p.vx, p.vz);
    if (p.id !== st.owner) p.state = sp > 0.6 ? 'run' : 'idle';
  }
  p.x = clamp(p.x + p.vx * dt, -PITCH.halfW, PITCH.halfW);
  p.z = clamp(p.z + p.vz * dt, 0.3, PITCH.maxZ);
  const sp = Math.hypot(p.vx, p.vz);
  if (sp > 0.4) p.face = Math.atan2(p.vx, p.vz);
  else if (p.state !== 'kick') p.face = Math.atan2(st.ball.p.x - p.x, st.ball.p.z - p.z);
}

function end(st: PlayState, label: string, reason: NonNullable<PlayState['ended']>['reason'], type: PlayEvent['type'], id: number) {
  st.ended = { label, reason };
  st.mode = 'over';
  st.events.push({ t: st.t, type, id, text: label });
}

/** Where the ball is during a skill move, in his frame (forward, right), t seconds in. */
export function skillBall(name: string, t: number, side: number): { fwd: number; right: number } {
  const k = Math.min(1, t / SKILL_TIME);
  const ease = k * k * (3 - 2 * k);
  switch (name) {
    case 'DRAG-BACK!':
      // Sole on it, rolled back under him, then pushed away to the side.
      return k < 0.45 ? { fwd: 0.55 - (k / 0.45) * 0.75, right: 0 } : { fwd: -0.2 + (k - 0.45) * 1.2, right: side * (k - 0.45) * 1.6 };
    case 'ROULETTE!': {
      // Round him in a circle as he spins.
      const a = side * Math.PI * ease;
      return { fwd: Math.cos(a) * 0.55, right: Math.sin(a) * 0.55 };
    }
    case 'ELASTICO!':
      // Out one way, snapped back the other.
      return { fwd: 0.5, right: k < 0.35 ? -side * 0.45 * (k / 0.35) : -side * 0.45 + side * 1.4 * ((k - 0.35) / 0.65) };
    case 'NUTMEG!':
      // Through his legs and collected beyond.
      return { fwd: 0.55 + Math.sin(Math.PI * k) * 1.6, right: 0 };
    case 'STEP-OVER!':
    case 'BODY FEINT!':
    default:
      // The ball stays put while he sells it, then goes the other way.
      return { fwd: 0.55, right: k > 0.55 ? side * (k - 0.55) * 1.4 : 0 };
  }
}

/** A pass found its man. */
function receive(st: PlayState, p: PlayPlayer) {
  const sp = Math.hypot(st.ball.v.x, st.ball.v.z);
  const text = sp < 9 ? 'SLICK!' : sp < 13 ? 'GOOD!' : 'NICE!';
  const passer = byId(st, st.lastKicker);
  st.passes++;
  if (passer.squad === 0) st.yours++;
  st.lastPasser = passer.squad;
  st.owner = p.id;
  st.intended = -1;
  st.support = -1;
  st.hunter = -1;
  st.mode = 'carry';
  st.carryT = CARRY;
  for (const q of st.players) q.wins = undefined;
  p.skill = undefined;
  assignRoles(st);
  st.knuckle = null;
  p.state = 'dribble';
  p.stateT = 0;
  st.events.push({ t: st.t, type: 'receive', id: p.id, text });
}

/** One tick of the match. Does nothing while it's waiting for your decision. */
export function stepPlay(st: PlayState, dt: number) {
  if (st.mode === 'decide' || st.mode === 'over') return;
  dt = Math.min(dt, 1 / 30);
  st.t += dt;
  think(st, dt);
  for (const p of st.players) move(st, p, dt);

  const c = carrier(st);
  if (c) {
    // At his feet, a stride ahead (or wherever the skill move has put it).
    const f = { x: Math.sin(c.face), z: Math.cos(c.face) };
    const o = c.skill ? skillBall(c.skill.name, c.skill.t, c.skill.side) : { fwd: 0.55, right: 0 };
    st.ball.p = v3(c.x + f.x * o.fwd + f.z * o.right, BALL_R, c.z + f.z * o.fwd - f.x * o.right);
    st.ball.v = v3(c.vx, 0, c.vz);
    st.ball.w = v3();
    if (c.side === 'us') {
      c.state = 'dribble';
      if (c.skill) {
        c.skill.t += dt;
        if (c.skill.t >= SKILL_TIME) c.skill = undefined;
      }
      // A defender closing him down: he either reads it and wins the ball, or gets done by a skill
      // move that plays out as he arrives.
      for (const q of st.players) {
        if (q.side !== 'them' || q.state === 'beaten') continue;
        const d = dist(q.x, q.z, c.x, c.z);
        if (d < 1.8 && q.wins === undefined && !c.skill) {
          const keep = 0.68 + 0.26 * (st.composure / 100) - 0.12 * st.L;
          q.wins = st.r() >= keep;
          if (!q.wins) {
            const name = SKILL_MOVES[Math.floor(st.r() * SKILL_MOVES.length)];
            // Go away from him.
            const side = Math.sign((q.x - c.x) * Math.cos(c.face) - (q.z - c.z) * Math.sin(c.face)) || 1;
            c.skill = { name, t: 0, side: -side };
            q.state = 'beaten';
            q.stateT = 0;
            q.vx = -q.vx * 0.3;
            q.vz = -q.vz * 0.3;
            st.events.push({ t: st.t, type: 'skill', id: c.id, text: name });
          }
        }
        if (q.wins && d < 0.9) {
          q.state = 'tackle';
          q.stateT = 0;
          end(st, 'TACKLED', 'turnover', 'tackle', q.id);
          return;
        }
      }
      if (!c.skill) st.carryT -= dt;
      if (st.carryT <= 0) {
        st.mode = 'decide';
        c.vx *= 0.3;
        c.vz *= 0.3;
      }
    }
    return;
  }

  // The ball's loose: fly it, see who gets it.
  let t = 0;
  while (t < dt) {
    stepBall(st.ball, st.t + t, st.knuckle);
    t += DT;
  }
  const b = st.ball.p;
  if (Math.abs(b.x) > PITCH.halfW + 0.5 || b.z > PITCH.maxZ || b.z < 0) {
    end(st, b.z < 0 ? 'OVER THE LINE' : 'OUT OF PLAY', 'out', 'out', -1);
    return;
  }
  const v = Math.hypot(st.ball.v.x, st.ball.v.y, st.ball.v.z);
  const fresh = st.t - st.kickT < 0.25;
  for (const p of st.players) {
    if (p.id === st.lastKicker && fresh) continue;
    const d = dist(p.x, p.z, b.x, b.z);
    // A soft ball is easy to gather from a stride away; a zipped one has to come right to him.
    if (p.side === 'us' && d < (v < 12 ? 1.6 : 1.3) && b.y < 1.6 && v < 22) {
      receive(st, p);
      return;
    }
    // A zipped pass gets past a man who'd have cut out a slow one.
    if (p.side === 'them' && p.state !== 'beaten' && d < clamp(1.05 - v * 0.03, 0.4, 0.8) && b.y < 1.4 && v < 24) {
      p.state = 'tackle';
      end(st, 'INTERCEPTED', 'turnover', 'intercept', p.id);
      return;
    }
    if (p.side === 'gk' && d < 1.3 && b.y < 2.4) {
      end(st, 'KEEPER CLAIMS IT', 'claim', 'claim', p.id);
      return;
    }
  }
  // A ball dying on the grass: our nearest man goes and gets it (and their nearest, a beat slower).
  if (v < 3 && b.y < 0.5) {
    let mate: PlayPlayer | null = null;
    let foe: PlayPlayer | null = null;
    for (const p of st.players) {
      if (p.side === 'gk') continue;
      if (p.side === 'us' && (!mate || dist(p.x, p.z, b.x, b.z) < dist(mate.x, mate.z, b.x, b.z))) mate = p;
      if (p.side === 'them' && p.state !== 'beaten' && (!foe || dist(p.x, p.z, b.x, b.z) < dist(foe.x, foe.z, b.x, b.z))) foe = p;
    }
    // Everyone else gets into a position to take it from him.
    for (const p of st.players)
      if (p.side === 'us' && p !== mate && p.role !== 'support') {
        p.role = 'support';
        p.retarget = 0;
      }
    if (mate) {
      mate.tx = b.x + st.ball.v.x * 0.4;
      mate.tz = b.z + st.ball.v.z * 0.4;
      mate.speed = ATTACK_SPRINT + 0.8;
      st.intended = mate.id;
    }
    if (foe && (!mate || dist(foe.x, foe.z, b.x, b.z) < dist(mate.x, mate.z, b.x, b.z) - 1)) {
      foe.tx = b.x;
      foe.tz = b.z;
      foe.speed = 5.5;
      st.hunter = foe.id;
    }
  }
  if (st.t > MAX_T) end(st, 'MOVE BROKE DOWN', 'timeout', 'out', -1);
}

/** Teammates react to the ball as it travels: the one who can get there first goes to meet it (adjusting as it
 * curls or slows), a second man attacks it too, and if nobody can make it cleanly the nearest still chases. */
function readBall(st: PlayState) {
  const path = predictPath(st, 4);
  const us = st.players.filter((p) => p.side === 'us' && !(p.id === st.lastKicker && st.t - st.kickT < 0.5));
  const meets = us
    .map((p) => ({ p, m: earliestMeet(p, path, ATTACK_SPRINT + 0.8, 22, 0.45) }))
    .filter((x) => x.m)
    .sort((a, b) => a.m!.t - b.m!.t);
  st.intended = -1;
  st.support = -1;
  const go = (p: PlayPlayer, x: number, z: number) => {
    p.tx = x;
    p.tz = z;
    p.speed = ATTACK_SPRINT + 0.8;
  };
  if (meets.length) {
    st.intended = meets[0].p.id;
    go(meets[0].p, meets[0].m!.x, meets[0].m!.z);
    if (meets[1] && meets[1].m!.t < meets[0].m!.t + 1.5) {
      st.support = meets[1].p.id;
      go(meets[1].p, meets[1].m!.x, meets[1].m!.z);
    }
    return;
  }
  // Nobody can meet it cleanly: whoever's closest to where it'll be playable chases it anyway.
  let best: { p: PlayPlayer; x: number; z: number; d: number } | null = null;
  for (const s of path) {
    if (s.y > 1.6) continue;
    for (const p of us) {
      const d = dist(p.x, p.z, s.x, s.z) - s.t * ATTACK_SPRINT;
      if (!best || d < best.d) best = { p, x: s.x, z: s.z, d };
    }
  }
  // (Always someone: a pass into space gets chased, even a hopeful one.)
  if (best && best.d < 14) {
    st.intended = best.p.id;
    go(best.p, best.x, best.z);
  }
}

/** Your pass: the ball leaves his foot into the match. Receivers and interceptors read it. */
export function kickPlay(st: PlayState, L: Launch) {
  const c = carrier(st);
  if (!c) return;
  st.ball = { p: copy(L.ball.p), v: copy(L.ball.v), w: copy(L.ball.w) };
  st.knuckle = L.knuckle;
  st.owner = -1;
  st.lastKicker = c.id;
  st.kickT = st.t;
  st.mode = 'flight';
  st.readT = st.t + 0.12;
  st.support = -1;
  c.state = 'kick';
  c.stateT = 0;
  st.events.push({ t: st.t, type: 'kick', id: c.id, text: '' });
  // Who can get there first: the nearest teammate who can meet it, and a defender who fancies it.
  const path = predictPath(st);
  let best: { p: PlayPlayer; t: number; x: number; z: number } | null = null;
  for (const p of st.players) {
    if (p.side !== 'us' || p.id === c.id) continue;
    const m = earliestMeet(p, path, ATTACK_SPRINT + 0.6, 17);
    if (m && (!best || m.t < best.t)) best = { p, t: m.t, x: m.x, z: m.z };
  }
  st.intended = -1;
  if (best) {
    st.intended = best.p.id;
    best.p.tx = best.x;
    best.p.tz = best.z;
    best.p.speed = ATTACK_SPRINT + 0.6;
  }
  let hunter: { p: PlayPlayer; t: number; x: number; z: number } | null = null;
  for (const p of st.players) {
    if (p.side !== 'them' || p.state === 'beaten') continue;
    const m = earliestMeet(p, path, 6.2 * (0.9 + 0.2 * st.L), 24);
    if (m && (!hunter || m.t < hunter.t)) hunter = { p, t: m.t, x: m.x, z: m.z };
  }
  st.hunter = -1;
  if (hunter && (!best || hunter.t < best.t - 0.12)) {
    st.hunter = hunter.p.id;
    hunter.p.tx = hunter.x;
    hunter.p.tz = hunter.z;
    hunter.p.speed = 6.4;
  }
}

// ---------------------------------------------------------------------------
// Handing over to the kick: the setups the controls work from.

/** Where the man on the ball is and where his teammates are going, as a pass setup (for the aim,
 * the arrow and the sweet spot). */
export function passSetup(st: PlayState): ShotSetup {
  const c = carrier(st)!;
  const ball = copy(st.ball.p);
  const toGoal = norm(v3(-ball.x * 0.5, 0, -ball.z));
  const s = base('pass', st.seed + Math.round(st.t * 60), st.L, ball, toGoal);
  s.title = 'PASS';
  s.receive = 'control';
  s.movers = st.players
    .filter((p) => p.side !== 'gk' && p.id !== c.id)
    .map((p) => moverFrom(p, p.side === 'us' ? 'mate' : 'def', v3(p.tx, 0, p.tz)));
  s.speed = [6, 25]; // a firm pass, not a shot
  s.keeper = keeperFor(st.L, byId(st, 20).x);
  s.window = null;
  s.view = { from: ball, dir: toGoal };
  return toDrag(s);
}

/** The same moment as a shot: defenders throw themselves in the way, teammates follow it in, the
 * keeper's where he is. The shot simulation (keeper, posts, net) takes it from here. */
export function shotSetup(st: PlayState): ShotSetup {
  const c = carrier(st)!;
  const ball = copy(st.ball.p);
  const toGoal = norm(v3(-ball.x, 0, -ball.z));
  const gk = byId(st, 20);
  const near = Math.hypot(ball.x, ball.z) < 19 && Math.abs(ball.x) < 12;
  const s = base(near ? 'oneOnOne' : 'edge', st.seed + Math.round(st.t * 60), st.L, ball, toGoal);
  s.title = 'SHOT';
  s.keeper = keeperFor(st.L, gk.x, { z: Math.max(0.6, gk.z) });
  s.movers = st.players
    .filter((p) => p.side !== 'gk' && p.id !== c.id)
    .map((p) => {
      if (p.side === 'us') return moverFrom(p, 'mate', v3(p.x * 0.85, 0, Math.max(6, p.z - 3)));
      // Into the line of the shot.
      const k = clamp(1 - Math.hypot(p.x, p.z) / Math.max(1, Math.hypot(ball.x, ball.z)), 0.15, 0.8);
      return { ...moverFrom(p, 'def', v3(ball.x * (1 - k), 0, ball.z * (1 - k)), 5.5), block: true };
    });
  s.speed = [16, 34];
  s.window = null;
  s.view = { from: ball, dir: toGoal };
  return toDrag(s);
}

function moverFrom(p: PlayPlayer, role: Mover['role'], to: V3, speed = 5): Mover {
  return { role, from: v3(p.x, 0, p.z), to, speed, delay: 0, pre: false, block: false, contest: false, id: p.id, look: p.look, num: p.num, you: p.you };
}

/** Is this pull-back a shot? Heading for the goal, from within range. Generous: you aim outside
 * the post to curl it in. */
export function aimsAtGoal(st: PlayState, setup: ShotSetup, yaw: number) {
  const d = yawDir(setup.toGoal, yaw);
  const b = st.ball.p;
  if (d.z > -0.2 || b.z > 38) return false;
  const tz = -b.z / d.z;
  const x = b.x + d.x * tz;
  return Math.abs(x) < 9;
}

// ---------------------------------------------------------------------------
// Shooting positions: the game knows when you're in one (DESIGN.md section 3).

/** How far outside each post the aiming cone reaches at the goal line: room to aim wide and curl it in. */
export const CONE_X = 3.66 + 3.4;

/** In range and at an angle to have a go: inside 25 m within ~55 degrees of the goal, or closer in. */
export function inShootingPosition(st: PlayState) {
  const b = st.ball.p;
  const d = Math.hypot(b.x, b.z);
  const ang = Math.atan2(Math.abs(b.x), Math.max(0.1, b.z)) / DEG;
  return (d <= 25 && ang <= 55) || (d <= 15 && ang <= 70);
}

/** The yaws (relative to the setup's toGoal) that aim between the cone's edges at the goal line. */
export function shotCone(setup: ShotSetup): [number, number] {
  const b = setup.ball;
  const g = setup.toGoal;
  const yawTo = (x: number) => {
    const dx = x - b.x;
    const dz = 0 - b.z;
    return Math.atan2(g.x * dz - g.z * dx, g.x * dx + g.z * dz);
  };
  const a = yawTo(-CONE_X);
  const c = yawTo(CONE_X);
  return [Math.min(a, c), Math.max(a, c)];
}

/** A copy of the match at a decision, for the Rewind booster (the random stream restarts from the copy). */
export function snapshotPlay(st: PlayState): PlayState {
  return {
    ...st,
    r: rng(st.seed * 7 + Math.round(st.t * 1000)),
    players: st.players.map((p) => ({ ...p, skill: p.skill ? { ...p.skill } : undefined })),
    ball: { p: copy(st.ball.p), v: copy(st.ball.v), w: copy(st.ball.w) },
    knuckle: st.knuckle ? { ...st.knuckle } : null,
    ended: null,
    events: [...st.events],
  };
}
