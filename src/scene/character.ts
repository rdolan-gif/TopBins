import * as THREE from 'three';
import type { Look, Pattern } from '../game/look';
import { bodyData, BodyKind, BONES, FACE_RECT, hairGeometry } from './body';
import { softGradient } from './textures';

// A footballer as ONE smooth skinned mesh (vinyl-toy style), plus a painted face and
// shirt-number decal that ride on the same skeleton, and hair/beard pieces on the head bone.
// Joint names and rest conventions match the old box rig, so all animation code carries over:
// rotation 0 = standing straight, arms hanging; legs/arms +x rotation swings backwards.

export interface Rig {
  root: THREE.Group;
  body: THREE.Object3D;
  hips: THREE.Object3D;
  torso: THREE.Object3D;
  head: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  elbowL: THREE.Object3D;
  elbowR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  kneeL: THREE.Object3D;
  kneeR: THREE.Object3D;
  hipY: number;
  meshes: THREE.Mesh[];
  materials: THREE.Material[]; // per-character (disposed with the rig)
}

const INK = '#1b1b2a';

// ---------------------------------------------------------------------------
// Painted faces and shirt numbers (canvas textures, cached by recipe)

const texCache = new Map<string, THREE.Texture>();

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

const FW = 128;
const FH = Math.round((FW * (FACE_RECT.top - FACE_RECT.bottom)) / FACE_RECT.w);
// Head-relative metres -> face canvas pixels.
const fx = (x: number) => (x / FACE_RECT.w + 0.5) * FW;
const fy = (y: number) => ((FACE_RECT.top - y) / (FACE_RECT.top - FACE_RECT.bottom)) * FH;

const EYE_Y = -0.004;
const BROW_Y = 0.054;
const MOUTH_Y = -0.088;
const EYE_X = 0.057;

