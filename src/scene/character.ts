import * as THREE from 'three';
import type { Look, Pattern } from '../game/look';
import { bodyData, BoneName, BONES, FACE_RECT, hairGeometry, kitData, PARENT } from './body';
import { softGradient } from './textures';

// A footballer as ONE smooth skinned mesh (vinyl-toy style), plus a painted face and
// shirt-number decal that ride on the same skeleton, and hair/beard pieces on the head bone.
// Joint names and rest conventions match the old box rig, so all animation code carries over:
// rotation 0 = standing straight, arms hanging; legs/arms +x rotation swings backwards.

export type Layer = 'skeleton' | 'body' | 'kit';

export interface Rig {
  root: THREE.Group;
  bones: Record<BoneName, THREE.Bone>;
  // Animation aliases (names kept from the first rig).
  body: THREE.Object3D; // spine
  hips: THREE.Object3D;
  torso: THREE.Object3D; // spine: leans pivot at the waist
  chest: THREE.Object3D;
  neck: THREE.Object3D;
  head: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  elbowL: THREE.Object3D;
  elbowR: THREE.Object3D;
  wristL: THREE.Object3D;
  wristR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  kneeL: THREE.Object3D;
  kneeR: THREE.Object3D;
  ankleL: THREE.Object3D;
  ankleR: THREE.Object3D;
  hipY: number;
  layers: { body: THREE.Mesh; bodyUnder: THREE.Mesh; kit: THREE.Mesh[]; skinDetail: THREE.Mesh[] };
  skeleton: THREE.Skeleton;
  materials: THREE.Material[]; // per-character (disposed with the rig)
  view?: { group: THREE.Group; update: () => void; ghost: THREE.Mesh };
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

function drawFace(g: CanvasRenderingContext2D, look: Look, clear = true) {
  const { eyes, brows, mouth, facial } = look.face;
  const hair = look.hair.color;
  if (clear) g.clearRect(0, 0, FW, FH);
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

const thumbCache = new Map<string, string>();
/** A small picture of a face recipe (for locker-room option buttons). */
export function faceThumbnail(look: Look): string {
  const key = `${faceKey(look)}|${look.skin}`;
  let url = thumbCache.get(key);
  if (!url) {
    const c = document.createElement('canvas');
    c.width = FW;
    c.height = FH;
    const g = c.getContext('2d')!;
    g.fillStyle = look.skin;
    g.beginPath();
    g.ellipse(FW / 2, FH * 0.52, FW * 0.47, FH * 0.47, 0, 0, Math.PI * 2);
    g.fill();
    drawFace(g, look, false);
    url = c.toDataURL();
    thumbCache.set(key, url);
  }
  return url;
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
// Materials: skin (with a plain base layer) and kit (one material for every garment).

const PATTERN_ID: Record<Pattern, number> = { plain: 0, stripes: 1, hoops: 2, halves: 3, sash: 4, sleeves: 5, band: 6 };

function shaderMaterial(uniforms: Record<string, { value: unknown }>, body: string, key: string, vertex = { head: '', main: '' }) {
  const m = new THREE.MeshToonMaterial({ gradientMap: softGradient() });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float fam;\nflat varying float vFam;\nvarying vec3 vRest;\n${vertex.head}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFam = fam;\nvRest = position;\n${vertex.main}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nflat varying float vFam;\nvarying vec3 vRest;\n${body}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = paint(vRest, vFam);');
  };
  m.customProgramCacheKey = () => key;
  return m;
}

function skinMaterial(look: Look) {
  const s = bodyData(look.body).skel.spec;
  return shaderMaterial(
    { uSkin: { value: new THREE.Color(look.skin) }, uBase: { value: new THREE.Color('#2b2f45') }, uLy: { value: s.legLen } },
    `uniform vec3 uSkin, uBase; uniform float uLy;
vec3 paint(vec3 p, float fam) {
  // Plain base-layer shorts so the body layer reads as a sculptor's blank.
  if (fam > 0.5 && fam < 1.5) return uSkin;
  if (p.y < uLy + 0.085 && p.y > uLy - 0.13 && abs(p.x) < 0.22) return uBase;
  return uSkin;
}`,
    'skin-v1',
  );
}

export interface ClothState {
  sway: THREE.Vector3; // uniform: lag offset (bind space)
  flutter: { value: number };
  time: { value: number };
  swayVel: THREE.Vector3;
  prev: THREE.Vector3 | null;
  vel: THREE.Vector3;
  last: number;
}

function kitMaterial(look: Look, longSleeves: boolean, cloth: ClothState) {
  const sk = bodyData(look.body).skel;
  const s = sk.spec;
  const k = look.kit;
  const col = (c: string) => new THREE.Color(c);
  const sleeveLen = longSleeves ? s.upperArm + s.foreArm - 0.02 : 0.135;
  const neckR = 0.04 + 0.012 * s.muscle + 0.007;
  return shaderMaterial(
    {
      uShirt: { value: col(k.primary) },
      uSecond: { value: col(k.secondary) },
      uShorts: { value: col(k.shorts) },
      uSocks: { value: col(k.socks) },
      uSockBand: { value: col(k.sockBand) },
      uBoot: { value: col(look.boots.base) },
      uAccent: { value: col(look.boots.accent) },
      uSole: { value: col(look.boots.sole) },
      uGlove: { value: col(look.gloves ?? '#ffffff') },
      uPattern: { value: PATTERN_ID[k.pattern] },
      uArm: { value: new THREE.Vector4(s.shoulderHalf, s.shoulderY, sleeveLen, neckR) },
      uArmDir: { value: new THREE.Vector2(sk.armDir[0], sk.armDir[1]) },
      // leg length, sock top, foot centre x, chest centre y
      uBody: { value: new THREE.Vector4(s.legLen, s.kneeH - 0.035, sk.footX, s.shoulderY - 0.14) },
      uSway: { value: cloth.sway },
      uFlutter: cloth.flutter,
      uTime: cloth.time,
      uArmV: { value: new THREE.Vector4(s.shoulderHalf, s.shoulderY, sleeveLen, 0) },
      uArmDirV: { value: new THREE.Vector2(sk.armDir[0], sk.armDir[1]) },
      uLyV: { value: s.legLen },
    },
    `uniform vec3 uShirt, uSecond, uShorts, uSocks, uSockBand, uBoot, uAccent, uSole, uGlove;
uniform int uPattern;
uniform vec4 uArm, uBody;
uniform vec2 uArmDir;
vec3 shirtAt(vec3 p) {
  bool s = false;
  if (uPattern == 1) s = fract((p.x + 1.0) / 0.085) < 0.5;
  else if (uPattern == 2) s = fract((p.y - uBody.x) / 0.09) < 0.5;
  else if (uPattern == 3) s = p.x > 0.0;
  else if (uPattern == 4) s = abs(p.x + (p.y - uBody.w) * 0.85) < 0.04;
  else if (uPattern == 6) s = abs(p.y - uBody.w - 0.02) < 0.035;
  return s ? uSecond : uShirt;
}
// Fabric detail: stitched hems, a shorts waistband, soft folds, ribbed socks.
float cloth(vec3 p, float fam) {
  float s = 1.0;
  float ly = uBody.x;
  if (fam < 0.5) {
    if (p.y < ly + 0.004) s *= 0.86;
    s *= 1.0 - 0.07 * smoothstep(ly + 0.15, ly + 0.02, p.y) * (0.5 + 0.5 * sin(p.x * 70.0 + p.y * 24.0));
  } else if (fam < 1.5) {
    if (p.y < ly - 0.155) s *= 0.86;
    if (p.y > ly + 0.072) s *= 0.88;
    s *= 1.0 - 0.08 * smoothstep(ly - 0.02, ly - 0.13, p.y) * (0.5 + 0.5 * sin(p.x * 60.0 - p.y * 34.0));
  } else if (fam < 2.5) {
    s *= 1.0 - 0.06 * (0.5 + 0.5 * sin(p.y * 170.0));
  }
  return s;
}
vec3 base(vec3 p, float fam) {
  if (fam < 0.5) {
    float t = dot(vec2(abs(p.x) - uArm.x, p.y - uArm.y), uArmDir);
    bool onArm = abs(p.x) > uArm.x - 0.03;
    if (onArm && t > uArm.z - 0.025) return uSecond;               // cuffs
    if (p.y > uArm.y - 0.04 && length(p.xz + vec2(0.0, 0.008)) < uArm.w + 0.014) return uSecond; // collar
    if (onArm && t > 0.02 && uPattern == 5) return uSecond;        // contrast sleeves
    return shirtAt(p);
  }
  if (fam < 1.5) return uShorts;
  if (fam < 2.5) return p.y > uBody.y - 0.035 ? uSockBand : uSocks;
  if (fam < 3.5) {
    if (p.y < 0.016) return uSole;
    if (abs(p.x) > uBody.z + 0.03 && p.y > 0.035 && p.y < 0.062) return uAccent;
    return uBoot;
  }
  return uGlove;
}
vec3 paint(vec3 p, float fam) { return base(p, fam) * cloth(p, fam); }`,
    'kit-v5',
    {
      // Cloth motion: hems and sleeves lag behind the body and flutter when running.
      head: 'uniform vec3 uSway; uniform float uFlutter; uniform float uTime; uniform vec4 uArmV; uniform vec2 uArmDirV; uniform float uLyV;',
      main: `{
        vec3 p = position;
        float w = 0.0;
        float t = dot(vec2(abs(p.x) - uArmV.x, p.y - uArmV.y), uArmDirV);
        if (fam < 0.5) {
          if (abs(p.x) > uArmV.x - 0.03 && t > 0.0) w = 0.7 * smoothstep(0.03, uArmV.z, t);
          else w = smoothstep(uLyV + 0.16, uLyV - 0.01, p.y);
        } else if (fam < 1.5) {
          w = smoothstep(uLyV + 0.02, uLyV - 0.17, p.y);
        }
        float fl = 0.5 * sin(uTime * 14.0 + p.y * 45.0 + p.x * 30.0) + 0.5 * sin(uTime * 9.0 - p.z * 40.0);
        transformed += (uSway + objectNormal * (fl * 0.007 + 0.004) * uFlutter) * w;
      }`,
    },
  );
}

// ---------------------------------------------------------------------------

export function buildCharacter(look: Look): Rig {
  const ph = look.body;
  const data = bodyData(ph);
  const sk = data.skel;
  const spec = sk.spec;
  const longSleeves = !!look.gloves; // keepers wear long sleeves and gloves
  const kd = kitData(ph, { longSleeves, gloves: !!look.gloves });
  const root = new THREE.Group();

  // 1. Skeleton, in the bind pose. Arm bones carry the A-pose angle so their
  //    children sit along local -y, and rotation 0 later hangs the arms down.
  const bones = {} as Record<BoneName, THREE.Bone>;
  const world = sk.pos;
  for (const name of BONES) {
    const b = new THREE.Bone();
    b.name = name;
    bones[name] = b;
    const parent = PARENT[name];
    (parent ? bones[parent] : root).add(b);
    const w = world[name];
    if (!parent) b.position.set(w[0], w[1], w[2]);
    else if (name.startsWith('elbow')) b.position.set(0, -spec.upperArm, 0);
    else if (name.startsWith('wrist')) b.position.set(0, -spec.foreArm, 0);
    else {
      const pw = world[parent];
      b.position.set(w[0] - pw[0], w[1] - pw[1], w[2] - pw[2]);
    }
  }
  bones.armL.rotation.z = spec.armAngle;
  bones.armR.rotation.z = -spec.armAngle;
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(BONES.map((n) => bones[n]));

  const skinned = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.SkinnedMesh(geo, mat);
    m.frustumCulled = false;
    root.add(m);
    m.bind(skeleton);
    return m;
  };

  // 2. Body: skin over muscles. The full body shows in the Body layer; with the kit on,
  //    only the skin that isn't covered is drawn.
  const skinMat = skinMaterial(look);
  const bodyFull = skinned(data.body, skinMat);
  const bodyUnder = skinned(kd.bodyUnder, skinMat);
  const face = skinned(data.face, decalMat(faceKey(look), canvasTex(faceKey(look), FW, FH, (g) => drawFace(g, look))));
  const skinDetail: THREE.Mesh[] = [face];
  for (const style of [look.hair.style, look.face.facial === 'beard' ? 'beard' : null] as const) {
    if (!style) continue;
    const g = hairGeometry(ph, style);
    if (!g) continue;
    const m = new THREE.Mesh(g, hairMat(look.hair.color));
    bones.head.add(m);
    skinDetail.push(m);
  }

  // 3. Kit: garments over the body, plus the shirt number.
  const cloth: ClothState = {
    sway: new THREE.Vector3(),
    flutter: { value: 0 },
    time: { value: 0 },
    swayVel: new THREE.Vector3(),
    prev: null,
    vel: new THREE.Vector3(),
    last: 0,
  };
  const kitMat = kitMaterial(look, longSleeves, cloth);
  const kit = skinned(kd.kit, kitMat);
  kit.onBeforeRender = () => stepCloth(cloth, bones.hips);
  const k = look.kit;
  const num = skinned(kd.back, decalMat(`n|${k.number}|${k.numberColor}|${k.primary}`, numberTex(k.number, k.numberColor, k.primary)));

  // Back to the neutral animation pose: arms hanging.
  bones.armL.rotation.z = 0;
  bones.armR.rotation.z = 0;
  root.scale.set(look.build.w, look.build.h, (1 + look.build.w) / 2);

  const rig: Rig = {
    root,
    bones,
    body: bones.spine,
    hips: bones.hips,
    torso: bones.spine,
    chest: bones.chest,
    neck: bones.neck,
    head: bones.head,
    armL: bones.armL,
    armR: bones.armR,
    elbowL: bones.elbowL,
    elbowR: bones.elbowR,
    wristL: bones.wristL,
    wristR: bones.wristR,
    legL: bones.legL,
    legR: bones.legR,
    kneeL: bones.kneeL,
    kneeR: bones.kneeR,
    ankleL: bones.ankleL,
    ankleR: bones.ankleR,
    hipY: spec.legLen,
    layers: { body: bodyFull, bodyUnder, kit: [kit, num], skinDetail },
    skeleton,
    materials: [skinMat, kitMat],
  };
  setLayer(rig, 'kit');
  return rig;
}

const tmpW = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();

/** A damped spring per player: fabric lags behind the hips' motion and flutters with speed. */
function stepCloth(c: ClothState, hips: THREE.Object3D) {
  const now = performance.now() / 1000;
  const dt = c.last ? Math.min(0.05, now - c.last) : 0;
  c.last = now;
  c.time.value = now % 1000;
  hips.getWorldPosition(tmpW);
  if (!c.prev || dt <= 0) {
    c.prev = tmpW.clone();
    return;
  }
  const v = tmpW.clone().sub(c.prev).divideScalar(dt);
  c.prev.copy(tmpW);
  c.vel.lerp(v, Math.min(1, dt * 12));
  // Into the character's own frame (the bind space the shader displaces in).
  hips.parent!.getWorldQuaternion(tmpQ).invert();
  const local = c.vel.clone().applyQuaternion(tmpQ);
  const target = local.multiplyScalar(-0.011);
  target.y = Math.max(-0.02, Math.min(0.02, target.y - 0.004 * Math.abs(local.y)));
  if (target.length() > 0.05) target.setLength(0.05);
  // Spring towards the target with a little overshoot, so hems swing and settle.
  const k = 90;
  const damp = 9;
  c.swayVel.addScaledVector(target.sub(c.sway), k * dt).multiplyScalar(Math.max(0, 1 - damp * dt));
  c.sway.addScaledVector(c.swayVel, dt);
  c.flutter.value += (Math.min(1, c.vel.length() / 6) - c.flutter.value) * Math.min(1, dt * 6);
}

/** Show one construction layer: the bare skeleton, the body (muscles + skin), or the full kit. */
export function setLayer(r: Rig, layer: Layer) {
  const L = r.layers;
  L.body.visible = layer === 'body';
  L.bodyUnder.visible = layer === 'kit';
  L.kit.forEach((m) => (m.visible = layer === 'kit'));
  L.skinDetail.forEach((m) => (m.visible = layer !== 'skeleton'));
  if (layer === 'skeleton' && !r.view) r.view = skeletonView(r);
  if (r.view) {
    r.view.group.visible = layer === 'skeleton';
    r.view.ghost.visible = layer === 'skeleton';
  }
}

const JOINT_GEO = new THREE.SphereGeometry(1, 12, 8);
const STICK_GEO = new THREE.CylinderGeometry(0.5, 1, 1, 6).translate(0, 0.5, 0);
const JOINT_MAT = new THREE.MeshBasicMaterial({ color: '#ffcc00', depthTest: false });
const STICK_MAT = new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false });
const GHOST_MAT = new THREE.MeshBasicMaterial({ color: '#9fb4ff', transparent: true, opacity: 0.16, depthWrite: false });

