import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Look } from '../game/look';
import { toonGradient, vertexToon } from './textures';

// Chunky, bevelled-box footballer built from a Look (base figure + swappable parts).
// Faces +z, feet at y = 0, ~1.88 m tall. Joints are plain Groups for code-driven animation.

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
    // Thin trims and strips don't need smooth bevels: one segment saves most of the triangles.
    g = new RoundedBoxGeometry(w, h, d, r <= 0.03 ? 1 : 2, r);
    geoCache.set(k, g);
  }
  return g;
}

// Parts are collected per joint and merged into one vertex-coloured mesh per joint,
// so a whole character costs ~11 draw calls instead of ~25.
const pending = new Map<THREE.Object3D, THREE.BufferGeometry[]>();

function part(parent: THREE.Object3D, w: number, h: number, d: number, color: string, x: number, y: number, z = 0, r?: number, rotZ = 0) {
  const g = box(w, h, d, r).clone();
  if (rotZ) g.rotateZ(rotZ);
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

const INK = '#1b1b2a';

// ---------------------------------------------------------------------------
// Painted faces and shirt numbers (canvas textures, cached by recipe)

const texCache = new Map<string, THREE.Texture>();
const matCache = new Map<string, THREE.Material>();

function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  let t = texCache.get(key);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache.set(key, t);
  }
  return t;
}

function decalMat(key: string, tex: THREE.Texture) {
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({ map: tex, gradientMap: toonGradient(), transparent: true, alphaTest: 0.4, depthWrite: true });
    matCache.set(key, m);
  }
  return m;
}

// Face canvas covers the head front: x in [-0.135, 0.135], y in [0.01, 0.31] (head-local).
const FW = 128;
const fx = (x: number) => ((x + 0.135) / 0.27) * FW;
const fy = (y: number) => ((0.31 - y) / 0.3) * FW;

