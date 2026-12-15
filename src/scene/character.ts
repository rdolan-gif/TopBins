import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { vertexToon } from './textures';

// Chunky, bevelled-box footballer. Faces +z, feet at y = 0, ~1.86 m tall.
// Joints are plain Groups so code-driven animation can rotate them.

export interface Kit {
  shirt: string;
  shorts: string;
  socks: string;
  skin: string;
  hair: string;
  boots: string;
  hands?: string; // gloves for keepers
  trim?: string;
}

export interface Rig {
  root: THREE.Group;
  body: THREE.Group; // everything above the hips (for leaning)
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  elbowL: THREE.Group;
  elbowR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function box(w: number, h: number, d: number, r = 0.035) {
  const k = `${w}|${h}|${d}|${r}`;
  let g = geoCache.get(k);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, 2, r);
    geoCache.set(k, g);
  }
  return g;
}

// Parts are collected per joint and merged into one vertex-coloured mesh per joint,
// so a whole character costs ~11 draw calls instead of ~25.
const pending = new Map<THREE.Object3D, THREE.BufferGeometry[]>();

function part(parent: THREE.Object3D, w: number, h: number, d: number, color: string, x: number, y: number, z = 0, r?: number) {
  const g = box(w, h, d, r).clone();
  g.translate(x, y, z);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  let list = pending.get(parent);
  if (!list) pending.set(parent, (list = []));
  list.push(g);
}

function flushParts() {
  for (const [parent, geos] of pending) {
    const merged = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (merged) parent.add(new THREE.Mesh(merged, vertexToon()));
  }
  pending.clear();
}

function joint(parent: THREE.Object3D, x: number, y: number, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

export const HIP_Y = 0.92;
export const ARMS_UP_REACH = 2.1; // feet to fingertips with arms straight up

export function buildCharacter(k: Kit): Rig {
  const root = new THREE.Group();
  const hips = joint(root, 0, HIP_Y);
  const body = joint(hips, 0, 0);
  // Shorts block.
  part(hips, 0.42, 0.22, 0.25, k.shorts, 0, -0.06);
  const torso = joint(body, 0, 0.02);
  part(torso, 0.46, 0.58, 0.27, k.shirt, 0, 0.3, 0, 0.06);
  if (k.trim) part(torso, 0.48, 0.06, 0.29, k.trim, 0, 0.56, 0, 0.02);
  part(torso, 0.13, 0.08, 0.13, k.skin, 0, 0.62);
  // Head: a touch oversized.
  const head = joint(torso, 0, 0.64);
  part(head, 0.32, 0.34, 0.31, k.skin, 0, 0.17, 0, 0.07);
  part(head, 0.34, 0.11, 0.33, k.hair, 0, 0.33, -0.01, 0.05);
  part(head, 0.34, 0.2, 0.08, k.hair, 0, 0.24, -0.135, 0.03);
  part(head, 0.06, 0.06, 0.02, '#1b1b2a', -0.075, 0.2, 0.158, 0.01);
  part(head, 0.06, 0.06, 0.02, '#1b1b2a', 0.075, 0.2, 0.158, 0.01);
  part(head, 0.08, 0.025, 0.02, '#8a4b3c', 0, 0.1, 0.158, 0.008);

  const mkArm = (side: 1 | -1) => {
    const arm = joint(torso, side * 0.3, 0.54);
    part(arm, 0.14, 0.3, 0.15, k.shirt, 0, -0.13);
    const elbow = joint(arm, 0, -0.29);
    part(elbow, 0.12, 0.27, 0.13, k.skin, 0, -0.12);
    part(elbow, 0.15, 0.15, 0.15, k.hands ?? k.skin, 0, -0.3, 0, 0.05);
    return [arm, elbow] as const;
  };
  const [armL, elbowL] = mkArm(1); // character's left is +x when facing +z
  const [armR, elbowR] = mkArm(-1);

  const mkLeg = (side: 1 | -1) => {
    const leg = joint(hips, side * 0.11, -0.04);
    part(leg, 0.19, 0.24, 0.21, k.shorts, 0, -0.1);
    part(leg, 0.16, 0.22, 0.18, k.skin, 0, -0.32);
    const knee = joint(leg, 0, -0.44);
    part(knee, 0.15, 0.36, 0.16, k.socks, 0, -0.18);
    part(knee, 0.15, 0.1, 0.28, k.boots, 0, -0.39, 0.05, 0.03);
    return [leg, knee] as const;
  };
  const [legL, kneeL] = mkLeg(1);
  const [legR, kneeR] = mkLeg(-1);
  flushParts();

  return { root, body, hips, torso, head, armL, armR, elbowL, elbowR, legL, legR, kneeL, kneeR };
}

/** Reset all joint rotations. */
export function resetPose(r: Rig) {
  for (const j of [r.body, r.hips, r.torso, r.head, r.armL, r.armR, r.elbowL, r.elbowR, r.legL, r.legR, r.kneeL, r.kneeR]) {
    j.rotation.set(0, 0, 0);
  }
  r.hips.position.y = HIP_Y;
}

export const KITS = {
  home: { shirt: '#ff3d6e', shorts: '#ffffff', socks: '#ff3d6e', skin: '#e0ac69', hair: '#2b1a10', boots: '#ffcc00', trim: '#ffffff' },
  away: { shirt: '#2e7cff', shorts: '#1d1d3a', socks: '#2e7cff', skin: '#c68642', hair: '#111111', boots: '#111111', trim: '#ffcc00' },
  keeper: { shirt: '#c6ff00', shorts: '#1d1d3a', socks: '#c6ff00', skin: '#f1c27d', hair: '#7a4b22', boots: '#ff3d6e', hands: '#ffffff', trim: '#1d1d3a' },
} satisfies Record<string, Kit>;

export const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#5c3a1e'];
export const HAIRS = ['#111111', '#2b1a10', '#7a4b22', '#d9a441', '#3b2f2f', '#a0522d'];
