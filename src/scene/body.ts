import * as THREE from 'three';
import type { BodyKind, HairStyle } from '../game/look';
import { ellipsoid, roundCone, SDF, smin, sphere, surfaceNets, Vec3 } from './sdf';

// One smooth, single-piece vinyl-toy footballer, generated from blended shapes.
// The rest pose has the arms angled out (an A-pose) so they don't fuse with the torso;
// bone rotation 0 hangs them down, matching the animation code's conventions.

export type { BodyKind };

export interface BodySpec {
  legLen: number; // ground to hip joint
  torsoLen: number; // hip joint to shoulder line
  neckLen: number;
  headR: Vec3;
  shoulderHalf: number;
  hipHalf: number;
  chest: Vec3;
  waist: Vec3;
  pelvis: Vec3;
  thighR: [number, number];
  shinR: [number, number];
  armR: [number, number];
  foreR: [number, number];
  armLen: [number, number];
  armAngle: number; // rest-pose angle from vertical
}

export const BODY_SPECS: Record<BodyKind, BodySpec> = {
  // Skinny 16-year-old: slight shoulders, thin limbs, long legs, big rounded head.
  teen: {
    legLen: 0.84,
    torsoLen: 0.385,
    neckLen: 0.09,
    headR: [0.165, 0.18, 0.168],
    shoulderHalf: 0.18,
    hipHalf: 0.072,
    chest: [0.13, 0.13, 0.078],
    waist: [0.108, 0.12, 0.074],
    pelvis: [0.12, 0.085, 0.082],
    thighR: [0.048, 0.04],
    shinR: [0.039, 0.032],
    armR: [0.034, 0.03],
    foreR: [0.029, 0.026],
    armLen: [0.27, 0.24],
    armAngle: 0.5,
  },
  // Grown pro: broader, longer, a touch heavier, head relatively smaller.
  adult: {
    legLen: 0.9,
    torsoLen: 0.43,
    neckLen: 0.09,
    headR: [0.155, 0.17, 0.16],
    shoulderHalf: 0.205,
    hipHalf: 0.082,
    chest: [0.158, 0.14, 0.098],
    waist: [0.128, 0.13, 0.088],
    pelvis: [0.135, 0.09, 0.092],
    thighR: [0.06, 0.05],
    shinR: [0.048, 0.038],
    armR: [0.043, 0.038],
    foreR: [0.037, 0.032],
    armLen: [0.28, 0.25],
    armAngle: 0.45,
  },
};

// Bone order (matches buildCharacter).
export const BONES = ['root', 'hips', 'body', 'torso', 'head', 'armL', 'elbowL', 'armR', 'elbowR', 'legL', 'kneeL', 'legR', 'kneeR'] as const;
export type BoneName = (typeof BONES)[number];
const B = (n: BoneName) => BONES.indexOf(n);

/** Limb family, used by the kit shader: 0 core (head/torso/shorts), 1 arm, 2 leg. */
type Family = 0 | 1 | 2;

interface Prim {
  f: SDF;
  k: number; // blend radius into the body
  bone: number;
  fam: Family;
  head?: boolean;
}

export interface Joints {
  hip: Vec3;
  shoulderY: number;
  neckTop: number;
  headC: Vec3;
  shoulder: Vec3; // left (+x) shoulder joint
  elbow: Vec3; // left
  wrist: Vec3; // left
  armDir: [number, number]; // unit, in x/y for the left arm (x mirrored for right)
  knee: Vec3; // left
  ankleY: number;
  footX: number;
}

export function joints(s: BodySpec): Joints {
  const hipY = s.legLen;
  const shoulderY = hipY + s.torsoLen;
  const neckTop = shoulderY + 0.045 + s.neckLen;
  const headC: Vec3 = [0, neckTop + s.headR[1] * 0.62, 0.005];
  const shoulder: Vec3 = [s.shoulderHalf, shoulderY, 0];
  const armDir: [number, number] = [Math.sin(s.armAngle), -Math.cos(s.armAngle)];
  const elbow: Vec3 = [shoulder[0] + armDir[0] * s.armLen[0], shoulder[1] + armDir[1] * s.armLen[0], 0];
  const wrist: Vec3 = [elbow[0] + armDir[0] * s.armLen[1], elbow[1] + armDir[1] * s.armLen[1], 0];
  return {
    hip: [s.hipHalf, hipY, 0],
    shoulderY,
    neckTop,
    headC,
    shoulder,
    elbow,
    wrist,
    armDir,
    knee: [s.hipHalf + 0.004, hipY * 0.555, 0],
    ankleY: 0.09,
    footX: s.hipHalf + 0.006,
  };
}