function drawFace(g: CanvasRenderingContext2D, look: Look) {
  const { eyes, brows, mouth, facial } = look.face;
  const hair = look.hair.color;
  g.clearRect(0, 0, FW, FW);
  g.fillStyle = INK;
  g.strokeStyle = INK;
  g.lineCap = 'round';
  // Facial hair first (under the features).
  if (facial === 'stubble') {
    g.fillStyle = hair;
    g.globalAlpha = 0.28;
    g.beginPath();
    g.moveTo(fx(-0.13), fy(0.12));
    g.quadraticCurveTo(fx(0), fy(-0.06), fx(0.13), fy(0.12));
    g.lineTo(fx(0.13), FW);
    g.lineTo(fx(-0.13), FW);
    g.fill();
    g.globalAlpha = 1;
  }
  // Eyes.
  for (const side of [-1, 1]) {
    const cx = fx(side * 0.062);
    const cy = fy(0.185);
    g.fillStyle = INK;
    if (eyes === 'block') g.fillRect(cx - 5, cy - 8, 10, 16);
    else if (eyes === 'round') {
      g.beginPath();
      g.arc(cx, cy, 6.5, 0, Math.PI * 2);
      g.fill();
    } else if (eyes === 'narrow') g.fillRect(cx - 8, cy - 3, 16, 6);
    else if (eyes === 'happy') {
      g.lineWidth = 4.5;
      g.beginPath();
      g.arc(cx, cy + 4, 7, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
    } else {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(cx, cy, 8.5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = INK;
      g.beginPath();
      g.arc(cx + side * -1.5, cy + 1, 4.5, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Brows (in the hair colour, darkened so blondes still read).
  const browCol = new THREE.Color(hair).multiplyScalar(0.55).getStyle();
  g.fillStyle = browCol;
  g.strokeStyle = browCol;
  for (const side of [-1, 1]) {
    const cx = fx(side * 0.062);
    const cy = fy(0.232);
    g.save();
    g.translate(cx, cy);
    if (brows === 'flat') g.fillRect(-10, -2.5, 20, 5);
    else if (brows === 'thick') g.fillRect(-12, -4.5, 24, 9);
    else if (brows === 'angry' || brows === 'worried') {
      g.rotate((brows === 'angry' ? 0.38 : -0.32) * -side);
      g.fillRect(-11, -3, 22, 6.5);
    } else if (brows === 'arched') {
      g.lineWidth = 4.5;
      g.beginPath();
      g.arc(0, 6, 10, Math.PI * 1.2, Math.PI * 1.8);
      g.stroke();
    }
    g.restore();
  }
  // Mouth.
  const mx = fx(0);
  const my = fy(0.088);
  g.fillStyle = INK;
  g.strokeStyle = INK;
  g.lineWidth = 4;
  if (mouth === 'line') g.fillRect(mx - 11, my - 2, 22, 4.5);
  else if (mouth === 'smile') {
    g.beginPath();
    g.arc(mx, my - 8, 12, Math.PI * 0.2, Math.PI * 0.8);
    g.stroke();
  } else if (mouth === 'grin') {
    g.fillStyle = '#5a1f1f';
    g.beginPath();
    g.moveTo(mx - 14, my - 5);
    g.quadraticCurveTo(mx, my + 16, mx + 14, my - 5);
    g.closePath();
    g.fill();
    g.fillStyle = '#ffffff';
    g.fillRect(mx - 11, my - 5, 22, 4);
  } else if (mouth === 'frown') {
    g.beginPath();
    g.arc(mx, my + 10, 11, Math.PI * 1.2, Math.PI * 1.8);
    g.stroke();
  } else if (mouth === 'smirk') {
    g.beginPath();
    g.moveTo(mx - 11, my + 1);
    g.lineTo(mx + 6, my + 1);
    g.quadraticCurveTo(mx + 11, my, mx + 12, my - 5);
    g.stroke();
  } else {
    g.beginPath();
    g.ellipse(mx, my, 5, 6.5, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Moustache / goatee on top of the mouth.
  g.fillStyle = hair;
  if (facial === 'moustache') {
    g.beginPath();
    g.moveTo(mx - 15, my - 5);
    g.lineTo(mx + 15, my - 5);
    g.lineTo(mx + 12, my - 12);
    g.lineTo(mx - 12, my - 12);
    g.fill();
  } else if (facial === 'goatee') {
    g.fillRect(mx - 7, my + 6, 14, 14);
    g.fillRect(mx - 13, my - 12, 26, 5);
  }
}

function faceKey(l: Look) {
  return `f|${l.face.eyes}|${l.face.brows}|${l.face.mouth}|${l.face.facial}|${l.hair.color}`;
}

function numberTex(n: number, color: string, outline: string) {
  return canvasTex(`n|${n}|${color}|${outline}`, 128, 128, (g) => {
    g.font = '900 92px Rubik, "Arial Black", Impact, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 10;
    g.strokeStyle = outline;
    g.strokeText(String(n), 64, 70);
    g.fillStyle = color;
    g.fillText(String(n), 64, 70);
  });
}

const planeGeo = new THREE.PlaneGeometry(1, 1);

// ---------------------------------------------------------------------------
// Hair: chunky meshes per style. Head box: 0.27 x 0.30 x 0.28, centred at y = 0.16.

function buildHair(head: THREE.Object3D, look: Look) {
  const c = look.hair.color;
  const cap = (h = 0.08) => part(head, 0.29, h, 0.3, c, 0, 0.31 - h / 2 + 0.035, -0.01, 0.035);
  const back = (h = 0.18) => part(head, 0.29, h, 0.07, c, 0, 0.3 - h / 2 + 0.01, -0.12, 0.03);
  const sides = () => {
    part(head, 0.03, 0.1, 0.2, c, -0.142, 0.25, -0.04, 0.01);
    part(head, 0.03, 0.1, 0.2, c, 0.142, 0.25, -0.04, 0.01);
  };
  switch (look.hair.style) {
    case 'bald':
      break;
    case 'buzz':
      part(head, 0.282, 0.035, 0.292, c, 0, 0.31, -0.004, 0.015);
      part(head, 0.282, 0.12, 0.03, c, 0, 0.25, -0.135, 0.01);
      break;
    case 'crop':
      cap();
      back();
      break;
    case 'fringe':
      cap();
      back();
      part(head, 0.29, 0.06, 0.05, c, 0, 0.28, 0.13, 0.02);
      break;
    case 'quiff':
      cap();
      back();
      sides();
      part(head, 0.22, 0.12, 0.13, c, 0, 0.37, 0.07, 0.04);
      break;
    case 'mohawk':
      part(head, 0.07, 0.13, 0.32, c, 0, 0.37, -0.01, 0.025);
      break;
    case 'afro':
      part(head, 0.37, 0.22, 0.37, c, 0, 0.34, -0.03, 0.09);
      break;
    case 'spikes':
      cap(0.06);
      back();
      for (const [x, z] of [
        [-0.08, 0.06],
        [0.04, 0.08],
        [0.1, -0.02],
        [-0.04, -0.06],
        [0.02, -0.01],
      ])
        part(head, 0.065, 0.09, 0.065, c, x, 0.37, z, 0.015);
      break;
    case 'long':
      cap();
      sides();
      part(head, 0.3, 0.34, 0.07, c, 0, 0.17, -0.13, 0.03);
      break;
    case 'bun':
      cap();
      back();
      part(head, 0.12, 0.11, 0.12, c, 0, 0.38, -0.09, 0.04);
      break;
    case 'curtains':
      cap();
      back();
      part(head, 0.12, 0.08, 0.05, c, -0.08, 0.27, 0.13, 0.02);
      part(head, 0.12, 0.08, 0.05, c, 0.08, 0.27, 0.13, 0.02);
      break;
  }
  if (look.face.facial === 'beard') part(head, 0.29, 0.085, 0.296, c, 0, 0.04, 0.002, 0.03);
}

// ---------------------------------------------------------------------------
// Kit patterns as thin overlay boxes on the torso (no textures, no extra draw calls).

function buildKit(torso: THREE.Object3D, look: Look) {
  const k = look.kit;
  const p = k.primary;
  const s2 = k.secondary;
  part(torso, 0.35, 0.26, 0.22, p, 0, 0.13, 0, 0.05);
  part(torso, 0.44, 0.28, 0.25, p, 0, 0.37, 0, 0.06);
  part(torso, 0.2, 0.05, 0.255, s2, 0, 0.5, 0.005, 0.02); // collar
  switch (k.pattern) {
    case 'stripes':
      for (const x of [-0.13, 0, 0.13]) {
        part(torso, 0.055, 0.262, 0.226, s2, x * 0.82, 0.13, 0, 0.012);
        part(torso, 0.055, 0.282, 0.256, s2, x, 0.37, 0, 0.012);
      }
      break;
    case 'hoops':
      part(torso, 0.356, 0.07, 0.226, s2, 0, 0.11, 0, 0.012);
      part(torso, 0.446, 0.07, 0.256, s2, 0, 0.3, 0, 0.012);
      part(torso, 0.446, 0.06, 0.256, s2, 0, 0.44, 0, 0.012);
      break;
    case 'halves':
      part(torso, 0.178, 0.262, 0.226, s2, 0.087, 0.13, 0, 0.012);
      part(torso, 0.222, 0.282, 0.256, s2, 0.11, 0.37, 0, 0.012);
      break;
    case 'sash':
      part(torso, 0.085, 0.5, 0.258, s2, 0, 0.27, 0, 0.012, 0.62);
      break;
    case 'band':
      part(torso, 0.446, 0.08, 0.256, s2, 0, 0.36, 0, 0.012);
      break;
    default:
      break;
  }
}

export function buildCharacter(look: Look): Rig {
  const k = look.kit;
  const root = new THREE.Group();
  const hips = joint(root, 0, HIP_Y);
  const body = joint(hips, 0, 0);
  part(hips, 0.38, 0.2, 0.23, k.shorts, 0, -0.05);
  const torso = joint(body, 0, 0.02);
  buildKit(torso, look);
  part(torso, 0.12, 0.08, 0.12, look.skin, 0, 0.55);
  // Shirt number on the back.
  const num = new THREE.Mesh(planeGeo, decalMat(`n|${k.number}|${k.numberColor}|${k.primary}`, numberTex(k.number, k.numberColor, k.primary)));
  num.scale.set(0.24, 0.24, 1);
  num.position.set(0, 0.34, -0.128);
  num.rotation.y = Math.PI;
  torso.add(num);

  // Head: base block, ears, nose, painted face, hair.
  const head = joint(torso, 0, 0.57);
  part(head, 0.27, 0.3, 0.28, look.skin, 0, 0.16, 0, 0.06);
  part(head, 0.035, 0.075, 0.06, look.skin, -0.145, 0.17, -0.01, 0.012);
  part(head, 0.035, 0.075, 0.06, look.skin, 0.145, 0.17, -0.01, 0.012);
  part(head, 0.045, 0.06, 0.04, look.skin, 0, 0.14, 0.15, 0.015);
  buildHair(head, look);
  const face = new THREE.Mesh(planeGeo, decalMat(faceKey(look), canvasTex(faceKey(look), FW, FW, (g) => drawFace(g, look))));
  face.scale.set(0.27, 0.3, 1);
  face.position.set(0, 0.16, 0.1405);
  head.add(face);

  const sleeve = k.pattern === 'sleeves' ? k.secondary : k.primary;
  const mkArm = (side: 1 | -1) => {
    const arm = joint(torso, side * 0.27, 0.48);
    part(arm, 0.12, 0.3, 0.13, sleeve, 0, -0.12);
    part(arm, 0.124, 0.035, 0.134, k.secondary, 0, -0.255, 0, 0.01);
    const elbow = joint(arm, 0, -0.29);
    part(elbow, 0.1, 0.26, 0.11, look.skin, 0, -0.12);
    part(elbow, look.gloves ? 0.14 : 0.12, look.gloves ? 0.15 : 0.13, look.gloves ? 0.14 : 0.12, look.gloves ?? look.skin, 0, -0.29, 0, 0.04);
    return [arm, elbow] as const;
  };
  const [armL, elbowL] = mkArm(1); // character's left is +x when facing +z
  const [armR, elbowR] = mkArm(-1);

  const mkLeg = (side: 1 | -1) => {
    const leg = joint(hips, side * 0.1, -0.04);
    part(leg, 0.18, 0.22, 0.2, k.shorts, 0, -0.09);
    part(leg, 0.15, 0.26, 0.16, look.skin, 0, -0.33);
    const knee = joint(leg, 0, -0.47);
    part(knee, 0.13, 0.38, 0.14, k.socks, 0, -0.19);
    part(knee, 0.136, 0.05, 0.146, k.sockBand, 0, -0.05, 0, 0.01);
    part(knee, 0.13, 0.09, 0.27, look.boots.base, 0, -0.415, 0.05, 0.03);
    part(knee, 0.136, 0.025, 0.2, look.boots.accent, side * 0.002, -0.405, 0.06, 0.008);
    part(knee, 0.134, 0.022, 0.275, look.boots.sole, 0, -0.458, 0.05, 0.008);
    return [leg, knee] as const;
  };
  const [legL, kneeL] = mkLeg(1);
  const [legR, kneeR] = mkLeg(-1);
  flushParts();
  root.scale.set(look.build.w, look.build.h, (1 + look.build.w) / 2);

  return { root, body, hips, torso, head, armL, armR, elbowL, elbowR, legL, legR, kneeL, kneeR };
}

/** Reset all joint rotations. */
export function resetPose(r: Rig) {
  for (const j of [r.body, r.hips, r.torso, r.head, r.armL, r.armR, r.elbowL, r.elbowR, r.legL, r.legR, r.kneeL, r.kneeR]) {
    j.rotation.set(0, 0, 0);
  }
  r.hips.position.y = HIP_Y;
}

/** Free a rig's merged geometry (materials and textures are shared and cached). */
export function disposeRig(r: Rig) {
  r.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && m.geometry !== planeGeo) m.geometry.dispose();
  });
}
