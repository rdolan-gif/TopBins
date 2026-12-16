import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { DRIBBLE, live, RUNUP } from '../game/live';
import { ballAt, keeperAt, wallAt } from '../game/playback';
import { useGame } from '../game/store';
import { BALL_R } from '../sim/constants';
import { ACT, MOVER_STRIDE, moverAt, previewPath, rushKeeperAt, yawDir } from '../sim/shot';
import { Look, randomLook, TeamKit } from '../game/look';
import { useProfile } from '../game/profile';
import { celebState } from './Celebration';
import type { Player } from '../sim/passage';
import { buildCharacter, disposeRig, resetPose, Rig } from './character';
import { ballTexture } from './textures';
import { SKILL_TIME } from '../sim/play';

// ---------------------------------------------------------------------------
// Shared helpers

/** Open play is being drawn by PlayView (the match engine), not the shot-record actors. */
export const engineView = () => !!live.play && !useGame.getState().record && useGame.getState().screen === 'play';

/** Your look, in your club's colours (keeping your own shirt number). */
export const inKit = (look: Look, kit: TeamKit): Look => ({ ...look, kit: { ...kit, number: look.kit.number } });

// The star over your own player in a match, so you can pick yourself out among teammates.
let starGeo: THREE.BufferGeometry | null = null;
let starMat: THREE.Material | null = null;
export function makeStar() {
  if (!starGeo) {
    const sh = new THREE.Shape();
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      const r = i % 2 ? 0.085 : 0.2;
      if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    starGeo = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
    starGeo.translate(0, 0, -0.025);
    starMat = new THREE.MeshBasicMaterial({ color: '#ffd400' });
  }
  const m = new THREE.Mesh(starGeo, starMat!);
  m.position.y = 2.6;
  m.scale.setScalar(2);
  m.name = 'you-star';
  return m;
}

/** A player in a passage of play: you in your own look, teammates generated from their seed. */
export const lookFor = (p: Player | undefined, mine: Look, kit: TeamKit): Look => (!p || p.you ? inKit(mine, kit) : randomLook(p.seed, kit, { number: p.number }));

/** Whoever you're controlling: you, or the teammate this match moment belongs to. */
export function useHeroLook(): Look {
  const mine = useProfile((s) => s.look);
  const kit = useGame((s) => s.kits.mine);
  const hero = useGame((s) => s.cast?.hero);
  return useMemo(() => lookFor(hero, mine, kit), [mine, kit, hero]);
}

const UP = new THREE.Vector3(0, 1, 0);
const tmpV = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();

let shadowTex: THREE.Texture | null = null;
function blobTexture() {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(0,20,0,0.55)');
  grad.addColorStop(1, 'rgba(0,20,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}
const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
let blobMat: THREE.MeshBasicMaterial | null = null;
export function makeBlob(size: number) {
  blobMat ??= new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false });
  const m = new THREE.Mesh(blobGeo, blobMat);
  m.scale.setScalar(size);
  m.position.y = 0.015;
  m.renderOrder = 1;
  return m;
}

/** Playback time if the shot is in progress / done, else null (pre-strike). */
function shotTime(): number | null {
  const s = useGame.getState();
  if (!s.record) return null;
  if (s.phase === 'runup' || s.phase === 'aim' || s.phase === 'power') return null;
  return Math.min(live.t, s.record.duration);
}

// ---------------------------------------------------------------------------
// Ball

