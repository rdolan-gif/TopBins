import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { live } from '../game/live';
import { BAR_Y, NET_DEPTH, POST_R, POST_X } from '../sim/constants';
import { useGame } from '../game/store';
import { netTexture, toon, toonGradient } from './textures';

interface Face {
  mesh: THREE.Mesh;
  base: Float32Array; // world-space rest positions
  normal: THREE.Vector3; // outward
  weight: Float32Array; // 0 at the frame edges, 1 in the middle
}

const CELL = 0.14;

function makeFace(
  w: number,
  h: number,
  sx: number,
  sy: number,
  pos: THREE.Vector3,
  rot: THREE.Euler,
  normal: THREE.Vector3,
  mat: THREE.Material,
): Face {
  const geo = new THREE.PlaneGeometry(w, h, sx, sy);
  const m = new THREE.Matrix4().makeRotationFromEuler(rot).setPosition(pos);
  geo.applyMatrix4(m);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const weight = new Float32Array(uv.count);
  for (let i = 0; i < uv.count; i++) {
    const u = uv.getX(i);
    const v = uv.getY(i);
    const e = Math.min(u * w, (1 - u) * w, v * h, (1 - v) * h); // metres to nearest edge
    weight[i] = Math.min(1, e / 0.45);
    uv.setXY(i, (u * w) / CELL, (v * h) / CELL);
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, base: Float32Array.from(geo.attributes.position.array as Float32Array), normal, weight };
}

export function Goal() {
  const { faces, group } = useMemo(() => {
    const tex = netTexture();
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      color: '#ffffff',
      opacity: 0.95,
    });
    const W = POST_X * 2;
    const H = BAR_Y;
    const D = NET_DEPTH;
    const faces: Face[] = [
      makeFace(W, H, 30, 10, new THREE.Vector3(0, H / 2, -D), new THREE.Euler(0, 0, 0), new THREE.Vector3(0, 0, -1), mat),
      makeFace(W, D, 30, 8, new THREE.Vector3(0, H, -D / 2), new THREE.Euler(-Math.PI / 2, 0, 0), new THREE.Vector3(0, 1, 0), mat),
      makeFace(D, H, 8, 10, new THREE.Vector3(-W / 2, H / 2, -D / 2), new THREE.Euler(0, Math.PI / 2, 0), new THREE.Vector3(-1, 0, 0), mat),
      makeFace(D, H, 8, 10, new THREE.Vector3(W / 2, H / 2, -D / 2), new THREE.Euler(0, -Math.PI / 2, 0), new THREE.Vector3(1, 0, 0), mat),
    ];
    const group = new THREE.Group();
    faces.forEach((f) => group.add(f.mesh));
    return { faces, group };
  }, []);

  useFrame(() => {
    // Drop expired hits.
    const hits = live.netHits;
    for (let i = hits.length - 1; i >= 0; i--) if (live.clock - hits[i].t0 > 2.5) hits.splice(i, 1);
    for (const f of faces) {
      const pos = f.mesh.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array;
      if (!hits.length) {
        if ((f.mesh.userData.dirty as boolean) === true) {
          arr.set(f.base);
          pos.needsUpdate = true;
          f.mesh.userData.dirty = false;
        }
        continue;
      }
      for (let i = 0; i < pos.count; i++) {
        const bx = f.base[i * 3];
        const by = f.base[i * 3 + 1];
        const bz = f.base[i * 3 + 2];
        let d = 0;
        for (const h of hits) {
          const age = live.clock - h.t0;
          const dx = bx - h.x;
          const dy = by - h.y;
          const dz = bz - h.z;
          const r2 = dx * dx + dy * dy + dz * dz;
          const amp = Math.min(0.6, h.s * 0.028);
          d += amp * Math.exp(-r2 / 0.55) * Math.exp(-age * 2.4) * Math.cos(age * 15 - Math.sqrt(r2) * 4);
          // Wider, slower billow.
          d += amp * 0.35 * Math.exp(-r2 / 3) * Math.exp(-age * 1.6) * Math.sin(age * 7 + 0.5);
        }
        // Anchor edges where the net meets the frame/ground.
        d *= f.weight[i];
        arr[i * 3] = bx + f.normal.x * d;
        arr[i * 3 + 1] = by + f.normal.y * d;
        arr[i * 3 + 2] = bz + f.normal.z * d;
      }
      pos.needsUpdate = true;
      f.mesh.userData.dirty = true;
    }
  });

  // Its own material (the shared white one is used elsewhere): glows gold after a goal.
  const frame = useMemo(() => new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: toonGradient(), emissive: '#000000' }), []);
  useFrame(() => {
    const s = useGame.getState();
    const age = live.clock - live.goalAt;
    const on = live.goalAt >= 0 && age < 6 && !!s.record?.result.isGoal && s.phase !== 'aim';
    const k = on ? (0.55 + 0.45 * Math.sin(age * 10)) * Math.min(1, (6 - age) / 1.5) : 0;
    frame.emissive.setRGB(k * 1, k * 0.78, k * 0.1);
  });
  return (
    <group>
      {/* posts */}
      {[-POST_X, POST_X].map((x) => (
        <mesh key={x} position={[x, BAR_Y / 2, 0]} material={frame}>
          <cylinderGeometry args={[POST_R, POST_R, BAR_Y + POST_R, 12]} />
        </mesh>
      ))}
      <mesh position={[0, BAR_Y, 0]} rotation={[0, 0, Math.PI / 2]} material={frame}>
        <cylinderGeometry args={[POST_R, POST_R, POST_X * 2 + POST_R * 2, 12]} />
      </mesh>
      {/* back stanchions */}
      {[-POST_X, POST_X].map((x) => (
        <group key={'s' + x}>
          <mesh position={[x, BAR_Y / 2, -NET_DEPTH]} material={toon('#c9d2de')}>
            <cylinderGeometry args={[0.025, 0.025, BAR_Y, 6]} />
          </mesh>
          <mesh position={[x, BAR_Y, -NET_DEPTH / 2]} rotation={[Math.PI / 2, 0, 0]} material={toon('#c9d2de')}>
            <cylinderGeometry args={[0.025, 0.025, NET_DEPTH, 6]} />
          </mesh>
        </group>
      ))}
      <primitive object={group} />
    </group>
  );
}
