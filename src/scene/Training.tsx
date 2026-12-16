import { useMemo } from 'react';
import * as THREE from 'three';
import { useGame } from '../game/store';
import { toon } from './textures';
import { CONE_X } from '../sim/play';
import { strikeLaunch } from '../sim/shot';
import { BallState, stepBall } from '../sim/ball';
import { copy } from '../sim/math';
import { DT } from '../sim/constants';
import { live } from '../game/live';
import { useFrame } from '@react-three/fiber';

// The training ground for drills: the same pitch, but a chain-link fence instead of stands, trees,
// a road with a parked car, a bench and some mannequins. Plus the drill props (cones and the
// rebounder board) wherever a drill has a target. A few dozen cheap meshes, only while training.

function chainLink() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#f4f6f8';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(64, 64);
  g.moveTo(64, 0);
  g.lineTo(0, 64);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Fence({ from, to, h = 4 }: { from: [number, number]; to: [number, number]; h?: number }) {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const ang = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const mat = useMemo(() => {
    const t = chainLink();
    t.repeat.set(len / 0.9, h / 0.9);
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, depthWrite: false });
  }, [len, h]);
  const posts = Math.max(2, Math.round(len / 6) + 1);
  const mid: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  return (
    <group>
      <mesh position={[mid[0], h / 2, mid[1]]} rotation={[0, -ang, 0]} material={mat}>
        <planeGeometry args={[len, h]} />
      </mesh>
      {Array.from({ length: posts }, (_, i) => {
        const k = i / (posts - 1);
        return (
          <mesh key={i} position={[from[0] + (to[0] - from[0]) * k, h / 2, from[1] + (to[1] - from[1]) * k]} material={toon('#eef1f4')}>
            <cylinderGeometry args={[0.06, 0.06, h, 6]} />
          </mesh>
        );
      })}
      <mesh position={[mid[0], h, mid[1]]} rotation={[0, -ang, Math.PI / 2]} material={toon('#eef1f4')}>
        <cylinderGeometry args={[0.05, 0.05, len, 6]} />
      </mesh>
    </group>
  );
}

export function Tree({ x, z, s = 1 }: { x: number; z: number; s?: number }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 1.6, 0]} material={toon('#7a2a22')}>
        <cylinderGeometry args={[0.18, 0.26, 3.2, 5]} />
      </mesh>
      <mesh position={[-0.6, 4.4, 0]} material={toon('#21a336')}>
        <icosahedronGeometry args={[2.3, 0]} />
      </mesh>
      <mesh position={[1.2, 4.9, 0.4]} material={toon('#1c9230')}>
        <icosahedronGeometry args={[2.0, 0]} />
      </mesh>
    </group>
  );
}

export function Car({ x, z, color }: { x: number; z: number; color: string }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.65, 0]} material={toon(color)}>
        <boxGeometry args={[4.2, 0.7, 1.8]} />
      </mesh>
      <mesh position={[-0.2, 1.25, 0]} material={toon(color)}>
        <boxGeometry args={[2.2, 0.6, 1.6]} />
      </mesh>
      <mesh position={[-0.2, 1.25, 0]} material={toon('#9fd3ff')}>
        <boxGeometry args={[2.25, 0.45, 1.62]} />
      </mesh>
      {[
        [-1.35, 0.85],
        [1.35, 0.85],
        [-1.35, -0.85],
        [1.35, -0.85],
      ].map(([wx, wz], i) => (
        <mesh key={i} position={[wx, 0.36, wz]} rotation={[Math.PI / 2, 0, 0]} material={toon('#222428')}>
          <cylinderGeometry args={[0.36, 0.36, 0.25, 10]} />
        </mesh>
      ))}
    </group>
  );
}

export function Bench({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.45, 0]} material={toon('#a02c2c')}>
        <boxGeometry args={[2.6, 0.08, 0.5]} />
      </mesh>
      <mesh position={[0, 0.8, -0.22]} material={toon('#a02c2c')}>
        <boxGeometry args={[2.6, 0.5, 0.06]} />
      </mesh>
      {[-1.1, 1.1].map((lx) => (
        <mesh key={lx} position={[lx, 0.22, 0]} material={toon('#333')}>
          <boxGeometry args={[0.08, 0.44, 0.45]} />
        </mesh>
      ))}
    </group>
  );
}

/** A red training mannequin (a flat cut-out figure on a spike). */
function Mannequin({ x, z, rot = 0, down = false }: { x: number; z: number; rot?: number; down?: boolean }) {
  const red = toon('#e8312a');
  return (
    <group position={[x, 0, z]} rotation={down ? [-Math.PI / 2, 0, rot] : [0, rot, 0]}>
      <group position={down ? [0, 0, 0.12] : [0, 0, 0]}>
        <mesh position={[0, 0.75, 0]} material={red}>
          <boxGeometry args={[0.5, 1.1, 0.08]} />
        </mesh>
        <mesh position={[0, 1.5, 0]} material={red}>
          <sphereGeometry args={[0.18, 8, 6]} />
        </mesh>
        <mesh position={[0, 0.1, 0]} material={red}>
          <boxGeometry args={[0.16, 0.3, 0.08]} />
        </mesh>
      </group>
    </group>
  );
}