function drawFace(g: CanvasRenderingContext2D, look: Look) {
  const { eyes, brows, mouth, facial } = look.face;
  const hair = look.hair.color;
  g.clearRect(0, 0, FW, FH);
  g.lineCap = 'round';
  if (facial === 'stubble') {
    g.fillStyle = hair;
    g.globalAlpha = 0.22;
    g.beginPath();
    g.ellipse(fx(0), fy(-0.1), fx(0.1) - fx(0), fy(-0.1) - fy(-0.03), 0, 0, Math.PI);
    g.fill();
    g.fillRect(fx(-0.1), fy(-0.03), fx(0.1) - fx(-0.1), fy(-0.1) - fy(-0.03));
    g.globalAlpha = 1;
  }
  // Eyes: small, solid, no highlights (designer-toy, not cartoon-film).
  g.fillStyle = INK;
  g.strokeStyle = INK;
  for (const side of [-1, 1]) {
    const cx = fx(side * EYE_X);
    const cy = fy(EYE_Y);
    g.beginPath();
    if (eyes === 'oval') g.ellipse(cx, cy, 4.8, 7, 0, 0, Math.PI * 2);
    else if (eyes === 'dot') g.arc(cx, cy, 4.4, 0, Math.PI * 2);
    else if (eyes === 'narrow') g.ellipse(cx, cy, 6.5, 3, 0, 0, Math.PI * 2);
    else if (eyes === 'focused') {
      // Flat-topped: a determined, locked-in look.
      g.ellipse(cx, cy, 5, 6.5, 0, 0, Math.PI);
      g.lineTo(cx - 5, cy - 1.5);
      g.lineTo(cx + 5, cy - 1.5);
    }
    else if (eyes === 'happy') {
      g.lineWidth = 3.4;
      g.arc(cx, cy + 3, 5.5, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
      continue;
    } else {
      // sleepy: half-lidded
      g.ellipse(cx, cy + 1, 5, 4.5, 0, 0, Math.PI);
    }
    g.fill();
  }
  // Brows: darker hair colour.
  const browCol = new THREE.Color(hair).multiplyScalar(0.5).getStyle();
  g.fillStyle = browCol;
  g.strokeStyle = browCol;
  for (const side of [-1, 1]) {
    g.save();
    g.translate(fx(side * EYE_X), fy(BROW_Y));
    if (brows === 'flat') g.fillRect(-8, -2, 16, 4);
    else if (brows === 'thick') g.fillRect(-9, -3.5, 18, 7);
    else if (brows === 'angry' || brows === 'worried') {
      g.rotate((brows === 'angry' ? 0.35 : -0.3) * -side);
      g.fillRect(-8.5, -2.5, 17, 5);
    } else if (brows === 'arched') {
      g.lineWidth = 3.6;
      g.beginPath();
      g.arc(0, 5, 8, Math.PI * 1.2, Math.PI * 1.8);
      g.stroke();
    }
    g.restore();
  }
  // Mouth.
  const mx = fx(0);
  const my = fy(MOUTH_Y);
  g.fillStyle = INK;
  g.strokeStyle = INK;
  g.lineWidth = 3.6;
  g.beginPath();
  if (mouth === 'line') {
    g.moveTo(mx - 8, my);
    g.lineTo(mx + 8, my);
    g.stroke();
  } else if (mouth === 'smile') {
    g.arc(mx, my - 7, 9, Math.PI * 0.22, Math.PI * 0.78);
    g.stroke();
  } else if (mouth === 'open') {
    // Open, happy D-shape.
    g.fillStyle = '#5a1f1f';
    g.moveTo(mx - 9, my - 3);
    g.lineTo(mx + 9, my - 3);
    g.quadraticCurveTo(mx + 8, my + 9, mx, my + 9);
    g.quadraticCurveTo(mx - 8, my + 9, mx - 9, my - 3);
    g.fill();
  } else if (mouth === 'grin') {
    g.fillStyle = '#5a1f1f';
    g.moveTo(mx - 10, my - 3);
    g.quadraticCurveTo(mx, my + 11, mx + 10, my - 3);
    g.closePath();
    g.fill();
    g.fillStyle = '#ffffff';
    g.fillRect(mx - 7.5, my - 3, 15, 3);
  } else if (mouth === 'frown') {
    g.arc(mx, my + 8, 8, Math.PI * 1.22, Math.PI * 1.78);
    g.stroke();
  } else if (mouth === 'smirk') {
    g.moveTo(mx - 8, my + 1);
    g.lineTo(mx + 4, my + 1);
    g.quadraticCurveTo(mx + 8, my, mx + 9, my - 4);
    g.stroke();
  } else {
    g.ellipse(mx, my, 3.5, 4.5, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = hair;
  if (facial === 'moustache') {
    g.beginPath();
    g.moveTo(mx - 11, my - 4);
    g.lineTo(mx + 11, my - 4);
    g.lineTo(mx + 8, my - 9);
    g.lineTo(mx - 8, my - 9);
    g.fill();
  } else if (facial === 'goatee') {
    g.fillRect(mx - 5, my + 5, 10, 10);
    g.fillRect(mx - 9, my - 9, 18, 4);
  }
}

const faceKey = (l: Look) => `f|${l.face.eyes}|${l.face.brows}|${l.face.mouth}|${l.face.facial}|${l.hair.color}`;

function numberTex(n: number, color: string, outline: string) {
  return canvasTex(`n|${n}|${color}|${outline}`, 128, 128, (g) => {
    g.font = '900 96px Rubik, "Arial Black", Impact, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 10;
    g.strokeStyle = outline;
    g.strokeText(String(n), 64, 66);
    g.fillStyle = color;
    g.fillText(String(n), 64, 66);
  });
}

const decalMats = new Map<string, THREE.MeshToonMaterial>();
function decalMat(key: string, tex: THREE.Texture) {
  let m = decalMats.get(key);
  if (!m) {
    m = new THREE.MeshToonMaterial({
      map: tex,
      gradientMap: softGradient(),
      transparent: true,
      alphaTest: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    decalMats.set(key, m);
  }
  return m;
}

const hairMats = new Map<string, THREE.MeshToonMaterial>();
function hairMat(color: string) {
  let m = hairMats.get(color);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: softGradient() });
    hairMats.set(color, m);
  }
  return m;
}

// ---------------------------------------------------------------------------
// Kit shader: colours the single body mesh by region (skin, shirt + pattern, shorts,
// socks, boots), computed per pixel from the bind-pose position so edges stay crisp.

const PATTERN_ID: Record<Pattern, number> = { plain: 0, stripes: 1, hoops: 2, halves: 3, sash: 4, sleeves: 5, band: 6 };

function kitMaterial(look: Look, kind: BodyKind) {
  const { spec, joints: j } = bodyData(kind);
  const k = look.kit;
  const col = (c: string) => new THREE.Color(c);
  const u = {
    uSkin: { value: col(look.skin) },
    uShirt: { value: col(k.primary) },
    uSecond: { value: col(k.secondary) },
    uShorts: { value: col(k.shorts) },
    uSocks: { value: col(k.socks) },
    uSockBand: { value: col(k.sockBand) },
    uBoot: { value: col(look.boots.base) },
    uAccent: { value: col(look.boots.accent) },
    uSole: { value: col(look.boots.sole) },
    uHands: { value: col(look.gloves ?? look.skin) },
    uPattern: { value: PATTERN_ID[k.pattern] },
    // collarTop, waist (shirt/shorts), shorts hem, sock top
    uY: { value: new THREE.Vector4(j.shoulderY + 0.06, spec.legLen + 0.1, spec.legLen - 0.15, j.knee[1] - 0.06) },
    // shoulder x, shoulder y, sleeve length, hand start
    uArm: { value: new THREE.Vector4(j.shoulder[0], j.shoulder[1], 0.115, spec.armLen[0] + spec.armLen[1] + 0.005) },
    uArmDir: { value: new THREE.Vector2(j.armDir[0], j.armDir[1]) },
    // boot top, sole height, foot centre x, chest centre y
    uFoot: { value: new THREE.Vector4(0.105, 0.016, j.footX, j.shoulderY - spec.chest[1] * 0.62) },
  };
  const m = new THREE.MeshToonMaterial({ gradientMap: softGradient() });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float fam;\nflat varying float vFam;\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFam = fam;\nvRest = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
flat varying float vFam;
varying vec3 vRest;
uniform vec3 uSkin, uShirt, uSecond, uShorts, uSocks, uSockBand, uBoot, uAccent, uSole, uHands;
uniform int uPattern;
uniform vec4 uY, uArm, uFoot;
uniform vec2 uArmDir;
vec3 shirtAt(vec3 p) {
  bool s = false;
  if (uPattern == 1) s = fract((p.x + 1.0) / 0.085) < 0.5;
  else if (uPattern == 2) s = fract((p.y - uY.y) / 0.09) < 0.5;
  else if (uPattern == 3) s = p.x > 0.0;
  else if (uPattern == 4) s = abs(p.x + (p.y - uFoot.w) * 0.85) < 0.04;
  else if (uPattern == 6) s = abs(p.y - uFoot.w - 0.02) < 0.035;
  return s ? uSecond : uShirt;
}
vec3 kitColor(vec3 p, float fam) {
  if (fam < 0.5) {
    if (p.y > uY.x) return uSkin;
    if (p.y > uY.x - 0.022) return uSecond;
    if (p.y > uY.y) return shirtAt(p);
    return uShorts;
  } else if (fam < 1.5) {
    vec2 rel = vec2(abs(p.x) - uArm.x, p.y - uArm.y);
    float t = dot(rel, uArmDir);
    if (t < uArm.z - 0.02) return uPattern == 5 ? uSecond : shirtAt(p);
    if (t < uArm.z) return uSecond;
    if (t > uArm.w) return uHands;
    return uSkin;
  }
  if (p.y > uY.z) return uShorts;
  if (p.y > uY.w) return uSkin;
  if (p.y > uY.w - 0.035) return uSockBand;
  if (p.y > uFoot.x) return uSocks;
  if (p.y < uFoot.y) return uSole;
  if (abs(p.x) > uFoot.z + 0.028 && p.y > 0.03 && p.y < 0.055) return uAccent;
  return uBoot;
}`,
      )
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = kitColor(vRest, vFam);');
  };
  m.customProgramCacheKey = () => 'kit-v2';
  return m;
}

// ---------------------------------------------------------------------------

export function buildCharacter(look: Look): Rig {
  const kind = look.body;
  const data = bodyData(kind);
  const { spec, joints: j } = data;
  const root = new THREE.Group();

  // Skeleton, positioned in bind pose (arms out along the A-pose).
  const bones = new Map<string, THREE.Bone>();
  const mk = (name: (typeof BONES)[number], parent: THREE.Object3D, x: number, y: number, z = 0) => {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(x, y, z);
    parent.add(b);
    bones.set(name, b);
    return b;
  };
  const rootBone = mk('root', root, 0, 0);
  const hips = mk('hips', rootBone, 0, spec.legLen);
  const body = mk('body', hips, 0, 0);
  const torso = mk('torso', body, 0, 0.02);
  const head = mk('head', torso, 0, j.neckTop - spec.legLen - 0.02);
  const sy = j.shoulder[1] - spec.legLen - 0.02;
  const armL = mk('armL', torso, j.shoulder[0], sy);
  const elbowL = mk('elbowL', armL, 0, -spec.armLen[0]);
  const armR = mk('armR', torso, -j.shoulder[0], sy);
  const elbowR = mk('elbowR', armR, 0, -spec.armLen[0]);
  const legL = mk('legL', hips, j.hip[0], 0);
  const kneeL = mk('kneeL', legL, j.knee[0] - j.hip[0], j.knee[1] - spec.legLen);
  const legR = mk('legR', hips, -j.hip[0], 0);
  const kneeR = mk('kneeR', legR, -(j.knee[0] - j.hip[0]), j.knee[1] - spec.legLen);
  armL.rotation.z = spec.armAngle;
  armR.rotation.z = -spec.armAngle;
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(BONES.map((n) => bones.get(n)!));

  const materials: THREE.Material[] = [];
  const meshes: THREE.Mesh[] = [];
  const skinned = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.frustumCulled = false;
    root.add(m);
    m.bind(skeleton);
    meshes.push(m);
    return m;
  };
  const kit = kitMaterial(look, kind);
  materials.push(kit);
  skinned(data.geometry, kit);
  skinned(data.face, decalMat(faceKey(look), canvasTex(faceKey(look), FW, FH, (g) => drawFace(g, look))));
  const k = look.kit;
  skinned(data.back, decalMat(`n|${k.number}|${k.numberColor}|${k.primary}`, numberTex(k.number, k.numberColor, k.primary)));

  // Hair and beard ride rigidly on the head bone.
  for (const style of [look.hair.style, look.face.facial === 'beard' ? 'beard' : null] as const) {
    if (!style) continue;
    const g = hairGeometry(kind, style);
    if (!g) continue;
    const m = new THREE.Mesh(g, hairMat(look.hair.color));
    head.add(m);
    meshes.push(m);
  }

  // Back to the neutral animation pose: arms hanging.
  armL.rotation.z = 0;
  armR.rotation.z = 0;
  root.scale.set(look.build.w, look.build.h, (1 + look.build.w) / 2);
  return { root, body, hips, torso, head, armL, armR, elbowL, elbowR, legL, legR, kneeL, kneeR, hipY: spec.legLen, meshes, materials };
}

/** Reset all joint rotations. */
export function resetPose(r: Rig) {
  for (const jn of [r.body, r.hips, r.torso, r.head, r.armL, r.armR, r.elbowL, r.elbowR, r.legL, r.legR, r.kneeL, r.kneeR]) {
    jn.rotation.set(0, 0, 0);
  }
  r.hips.position.y = r.hipY;
}

/** Free per-character resources (shared geometry, textures and decal materials are cached). */
export function disposeRig(r: Rig) {
  r.materials.forEach((m) => m.dispose());
}
