import * as THREE from 'three';
import type { HairStyle, Physique } from '../game/look';
import { bCone, bEllipsoid, blend, bSphere, ellipsoid, roundCone, SDF, Shape, smin, sphere, surfaceNets, Vec3 } from './sdf';


// A footballer built the way an artist would, in three layers:
//   1. SKELETON: a 22-joint rig placed from human proportions.
//   2. BODY: muscles attached to the bones, wrapped in one smooth skin.
//   3. KIT: real garments (shirt, shorts, socks, boots, gloves) made over the body.
// The bind pose is an A-pose (arms angled out so they don't fuse with the torso);
// arm-bone rotation 0 hangs the arms down, matching the animation conventions.

// ---------------------------------------------------------------------------
// 1. Skeleton

export const BONES = [
  'root',
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  'clavL',
  'armL',
  'elbowL',
  'wristL',
  'clavR',
  'armR',
  'elbowR',
  'wristR',
  'legL',
  'kneeL',
  'ankleL',
  'toeL',
  'legR',
  'kneeR',
  'ankleR',
  'toeR',
] as const;
export type BoneName = (typeof BONES)[number];
export const PARENT: Record<BoneName, BoneName | null> = {
  root: null,
  hips: 'root',
  spine: 'hips',
  chest: 'spine',
  neck: 'chest',
  head: 'neck',
  clavL: 'chest',
  armL: 'clavL',
  elbowL: 'armL',
  wristL: 'elbowL',
  clavR: 'chest',
  armR: 'clavR',
  elbowR: 'armR',
  wristR: 'elbowR',
  legL: 'hips',
  kneeL: 'legL',
  ankleL: 'kneeL',
  toeL: 'ankleL',
  legR: 'hips',
  kneeR: 'legR',
  ankleR: 'kneeR',
  toeR: 'ankleR',
};
const BI = (n: BoneName) => BONES.indexOf(n);

export interface BodySpec {
  legLen: number; // ground to hip joint
  kneeH: number;
  ankleH: number;
  shoulderY: number; // shoulder joint height
  shoulderHalf: number;
  hipHalf: number;
  upperArm: number;
  foreArm: number;
  armAngle: number; // A-pose angle from vertical
  neckLen: number;
  headR: Vec3;
  muscle: number; // 0 = slight teenager .. 1 = powerful pro
  frame: number; // skeletal breadth (ribcage, pelvis)
}