export function TrainingGround() {
  const road = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 32;
    const g = c.getContext('2d')!;
    g.fillStyle = '#8d9096';
    g.fillRect(0, 0, 256, 32);
    g.fillStyle = '#f2f2f2';
    for (let x = 4; x < 256; x += 32) g.fillRect(x, 14, 18, 4);
    g.fillRect(0, 0, 256, 2);
    g.fillRect(0, 30, 256, 2);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(5, 1);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  return (
    <group>
      <Fence from={[-38, -6]} to={[38, -6]} />
      <Fence from={[-38, -6]} to={[-38, 64]} />
      <Fence from={[38, -6]} to={[38, 64]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, -19]}>
        <planeGeometry args={[200, 9]} />
        <meshLambertMaterial map={road} />
      </mesh>
      <Car x={9} z={-17.5} color="#2f5fd0" />
      <Car x={-26} z={-20.5} color="#e8e8e8" />
      <Bench x={-7} z={-9} />
      {[-24, -12, 14, 27].map((x, i) => (
        <Tree key={x} x={x} z={-11 - (i % 2) * 2} s={0.9 + (i % 3) * 0.15} />
      ))}
      {[4, 22, 40].map((z, i) => (
        <group key={z}>
          <Tree x={-44} z={z} s={1 + (i % 2) * 0.2} />
          <Tree x={45} z={z + 6} s={1.1 - (i % 2) * 0.15} />
        </group>
      ))}
      <Mannequin x={-14} z={3} rot={0.4} />
      <Mannequin x={-16.5} z={4} down rot={0.2} />
      <Mannequin x={16} z={36} rot={-0.3} />
    </group>
  );
}

/** Drill props: the gate of cones and the rebounder board. */
export function DrillProps() {
  const target = useGame((s) => (s.screen === 'play' ? s.setup.target : undefined));
  const slats = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d')!;
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#4ee04a' : '#9bf56a';
      g.fillRect(0, i * 8, 64, 8);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const ball = useGame((s) => s.setup.ball);
  // Dotted guide lines from the ball out through each cone (one instanced draw call).
  const dots = useMemo(() => {
    if (!target?.gate) return null;
    const g = target.gate;
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.22).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#d9f55a', transparent: true, opacity: 0.85 }), 60);
    const m = new THREE.Matrix4();
    let n = 0;
    for (const sx of [-1, 1]) {
      const cx = g.x + sx * g.halfW;
      const dx = cx - ball.x;
      const dz = g.z - ball.z;
      const L = Math.hypot(dx, dz);
      const ang = Math.atan2(dx, dz);
      for (let d = 1.2; d < L * 1.45 && n < 60; d += 0.6) {
        m.makeRotationY(ang).setPosition(ball.x + (dx / L) * d, 0.015, ball.z + (dz / L) * d);
        mesh.setMatrixAt(n++, m);
      }
    }
    mesh.count = n;
    return mesh;
  }, [target, ball]);
  if (!target) return null;
  const { gate } = target;
  const wood = toon('#d9c08a');
  return (
    <group>
      {dots && <primitive object={dots} />}
      <group position={[target.x, 0, target.z]}>
        <mesh position={[0, target.h / 2 + 0.05, 0.03]}>
          <planeGeometry args={[target.halfW * 2, target.h]} />
          <meshLambertMaterial map={slats} side={THREE.DoubleSide} />
        </mesh>
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[sx * target.halfW, target.h / 2 + 0.05, 0]} material={wood}>
            <boxGeometry args={[0.08, target.h + 0.12, 0.08]} />
          </mesh>
        ))}
        <mesh position={[0, target.h + 0.1, 0]} material={wood}>
          <boxGeometry args={[target.halfW * 2 + 0.08, 0.08, 0.08]} />
        </mesh>
        <mesh position={[0, 0.3, -0.35]} rotation={[0.75, 0, 0]} material={wood}>
          <boxGeometry args={[target.halfW * 1.6, 0.06, 0.9]} />
        </mesh>
      </group>
      {gate &&
        [-1, 1].map((sx) => (
          <group key={sx} position={[gate.x + sx * gate.halfW, 0, gate.z]}>
            <mesh position={[0, 0.4, 0]} material={toon('#ff7a1a')}>
              <coneGeometry args={[0.22, 0.8, 12]} />
            </mesh>
            <mesh position={[0, 0.38, 0]} material={toon('#ffffff')}>
              <cylinderGeometry args={[0.125, 0.15, 0.14, 12]} />
            </mesh>
            <mesh position={[0, 0.025, 0]} material={toon('#ff7a1a')}>
              <boxGeometry args={[0.5, 0.05, 0.5]} />
            </mesh>
          </group>
        ))}
    </group>
  );
}