export function Ball() {
  const ref = useRef<THREE.Mesh>(null);
  const blob = useMemo(() => makeBlob(0.5), []);
  const tex = useMemo(() => ballTexture(), []);
  const last = useRef({ t: -1 });
  const out = useMemo(() => [0, 0, 0], []);

  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    m.visible = !engineView();
    blob.visible = m.visible;
    const s = useGame.getState();
    const t = shotTime();
    if (t === null || !s.record) {
      m.position.set(s.setup.ball.x, BALL_R, s.setup.ball.z);
      const d = live.dribbleFrom;
      if (d) {
        // Carried at his feet: rolls along a stride ahead of him.
        const k = Math.min(1, live.dribbleT / DRIBBLE);
        m.position.set(d.x + (s.setup.ball.x - d.x) * k, BALL_R, d.z + (s.setup.ball.z - d.z) * k);
        m.rotateX(-0.25);
      }
      last.current.t = -1;
    } else {
      ballAt(s.record, t, out);
      m.position.set(out[0], out[1], out[2]);
      // Integrate spin for the visual orientation.
      if (last.current.t >= 0 && t > last.current.t) {
        const f = Math.min(s.record.frames - 1, Math.floor(t * s.record.fps));
        const wx = s.record.spin[f * 3];
        const wy = s.record.spin[f * 3 + 1];
        const wz = s.record.spin[f * 3 + 2];
        const w = Math.hypot(wx, wy, wz);
        if (w > 1e-3) {
          tmpV.set(wx / w, wy / w, wz / w);
          tmpQ.setFromAxisAngle(tmpV, w * (t - last.current.t));
          m.quaternion.premultiply(tmpQ);
        }
      }
      last.current.t = t;
    }
    blob.position.set(m.position.x, 0.015, m.position.z);
    const h = m.position.y;
    blob.scale.setScalar(0.45 + h * 0.12);
    (blob.material as THREE.MeshBasicMaterial).opacity = Math.max(0.15, 1 - h * 0.12);
  });

  return (
    <group>
      <mesh ref={ref}>
        <sphereGeometry args={[BALL_R, 18, 14]} />
        <meshToonMaterial map={tex} />
      </mesh>
      <primitive object={blob} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Aim preview: the first few metres only.

export function AimPreview() {
  const N = 12;
  const shadows = useMemo(() => {
    const geo = new THREE.CircleGeometry(0.07, 12).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: '#0b3d18', transparent: true, opacity: 0.45, depthWrite: false });
    const m = new THREE.InstancedMesh(geo, mat, N);
    m.frustumCulled = false;
    m.renderOrder = 1;
    return m;
  }, []);
  const stalk = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.012, 0.012, 1, 6).translate(0, 0.5, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false }));
    m.frustumCulled = false;
    return m;
  }, []);
  const mesh = useMemo(() => {
    const geo = new THREE.SphereGeometry(0.06, 8, 6);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false });
    const m = new THREE.InstancedMesh(geo, mat, N);
    m.frustumCulled = false;
    m.renderOrder = 2;
    return m;
  }, []);
  const tmp = useMemo(() => new THREE.Matrix4(), []);

  useFrame(() => {
    const s = useGame.getState();
    const show = (s.phase === 'aim' || s.phase === 'power') && s.setup.controls !== 'swipe' && s.setup.controls !== 'drag';
    mesh.visible = show;
    shadows.visible = show;
    stalk.visible = show;
    if (!show) return;
    if (live.aimDirty) {
      live.aimDirty = false;
      const pts = previewPath(s.setup, { yaw: s.yaw, elev: s.elev, contact: s.contact, power: s.setup.sweet.center }, 7.5, N);
      for (let i = 0; i < N; i++) {
        const p = pts[i] ?? pts[pts.length - 1];
        const sc = 1 - (i / N) * 0.6;
        tmp.makeScale(sc, sc, sc).setPosition(p.x, p.y, p.z);
        mesh.setMatrixAt(i, tmp);
        // Shadow shrinks and fades as the ball climbs: an instant read of height.
        const ss = sc * Math.max(0.5, 1.2 - p.y * 0.25);
        tmp.makeScale(ss, 1, ss).setPosition(p.x, 0.02, p.z);
        shadows.setMatrixAt(i, tmp);
      }
      mesh.instanceMatrix.needsUpdate = true;
      shadows.instanceMatrix.needsUpdate = true;
      const last = pts[pts.length - 1];
      if (last) {
        stalk.position.set(last.x, 0.02, last.z);
        stalk.scale.set(1, Math.max(0.01, last.y - 0.02), 1);
      }
    }
    (mesh.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(live.clock * 6) * 0.25;
  });
  return (
    <group>
      <primitive object={mesh} />
      <primitive object={shadows} />
      <primitive object={stalk} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Taker

const smooth = (x: number) => x * x * (3 - 2 * x);

const L = THREE.MathUtils.lerp;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Set stance before the run-up: weight back, kicking foot behind. Deeper when the meter runs. */
function poseSet(r: Rig, t: number, crouch: number) {
  const breathe = Math.sin(t * 2.2) * 0.012;
  r.hips.position.y = r.hipY + breathe - 0.05 * crouch;
  r.legL.rotation.x = -0.12 - 0.1 * crouch;
  r.legR.rotation.x = 0.18 + 0.05 * crouch;
  r.kneeL.rotation.x = 0.08 + 0.3 * crouch;
  r.kneeR.rotation.x = 0.25 + 0.3 * crouch;
  r.hips.rotation.y = -0.12;
  r.torso.rotation.y = 0.1;
  r.torso.rotation.x = 0.08 + 0.22 * crouch + breathe;
  r.head.rotation.x = -0.05 - 0.15 * crouch;
  r.armL.rotation.set(-0.1, 0, 0.16 + 0.15 * crouch);
  r.armR.rotation.set(0.1, 0, -0.16 - 0.15 * crouch);
  r.elbowL.rotation.x = r.elbowR.rotation.x = -0.25 - 0.2 * crouch;
}

// Wind-up pose at the end of the run-up: plant foot beside the ball, hips open, kicking
// leg cocked behind, arms out for balance.
const WIND = { thighL: -0.25, kneeL: 0.45, thighR: 0.85, kneeR: 1.95, hipsY: -0.32, torsoY: 0.2, torsoX: -0.12, torsoZ: -0.15 };

function poseRun(r: Rig, u: number, kickPhase: number) {
  // u: 0..1 through the run-up. kickPhase: 0..1 over the final wind-up.
  const ph = u * Math.PI * 2 * 2.6;
  const k = smooth(kickPhase);
  const leg = (phase: number) => ({ thigh: Math.sin(phase) * 0.75, knee: 0.15 + 1.3 * Math.max(0, Math.sin(phase - 0.45)) });
  const l = leg(ph);
  const rr = leg(ph + Math.PI);
  r.legL.rotation.x = L(l.thigh, WIND.thighL, k);
  r.kneeL.rotation.x = L(l.knee, WIND.kneeL, k);
  r.legR.rotation.x = L(rr.thigh, WIND.thighR, k);
  r.kneeR.rotation.x = L(rr.knee, WIND.kneeR, k);
  // Toe-off as each foot leaves the ground; the kicking foot points its toe for the strike.
  r.ankleL.rotation.x = L(0.45 * Math.max(0, Math.sin(ph)), -0.1, k);
  r.ankleR.rotation.x = L(0.45 * Math.max(0, Math.sin(ph + Math.PI)), 0.6, k);
  // Hips and shoulders twist against each other; the head stays steady.
  r.hips.rotation.y = L(Math.sin(ph) * 0.16, WIND.hipsY, k);
  r.torso.rotation.y = L(-Math.sin(ph) * 0.22, WIND.torsoY, k);
  r.torso.rotation.x = L(0.2, WIND.torsoX, k);
  r.torso.rotation.z = L(0, WIND.torsoZ, k);
  r.head.rotation.y = L(Math.sin(ph) * 0.08, -0.1, k);
  r.head.rotation.x = L(-0.12, 0.12, k);
  // Arms pump with bent elbows, then fling out for balance.
  r.armL.rotation.set(L(-Math.sin(ph) * 0.65, -0.35, k), 0, L(0.12, 1.25, k));
  r.armR.rotation.set(L(-Math.sin(ph + Math.PI) * 0.65, 0.5, k), 0, L(-0.12, -0.55, k));
  r.elbowL.rotation.x = L(-1.25, -0.45, k);
  r.elbowR.rotation.x = L(-1.25, -0.6, k);
  r.hips.position.y = r.hipY - L(0.035 - Math.abs(Math.cos(ph)) * 0.055, 0.06, k);
}

/** A skill move on top of the run: what you see matches the name that comes up. t in seconds. */
function poseSkill(r: Rig, name: string, t: number, side: number) {
  const k = Math.min(1, t / SKILL_TIME);
  const bell = Math.sin(Math.PI * k);
  switch (name) {
    case 'BODY FEINT!': {
      // Drop the shoulder one way, go the other.
      const lean = k < 0.5 ? -side * 0.7 * Math.sin((Math.PI * k) / 0.5) : side * 0.4 * Math.sin((Math.PI * (k - 0.5)) / 0.5);
      r.torso.rotation.z = lean;
      r.hips.rotation.z = -lean * 0.5;
      // The step that sells it.
      (side > 0 ? r.legR : r.legL).rotation.z = -lean * 0.8;
      r.head.rotation.z = lean * 0.4;
      r.armL.rotation.z = 0.6 + lean;
      r.armR.rotation.z = -0.6 + lean;
      r.legL.rotation.x *= 0.4;
      r.legR.rotation.x *= 0.4;
      break;
    }
    case 'STEP-OVER!': {
      // The leg circles round the front of the ball.
      const a = Math.min(1, k / 0.6) * Math.PI * 2;
      const leg = side > 0 ? r.legL : r.legR;
      leg.rotation.x = -0.5 * Math.sin(a) - 0.2;
      leg.rotation.z = -side * 0.55 * Math.sin(a / 2);
      (side > 0 ? r.kneeL : r.kneeR).rotation.x = 0.7 * Math.sin(a / 2);
      r.torso.rotation.z = side * 0.25 * bell;
      r.armL.rotation.z = 0.7;
      r.armR.rotation.z = -0.7;
      break;
    }
    case 'DRAG-BACK!': {
      // Sole on the ball, rolled back, then turned away.
      const pull = Math.min(1, k / 0.45);
      r.legR.rotation.x = k < 0.45 ? -0.7 + pull * 0.9 : 0.2 * (1 - k);
      r.kneeR.rotation.x = k < 0.45 ? 0.2 : 0.6;
      r.ankleR.rotation.x = -0.5 * bell;
      r.torso.rotation.x = -0.15 * bell;
      r.root.rotation.y += side * 0.9 * Math.max(0, (k - 0.45) / 0.55);
      break;
    }
    case 'ROULETTE!':
      // A full spin over the ball.
      r.root.rotation.y += -side * Math.PI * 2 * (k * k * (3 - 2 * k));
      r.armL.rotation.z = 0.9;
      r.armR.rotation.z = -0.9;
      r.legL.rotation.x *= 0.3;
      r.legR.rotation.x *= 0.3;
      break;
    case 'ELASTICO!': {
      // Outside of the foot out, inside of the foot snapped back.
      const flick = k < 0.35 ? k / 0.35 : 1 - (k - 0.35) / 0.65;
      r.legR.rotation.z = -side * 0.6 * flick;
      r.legR.rotation.x = -0.35;
      r.kneeR.rotation.x = 0.3;
      r.torso.rotation.z = side * 0.2 * flick;
      break;
    }
    case 'NUTMEG!':
      // A little poke and a hop after it.
      r.legR.rotation.x = k < 0.25 ? -0.9 * (k / 0.25) : -0.9 * (1 - (k - 0.25) / 0.75);
      r.hips.position.y += 0.06 * bell;
      break;
  }
}

function poseStrike(r: Rig, ft: number) {
  // ft: seconds after contact. The thigh drives through first, the knee snaps straight a beat later.
  const a = smooth(clamp01(ft / 0.16));
  const snap = smooth(clamp01((ft - 0.03) / 0.12));
  const back = smooth(clamp01((ft - 0.45) / 0.6));
  r.legR.rotation.x = L(L(WIND.thighR, -1.45, a), 0, back);
  r.kneeR.rotation.x = L(L(WIND.kneeR, 0.08, snap), 0.08, back);
  r.legL.rotation.x = L(WIND.thighL, 0, back);
  r.kneeL.rotation.x = L(L(WIND.kneeL, 0.2, a), 0.06, back);
  r.ankleR.rotation.x = L(0.6, 0, back);
  r.ankleL.rotation.x = L(L(-0.1, 0.35, a), 0, back); // up on the toes of the standing foot
  r.hips.rotation.y = L(L(WIND.hipsY, 0.45, a), 0, back);
  r.torso.rotation.y = L(L(WIND.torsoY, -0.35, a), 0, back);
  r.torso.rotation.x = L(L(WIND.torsoX, 0.1, a), 0.04, back);
  r.torso.rotation.z = L(WIND.torsoZ, 0, back);
  r.head.rotation.x = L(L(0.12, -0.15, a), 0, back); // eyes on the ball, then up to watch it
  r.armL.rotation.set(L(L(-0.35, -0.8, a), 0, back), 0, L(L(1.25, 0.7, a), 0.12, back));
  r.armR.rotation.set(L(L(0.5, 0.2, a), 0, back), 0, L(L(-0.55, -0.95, a), -0.12, back));
  r.elbowL.rotation.x = L(-0.45, -0.25, back);
  r.elbowR.rotation.x = L(-0.6, -0.25, back);
  // A little hop off the standing foot as the body follows through.
  const hop = Math.sin(clamp01((ft - 0.05) / 0.35) * Math.PI) * 0.05;
  r.hips.position.y = r.hipY - L(0.06, 0, back) + hop * (1 - back);
}

export function Taker() {
  const look = useHeroLook();
  const rig = useMemo(() => buildCharacter(look), [look]);
  useEffect(() => () => disposeRig(rig), [rig]);
  const blob = useMemo(() => makeBlob(1.1), []);
  const star = useMemo(() => makeStar(), []);
  useEffect(() => {
    rig.root.add(star);
    return () => void rig.root.remove(star);
  }, [rig, star]);
  useFrame((_, dt) => {
    const s = useGame.getState();
    // Only in the wide view of a move; on a shot the camera is already behind you.
    star.visible = !!s.cast?.hero.you && !!s.match && s.setup.receive === 'control';
    star.rotation.y += dt * 2.5;
    // Headers/volleys: you're one of the movers, not standing over a dead ball.
    // Hidden for the close-up of the ball (the camera is where he's standing).
    const show = s.setup.controls !== 'timing' && s.phase !== 'celebrate' && s.phase !== 'contact' && !engineView();
    rig.root.visible = show;
    blob.visible = show;
    if (!show) return;
    const B = s.setup.ball;
    const runup = s.setup.runup || RUNUP;
    const f = yawDir(s.setup.toGoal, s.yaw);
    const right = new THREE.Vector3(-f.z, 0, f.x);
    const fv = new THREE.Vector3(f.x, 0, f.z);
    // Set pieces: a proper run-up. Open play: one touch and shoot.
    const short = runup < 0.5;
    const start = new THREE.Vector3(B.x, 0, B.z).addScaledVector(fv, short ? -0.8 : -1.9).addScaledVector(right, short ? -0.35 : -0.8);
    const plant = new THREE.Vector3(B.x, 0, B.z).addScaledVector(fv, -0.32).addScaledVector(right, -0.3);
    resetPose(rig);
    let pos = start;
    let face = new THREE.Vector3(B.x - start.x, 0, B.z - start.z).normalize();
    if (s.phase === 'aim' && live.dribbleFrom) {
      // Carrying it after the pass: run from where he took it.
      const k = Math.min(1, live.dribbleT / DRIBBLE);
      const d = live.dribbleFrom;
      const from = new THREE.Vector3(d.x, 0, d.z).addScaledVector(fv, -0.6);
      pos = from.lerp(start, k);
      face = new THREE.Vector3(B.x - d.x, 0, B.z - d.z).normalize();
      poseRun(rig, (live.dribbleT * 0.7) % 1, 0);
    } else if (s.phase === 'aim' || s.phase === 'power') {
      poseSet(rig, live.clock, s.phase === 'power' ? 1 : 0);
    } else if (s.phase === 'runup') {
      const u = Math.min(1, live.runT / runup);
      const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      pos = start.clone().lerp(plant, e);
      face = face.lerp(fv, smooth(Math.max(0, (u - 0.5) / 0.5))).normalize();
      poseRun(rig, u, Math.max(0, (u - 0.68) / 0.32));
    } else {
      const ft = live.t;
      pos = plant.clone().addScaledVector(fv, Math.min(0.5, ft * 0.6));
      face = fv;
      poseStrike(rig, ft);
    }
    rig.root.position.copy(pos);
    rig.root.rotation.y = Math.atan2(face.x, face.z);
    blob.position.set(pos.x, 0.015, pos.z);
  });
  return (
    <group>
      <primitive object={rig.root} />
      <primitive object={blob} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Wall

export function Wall() {
  const kickNo = useGame((s) => s.kickNo);
  const setup = useGame((s) => s.setup);
  const opp = useGame((s) => s.kits.opp);
  const rigs = useMemo(() => {
    return setup.wall.players.map((_, i) => buildCharacter(randomLook(setup.seed * 31 + i * 7919, opp)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kickNo, setup, opp]);
  const blobs = useMemo(() => rigs.map(() => makeBlob(1)), [rigs]);
  useEffect(() => () => rigs.forEach(disposeRig), [rigs]);

  useFrame(() => {
    const s = useGame.getState();
    const t = shotTime();
    const h = t === null || !s.record ? 0 : wallAt(s.record, t);
    const w = s.setup.wall;
    const k = Math.min(1, h / Math.max(0.01, w.jumpH));
    rigs.forEach((r, i) => {
      const p = w.players[i];
      const jumps = w.jumps[i];
      resetPose(r);
      r.root.position.set(p.x, jumps ? h : 0, p.z);
      r.root.rotation.y = Math.atan2(-w.fwd.x, -w.fwd.z);
      // Hands protecting, knees tucking as they jump.
      r.armL.rotation.set(-0.35, 0, -0.32);
      r.armR.rotation.set(-0.35, 0, 0.32);
      r.elbowL.rotation.x = -0.5;
      r.elbowR.rotation.x = -0.5;
      if (jumps) {
        r.legL.rotation.x = r.legR.rotation.x = -0.35 * k;
        r.kneeL.rotation.x = r.kneeR.rotation.x = 0.7 * k;
      } else if (t !== null) {
        // The one who stays down turns his face away.
        const f = Math.min(1, Math.max(0, (t - w.jumpStart) / 0.15)) * (1 - Math.min(1, Math.max(0, (t - 0.9) / 0.4)));
        r.torso.rotation.y = 0.55 * f;
        r.head.rotation.y = 0.7 * f;
        r.head.rotation.x = 0.3 * f;
        r.hips.position.y = r.hipY - 0.06 * f;
        r.kneeL.rotation.x = r.kneeR.rotation.x = 0.25 * f;
        r.legL.rotation.x = r.legR.rotation.x = -0.12 * f;
      }
      if (t === null) {
        r.hips.position.y = r.hipY + Math.sin(live.clock * 3 + i * 1.7) * 0.01;
        r.head.rotation.y = Math.sin(live.clock * 0.7 + i) * 0.15;
      }
      blobs[i].position.set(p.x, 0.015, p.z);
      blobs[i].scale.setScalar(jumps ? 0.9 - h * 0.6 : 0.9);
    });
  });
  return (
    <group>
      {rigs.map((r, i) => (
        <group key={i}>
          <primitive object={r.root} />
          <primitive object={blobs[i]} />
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Keeper

export function Keeper() {
  const gk = useGame((s) => s.kits.oppKeeper);
  const rig = useMemo(() => buildCharacter(randomLook(4242, gk, { keeper: true })), [gk]);
  useEffect(() => () => disposeRig(rig), [rig]);
  const blob = useMemo(() => makeBlob(1.3), []);
  const k = useMemo(() => new Array(8).fill(0), []);
  const ballOut = useMemo(() => [0, 0, 0], []);

  useFrame(() => {
    const hide = engineView();
    rig.root.visible = !hide;
    blob.visible = !hide;
    if (hide) return;
    const s = useGame.getState();
    const t = shotTime();
    const ks = s.setup.keeper;
    resetPose(rig);
    rig.root.quaternion.identity();
    rig.root.scale.setScalar(1);
    let mode = 0;
    let p = 0;
    if (t !== null && s.record) {
      keeperAt(s.record, t, k);
      mode = k[7];
      p = k[6];
    } else {
      // Pre-strike: shuffle on the line (or, one-on-one, come rushing out to close the angle).
      const settle = s.phase === 'runup' ? Math.max(0, 1 - live.runT / ((s.setup.runup || RUNUP) * 0.8)) : 1;
      const at = s.setup.rush ? rushKeeperAt(s.setup, live.aimT) : { x0: ks.x0, z: ks.z };
      k[0] = at.x0 + (s.setup.rush ? 0 : Math.sin(live.clock * 1.6) * 0.18 * settle);
      k[1] = 0;
      k[2] = at.z;
      k[3] = k[0];
      k[4] = 1.9;
      k[5] = at.z;
    }
    const F = new THREE.Vector3(k[0], k[1], k[2]);
    const H = new THREE.Vector3(k[3], k[4], k[5]);
    const A = H.clone().sub(F);
    const L = A.length();
    if (mode === 1 && L > 1.5) {
      // Full-stretch dive: body along feet -> hands, arms overhead.
      const e = Math.min(1, p * 1.8);
      tmpQ.setFromUnitVectors(UP, A.clone().normalize());
      rig.root.position.copy(F);
      rig.root.quaternion.slerpQuaternions(new THREE.Quaternion(), tmpQ, Math.min(1, p * 2.5));
      rig.root.scale.set(1, THREE.MathUtils.clamp(L / 1.95, 0.85, 1.15), 1);
      rig.armL.rotation.z = (Math.PI - 0.2) * e;
      rig.armR.rotation.z = -(Math.PI - 0.2) * e;
      rig.legL.rotation.z = 0.12;
      rig.legR.rotation.z = -0.12;
      rig.kneeL.rotation.x = 0.3 * (1 - e);
      rig.kneeR.rotation.x = 0.3 * (1 - e);
    } else {
      rig.root.position.copy(F);
      // Ready stance.
      rig.hips.position.y = rig.hipY - 0.1;
      rig.legL.rotation.set(-0.35, 0, 0.18);
      rig.legR.rotation.set(-0.35, 0, -0.18);
      rig.kneeL.rotation.x = rig.kneeR.rotation.x = 0.65;
      rig.torso.rotation.x = 0.3;
      rig.armL.rotation.set(-0.5, 0, 0.55);
      rig.armR.rotation.set(-0.5, 0, -0.55);
      rig.elbowL.rotation.x = rig.elbowR.rotation.x = -0.6;
      if (mode === 1) {
        // Short reach / catch: arms toward the hands target.
        const reach = Math.atan2(H.y - (F.y + 1.4), Math.max(0.2, Math.abs(H.x - F.x)));
        rig.armL.rotation.set(-1.4 - reach, 0, 0.2);
        rig.armR.rotation.set(-1.4 - reach, 0, -0.2);
        rig.hips.position.y = rig.hipY - 0.05;
        rig.torso.rotation.x = 0.1;
      }
      if (t !== null && s.record) {
        ballAt(s.record, t, ballOut);
        rig.head.rotation.y = THREE.MathUtils.clamp(Math.atan2(ballOut[0] - F.x, ballOut[2] - F.z), -1, 1);
      }
    }
    blob.position.set((F.x + H.x) / 2, 0.015, F.z);
    blob.scale.set(1.1 + Math.abs(A.x) * 0.6, 1, 1.1);
  });
  return (
    <group>
      <primitive object={rig.root} />
      <primitive object={blob} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Ball trail: sampled straight from the deterministic record, so it is
// identical live and in the replay and keeps its length in slow motion.

export function BallTrail() {
  const N = 26;
  const SPAN = 0.32; // seconds of history
  const { mesh, pos, col } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(N * 2 * 3);
    const col = new Float32Array(N * 2 * 4);
    const idx: number[] = [];
    for (let i = 0; i < N - 1; i++) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    geo.setIndex(idx);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return { mesh, pos, col };
  }, []);
  const p = useMemo(() => [0, 0, 0], []);
  const q = useMemo(() => [0, 0, 0], []);
  const a = useMemo(() => new THREE.Vector3(), []);
  const d = useMemo(() => new THREE.Vector3(), []);
  const side = useMemo(() => new THREE.Vector3(), []);
  const toCam = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }) => {
    const s = useGame.getState();
    const t = shotTime();
    if (t === null || !s.record || t <= 0.01) {
      mesh.visible = false;
      return;
    }
    mesh.visible = true;
    const rec = s.record;
    const tier = rec.result.tier;
    const hot = tier === 'topbins' || tier === 'screamer';
    // A perfect strike (drag controls) leaves a fat golden trail.
    const glow = rec.launch.perfect && s.setup.controls === 'drag';
    // Fade the trail once the ball is dying.
    const fade = Math.max(0, Math.min(1, (rec.launch.speed - 8) / 10)) * Math.max(0, 1 - Math.max(0, t - (rec.result.goalT ?? rec.result.revealT)) * 2);
    for (let i = 0; i < N; i++) {
      const ti = Math.max(0, t - (i / (N - 1)) * SPAN);
      ballAt(rec, ti, p);
      ballAt(rec, Math.max(0, ti - 0.01), q);
      a.set(p[0], p[1], p[2]);
      d.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      toCam.copy(camera.position).sub(a);
      side.crossVectors(d, toCam).normalize();
      const w = (glow ? 0.17 : 0.09) * (1 - i / N);
      pos[i * 6] = a.x + side.x * w;
      pos[i * 6 + 1] = a.y + side.y * w;
      pos[i * 6 + 2] = a.z + side.z * w;
      pos[i * 6 + 3] = a.x - side.x * w;
      pos[i * 6 + 4] = a.y - side.y * w;
      pos[i * 6 + 5] = a.z - side.z * w;
      const alpha = (1 - i / N) * (glow ? 0.95 : 0.75) * fade;
      for (let k = 0; k < 2; k++) {
        const o = (i * 2 + k) * 4;
        col[o] = 1;
        col[o + 1] = glow ? 0.86 - (i / N) * 0.3 : hot ? 0.95 - (i / N) * 0.6 : 1;
        col[o + 2] = glow ? 0.25 - (i / N) * 0.2 : hot ? 0.6 - (i / N) * 0.5 : 1;
        col[o + 3] = alpha;
      }
    }
    mesh.geometry.attributes.position.needsUpdate = true;
    mesh.geometry.attributes.color.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}

// ---------------------------------------------------------------------------
// Movers: defenders, teammates, the crosser, and you when meeting a cross.

const tmpBall = [0, 0, 0];

function poseIdle(r: Rig, t: number, crouch: number) {
  r.hips.position.y = r.hipY - 0.05 * crouch + Math.sin(t * 2.4) * 0.008;
  r.legL.rotation.x = r.legR.rotation.x = -0.18 * crouch;
  r.kneeL.rotation.x = r.kneeR.rotation.x = 0.4 * crouch;
  r.torso.rotation.x = 0.18 * crouch;
  r.armL.rotation.set(-0.2 * crouch, 0, 0.18 + 0.2 * crouch);
  r.armR.rotation.set(-0.2 * crouch, 0, -0.18 - 0.2 * crouch);
  r.elbowL.rotation.x = r.elbowR.rotation.x = -0.3 - 0.3 * crouch;
}

function poseHeader(r: Rig, ft: number) {
  // Leap, arms up for balance, then snap the head through the ball.
  r.legL.rotation.x = -0.35;
  r.legR.rotation.x = 0.25;
  r.kneeL.rotation.x = 0.9;
  r.kneeR.rotation.x = 1.2;
  r.ankleL.rotation.x = r.ankleR.rotation.x = 0.5;
  r.armL.rotation.set(-0.7, 0, 1.0);
  r.armR.rotation.set(-0.7, 0, -1.0);
  r.elbowL.rotation.x = r.elbowR.rotation.x = -0.9;
  const snap = clamp01((ft + 0.05) / 0.12);
  r.torso.rotation.x = L(-0.35, 0.3, snap);
  r.head.rotation.x = L(-0.35, 0.45, snap);
}

function poseTackle(r: Rig) {
  r.hips.position.y = r.hipY - 0.55;
  r.torso.rotation.x = -0.7;
  r.legR.rotation.x = -1.35;
  r.kneeR.rotation.x = 0.1;
  r.legL.rotation.x = -0.4;
  r.kneeL.rotation.x = 1.4;
  r.armL.rotation.set(-0.3, 0, 1.1);
  r.armR.rotation.set(0.6, 0, -0.5);
}

export function Movers() {
  const kickNo = useGame((s) => s.kickNo);
  const setup = useGame((s) => s.setup);
  const hero = useHeroLook();
  const kits = useGame((s) => s.kits);
  const cast = useGame((s) => s.cast);
  const mine = useProfile((s) => s.look);
  // Characters are cached by who they are, so in a passage the same player carries on from touch
  // to touch (same face, same number) and nobody is rebuilt.
  const cache = useRef(new Map<string, Rig>());
  const rigs = useMemo(
    () => {
      let k = 0;
      const kitKey = `${kits.mine.primary}/${kits.opp.primary}`;
      const used = new Set<string>();
      const list = setup.movers.map((m, i) => {
        let key: string;
        let make: () => Rig;
        if (m.role === 'hero') {
          key = `hero:${setup.seed}:${kickNo}`;
          make = () => buildCharacter(hero);
        } else if (m.id !== undefined && m.look !== undefined) {
          const ours = m.role !== 'def';
          key = `p${m.id}:${m.look}:${m.num}:${m.you ? 'you' : ''}:${kitKey}`;
          make = () => {
            const look = ours ? (m.you ? inKit(mine, kits.mine) : randomLook(m.look!, kits.mine, { number: m.num })) : randomLook(m.look!, kits.opp, { number: m.num });
            const rig = buildCharacter(look);
            if (m.you) rig.root.add(makeStar());
            return rig;
          };
        } else if (m.role === 'mate' && cast && cast.mates[k]) {
          const p = cast.mates[k++];
          key = `cast:${setup.seed}:${kickNo}:${i}`;
          make = () => {
            const rig = buildCharacter(lookFor(p, mine, kits.mine));
            if (p.you) rig.root.add(makeStar());
            return rig;
          };
        } else {
          key = `gen:${setup.seed}:${kickNo}:${i}`;
          make = () => buildCharacter(randomLook(setup.seed * 17 + i * 101, m.role === 'def' ? kits.opp : kits.mine));
        }
        used.add(key);
        let rig = cache.current.get(key);
        if (!rig) {
          rig = make();
          cache.current.set(key, rig);
        }
        return rig;
      });
      // Let go of anyone who's left the pitch.
      for (const [key, rig] of cache.current)
        if (!used.has(key)) {
          disposeRig(rig);
          cache.current.delete(key);
        }
      return list;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [kickNo, setup, hero, kits, cast, mine],
  );
  const blobs = useMemo(() => rigs.map(() => makeBlob(1)), [rigs]);
  useEffect(
    () => () => {
      for (const rig of cache.current.values()) disposeRig(rig);
      cache.current.clear();
    },
    [],
  );
  const frame = useMemo(() => new Array(MOVER_STRIDE).fill(0), []);

  useFrame(() => {
    if (engineView()) {
      rigs.forEach((r, i) => {
        r.root.visible = false;
        blobs[i].visible = false;
      });
      return;
    }
    blobs.forEach((b) => (b.visible = true));
    const s = useGame.getState();
    const t = shotTime();
    const rec = s.record;
    const nm = setup.movers.length;
    if (t !== null && rec) ballAt(rec, t, tmpBall);
    else {
      tmpBall[0] = s.setup.ball.x;
      tmpBall[1] = s.setup.ball.y;
      tmpBall[2] = s.setup.ball.z;
    }
    rigs.forEach((r, i) => {
      const m = setup.movers[i];
      r.root.visible = !(m.role === 'hero' && s.phase === 'celebrate');
      let x: number;
      let y = 0;
      let z: number;
      let face: number;
      let running: boolean;
      let act: number = ACT.none;
      if (t === null || !rec) {
        const p = moverAt(m, 0, m.pre ? live.aimT : 0);
        x = p.x;
        z = p.z;
        face = p.face;
        running = p.running;
        // During the carry after a pass: glide from where the last touch left him.
        const g = live.dribbleFrom && live.glideFrom && m.id !== undefined ? live.glideFrom.get(m.id) : undefined;
        if (g) {
          const k = Math.min(1, live.dribbleT / DRIBBLE);
          const e = k * k * (3 - 2 * k);
          if (Math.hypot(p.x - g.x, p.z - g.z) > 0.15 && k < 1) {
            face = Math.atan2(p.x - g.x, p.z - g.z);
            running = true;
          }
          x = g.x + (p.x - g.x) * e;
          z = g.z + (p.z - g.z) * e;
        }
      } else {
        // Interpolate the recorded track.
        const f = Math.max(0, Math.min(rec.frames - 1, t * rec.fps));
        const i0 = Math.floor(f);
        const i1 = Math.min(rec.frames - 1, i0 + 1);
        const a = f - i0;
        for (let k = 0; k < MOVER_STRIDE; k++) {
          const v0 = rec.movers[(i0 * nm + i) * MOVER_STRIDE + k];
          const v1 = rec.movers[(i1 * nm + i) * MOVER_STRIDE + k];
          frame[k] = k === 3 ? v0 : v0 * (1 - a) + v1 * a;
        }
        x = frame[0];
        y = frame[1];
        z = frame[2];
        face = frame[3];
        running = frame[4] > 0.5;
        act = rec.movers[(Math.round(f) * nm + i) * MOVER_STRIDE + 5];
      }
      // A goal: teammates race over to the scorer.
      if (s.phase === 'celebrate' && m.role === 'mate') {
        const k = Math.min(1, live.celebT / 1.7);
        const e = k * k * (3 - 2 * k);
        const ang = i * 2.1;
        const tx = celebState.pos.x + Math.sin(ang) * 1.5;
        const tz = celebState.pos.z + Math.cos(ang) * 1.5;
        x += (tx - x) * e;
        z += (tz - z) * e;
        running = k < 1;
        face = Math.atan2(celebState.pos.x - x, celebState.pos.z - z);
        act = ACT.none;
      }
      resetPose(r);
      // Who struck the ball, and when.
      const actT = m.role === 'crosser' ? 0 : rec && rec.result.contactBy === i ? rec.result.contactT : m.role === 'hero' ? live.tapT : -1;
      const ft = t !== null ? t - actT : -1;
      if (act === ACT.header) poseHeader(r, ft);
      else if (act === ACT.kick && t !== null) {
        if (ft < 0) poseRun(r, 1, clamp01(1 + ft / 0.2));
        else poseStrike(r, ft);
      } else if (act === ACT.tackle) poseTackle(r);
      else if (running) poseRun(r, (live.clock * 0.6 + i * 0.37) % 1, 0);
      else poseIdle(r, live.clock + i, m.role === 'def' ? 1 : 0.4);
      if (!running && act === ACT.none) face = Math.atan2(tmpBall[0] - x, tmpBall[2] - z);
      r.root.position.set(x, y, z);
      r.root.rotation.y = face;
      blobs[i].position.set(x, 0.015, z);
      blobs[i].scale.setScalar(0.9 - y * 0.5);
    });
  });
  return (
    <group>
      {rigs.map((r, i) => (
        <group key={r.root.uuid}>
          <primitive object={r.root} />
          <primitive object={blobs[i]} />
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// Run arrows: where each teammate is heading, shown while you pick your pass.

function writeArrow(pos: THREE.BufferAttribute, from: { x: number; z: number }, to: { x: number; z: number }) {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const L = Math.max(0.01, Math.hypot(dx, dz));
  const ux = dx / L;
  const uz = dz / L;
  const px = -uz;
  const pz = ux;
  const w = 0.22;
  const head = Math.min(1.6, L * 0.4);
  const bx = to.x - ux * head;
  const bz = to.z - uz * head;
  const y = 0.03;
  // Shaft (two triangles) and head (one).
  const v = [
    from.x + px * w, from.z + pz * w,
    from.x - px * w, from.z - pz * w,
    bx + px * w, bz + pz * w,
    from.x - px * w, from.z - pz * w,
    bx - px * w, bz - pz * w,
    bx + px * w, bz + pz * w,
    bx + px * w * 3, bz + pz * w * 3,
    bx - px * w * 3, bz - pz * w * 3,
    to.x, to.z,
  ];
  for (let i = 0; i < 9; i++) pos.setXYZ(i, v[i * 2], y, v[i * 2 + 1]);
  pos.needsUpdate = true;
}

/** Where each teammate is heading, from where he is now, while you pick your pass. */
export function RunArrows() {
  const setup = useGame((s) => s.setup);
  const cast = useGame((s) => s.cast);
  // Group and arrows built together: a memo can run twice, and a mesh can only have one parent.
  const { group, arrows } = useMemo(() => {
    const out: { mesh: THREE.Mesh; mover: (typeof setup.movers)[number] }[] = [];
    const grp = new THREE.Group();
    if (setup.receive !== 'control') return { group: grp, arrows: out };
    let k = 0;
    for (const m of setup.movers) {
      if (m.role !== 'mate') continue;
      const castYou = !!cast?.mates[k++]?.you;
      const you = m.you ?? castYou;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(27), 3));
      const mat = new THREE.MeshBasicMaterial({ color: you ? '#ffd400' : '#ffffff', transparent: true, opacity: you ? 0.85 : 0.6, depthWrite: false, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(g, mat);
      mesh.frustumCulled = false;
      grp.add(mesh);
      out.push({ mesh, mover: m });
    }
    return { group: grp, arrows: out };
  }, [setup, cast]);
  useEffect(
    () => () =>
      arrows.forEach(({ mesh }) => {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      }),
    [arrows],
  );
  useFrame(() => {
    const p = useGame.getState().phase;
    group.visible = (p === 'aim' || p === 'power') && !live.play;
    if (!group.visible) return;
    for (const { mesh, mover } of arrows) {
      const at = moverAt(mover, 0, mover.pre ? live.aimT : 0);
      const left = Math.hypot(mover.to.x - at.x, mover.to.z - at.z);
      // Start the arrow just ahead of his feet; drop it once he's arrived.
      mesh.visible = left > 1.2;
      if (!mesh.visible) continue;
      const s = 0.7 / left;
      writeArrow(mesh.geometry.getAttribute('position') as THREE.BufferAttribute, { x: at.x + (mover.to.x - at.x) * s, z: at.z + (mover.to.z - at.z) * s }, mover.to);
    }
  });
  return <primitive object={group} />;
}

// ---------------------------------------------------------------------------
// The pull-back arrow (drag controls): from the ball, the way it's going; longer = harder.

export const arrowLength = (power: number) => 1.2 + power * 8;

export function AimArrow() {
  const { mesh, pos } = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(9 * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.MeshBasicMaterial({ color: '#ffd400', transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    return { mesh, pos };
  }, []);
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    },
    [mesh],
  );
  useFrame(() => {
    const s = useGame.getState();
    mesh.visible = live.pulling && s.phase === 'aim' && s.setup.controls === 'drag';
    if (!mesh.visible) return;
    const B = s.setup.ball;
    const d = yawDir(s.setup.toGoal, live.pullYaw);
    const L = arrowLength(live.pullPower);
    const px = -d.z;
    const pz = d.x;
    const w = 0.28;
    const head = Math.min(1.4, L * 0.35);
    const sx = B.x + d.x * 0.35;
    const sz = B.z + d.z * 0.35;
    const tx = B.x + d.x * L;
    const tz = B.z + d.z * L;
    const bx = tx - d.x * head;
    const bz = tz - d.z * head;
    const y = 0.04;
    const v = [
      sx + px * w, sz + pz * w, sx - px * w, sz - pz * w, bx + px * w, bz + pz * w,
      sx - px * w, sz - pz * w, bx - px * w, bz - pz * w, bx + px * w, bz + pz * w,
      bx + px * w * 2.6, bz + pz * w * 2.6, bx - px * w * 2.6, bz - pz * w * 2.6, tx, tz,
    ];
    for (let i = 0; i < 9; i++) {
      pos[i * 3] = v[i * 2];
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = v[i * 2 + 1];
    }
    mesh.geometry.attributes.position.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}

// ---------------------------------------------------------------------------
// Open play: everyone in the match engine, drawn from its state every frame.

export function PlayView() {
  const kits = useGame((s) => s.kits);
  const mine = useProfile((s) => s.look);
  const cache = useRef(new Map<string, { rig: Rig; blob: THREE.Mesh; stride: number }>());
  const group = useMemo(() => new THREE.Group(), []);
  const ball = useMemo(() => new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 24, 16), new THREE.MeshLambertMaterial({ map: ballTexture() })), []);
  const ballBlob = useMemo(() => makeBlob(0.5), []);
  const ring = useMemo(() => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd400', transparent: true, opacity: 0.9, depthWrite: false }));
    m.renderOrder = 2;
    return m;
  }, []);
  useEffect(() => {
    group.add(ball, ballBlob, ring);
    return () => {
      for (const e of cache.current.values()) disposeRig(e.rig);
      cache.current.clear();
      ball.geometry.dispose();
      (ball.material as THREE.Material).dispose();
    };
  }, [group, ball, ballBlob, ring]);

  useFrame((_, dt) => {
    const play = live.play;
    const on = !!play && engineView();
    group.visible = on;
    if (!on || !play) return;
    const s = useGame.getState();
    const kitKey = `${kits.mine.primary}/${kits.opp.primary}/${kits.oppKeeper.primary}`;
    const used = new Set<string>();
    for (const p of play.players) {
      const key = `${p.id}:${p.look}:${p.num}:${p.you}:${kitKey}`;
      used.add(key);
      let e = cache.current.get(key);
      if (!e) {
        const look =
          p.side === 'gk'
            ? randomLook(p.look, kits.oppKeeper, { keeper: true })
            : p.side === 'us'
              ? p.you
                ? inKit(mine, kits.mine)
                : randomLook(p.look, kits.mine, { number: p.num })
              : randomLook(p.look, kits.opp, { number: p.num });
        const rig = buildCharacter(look);
        if (p.you) rig.root.add(makeStar());
        const blob = makeBlob(1);
        group.add(rig.root, blob);
        e = { rig, blob, stride: Math.random() };
        cache.current.set(key, e);
      }
      const r = e.rig;
      // Hidden for the close-up (the camera's where he's standing).
      r.root.visible = !(s.phase === 'contact' && p.id === play.owner);
      resetPose(r);
      const sp = Math.hypot(p.vx, p.vz);
      // While you decide, the match is a freeze-frame: everyone holds their pose mid-stride.
      const frozen = play.mode === 'decide';
      if (p.state === 'kick') poseStrike(r, p.stateT);
      else if (p.state === 'tackle') poseTackle(r);
      else if (sp > 0.6 || p.state === 'dribble') {
        // A believable cadence: about two strides a second flat out, a jog with the ball.
        if (!frozen) e.stride = (e.stride + (Math.max(sp, 1.5) * dt) / 8) % 1;
        poseRun(r, e.stride, 0);
      } else poseIdle(r, (frozen ? play.t : live.clock) + p.id, p.side === 'us' ? 0.4 : 1);
      if (p.state === 'beaten') r.root.rotation.z = Math.sin(p.stateT * 9) * 0.12;
      else r.root.rotation.z = 0;
      r.root.position.set(p.x, 0, p.z);
      r.root.rotation.y = p.face;
      if (p.skill) poseSkill(r, p.skill.name, p.skill.t, p.skill.side);
      r.view?.update();
      e.blob.position.set(p.x, 0.015, p.z);
    }
    for (const [key, e] of cache.current)
      if (!used.has(key)) {
        group.remove(e.rig.root, e.blob);
        disposeRig(e.rig);
        cache.current.delete(key);
      }
    // The ball, rolling with its pace.
    const b = play.ball;
    ball.position.set(b.p.x, b.p.y, b.p.z);
    const v = play.mode === 'decide' ? 0 : Math.hypot(b.v.x, b.v.z);
    if (v > 0.05) {
      tmpV.set(b.v.z / v, 0, -b.v.x / v);
      tmpQ.setFromAxisAngle(tmpV, (v * dt) / BALL_R);
      ball.quaternion.premultiply(tmpQ);
    }
    ballBlob.position.set(b.p.x, 0.015, b.p.z);
    // Whose call it is.
    const c = play.owner >= 0 ? play.players.find((q) => q.id === play.owner) : null;
    ring.visible = !!c && s.phase === 'aim';
    if (c) ring.position.set(c.x, 0.03, c.z);
    ring.scale.setScalar(1 + Math.sin(live.clock * 6) * 0.06);
  });
  return <primitive object={group} />;
}