const ANCHORS: Record<'teen' | 'adult', BodySpec> = {
  // 16-year-old: slight, long-legged, a big rounded toy head.
  teen: {
    legLen: 0.86,
    kneeH: 0.48,
    ankleH: 0.085,
    shoulderY: 1.27,
    shoulderHalf: 0.172,
    hipHalf: 0.078,
    upperArm: 0.27,
    foreArm: 0.24,
    armAngle: 0.48,
    neckLen: 0.1,
    headR: [0.165, 0.18, 0.168],
    muscle: 0.12,
    frame: 0,
  },
  // Senior pro: taller, broader frame, more muscle, head relatively smaller.
  adult: {
    legLen: 0.92,
    kneeH: 0.51,
    ankleH: 0.09,
    shoulderY: 1.38,
    shoulderHalf: 0.198,
    hipHalf: 0.088,
    upperArm: 0.29,
    foreArm: 0.26,
    armAngle: 0.44,
    neckLen: 0.1,
    headR: [0.158, 0.172, 0.162],
    muscle: 0.65,
    frame: 1,
  },
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const snap = (v: number, steps: number) => Math.round(clamp01(v) * steps) / steps;

/**
 * Body proportions for a physique. Growth (16 -> ~22) moves the skeleton from the teen to
 * the adult anchor; training sets muscle; from the early thirties the frame thickens a little
 * and muscle tails off. Values are snapped to small steps so meshes can be cached and shared.
 */
export function physiqueSpec(ph: Physique): { key: string; spec: BodySpec } {
  const grown = snap((ph.age - 16) / 6, 5);
  const vet = snap((ph.age - 31) / 8, 4);
  const muscle = Math.round(clamp01(ph.muscle) * (1 - 0.35 * vet) * 10) / 10;
  const a = ANCHORS.teen;
  const b = ANCHORS.adult;
  const L = (x: number, y: number) => x + (y - x) * grown;
  const spec: BodySpec = {
    legLen: L(a.legLen, b.legLen),
    kneeH: L(a.kneeH, b.kneeH),
    ankleH: L(a.ankleH, b.ankleH),
    shoulderY: L(a.shoulderY, b.shoulderY),
    shoulderHalf: L(a.shoulderHalf, b.shoulderHalf) + 0.01 * muscle,
    hipHalf: L(a.hipHalf, b.hipHalf),
    upperArm: L(a.upperArm, b.upperArm),
    foreArm: L(a.foreArm, b.foreArm),
    armAngle: L(a.armAngle, b.armAngle),
    neckLen: L(a.neckLen, b.neckLen),
    headR: [L(a.headR[0], b.headR[0]), L(a.headR[1], b.headR[1]), L(a.headR[2], b.headR[2])],
    muscle,
    frame: grown + 0.35 * vet,
  };
  return { key: `${grown}|${muscle}|${vet}`, spec };
}

export interface Skeleton {
  spec: BodySpec;
  pos: Record<BoneName, Vec3>; // world positions in the bind pose
  armDir: [number, number]; // left arm direction (x, y); mirrored for the right
  neckTop: number;
  headC: Vec3;
  footX: number;
}

export function skeleton(s: BodySpec): Skeleton {
  const armDir: [number, number] = [Math.sin(s.armAngle), -Math.cos(s.armAngle)];
  const neckTop = s.shoulderY + 0.035 + s.neckLen * 0.75;
  // The head sits on top of a short, visible neck (not straight on the shoulders).
  const headC: Vec3 = [0, neckTop + s.headR[1] * 0.84, 0.006];
  const footX = s.hipHalf + 0.006;
  const pos = {} as Record<BoneName, Vec3>;
  pos.root = [0, 0, 0];
  pos.hips = [0, s.legLen, 0];
  pos.spine = [0, s.legLen + 0.07, 0];
  pos.chest = [0, s.shoulderY - 0.17, 0];
  pos.neck = [0, s.shoulderY + 0.035, -0.006];
  pos.head = [0, neckTop, 0];
  for (const [side, sx] of [
    ['L', 1],
    ['R', -1],
  ] as const) {
    const arm: Vec3 = [sx * s.shoulderHalf, s.shoulderY, 0];
    const elbow: Vec3 = [arm[0] + sx * armDir[0] * s.upperArm, arm[1] + armDir[1] * s.upperArm, 0];
    const wrist: Vec3 = [elbow[0] + sx * armDir[0] * s.foreArm, elbow[1] + armDir[1] * s.foreArm, 0];
    pos[`clav${side}`] = [sx * 0.035, s.shoulderY + 0.012, 0.004];
    pos[`arm${side}`] = arm;
    pos[`elbow${side}`] = elbow;
    pos[`wrist${side}`] = wrist;
    pos[`leg${side}`] = [sx * s.hipHalf, s.legLen - 0.02, 0];
    pos[`knee${side}`] = [sx * (s.hipHalf + 0.004), s.kneeH, 0.004];
    pos[`ankle${side}`] = [sx * footX, s.ankleH, -0.012];
    pos[`toe${side}`] = [sx * footX, 0.022, 0.088];
  }
  return { spec: s, pos, armDir, neckTop, headC, footX };
}

// ---------------------------------------------------------------------------
// 2. Muscles & skin

/** Body family for shading: 0 core (head/torso/pelvis), 1 arm, 2 leg. */
type Family = 0 | 1 | 2;

export interface Muscle extends Shape {
  bone: number;
  fam: Family;
  tag: string;
}

function muscles(sk: Skeleton): Muscle[] {
  const s = sk.spec;
  const m = s.muscle;
  const fr = s.frame;
  const P = sk.pos;
  const out: Muscle[] = [];
  const add = (sh: Shape, bone: BoneName, fam: Family, tag: string) => out.push({ ...sh, bone: BI(bone), fam, tag });
  const sy = s.shoulderY;
  const ly = s.legLen;
  // Torso.
  add(bEllipsoid([0, sy - 0.13, 0.004], [0.118 + 0.022 * fr + 0.012 * m, 0.135 + 0.01 * fr, 0.074 + 0.012 * fr + 0.008 * m]), 'chest', 0, 'rib');
  for (const sx of [-1, 1]) {
    add(bEllipsoid([sx * 0.058, sy - 0.085, 0.045 + 0.012 * m], [0.06 + 0.012 * m, 0.045 + 0.008 * m, 0.03 + 0.014 * m], 0.04), 'chest', 0, 'pec');
    add(bEllipsoid([sx * (0.075 + 0.01 * fr), sy - 0.15, -0.025], [0.045 + 0.018 * m, 0.1, 0.045 + 0.006 * m], 0.05), 'chest', 0, 'lat');
    add(bCone([sx * 0.03, sk.pos.neck[1] + 0.025, -0.02], [sx * (s.shoulderHalf - 0.035), sy + 0.004, -0.006], 0.032 + 0.012 * m, 0.036 + 0.01 * m, 0.05), 'chest', 0, 'trap');
  }
  add(bEllipsoid([0, ly + 0.18, 0.012], [0.096 + 0.016 * fr, 0.11, 0.068 + 0.006 * fr], 0.07), 'spine', 0, 'abs');
  add(bEllipsoid([0, ly + 0.11, 0], [0.1 + 0.02 * fr, 0.09, 0.068 + 0.01 * fr], 0.06), 'spine', 0, 'waist');
  add(bEllipsoid([0, ly + 0.03, -0.006], [0.112 + 0.02 * fr, 0.082, 0.076 + 0.01 * fr], 0.05), 'hips', 0, 'pelvis');
  for (const sx of [-1, 1]) add(bEllipsoid([sx * 0.05, ly - 0.005, -0.045], [0.058 + 0.008 * m, 0.068, 0.042 + 0.01 * m], 0.04), 'hips', 0, 'glute');
  // Neck & head.
  add(bCone([0, sy - 0.03, -0.012], [0, sk.neckTop + 0.02, 0], 0.04 + 0.012 * m, 0.036 + 0.008 * m, 0.045), 'neck', 0, 'neck');
  const h = sk.headC;
  const [rx, ry, rz] = s.headR;
  add(bEllipsoid(h, s.headR, 0.04), 'head', 0, 'cranium');
  add(bEllipsoid([0, h[1] - ry * 0.42, h[2] + 0.018], [rx * 0.78, ry * 0.52, rz * 0.8], 0.06), 'head', 0, 'jaw');
  add(bEllipsoid([0, h[1] - 0.03, h[2] + rz - 0.006], [0.019, 0.024, 0.02], 0.018), 'head', 0, 'nose');
  for (const sx of [-1, 1]) add(bEllipsoid([sx * (rx - 0.004), h[1] - 0.012, h[2] - 0.012], [0.022, 0.036, 0.026], 0.014), 'head', 0, 'ear');
  // Arms.
  for (const [side, sx] of [
    ['L', 1],
    ['R', -1],
  ] as const) {
    const a = P[`arm${side}`];
    const e = P[`elbow${side}`];
    const w = P[`wrist${side}`];
    const d: Vec3 = [sx * sk.armDir[0], sk.armDir[1], 0];
    const at = (p: Vec3, t: number, dz = 0): Vec3 => [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + dz];
    const arm = `arm${side}` as BoneName;
    const elbow = `elbow${side}` as BoneName;
    const wrist = `wrist${side}` as BoneName;
    add(bEllipsoid(at(a, 0.025), [0.04 + 0.014 * m, 0.052 + 0.01 * m, 0.044 + 0.012 * m], 0.04), arm, 1, 'deltoid');
    add(bCone(a, e, 0.03, 0.025, 0.02), arm, 1, 'humerus');
    add(bCone(at(a, 0.06, 0.01), at(a, 0.21, 0.008), 0.026 + 0.012 * m, 0.022 + 0.006 * m, 0.02), arm, 1, 'biceps');
    add(bCone(at(a, 0.05, -0.012), at(e, -0.04, -0.01), 0.028 + 0.01 * m, 0.023 + 0.004 * m, 0.02), arm, 1, 'triceps');
    add(bCone(e, w, 0.026 + 0.004 * m, 0.02 + 0.003 * m, 0.02), elbow, 1, 'forearm');
    add(bCone(at(e, 0.015), at(e, 0.12), 0.03 + 0.008 * m, 0.024 + 0.004 * m, 0.02), elbow, 1, 'forearm2');
    add(bEllipsoid(at(w, 0.045), [0.032 + 0.004 * m, 0.046, 0.024], 0.015), wrist, 1, 'hand');
    add(bCone(at(w, 0.02, 0.02), at(w, 0.052, 0.034), 0.012, 0.01, 0.01), wrist, 1, 'thumb');
  }
  // Legs and feet.
  for (const [side, sx] of [
    ['L', 1],
    ['R', -1],
  ] as const) {
    const hp = P[`leg${side}`];
    const kn = P[`knee${side}`];
    const an = P[`ankle${side}`];
    const leg = `leg${side}` as BoneName;
    const knee = `knee${side}` as BoneName;
    const ankle = `ankle${side}` as BoneName;
    const toe = `toe${side}` as BoneName;
    const fx = sx * sk.footX;
    add(bCone(hp, kn, 0.04 + 0.006 * fr, 0.032, 0.03), leg, 2, 'femur');
    add(bCone([hp[0], hp[1] - 0.06, 0.016], [kn[0], kn[1] + 0.07, 0.022], 0.042 + 0.016 * m, 0.032 + 0.008 * m, 0.03), leg, 2, 'quads');
    add(bCone([hp[0], hp[1] - 0.08, -0.016], [kn[0], kn[1] + 0.08, -0.016], 0.038 + 0.012 * m, 0.028, 0.03), leg, 2, 'hams');
    add(bCone([hp[0] - sx * 0.022, hp[1] - 0.03, 0], [hp[0] - sx * 0.006, hp[1] - 0.2, 0], 0.036 + 0.008 * m, 0.024, 0.04), leg, 2, 'adductor');
    add(bSphere([kn[0], kn[1], 0.024], 0.028, 0.02), knee, 2, 'patella');
    add(bCone(kn, an, 0.03, 0.022, 0.02), knee, 2, 'tibia');
    add(bEllipsoid([kn[0], kn[1] - 0.12, -0.02], [0.035 + 0.01 * m, 0.09, 0.037 + 0.01 * m], 0.04), knee, 2, 'calf');
    add(bSphere(an, 0.028, 0.02), ankle, 2, 'ankle');
    add(bEllipsoid([fx, 0.034, -0.03], [0.032, 0.034, 0.04], 0.02), ankle, 2, 'heel');
    add(bEllipsoid([fx, 0.03, 0.035], [0.036, 0.028, 0.06], 0.025), ankle, 2, 'midfoot');
    add(bEllipsoid([fx, 0.021, 0.098], [0.032, 0.02, 0.034], 0.02), toe, 2, 'toes');
  }
  return out;
}

// ---------------------------------------------------------------------------
// 3. Kit: garments built over the body

export const GARMENT = { shirt: 0, shorts: 1, socks: 2, boots: 3, gloves: 4 } as const;

interface Garment {
  id: number;
  sdf: SDF;
  lo: Vec3;
  hi: Vec3;
}

const pick = (ms: Muscle[], tags: string[]) => ms.filter((x) => tags.includes(x.tag));

export interface KitOptions {
  longSleeves: boolean;
  gloves: boolean;
}

function garments(sk: Skeleton, ms: Muscle[], opt: KitOptions): Garment[] {
  const s = sk.spec;
  const sy = s.shoulderY;
  const ly = s.legLen;
  const [dx, dy] = sk.armDir;
  const armT = (x: number, y: number) => (Math.abs(x) - s.shoulderHalf) * dx + (y - sy) * dy;
  const onArm = (x: number) => Math.abs(x) - (s.shoulderHalf - 0.03);
  const reach = s.shoulderHalf + (s.upperArm + s.foreArm + 0.12) * dx;
  const out: Garment[] = [];

  // Shirt: torso + upper arms, loose; crew neck, short or long sleeves, hem over the shorts.
  const sleeveLen = opt.longSleeves ? s.upperArm + s.foreArm - 0.02 : 0.135;
  const shirtTags = ['rib', 'pec', 'lat', 'trap', 'abs', 'waist', 'deltoid', 'humerus', 'biceps', 'triceps'];
  if (opt.longSleeves) shirtTags.push('forearm', 'forearm2');
  const shirtBase = blend(pick(ms, shirtTags), 1.6);
  const neckR = 0.04 + 0.012 * s.muscle + 0.007; // snug crew neck
  out.push({
    id: GARMENT.shirt,
    lo: [-reach, ly - 0.08, -0.2],
    hi: [reach, sy + 0.12, 0.2],
    sdf: (x, y, z) => {
      let d = shirtBase(x, y, z) - 0.016;
      d = Math.max(d, ly - 0.01 - y); // hem
      d = Math.max(d, Math.min(neckR - Math.hypot(x, z + 0.008), y - (sy - 0.07))); // neck hole
      d = Math.max(d, Math.min(armT(x, y) - sleeveLen, onArm(x))); // sleeve ends
      return d;
    },
  });

  // Shorts: pelvis + upper thighs with loose, flared legs.
  const shortsShapes = pick(ms, ['pelvis', 'glute', 'waist', 'femur', 'quads', 'hams', 'adductor']);
  for (const sx of [-1, 1]) {
    const hp = sk.pos[sx > 0 ? 'legL' : 'legR'];
    shortsShapes.push({ ...bCone([hp[0], ly - 0.02, -0.004], [hp[0] + sx * 0.012, ly - 0.16, -0.004], 0.06 + 0.015 * s.frame, 0.064 + 0.016 * s.frame, 0.03), bone: 0, fam: 2, tag: 'flare' });
  }
  const shortsBase = blend(shortsShapes, 1.4);
  out.push({
    id: GARMENT.shorts,
    lo: [-0.3, ly - 0.25, -0.2],
    hi: [0.3, ly + 0.12, 0.2],
    sdf: (x, y, z) => Math.max(shortsBase(x, y, z) - 0.016, y - (ly + 0.09), ly - 0.17 - y),
  });

  // Socks: over the shin and calf, into the boots.
  const sockTop = s.kneeH - 0.035;
  const socksBase = blend(pick(ms, ['tibia', 'calf', 'ankle', 'heel']));
  out.push({
    id: GARMENT.socks,
    lo: [-0.2, 0.0, -0.15],
    hi: [0.2, sockTop + 0.02, 0.15],
    sdf: (x, y, z) => Math.max(socksBase(x, y, z) - 0.007, y - sockTop, 0.06 - y),
  });

  // Boots: around the foot, flat sole.
  const bootsBase = blend(pick(ms, ['ankle', 'heel', 'midfoot', 'toes']), 1.2);
  out.push({
    id: GARMENT.boots,
    lo: [-0.2, -0.02, -0.12],
    hi: [0.2, 0.13, 0.2],
    sdf: (x, y, z) => Math.max(bootsBase(x, y, z) - 0.013, y - 0.105, -y),
  });

  if (opt.gloves) {
    const glovesBase = blend(pick(ms, ['hand', 'thumb']), 1.3);
    const wristT = s.upperArm + s.foreArm - 0.03;
    out.push({
      id: GARMENT.gloves,
      lo: [-reach, 0.4, -0.15],
      hi: [reach, sy, 0.15],
      sdf: (x, y, z) => Math.max(glovesBase(x, y, z) - 0.009, wristT - armT(x, y)),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Mesh building

const STEP = 0.02;

function weights(positions: Float32Array, ms: Muscle[]) {
  const n = positions.length / 3;
  const skinIndex = new Uint16Array(n * 4);
  const skinWeight = new Float32Array(n * 4);
  const fam = new Float32Array(n);
  const acc = new Float64Array(BONES.length);
  const ds = new Float64Array(ms.length);
  for (let i = 0; i < n; i++) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    acc.fill(0);
    let dmin = Infinity;
    let best = 0;
    for (let k = 0; k < ms.length; k++) {
      ds[k] = ms[k].f(x, y, z);
      if (ds[k] < dmin) {
        dmin = ds[k];
        best = k;
      }
    }
    for (let k = 0; k < ms.length; k++) acc[ms[k].bone] += Math.exp(-(ds[k] - dmin) / 0.018);
    fam[i] = ms[best].fam;
    const order = [...acc.keys()].sort((a, b) => acc[b] - acc[a]).slice(0, 4);
    const sum = order.reduce((t, k) => t + acc[k], 0);
    order.forEach((k, o) => {
      skinIndex[i * 4 + o] = k;
      skinWeight[i * 4 + o] = acc[k] / sum;
    });
  }
  return { skinIndex, skinWeight, fam };
}

function toGeometry(positions: Float32Array, normals: Float32Array, indices: Uint32Array | number[], ms: Muscle[]) {
  const w = weights(positions, ms);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(w.skinIndex, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(w.skinWeight, 4));
  g.setAttribute('fam', new THREE.BufferAttribute(w.fam, 1));
  g.setIndex(new THREE.BufferAttribute(indices instanceof Uint32Array ? indices : new Uint32Array(indices), 1));
  g.computeBoundingSphere();
  return g;
}

/** Copy of g keeping only the triangles that pass the test (vertex buffers are shared). */
function filterTris(g: THREE.BufferGeometry, keep: (a: number, b: number, c: number) => boolean) {
  const idx = g.getIndex()!.array as Uint32Array;
  const out: number[] = [];
  for (let i = 0; i < idx.length; i += 3) if (keep(idx[i], idx[i + 1], idx[i + 2])) out.push(idx[i], idx[i + 1], idx[i + 2]);
  const c = new THREE.BufferGeometry();
  for (const name of Object.keys(g.attributes)) c.setAttribute(name, g.getAttribute(name));
  c.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1));
  c.boundingSphere = g.boundingSphere;
  return c;
}

/** Face canvas covers this head-relative rect (metres). */
export const FACE_RECT = { w: 0.27, top: 0.13, bottom: -0.15 };

export interface BodyData {
  skel: Skeleton;
  muscles: Muscle[];
  body: THREE.BufferGeometry; // full skin (the Body layer)
  face: THREE.BufferGeometry; // decal over the face
}

const bodyCache = new Map<string, BodyData>();

export function bodyData(ph: Physique): BodyData {
  const { key, spec } = physiqueSpec(ph);
  const hit = bodyCache.get(key);
  if (hit) return hit;
  const sk = skeleton(spec);
  const ms = muscles(sk);
  const skin = blend(ms);
  const f: SDF = (x, y, z) => Math.max(skin(x, y, z), -y); // flat soles
  const s = sk.spec;
  const reach = s.shoulderHalf + (s.upperArm + s.foreArm + 0.12) * sk.armDir[0];
  const top = sk.headC[1] + s.headR[1] + 0.03;
  const mesh = surfaceNets(f, [-reach, -0.02, -0.2], [reach, top, 0.2], STEP);
  const body = toGeometry(mesh.positions, mesh.normals, mesh.indices, ms);
  const hc = sk.headC;
  const face = decal(
    body,
    (p, n, fam) => fam === 0 && p.y > sk.neckTop - 0.02 && n.z > 0.25,
    (p) => [(p.x - hc[0]) / FACE_RECT.w + 0.5, 1 - (hc[1] + FACE_RECT.top - p.y) / (FACE_RECT.top - FACE_RECT.bottom)],
    0.0015,
  );
  const data = { skel: sk, muscles: ms, body, face };
  bodyCache.set(key, data);
  return data;
}

export interface KitData {
  kit: THREE.BufferGeometry; // all garments in one mesh, fam = garment id
  bodyUnder: THREE.BufferGeometry; // skin with the parts hidden under the kit removed
  back: THREE.BufferGeometry; // shirt-back decal for the number
}

const kitCache = new Map<string, KitData>();

export function kitData(ph: Physique, opt: KitOptions): KitData {
  const key = `${physiqueSpec(ph).key}|${opt.longSleeves ? 'L' : 'S'}|${opt.gloves ? 'G' : '-'}`;
  const hit = kitCache.get(key);
  if (hit) return hit;
  const { skel: sk, muscles: ms, body } = bodyData(ph);
  const gs = garments(sk, ms, opt);
  const P: number[] = [];
  const N: number[] = [];
  const I: number[] = [];
  const famList: number[] = [];
  for (const g of gs) {
    const m = surfaceNets(g.sdf, g.lo, g.hi, STEP);
    const base = P.length / 3;
    for (let i = 0; i < m.positions.length; i++) {
      P.push(m.positions[i]);
      N.push(m.normals[i]);
    }
    for (let i = 0; i < m.indices.length; i++) I.push(base + m.indices[i]);
    for (let i = 0; i < m.positions.length / 3; i++) famList.push(g.id);
  }
  const kit = toGeometry(new Float32Array(P), new Float32Array(N), I, ms);
  (kit.getAttribute('fam') as THREE.BufferAttribute).set(famList);

  // Skin hidden under the kit isn't drawn.
  const pos = body.getAttribute('position') as THREE.BufferAttribute;
  const hidden = new Uint8Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    hidden[i] = gs.some((g) => g.sdf(x, y, z) < -0.006) ? 1 : 0;
  }
  const bodyUnder = filterTris(body, (a, b, c) => !(hidden[a] && hidden[b] && hidden[c]));

  const sy = sk.spec.shoulderY;
  const bw = 0.2;
  const by0 = sy - 0.05;
  const back = decal(
    kit,
    (p, n, fam) => fam === GARMENT.shirt && n.z < -0.3 && p.y < sy + 0.02 && p.y > sk.spec.legLen + 0.05 && Math.abs(p.x) < 0.15,
    (p) => [0.5 - p.x / bw, 1 - (by0 - p.y) / bw], // seen from behind, +x is on the viewer's left
    0.0015,
  );
  const data = { kit, bodyUnder, back };
  kitCache.set(key, data);
  return data;
}

function decal(
  src: THREE.BufferGeometry,
  keep: (p: THREE.Vector3, n: THREE.Vector3, fam: number) => boolean,
  uv: (p: THREE.Vector3) => [number, number],
  offset: number,
): THREE.BufferGeometry {
  const pos = src.getAttribute('position') as THREE.BufferAttribute;
  const nrm = src.getAttribute('normal') as THREE.BufferAttribute;
  const fam = src.getAttribute('fam') as THREE.BufferAttribute;
  const si = src.getAttribute('skinIndex') as THREE.BufferAttribute;
  const sw = src.getAttribute('skinWeight') as THREE.BufferAttribute;
  const index = src.getIndex()!;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const ok = new Uint8Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nrm, i);
    const [u, v] = uv(p);
    ok[i] = u >= -0.05 && u <= 1.05 && v >= -0.05 && v <= 1.05 && keep(p, n, fam.getX(i)) ? 1 : 0;
  }
  const remap = new Map<number, number>();
  const P: number[] = [];
  const N: number[] = [];
  const UV: number[] = [];
  const SI: number[] = [];
  const SW: number[] = [];
  const I: number[] = [];
  const vert = (i: number) => {
    let r = remap.get(i);
    if (r !== undefined) return r;
    r = remap.size;
    remap.set(i, r);
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nrm, i);
    P.push(p.x + n.x * offset, p.y + n.y * offset, p.z + n.z * offset);
    N.push(n.x, n.y, n.z);
    UV.push(...uv(p));
    SI.push(si.getX(i), si.getY(i), si.getZ(i), si.getW(i));
    SW.push(sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i));
    return r;
  };
  for (let t = 0; t < index.count; t += 3) {
    const a = index.getX(t);
    const b = index.getX(t + 1);
    const c = index.getX(t + 2);
    if (ok[a] && ok[b] && ok[c]) I.push(vert(a), vert(b), vert(c));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  g.setIndex(I);
  return g;
}