/** While you line up a set piece: a yellow ring round the ball, and for free kicks dotted guide
 * lines from the ball towards each post. */
export function SetPieceGuides() {
  const show = useGame((s) => s.screen === 'play' && s.phase === 'aim' && s.setup.controls === 'drag' && ['penalty', 'freekick', 'corner'].includes(s.setup.type));
  const setup = useGame((s) => s.setup);
  const ring = useMemo(() => new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd400', transparent: true, opacity: 0.9 })), []);
  const dots = useMemo(() => {
    if (setup.type !== 'freekick') return null;
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#d9f55a', transparent: true, opacity: 0.8 }), 80);
    const m = new THREE.Matrix4();
    const b = setup.ball;
    let n = 0;
    for (const px of [-3.66, 3.66]) {
      const dx = px - b.x;
      const dz = 0 - b.z;
      const L = Math.hypot(dx, dz);
      const ang = Math.atan2(dx, dz);
      for (let d = 1; d < L * 0.6 && n < 80; d += 0.7) {
        m.makeRotationY(ang).setPosition(b.x + (dx / L) * d, 0.015, b.z + (dz / L) * d);
        mesh.setMatrixAt(n++, m);
      }
    }
    mesh.count = n;
    return mesh;
  }, [setup]);
  if (!show) return null;
  return (
    <group>
      <primitive object={ring} position={[setup.ball.x, 0.02, setup.ball.z]} />
      {dots && <primitive object={dots} />}
    </group>
  );
}

/** Open play in a shooting position: the cone you can aim within, out to a little beyond each post. */
export function ShotCone() {
  const setup = useGame((s) => (s.screen === 'play' && (s.phase === 'aim' || s.phase === 'contact') && s.setup.cone ? s.setup : null));
  const mesh = useMemo(() => {
    if (!setup) return null;
    const b = setup.ball;
    const X = CONE_X;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([b.x, 0.03, b.z, -X, 0.03, 0, X, 0.03, 0], 3));
    g.setIndex([0, 1, 2]);
    g.computeVertexNormals();
    const fan = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#ffd400', transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    // Dotted edges.
    const dots = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.22).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffe066', transparent: true, opacity: 0.9 }), 120);
    const m = new THREE.Matrix4();
    let n = 0;
    for (const ex of [-X, X]) {
      const dx = ex - b.x;
      const dz = -b.z;
      const L = Math.hypot(dx, dz);
      const ang = Math.atan2(dx, dz);
      for (let d = 1; d < L && n < 120; d += 0.8) {
        m.makeRotationY(ang).setPosition(b.x + (dx / L) * d, 0.035, b.z + (dz / L) * d);
        dots.setMatrixAt(n++, m);
      }
    }
    dots.count = n;
    const grp = new THREE.Group();
    grp.add(fan, dots);
    return grp;
  }, [setup]);
  if (!mesh) return null;
  return <primitive object={mesh} />;
}

/** The Aiming Line booster: while you pull back, dots trace the whole path of the ball (a clean,
 * centred strike at that aim and power). */
export function AimLine() {
  const on = useGame((s) => s.screen === 'play' && s.phase === 'aim' && s.setup.controls === 'drag' && !!s.match?.boosters?.includes('aimline'));
  const N = 48;
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }), N);
    m.frustumCulled = false;
    m.count = 0;
    return m;
  }, []);
  const last = useMemo(() => ({ key: '' }), []);
  useFrame(() => {
    if (!on || !live.pulling) {
      mesh.count = 0;
      last.key = '';
      return;
    }
    const key = `${live.pullYaw.toFixed(3)}:${live.pullPower.toFixed(3)}`;
    if (key === last.key) return;
    last.key = key;
    const s = useGame.getState();
    const c = { x: 0, y: 0.05 };
    const L = strikeLaunch(s.setup, { yaw: live.pullYaw, elev: 0, contact: c, power: live.pullPower, sweet: c, sweetR: 1 });
    const b: BallState = { p: copy(L.ball.p), v: copy(L.ball.v), w: copy(L.ball.w) };
    const m = new THREE.Matrix4();
    let t = 0;
    let n = 0;
    let next = 0.08;
    while (t < 2.4 && n < N) {
      stepBall(b, t, L.knuckle);
      t += DT;
      if (t >= next) {
        next += 0.07;
        m.makeTranslation(b.p.x, Math.max(0.05, b.p.y), b.p.z);
        mesh.setMatrixAt(n++, m);
      }
      if (b.p.z < -0.5) break;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={mesh} />;
}