function prims(s: BodySpec, j: Joints): Prim[] {
  const out: Prim[] = [];
  const add = (f: SDF, k: number, bone: BoneName, fam: Family, head = false) => out.push({ f, k, bone: B(bone), fam, head });
  const hipY = s.legLen;
  const sy = j.shoulderY;
  const ar = s.armR[0];
  // Core: ribcage tapering to the waist, pelvis, neck.
  add(ellipsoid([0, sy - s.chest[1] * 0.62, 0.004], s.chest), 0, 'torso', 0);
  add(ellipsoid([0, hipY + 0.14, 0], s.waist), 0.08, 'body', 0);
  add(ellipsoid([0, hipY + 0.02, -0.004], s.pelvis), 0.06, 'hips', 0);
  add(roundCone([0, sy - 0.02, -0.006], [0, j.neckTop, 0], ar * 1.3, ar * 1.15), 0.045, 'torso', 0);
  // Trapezius: shoulders slope down from the neck instead of a flat bar.
  for (const sx of [-1, 1]) add(roundCone([sx * 0.03, sy + 0.025, -0.01], [sx * (s.shoulderHalf - 0.01), sy - 0.008, 0], ar * 1.05, ar * 1.15), 0.05, 'torso', 0);
  // Head: big rounded ellipsoid, nose, ears.
  const h = j.headC;
  add(ellipsoid(h, s.headR), 0.045, 'head', 0, true);
  add(ellipsoid([0, h[1] - 0.03, h[2] + s.headR[2] - 0.006], [0.019, 0.024, 0.02]), 0.018, 'head', 0, true);
  for (const sx of [-1, 1]) add(ellipsoid([sx * (s.headR[0] - 0.004), h[1] - 0.01, h[2] - 0.012], [0.022, 0.036, 0.026]), 0.014, 'head', 0, true);
  // Arms: rounded deltoid, loose sleeve, upper arm tapering to the elbow, forearm fuller
  // near the elbow, mitten hand.
  for (const sx of [-1, 1] as const) {
    const L = sx > 0;
    const sh: Vec3 = [sx * j.shoulder[0], j.shoulder[1], 0];
    const el: Vec3 = [sx * j.elbow[0], j.elbow[1], 0];
    const wr: Vec3 = [sx * j.wrist[0], j.wrist[1], 0];
    const d: Vec3 = [sx * j.armDir[0], j.armDir[1], 0];
    const at = (p: Vec3, t: number): Vec3 => [p[0] + d[0] * t, p[1] + d[1] * t, p[2]];
    const up = L ? 'armL' : 'armR';
    const lo = L ? 'elbowL' : 'elbowR';
    add(sphere(at(sh, 0.012), ar * 1.4), 0.035, up, 1);
    add(roundCone(at(sh, 0.01), at(sh, 0.11), ar * 1.38, ar * 1.32), 0.02, up, 1);
    add(roundCone(sh, el, ar * 1.05, s.armR[1] * 0.92), 0.02, up, 1);
    add(roundCone(at(el, 0.005), wr, s.foreR[0] * 1.1, s.foreR[1] * 0.85), 0.025, lo, 1);
    add(ellipsoid(at(wr, 0.036), [s.foreR[1] * 1.35, s.foreR[1] * 1.7, s.foreR[1] * 1.2]), 0.02, lo, 1);
  }
  // Legs: shorts hanging like fabric, thigh tapering to a small knee, calf, slim ankle, boot.
  for (const sx of [-1, 1] as const) {
    const L = sx > 0;
    const hp: Vec3 = [sx * j.hip[0], hipY, 0];
    const kn: Vec3 = [sx * j.knee[0], j.knee[1], 0];
    const an: Vec3 = [sx * j.footX, j.ankleY, 0];
    const upper = L ? 'legL' : 'legR';
    const lower = L ? 'kneeL' : 'kneeR';
    const tr = s.thighR[0];
    add(roundCone([hp[0] * 0.9, hipY + 0.02, 0], [sx * (j.hip[0] + 0.01), hipY - 0.16, 0], tr * 1.32, tr * 1.3), 0.035, upper, 2);
    add(roundCone(hp, kn, tr * 1.12, s.thighR[1] * 1.02), 0.03, upper, 2);
    add(sphere([kn[0], kn[1], 0.006], s.shinR[0] * 1.05), 0.02, lower, 2);
    const calf: Vec3 = [kn[0], kn[1] - (kn[1] - an[1]) * 0.35, -0.008];
    add(roundCone([kn[0], kn[1] - 0.03, -0.004], calf, s.shinR[0], s.shinR[0] * 1.06), 0.03, lower, 2);
    add(roundCone(calf, an, s.shinR[0] * 1.04, s.shinR[1] * 0.85), 0.03, lower, 2);
    // Boot: heel, mid-foot and a lower, slightly pointed toe; the sole is cut flat at y = 0.
    const fx = sx * j.footX;
    add(ellipsoid([fx, 0.048, -0.012], [0.041, 0.05, 0.055]), 0.03, lower, 2);
    add(ellipsoid([fx, 0.036, 0.055], [0.043, 0.038, 0.07]), 0.03, lower, 2);
    add(ellipsoid([fx, 0.026, 0.1], [0.034, 0.026, 0.045]), 0.025, lower, 2);
    add(roundCone([fx, 0.05, 0], an, 0.04, s.shinR[1] * 0.95), 0.025, lower, 2);
  }
  return out;
}