// ---------------------------------------------------------------------------
// Hair and beards: smooth solids hugging the head (their inside is hidden by the head).

const hairCache = new Map<string, THREE.BufferGeometry | null>();

export function hairGeometry(ph: Physique, style: HairStyle | 'beard'): THREE.BufferGeometry | null {
  const ps = physiqueSpec(ph);
  const key = `${ps.key}|${style}`;
  if (hairCache.has(key)) return hairCache.get(key)!;
  if (style === 'bald') {
    hairCache.set(key, null);
    return null;
  }
  const sk = skeleton(ps.spec);
  const [rx, ry, rz] = sk.spec.headR;
  const hc = sk.headC;
  const shell = (th: number): SDF => ellipsoid([0, 0, 0], [rx + th, ry + th, rz + th]);
  const head0 = ellipsoid([0, 0, 0], [rx, ry, rz]);
  const sstep = (e0: number, e1: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  // Volume that varies over the head: full on top, tapering to short sides and nape.
  const styled = (top: number, side: number, frontLift = 0.006): SDF => (x, y, z) =>
    head0(x, y, z) - (side + (top - side) * sstep(-0.02, ry * 0.85, y) + frontLift * sstep(0, rz, z) * sstep(0.03, ry, y));
  const hairline = (front: number, back: number) => (_x: number, y: number, z: number) => {
    const zf = Math.max(0, z / rz);
    const zb = Math.max(0, -z / rz);
    return -(y - (0.01 + front * zf - back * zb));
  };
  const cut = (a: SDF, m: SDF): SDF => (x, y, z) => Math.max(a(x, y, z), m(x, y, z));
  const join = (a: SDF, b: SDF, k = 0.02): SDF => (x, y, z) => smin(a(x, y, z), b(x, y, z), k);
  const crop = (th: number, front = 0.075) => cut(styled(th * 1.45, th * 0.35), hairline(front, 0.075));
  let f: SDF;
  switch (style) {
    case 'buzz':
      f = cut(styled(0.009, 0.004, 0), hairline(0.08, 0.075));
      break;
    case 'crop':
      f = crop(0.022);
      break;
    case 'fringe':
      f = join(crop(0.022, 0.05), ellipsoid([0, ry * 0.55, rz * 0.72], [rx * 0.85, 0.04, 0.05]));
      break;
    case 'quiff':
      f = join(crop(0.024), ellipsoid([0, ry * 0.88, rz * 0.45], [0.085, 0.06, 0.075]), 0.04);
      break;
    case 'mohawk':
      f = cut(cut(shell(0.06), (x) => Math.abs(x) - 0.028), (_x, y) => -(y + 0.02));
      break;
    case 'afro':
      f = cut(ellipsoid([0, 0.045, -0.012], [rx + 0.065, ry + 0.07, rz + 0.06]), hairline(0.075, 0.06));
      break;
    case 'spikes': {
      let g = crop(0.018);
      const tips: Vec3[] = [
        [-0.07, 0.17, 0.06],
        [0.03, 0.19, 0.08],
        [0.09, 0.16, 0],
        [-0.03, 0.18, -0.06],
        [0.06, 0.15, -0.08],
        [-0.1, 0.13, -0.03],
      ];
      for (const t of tips) g = join(g, roundCone([t[0] * 0.6, t[1] * 0.6, t[2] * 0.6], t, 0.03, 0.008), 0.015);
      f = g;
      break;
    }
    case 'long':
      // Down to the nape and over the ears, but kept off the face.
      f = cut(styled(0.04, 0.026), (_x, y, z) => Math.max(-(y + 0.2), z > 0.02 ? -(y - (0.01 + 0.075 * (z / rz))) : -1));
      break;
    case 'bun':
      f = join(crop(0.02), sphere([0, ry * 0.75, -rz * 0.75], 0.055), 0.03);
      break;
    case 'curtains':
      f = join(
        crop(0.022),
        (x, y, z) => Math.min(ellipsoid([-0.065, ry * 0.45, rz * 0.8], [0.065, 0.045, 0.04])(x, y, z), ellipsoid([0.065, ry * 0.45, rz * 0.8], [0.065, 0.045, 0.04])(x, y, z)),
        0.02,
      );
      break;
    case 'beard':
      // A short, close-cropped beard along the jaw, leaving the mouth clear.
      f = cut(cut(shell(0.008), (_x, y) => y + 0.06), (x, y, z) => {
        const mouthSlot = Math.max(Math.abs(x) - 0.034, Math.abs(y + 0.088) - 0.011, -(z - 0.05));
        return Math.max(-(z + 0.04), -mouthSlot);
      });
      break;
    default:
      f = crop(0.022);
  }
  const ext = Math.max(rx, ry, rz) + 0.12;
  const m = surfaceNets(f, [-ext, -ext, -ext], [ext, ext + 0.05, ext], 0.013);
  const g = new THREE.BufferGeometry();
  // Hair is a child of the head bone, whose origin is the top of the neck.
  const off = hc[1] - sk.neckTop;
  const posArr = m.positions;
  for (let i = 0; i < posArr.length; i += 3) {
    posArr[i + 1] += off;
    posArr[i + 2] += hc[2];
  }
  g.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.normals, 3));
  g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  g.computeBoundingSphere();
  hairCache.set(key, g);
  return g;
}
