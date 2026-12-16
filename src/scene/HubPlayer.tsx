import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGame } from '../game/store';
import { useProfile } from '../game/profile';
import { BALL_R } from '../sim/constants';
import { inKit, makeBlob } from './Actors';
import { buildCharacter, disposeRig, resetPose } from './character';
import { ballTexture } from './textures';

// The career hub: you, in your club's kit, standing in the centre circle with a ball,
// the far stand behind you. The camera for this lives in CameraRig (HUB_*).

export const HUB_SPOT = new THREE.Vector3(0, 0, 46);
/** Camera: in front of you, a touch low, so you stand tall in the upper middle of the screen. */
export const HUB_CAM = new THREE.Vector3(0, 1.1, 41.4);
export const HUB_LOOK = new THREE.Vector3(0, 0.42, 46);

export const hubVisible = () => {
  const s = useGame.getState();
  return s.screen === 'home' && s.hubTab === 'home';
};

export function HubPlayer() {
  const look = useProfile((s) => s.look);
  const kit = useGame((s) => s.club.kit);
  const rig = useMemo(() => buildCharacter(inKit(look, kit)), [look, kit]);
  useEffect(() => () => disposeRig(rig), [rig]);
  const blob = useMemo(() => makeBlob(1.1), []);
  const ball = useMemo(() => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 24, 16), new THREE.MeshLambertMaterial({ map: ballTexture() }));
    return m;
  }, []);
  const ballBlob = useMemo(() => makeBlob(0.35), []);
  useEffect(
    () => () => {
      ball.geometry.dispose();
      (ball.material as THREE.Material).dispose();
    },
    [ball],
  );
  useFrame(({ clock }) => {
    const on = hubVisible();
    rig.root.visible = on;
    blob.visible = on;
    ball.visible = on;
    ballBlob.visible = on;
    if (!on) return;
    const t = clock.elapsedTime;
    resetPose(rig);
    rig.root.position.copy(HUB_SPOT);
    // Facing the camera, turning a little now and then.
    rig.root.rotation.y = Math.PI + 0.2 + Math.sin(t * 0.35) * 0.15;
    rig.hips.position.y = rig.hipY + Math.sin(t * 2.1) * 0.01;
    rig.torso.rotation.x = 0.03 + Math.sin(t * 2.1) * 0.01;
    // Hands on hips, weight on one leg, foot resting by the ball.
    rig.armL.rotation.set(0.25, 0, 0.75);
    rig.armR.rotation.set(0.25, 0, -0.75);
    rig.elbowL.rotation.x = -1.5;
    rig.elbowR.rotation.x = -1.5;
    rig.legR.rotation.set(-0.12, 0, -0.1);
    rig.legL.rotation.set(0.04, 0, 0.04);
    rig.kneeR.rotation.x = 0.18;
    rig.head.rotation.y = Math.sin(t * 0.5) * 0.35;
    rig.head.rotation.x = -0.05 + Math.sin(t * 0.8) * 0.03;
    rig.view?.update();
    blob.position.set(HUB_SPOT.x, 0.015, HUB_SPOT.z);
    // The ball sits just in front of his right foot.
    const yaw = rig.root.rotation.y;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const bx = HUB_SPOT.x + fx * 0.38 - fz * 0.2;
    const bz = HUB_SPOT.z + fz * 0.38 + fx * 0.2;
    ball.position.set(bx, BALL_R, bz);
    ball.rotation.y = t * 0.2;
    ballBlob.position.set(bx, 0.016, bz);
  });
  return (
    <>
      <primitive object={rig.root} />
      <primitive object={blob} />
      <primitive object={ball} />
      <primitive object={ballBlob} />
    </>
  );
}
