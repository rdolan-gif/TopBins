import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { live } from '../game/live';
import { useGame } from '../game/store';

const N = 320;
const COLORS = ['#ff3d6e', '#ffcc00', '#2e7cff', '#00c2a8', '#ffffff', '#9b5cff', '#ff7a00'];

export function Confetti() {
  const { mesh, pos, vel, rot, spin } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(0.09, 0.14);
    const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const mesh = new THREE.InstancedMesh(geo, mat, N);
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) mesh.setColorAt(i, c.set(COLORS[i % COLORS.length]));
    mesh.frustumCulled = false;
    mesh.visible = false;
    return {
      mesh,
      pos: new Float32Array(N * 3),
      vel: new Float32Array(N * 3),
      rot: new Float32Array(N * 3),
      spin: new Float32Array(N * 3),
    };
  }, []);
  const started = useRef(-1);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    if (live.confettiAt !== started.current && live.confettiAt > 0) {
      started.current = live.confettiAt;
      const cr = useGame.getState().record?.result.crossing ?? { x: 0, y: 2 };
      for (let i = 0; i < N; i++) {
        // Two cannons: one at the scoring corner, one fanning across the top of the goal.
        const atCorner = i % 3 !== 0;
        pos[i * 3] = atCorner ? cr.x : (Math.random() - 0.5) * 7;
        pos[i * 3 + 1] = atCorner ? cr.y : 2.6;
        pos[i * 3 + 2] = 0.3;
        const a = Math.random() * Math.PI * 2;
        const sp = 3 + Math.random() * 6;
        vel[i * 3] = Math.cos(a) * sp * 0.8;
        vel[i * 3 + 1] = 3 + Math.random() * 7;
        vel[i * 3 + 2] = 2 + Math.random() * 5;
        for (let k = 0; k < 3; k++) {
          rot[i * 3 + k] = Math.random() * 6;
          spin[i * 3 + k] = (Math.random() - 0.5) * 18;
        }
      }
      mesh.visible = true;
    }
    if (!mesh.visible) return;
    const age = live.clock - started.current;
    if (age > 4.5 || useGame.getState().phase === 'aim') {
      mesh.visible = false;
      return;
    }
    for (let i = 0; i < N; i++) {
      const j = i * 3;
      // Flutter: strong drag, gentle gravity.
      vel[j] *= 1 - dt * 1.8;
      vel[j + 1] = vel[j + 1] * (1 - dt * 1.8) - 9.8 * dt * 0.45;
      vel[j + 2] *= 1 - dt * 1.8;
      pos[j] += vel[j] * dt + Math.sin(live.clock * 4 + i) * dt * 0.4;
      pos[j + 1] = Math.max(0.02, pos[j + 1] + vel[j + 1] * dt);
      pos[j + 2] += vel[j + 2] * dt;
      rot[j] += spin[j] * dt;
      rot[j + 1] += spin[j + 1] * dt;
      rot[j + 2] += spin[j + 2] * dt;
      e.set(rot[j], rot[j + 1], rot[j + 2]);
      q.setFromEuler(e);
      v.set(pos[j], pos[j + 1], pos[j + 2]);
      m4.compose(v, q, one);
      mesh.setMatrixAt(i, m4);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}
