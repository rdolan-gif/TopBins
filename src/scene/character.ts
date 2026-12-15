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

export const HIP_Y = 0.975;
export const ARMS_UP_REACH = 2.12; // feet to fingertips with arms straight up

export function buildCharacter(k: Kit): Rig {
  const root = new THREE.Group();
  const hips = joint(root, 0, HIP_Y);
  const body = joint(hips, 0, 0);
  // Shorts block.
  part(hips, 0.38, 0.2, 0.23, k.shorts, 0, -0.05);
  const torso = joint(body, 0, 0.02);
  // V-shaped torso: narrower waist, broader chest and shoulders.
  part(torso, 0.35, 0.26, 0.22, k.shirt, 0, 0.13, 0, 0.05);
  part(torso, 0.44, 0.28, 0.25, k.shirt, 0, 0.37, 0, 0.06);
  if (k.trim) part(torso, 0.2, 0.05, 0.255, k.trim, 0, 0.5, 0.005, 0.02);
  part(torso, 0.12, 0.08, 0.12, k.skin, 0, 0.55);
  // Head: still a touch oversized, but less so.
  const head = joint(torso, 0, 0.57);
  part(head, 0.27, 0.3, 0.28, k.skin, 0, 0.16, 0, 0.06);
  part(head, 0.29, 0.09, 0.3, k.hair, 0, 0.3, -0.01, 0.04);
  part(head, 0.29, 0.18, 0.07, k.hair, 0, 0.22, -0.12, 0.03);
  part(head, 0.05, 0.05, 0.02, '#1b1b2a', -0.062, 0.185, 0.142, 0.01);
  part(head, 0.05, 0.05, 0.02, '#1b1b2a', 0.062, 0.185, 0.142, 0.01);
  part(head, 0.07, 0.018, 0.02, k.hair, -0.062, 0.228, 0.143, 0.006);
  part(head, 0.07, 0.018, 0.02, k.hair, 0.062, 0.228, 0.143, 0.006);
  part(head, 0.04, 0.06, 0.04, k.skin, 0, 0.14, 0.15, 0.015);
  part(head, 0.07, 0.02, 0.02, '#8a4b3c', 0, 0.085, 0.142, 0.008);

  const mkArm = (side: 1 | -1) => {
    const arm = joint(torso, side * 0.27, 0.48);
    part(arm, 0.12, 0.3, 0.13, k.shirt, 0, -0.12);
    const elbow = joint(arm, 0, -0.29);
    part(elbow, 0.1, 0.26, 0.11, k.skin, 0, -0.12);
    part(elbow, 0.12, 0.13, 0.12, k.hands ?? k.skin, 0, -0.29, 0, 0.04);
    return [arm, elbow] as const;
  };
  const [armL, elbowL] = mkArm(1); // character's left is +x when facing +z
  const [armR, elbowR] = mkArm(-1);

  const mkLeg = (side: 1 | -1) => {
    const leg = joint(hips, side * 0.1, -0.04);
    part(leg, 0.18, 0.22, 0.2, k.shorts, 0, -0.09);
    part(leg, 0.15, 0.26, 0.16, k.skin, 0, -0.33);
    const knee = joint(leg, 0, -0.47);
    part(knee, 0.13, 0.38, 0.14, k.socks, 0, -0.19);
    part(knee, 0.13, 0.09, 0.27, k.boots, 0, -0.42, 0.05, 0.03);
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