/** Classic rig view: a joint ball per bone and a tapered stick to each child. */
function skeletonView(r: Rig) {
  const group = new THREE.Group();
  group.renderOrder = 10;
  const items: { a: THREE.Bone; b: THREE.Bone; stick: THREE.Mesh }[] = [];
  const joints: { b: THREE.Bone; m: THREE.Mesh }[] = [];
  for (const name of BONES) {
    if (name === 'root') continue;
    const b = r.bones[name];
    const m = new THREE.Mesh(JOINT_GEO, JOINT_MAT);
    m.scale.setScalar(name === 'head' || name === 'hips' ? 0.03 : 0.02);
    m.renderOrder = 11;
    group.add(m);
    joints.push({ b, m });
    const p = PARENT[name];
    if (p && p !== 'root') {
      const stick = new THREE.Mesh(STICK_GEO, STICK_MAT);
      stick.renderOrder = 10;
      group.add(stick);
      items.push({ a: r.bones[p], b, stick });
    }
  }
  r.root.add(group);
  const ghost = new THREE.SkinnedMesh(r.layers.body.geometry, GHOST_MAT);
  ghost.frustumCulled = false;
  r.root.add(ghost);
  ghost.bind(r.skeleton, (r.layers.body as THREE.SkinnedMesh).bindMatrix);
  const va = new THREE.Vector3();
  const vb = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const update = () => {
    r.root.updateMatrixWorld(true);
    for (const j of joints) r.root.worldToLocal(j.b.getWorldPosition(j.m.position));
    for (const it of items) {
      r.root.worldToLocal(it.a.getWorldPosition(va));
      r.root.worldToLocal(it.b.getWorldPosition(vb));
      it.stick.position.copy(va);
      const d = vb.sub(va);
      const len = d.length();
      it.stick.quaternion.setFromUnitVectors(up, d.normalize());
      it.stick.scale.set(0.014, len, 0.014);
    }
  };
  return { group, update, ghost };
}

/** Reset all joint rotations. */
export function resetPose(r: Rig) {
  for (const name of BONES) if (name !== 'root') r.bones[name].rotation.set(0, 0, 0);
  r.hips.position.y = r.hipY;
}

/** Free per-character resources (shared geometry, textures and decal materials are cached). */
export function disposeRig(r: Rig) {
  r.materials.forEach((m) => m.dispose());
  r.skeleton.dispose();
  r.view?.group.removeFromParent();
}
