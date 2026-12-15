import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { live } from '../game/live';
import { ballAt } from '../game/playback';
import { useProfile } from '../game/profile';
import { useGame } from '../game/store';
import { buildCharacter, disposeRig, resetPose, Rig } from './character';

// Goal celebrations: you peel away toward the stand behind the goal and do your thing.

export type CelebrationId = 'slide' | 'aeroplane' | 'badge' | 'shush';
export const CELEBRATIONS: { id: CelebrationId; name: string }[] = [
  { id: 'slide', name: 'Knee slide' },
  { id: 'aeroplane', name: 'Aeroplane' },
  { id: 'badge', name: 'Badge kiss' },
  { id: 'shush', name: 'The shush' },
];
export const CELEBRATE_SECONDS = 3.4;

const L = THREE.MathUtils.lerp;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => x * x * (3 - 2 * x);

/** Where the celebration starts/ends: from your shot toward the near corner of the stand. */
export function celebrationPath() {
  const s = useGame.getState();
  const rec = s.record;
  const side = (rec?.result.crossing?.x ?? s.setup.ball.x) >= 0 ? 1 : -1;
  const from = new THREE.Vector3(side * 6, 0, 10);
  if (rec && rec.result.contactT >= 0) {
    const b = ballAt(rec, rec.result.contactT, [0, 0, 0]);
    from.set(b[0], 0, Math.max(6, b[2]));
  }
  const to = new THREE.Vector3(side * 14, 0, -2.6);
  return { from, to, side };
}

function runPose(r: Rig, t: number, armsOut = 0) {
  const ph = t * Math.PI * 2 * 2.4;
  const s = Math.sin(ph);
  r.legL.rotation.x = s * 0.8;
  r.legR.rotation.x = -s * 0.8;
  r.kneeL.rotation.x = 0.2 + 1.2 * Math.max(0, Math.sin(ph - 0.45));
  r.kneeR.rotation.x = 0.2 + 1.2 * Math.max(0, Math.sin(ph + Math.PI - 0.45));
  r.torso.rotation.x = 0.15;
  r.armL.rotation.set(L(-s * 0.7, 0, armsOut), 0, L(0.15, 1.45, armsOut));
  r.armR.rotation.set(L(s * 0.7, 0, armsOut), 0, L(-0.15, -1.45, armsOut));
  r.elbowL.rotation.x = r.elbowR.rotation.x = L(-1.2, -0.05, armsOut);
  r.hips.position.y = r.hipY - 0.03 + Math.abs(Math.cos(ph)) * 0.05;
}

function pose(r: Rig, id: CelebrationId, t: number, from: THREE.Vector3, to: THREE.Vector3, camAt: THREE.Vector3) {
  resetPose(r);
  const dir = to.clone().sub(from);
  const runEnd = id === 'aeroplane' ? 2.6 : 1.5;
  const u = clamp01(t / runEnd);
  const pos = from.clone().addScaledVector(dir, id === 'slide' ? smooth(clamp01(t / 2.4)) : 1 - (1 - u) ** 2);
  let face = Math.atan2(dir.x, dir.z);
  if (id === 'aeroplane') {
    // Swoop in an S with the arms out, banking into the turns.
    const bank = Math.sin(t * 2.6);
    pos.x += bank * 1.4 * (1 - u);
    face += bank * 0.4;
    runPose(r, t, 1);
    r.body.rotation.z = bank * 0.35;
    if (t > runEnd) {
      // Arrive, arms still out, soaking it in.
      resetPose(r);
      r.armL.rotation.z = 1.5;
      r.armR.rotation.z = -1.5;
      r.head.rotation.x = -0.35;
      r.torso.rotation.x = -0.15;
    }
  } else if (id === 'slide') {
    if (t < 1.0) runPose(r, t);
    else {
      // Drop onto the knees and slide, leaning back, arms flung out.
      const k = smooth(clamp01((t - 1.0) / 0.25));
      r.hips.position.y = L(r.hipY, 0.5, k);
      r.legL.rotation.x = r.legR.rotation.x = L(0, -0.15, k);
      r.kneeL.rotation.x = r.kneeR.rotation.x = L(0.4, 1.65, k);
      r.legL.rotation.z = 0.12;
      r.legR.rotation.z = -0.12;
      r.torso.rotation.x = L(0.1, -0.55, k);
      r.head.rotation.x = -0.45 * k;
      r.armL.rotation.set(-0.6 * k, 0, 2.1 * k);
      r.armR.rotation.set(-0.6 * k, 0, -2.1 * k);
    }
  } else {
    if (t < runEnd) runPose(r, t);
    else {
      // Stop, turn to the camera.
      const k = smooth(clamp01((t - runEnd) / 0.35));
      const toCam = Math.atan2(camAt.x - pos.x, camAt.z - pos.z);
      face = L(face, toCam, k);
      const pt = t - runEnd;
      if (id === 'badge') {
        // Grab the badge, kiss it, then both arms to the sky.
        const sky = smooth(clamp01((pt - 1.1) / 0.3));
        r.armL.rotation.set(L(-1.1 * k, -2.9, sky), 0, L(0.55 * k, 0.25, sky));
        r.elbowL.rotation.x = L(-1.7 * k, 0, sky);
        r.armR.rotation.set(L(0, -2.9, sky), 0, L(-0.15, -0.25, sky));
        r.head.rotation.x = L(0.45 * k * (pt < 1.1 ? 1 : 0), -0.4, sky);
      } else {
        // Finger to the lips.
        r.armR.rotation.set(-2.0 * k, 0, 0.35 * k);
        r.elbowR.rotation.x = -2.15 * k;
        r.armL.rotation.set(0, 0, 0.6 * k);
        r.head.rotation.x = 0.1 * k;
        r.head.rotation.z = 0.15 * k;
      }
    }
  }
  r.root.position.copy(pos);
  r.root.rotation.y = face;
  return pos;
}

/** Camera for the celebration: behind and inside him, the stand behind the goal in the background. */
export function celebrationCamera(t: number, heroPos: THREE.Vector3, side: number, outPos: THREE.Vector3, outLook: THREE.Vector3) {
  outPos.set(heroPos.x - side * 2.6, 1.55, heroPos.z + 3.4 - Math.min(1, t / 2) * 0.8);
  outLook.set(heroPos.x + side * 0.6, 1.05, heroPos.z - 1.2);
}

export const celebState = { pos: new THREE.Vector3(), side: 1, id: 'slide' as CelebrationId };

export function Celebration() {
  const look = useProfile((s) => s.look);
  const choice = useProfile((s) => s.celebration);
  const kit = useGame((s) => s.kits.mine);
  const rig = useMemo(() => buildCharacter({ ...look, kit: { ...kit, number: look.kit.number } }), [look, kit]);
  useEffect(() => () => disposeRig(rig), [rig]);
  const camAt = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    const s = useGame.getState();
    const on = s.phase === 'celebrate';
    rig.root.visible = on;
    if (!on) return;
    live.celebT += Math.min(dt, 1 / 20);
    if (live.celebT < 0.02) {
      const ids = ['slide', 'aeroplane', 'badge', 'shush'] as CelebrationId[];
      celebState.id = choice === 'random' ? ids[Math.floor(Math.random() * ids.length)] : choice;
    }
    const { from, to, side } = celebrationPath();
    celebState.side = side;
    camAt.set(from.x - side * 2.6, 1.5, from.z + 3);
    celebState.pos.copy(pose(rig, celebState.id, live.celebT, from, to, camAt));
    live.excite = 1;
  });
  return <primitive object={rig.root} />;
}
