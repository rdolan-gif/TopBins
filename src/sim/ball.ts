import {
  BALL_R,
  DT,
  G,
  GROUND_FRICTION,
  GROUND_RESTITUTION,
  K_DRAG,
  K_MAGNUS,
  KNUCKLE_ACCEL,
  KNUCKLE_MAX_SPIN,
  KNUCKLE_MIN_SPEED,
  ROLL_DECEL,
  SPIN_DECAY,
} from './constants';
import { clamp, cross, len, norm, scale, V3 } from './math';

export interface BallState {
  p: V3; // position (centre)
  v: V3; // velocity
  w: V3; // angular velocity (rad/s)
}

/** Per-shot knuckle signature: deterministic, derived from the shot seed. */
export interface Knuckle {
  f1: number;
  f2: number;
  p1: number;
  p2: number;
}

const SPIN_KEEP = Math.exp(-SPIN_DECAY * DT);

/** How strongly the knuckle effect applies for a given state (0..1). */
export function knuckleFactor(b: BallState): number {
  const spin = len(b.w);
  const speed = len(b.v);
  if (spin >= KNUCKLE_MAX_SPIN || speed <= KNUCKLE_MIN_SPEED) return 0;
  return clamp((speed - KNUCKLE_MIN_SPEED) / 7, 0, 1) * (1 - spin / KNUCKLE_MAX_SPIN);
}

/** Acceleration on the ball in flight. */
export function accel(b: BallState, t: number, knuckle: Knuckle | null): V3 {
  const { v, w } = b;
  const speed = len(v);
  let ax = -K_DRAG * speed * v.x;
  let ay = -G - K_DRAG * speed * v.y;
  let az = -K_DRAG * speed * v.z;
  const m = cross(w, v);
  ax += K_MAGNUS * m.x;
  ay += K_MAGNUS * m.y;
  az += K_MAGNUS * m.z;
  if (knuckle) {
    const k = knuckleFactor(b);
    if (k > 0) {
      // Wobble perpendicular to the direction of travel.
      const f = norm(v);
      const right = norm(cross(f, { x: 0, y: 1, z: 0 }));
      const up = cross(right, f);
      const s1 = Math.sin(knuckle.f1 * t + knuckle.p1) + 0.5 * Math.sin(knuckle.f1 * 2.3 * t + knuckle.p2);
      const s2 = Math.sin(knuckle.f2 * t + knuckle.p2);
      const a = KNUCKLE_ACCEL * k;
      ax += (right.x * s1 + up.x * s2 * 0.7) * a;
      ay += (right.y * s1 + up.y * s2 * 0.7) * a;
      az += (right.z * s1 + up.z * s2 * 0.7) * a;
    }
  }
  return { x: ax, y: ay, z: az };
}

/** One semi-implicit Euler step of flight + ground interaction. Mutates b. Returns true on a bounce. */
export function stepBall(b: BallState, t: number, knuckle: Knuckle | null): boolean {
  const onGround = b.p.y <= BALL_R + 1e-3 && Math.abs(b.v.y) < 0.6;
  if (onGround) {
    // Rolling: no gravity into the ground, rolling resistance + mild drag.
    b.v.y = 0;
    b.p.y = BALL_R;
    const sp = Math.hypot(b.v.x, b.v.z);
    if (sp > 1e-4) {
      const dec = Math.min(sp, (ROLL_DECEL + K_DRAG * sp * sp) * DT);
      const k = (sp - dec) / sp;
      b.v.x *= k;
      b.v.z *= k;
    }
    // Rolling spin follows the motion.
    b.w = { x: b.v.z / BALL_R, y: 0, z: -b.v.x / BALL_R };
    b.p.x += b.v.x * DT;
    b.p.z += b.v.z * DT;
    return false;
  }
  const a = accel(b, t, knuckle);
  b.v.x += a.x * DT;
  b.v.y += a.y * DT;
  b.v.z += a.z * DT;
  b.p.x += b.v.x * DT;
  b.p.y += b.v.y * DT;
  b.p.z += b.v.z * DT;
  b.w.x *= SPIN_KEEP;
  b.w.y *= SPIN_KEEP;
  b.w.z *= SPIN_KEEP;
  if (b.p.y < BALL_R) {
    b.p.y = BALL_R;
    if (b.v.y < 0) {
      const impact = -b.v.y;
      b.v.y = impact > 0.9 ? impact * GROUND_RESTITUTION : 0;
      // Friction plus a little spin-to-velocity transfer on the bounce.
      // (rolling without slip: v.x = -R*w.z, v.z = R*w.x)
      b.v.x = b.v.x * GROUND_FRICTION - b.w.z * BALL_R * 0.15;
      b.v.z = b.v.z * GROUND_FRICTION + b.w.x * BALL_R * 0.15;
      b.w = scale(b.w, 0.55);
      return impact > 0.9;
    }
  }
  return false;
}