export interface BodyData {
  spec: BodySpec;
  joints: Joints;
  geometry: THREE.BufferGeometry; // positions in bind pose + skinIndex/skinWeight + fam
  face: THREE.BufferGeometry; // decal over the face, UV-mapped to the face canvas
  back: THREE.BufferGeometry; // decal over the shirt back, UV-mapped to the number canvas
}

/** Face canvas covers this head-relative rect (metres). */
export const FACE_RECT = { w: 0.27, top: 0.13, bottom: -0.15 };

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

const cache = new Map<BodyKind, BodyData>();

export function bodyData(kind: BodyKind): BodyData {
  const hit = cache.get(kind);
  if (hit) return hit;
  const spec = BODY_SPECS[kind];
  const j = joints(spec);
  const ps = prims(spec, j);
  const f: SDF = (x, y, z) => {
    let d = ps[0].f(x, y, z);
    for (let i = 1; i < ps.length; i++) d = smin(d, ps[i].f(x, y, z), ps[i].k);
    return Math.max(d, -y); // flat soles
  };
  const top = j.headC[1] + spec.headR[1] + 0.03;
  const reach = j.wrist[0] + 0.12;
  const mesh = surfaceNets(f, [-reach, -0.02, -0.2], [reach, top, 0.2], 0.02);

  // Skin weights: each primitive's own distance decides how strongly its bone pulls.
  const n = mesh.positions.length / 3;
  const skinIndex = new Uint16Array(n * 4);
  const skinWeight = new Float32Array(n * 4);
  const fam = new Float32Array(n);
  const acc = new Float64Array(BONES.length);
  for (let i = 0; i < n; i++) {
    const x = mesh.positions[i * 3];
    const y = mesh.positions[i * 3 + 1];
    const z = mesh.positions[i * 3 + 2];
    acc.fill(0);
    let best = Infinity;
    let bestFam: Family = 0;
    const ds = ps.map((p) => p.f(x, y, z));
    const dmin = Math.min(...ds);
    ps.forEach((p, k) => {
      const d = ds[k];
      acc[p.bone] += Math.exp(-(d - dmin) / 0.018);
      if (d < best) {
        best = d;
        bestFam = p.fam;
      }
    });
    fam[i] = bestFam;
    const order = [...acc.keys()].sort((a, b) => acc[b] - acc[a]).slice(0, 4);
    const sum = order.reduce((s2, k) => s2 + acc[k], 0);
    order.forEach((k, o) => {
      skinIndex[i * 4 + o] = k;
      skinWeight[i * 4 + o] = acc[k] / sum;
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(mesh.normals, 3));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  geometry.setAttribute('fam', new THREE.BufferAttribute(fam, 1));
  geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  geometry.computeBoundingSphere();

  const hc = j.headC;
  const face = decal(
    geometry,
    (p, nn, fm) => fm === 0 && p.y > j.neckTop - 0.02 && nn.z > 0.25,
    // Canvas rows run top-down; texture v runs bottom-up.
    (p) => [(p.x - hc[0]) / FACE_RECT.w + 0.5, 1 - (hc[1] + FACE_RECT.top - p.y) / (FACE_RECT.top - FACE_RECT.bottom)],
    0.0015,
  );
  const bw = 0.2;
  const by0 = j.shoulderY - 0.04;
  const back = decal(
    geometry,
    (p, nn, fm) => fm === 0 && nn.z < -0.3 && p.y < j.shoulderY + 0.02 && p.y > spec.legLen + 0.1,
    (p) => [0.5 - p.x / bw, 1 - (by0 - p.y) / bw], // seen from behind, +x is on the viewer's left
    0.0015,
  );
  const data = { spec, joints: j, geometry, face, back };
  cache.set(kind, data);
  return data;
}

// ---------------------------------------------------------------------------
// Hair and beards: smooth solids hugging the head (their inside is hidden by the head).

const hairCache = new Map<string, THREE.BufferGeometry | null>();

export function hairGeometry(kind: BodyKind, style: HairStyle | 'beard'): THREE.BufferGeometry | null {
  const key = `${kind}|${style}`;
  if (hairCache.has(key)) return hairCache.get(key)!;
  if (style === 'bald') {
    hairCache.set(key, null);
    return null;
  }
  const s = BODY_SPECS[kind];
  const j = joints(s);
  const [rx, ry, rz] = s.headR;
  const hc = j.headC;
  // Head-relative coordinates.
  const shell = (th: number): SDF => ellipsoid([0, 0, 0], [rx + th, ry + th, rz + th]);
  // Volume that varies over the head: full on top, tapering to short sides and nape.
  const head0 = ellipsoid([0, 0, 0], [rx, ry, rz]);
  const sstep = (e0: number, e1: number, v: number) => {
    const t = Math.max(0, Math.min(1, (v - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  const styled = (top: number, side: number, frontLift = 0.006): SDF => (x, y, z) =>
    head0(x, y, z) - (side + (top - side) * sstep(-0.02, ry * 0.85, y) + frontLift * sstep(0, rz, z) * sstep(0.03, ry, y));
  // Hairline: high at the forehead, down to the nape at the back.
  const hairline = (front: number, back: number) => (x: number, y: number, z: number) => {
    const zf = Math.max(0, z / rz);
    const zb = Math.max(0, -z / rz);
    void x;
    return -(y - (0.01 + front * zf - back * zb));
  };
  const cut = (a: SDF, m: SDF): SDF => (x, y, z) => Math.max(a(x, y, z), m(x, y, z));
  const join = (a: SDF, b: SDF, k = 0.02): SDF => (x, y, z) => smin(a(x, y, z), b(x, y, z), k);
  // Hairline with a shaped nape and short sideburns in front of the ears.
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
        const mouthSlot = Math.max(Math.abs(x) - 0.034, Math.abs(y + 0.085) - 0.011, -(z - 0.05));
        return Math.max(-(z + 0.04), -mouthSlot);
      });
      break;
    default:
      f = crop(0.022);
  }
  const ext = Math.max(rx, ry, rz) + 0.12;
  const m = surfaceNets(f, [-ext, -ext, -ext], [ext, ext + 0.05, ext], 0.013);
  const g = new THREE.BufferGeometry();
  // Hair is a child of the head bone, whose origin is the neck top.
  const off = hc[1] - j.neckTop;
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
