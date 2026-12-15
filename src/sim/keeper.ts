import { BallState, stepBall } from './ball';
import { BALL_R, DT, GOAL_H, GOAL_HALF_W, KEEPER_BODY_R, KEEPER_HAND_R, KEEPER_STAND_R } from './constants';
import { clamp, copy, easeOutCubic, lerp3, norm, sub, v3, V3 } from './math';

export interface KeeperSetup {
  x0: number; // starting x on his line
  z: number; // distance off the goal line
  react: number; // reaction delay after the strike (s)
  reach: number; // reach multiplier (1 = average)
  readNoise: number; // metres of error in his read of the path
  /** Penalties: he commits as the ball is struck, reading it right with this probability. */
  penalty?: { read: number };
  /** Standing body radius multiplier (a keeper rushing out makes himself big). */
  spread?: number;
}

export type KeeperMode = 0 | 1 | 2; // set, diving, watching it go

export interface KeeperPose {
  F: V3; // feet / lower end of the body capsule
  H: V3; // hands
  p: number; // dive progress 0..1
  mode: KeeperMode;
  bodyR: number;
  handR: number;
}

const STAND_HANDS_Y = 1.9;
const CENTER_Y = 1.0;

/** Where (and when) will the ball cross the plane z = zPlane, ignoring wobble, wall and keeper? */
export function predictCrossing(b: BallState, t: number, zPlane: number, maxT = 3): { x: number; y: number; t: number } | null {
  const g: BallState = { p: copy(b.p), v: copy(b.v), w: copy(b.w) };
  let tt = t;
  while (tt < t + maxT) {
    if (g.v.z >= -0.2 && g.p.y <= BALL_R + 0.01) return null; // rolling away / stopped
    const pz = g.p.z;
    stepBall(g, tt, null);
    tt += DT;
    if (pz > zPlane && g.p.z <= zPlane) return { x: g.p.x, y: g.p.y, t: tt };
  }
  return null;
}

export class Keeper {
  mode: KeeperMode = 0;
  private planned = false;
  private reactAt: number;
  private t0 = 0;
  private dur = 0.5;
  private F0: V3;
  private H0: V3;
  private F1: V3;
  private H1: V3;
  target: { x: number; y: number } | null = null;

  constructor(
    public s: KeeperSetup,
    private rand: () => number,
  ) {
    this.F0 = v3(s.x0, 0, s.z);
    this.H0 = v3(s.x0, STAND_HANDS_Y, s.z);
    this.F1 = this.F0;
    this.H1 = this.H0;
    this.reactAt = s.react;
  }

  /** The ball changed course (a header, a pass, a deflection): read it again after his reaction time. */
  replan(t: number) {
    if (this.mode === 1) return; // already committed to a dive
    this.planned = false;
    this.mode = 0;
    this.reactAt = t + this.s.react;
  }

  /** Called every step with the live ball. */
  update(t: number, b: BallState) {
    if (this.planned || t < this.reactAt) return;
    this.planned = true;
    let c = b.p.z > this.s.z ? predictCrossing(b, t, this.s.z) : null;
    let tx: number;
    let ty: number;
    if (this.s.penalty) {
      // Penalty: he goes as it's struck. Read it, or guess a side (and sometimes stand tall).
      const roll = this.rand();
      if (c && roll < this.s.penalty.read) {
        tx = c.x + (this.rand() * 2 - 1) * 0.25;
        ty = Math.max(0.2, c.y + (this.rand() * 2 - 1) * 0.2);
      } else if (roll < this.s.penalty.read + (1 - this.s.penalty.read) * 0.12) {
        tx = this.s.x0;
        ty = 1.2;
      } else {
        const side = this.rand() < 0.5 ? -1 : 1;
        tx = side * (1.4 + this.rand() * 1.6);
        ty = 0.3 + this.rand() * 1.4;
      }
      c = { x: tx, y: ty, t };
    } else {
      if (!c) {
        this.mode = 2;
        return;
      }
      // Imperfect read, but sharp on anything near him.
      const near = clamp(Math.abs(c.x - this.s.x0) / 1.8, 0.25, 1);
      tx = c.x + (this.rand() * 2 - 1) * this.s.readNoise * near;
      ty = Math.max(0.15, c.y + (this.rand() * 2 - 1) * this.s.readNoise * 0.6 * near);
    }
    if (Math.abs(tx) > GOAL_HALF_W + 0.55 || ty > GOAL_H + 0.45) {
      this.mode = 2; // going wide: watch it
      return;
    }
    this.target = { x: tx, y: ty };
    const C = v3(this.s.x0, CENTER_Y, this.s.z);
    let dx = tx - C.x;
    let dy = ty - C.y;
    const ax = 2.85 * this.s.reach;
    const ay = dy > 0 ? 1.45 * this.s.reach : 1.05;
    const e = Math.hypot(dx / ax, dy / ay);
    if (e > 1) {
      dx /= e;
      dy /= e;
    }
    const dlen = Math.hypot(dx, dy);
    this.H1 = v3(C.x + dx, C.y + dy, this.s.z);
    if (dlen < 0.75) {
      // Ball straight at him: hands to it, small hop for high ones.
      this.F1 = v3(this.s.x0, clamp(ty - 1.95, 0, 0.4), this.s.z);
      this.H1 = v3(C.x + dx, Math.max(C.y + dy, 0.6), this.s.z);
      this.dur = 0.16;
    } else {
      const u = norm(v3(dx, dy, 0));
      const F1 = sub(this.H1, v3(u.x * 2.05, u.y * 2.05, 0));
      F1.y = clamp(F1.y, 0.05, 1.3);
      this.F1 = F1;
      this.dur = 0.3 + 0.28 * clamp(dlen / 3, 0, 1);
    }
    this.t0 = t;
    this.mode = 1;
  }

  pose(t: number): KeeperPose {
    if (this.mode !== 1 || t < this.t0) {
      return { F: this.F0, H: this.H0, p: 0, mode: this.mode, bodyR: KEEPER_STAND_R * (this.s.spread ?? 1), handR: KEEPER_HAND_R };
    }
    const p = clamp((t - this.t0) / this.dur, 0, 1);
    const e = easeOutCubic(p);
    const F = lerp3(this.F0, this.F1, e);
    const H = lerp3(this.H0, this.H1, e);
    // After full stretch, gravity takes him down.
    const ft = t - this.t0 - this.dur - 0.08;
    if (ft > 0) {
      const drop = 4.9 * ft * ft;
      F.y = Math.max(Math.min(F.y, 0.2), F.y - drop);
      H.y = Math.max(Math.min(H.y, 0.25), H.y - drop);
    }
    return { F, H, p, mode: 1, bodyR: KEEPER_BODY_R, handR: KEEPER_HAND_R };
  }
}
