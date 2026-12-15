import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { HERO_LOOK, Look, Physique, randomLook, TEAM_KITS } from '../game/look';
import { useProfile } from '../game/profile';
import { buildCharacter, disposeRig, Layer, resetPose, setLayer } from './character';
import { toon } from './textures';

// Character review page (#lineup): a squad photo of generated looks.

// Team-photo layout: back row up on a step, front row between them. [x, y, z]
const SLOTS: [number, number, number][] = [
  [-1.2, 0.5, -1.1],
  [-0.4, 0.5, -1.1],
  [0.4, 0.5, -1.1],
  [1.2, 0.5, -1.1],
  [-0.8, 0, 0.4],
  [0, 0, 0.4],
  [0.8, 0, 0.4],
];

const HERO_SLOT = 5;

function Squad({ seed, turn, layer, hero }: { seed: number; turn: number; layer: Layer; hero: Physique }) {
  // Your player always stands front centre; the others are generated.
  const others = useMemo(() => {
    const kits = [TEAM_KITS.home, TEAM_KITS.away];
    return SLOTS.map((_, i) => {
      if (i === HERO_SLOT) return null;
      const look: Look = i === 0 ? randomLook(seed * 13 + i, TEAM_KITS.keeper, { keeper: true }) : randomLook(seed * 13 + i, kits[i % 2]);
      return buildCharacter(look);
    });
  }, [seed]);
  const mine = useProfile((s) => s.look);
  const heroRig = useMemo(() => buildCharacter({ ...mine, body: hero }), [mine, hero]);
  const rigs = useMemo(() => others.map((r, i) => (i === HERO_SLOT ? heroRig : r!)), [others, heroRig]);
  useEffect(() => () => others.forEach((r) => r && disposeRig(r)), [others]);
  useEffect(() => () => disposeRig(heroRig), [heroRig]);
  useEffect(() => rigs.forEach((r) => setLayer(r, layer)), [rigs, layer]);
  const yaw = useRef(0);
  useFrame(({ clock }, dt) => {
    yaw.current += (turn * (Math.PI / 2) - yaw.current) * Math.min(1, dt * 5);
    const t = clock.elapsedTime;
    rigs.forEach((r, i) => {
      resetPose(r);
      const [x, y, z] = SLOTS[i];
      r.root.position.set(x, y, z);
      r.root.rotation.y = yaw.current - x * 0.12;
      r.hips.position.y = r.hipY + Math.sin(t * 2 + i) * 0.008;
      r.armL.rotation.z = 0.12 + Math.sin(t * 1.3 + i) * 0.03;
      r.armR.rotation.z = -0.12 - Math.sin(t * 1.1 + i) * 0.03;
      r.head.rotation.y = Math.sin(t * 0.6 + i * 1.7) * 0.25;
      if (i === 0) {
        r.armL.rotation.z = 0.5;
        r.armR.rotation.z = -0.5;
      }
      r.view?.update();
    });
  });
  return (
    <group>
      {rigs.map((r, i) => (
        <primitive key={i} object={r.root} />
      ))}
    </group>
  );
}

/** Eases between the squad shot and a close-up of the front-centre player. */
function Cam({ close }: { close: boolean }) {
  const { camera } = useThree();
  const look = useRef(new THREE.Vector3(0, 1.2, 0));
  useFrame((_, dt) => {
    const a = Math.min(1, dt * 4);
    const pos = close ? new THREE.Vector3(0.45, 1.3, 4.6) : new THREE.Vector3(0, 1.55, 8.6);
    const tgt = close ? new THREE.Vector3(0, 1.02, 0.4) : new THREE.Vector3(0, 1.2, 0);
    camera.position.lerp(pos, a);
    look.current.lerp(tgt, a);
    camera.lookAt(look.current);
  });
  return null;
}

function Room() {
  const floor = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 ? '#2f8a3a' : '#38974a';
      g.fillRect(0, i * 32, 256, 32);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    return t;
  }, []);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[20, 20]} />
        <meshLambertMaterial map={floor} />
      </mesh>
      <mesh position={[0, 0.25, -1.1]} material={toon('#e9eef5')}>
        <boxGeometry args={[4, 0.5, 0.9]} />
      </mesh>
      <mesh position={[0, 3, -2.2]} material={toon('#1d1d3a')}>
        <boxGeometry args={[20, 6, 0.2]} />
      </mesh>
      {[-2.4, -1.2, 0, 1.2, 2.4].map((x) => (
        <mesh key={x} position={[x, 1.6, -2.05]} material={toon('#2a2a52')}>
          <boxGeometry args={[1.05, 2.4, 0.1]} />
        </mesh>
      ))}
      <mesh position={[0, 3.2, -2.0]} material={toon('#ff3d6e')}>
        <boxGeometry args={[20, 0.12, 0.1]} />
      </mesh>
    </group>
  );
}

export function Lineup() {
  const [seed, setSeed] = useState(1);
  const [turn, setTurn] = useState(0);
  const [close, setClose] = useState(false);
  const [layer, setLayerState] = useState<Layer>('kit');
  // Growth preview: sliders move freely, the body is rebuilt a moment after they settle.
  const [age, setAge] = useState(16);
  const [training, setTraining] = useState(10);
  const [hero, setHero] = useState<Physique>(HERO_LOOK.body);
  useEffect(() => {
    const id = setTimeout(() => setHero({ age, muscle: training / 100 }), 180);
    return () => clearTimeout(id);
  }, [age, training]);
  return (
    <div className="app">
      <div className="stage">
        <Canvas dpr={[1, 1.6]} camera={{ fov: 40, position: [0, 1.55, 8.6] }} onCreated={({ camera }) => camera.lookAt(0, 1.2, 0)}>
          <color attach="background" args={['#1d1d3a']} />
          <hemisphereLight args={['#ffffff', '#3d8a3a', 1.4]} />
          <directionalLight position={[3, 6, 5]} intensity={2} />
          <Room />
          <Squad seed={seed} turn={turn} layer={layer} hero={hero} />
          <Cam close={close} />
        </Canvas>
        <div className="lineup-ui">
          <div className="lineup-title">Squad lineup</div>
          <div className="lineup-sub">Your player is front centre · squad look #{seed}</div>
          <div className="growth">
            <label htmlFor="age">
              Age <b>{age}</b>
            </label>
            <input id="age" type="range" min={16} max={36} step={1} value={age} onChange={(e) => setAge(Number(e.target.value))} />
            <label htmlFor="training">
              Training <b>{training}%</b>
            </label>
            <input id="training" type="range" min={0} max={100} step={10} value={training} onChange={(e) => setTraining(Number(e.target.value))} />
          </div>
          <div className="layer-switch" role="radiogroup" aria-label="Construction layer">
            {(['skeleton', 'body', 'kit'] as Layer[]).map((l) => (
              <button key={l} role="radio" aria-checked={layer === l} className={layer === l ? 'on' : ''} onClick={() => setLayerState(l)}>
                {l === 'skeleton' ? '1 · Skeleton' : l === 'body' ? '2 · Body' : '3 · Kit'}
              </button>
            ))}
          </div>
          <div className="lineup-buttons">
            <button className="btn ghost" onClick={() => setClose((c) => !c)}>
              {close ? 'Squad' : 'Close-up'}
            </button>
            <button className="btn ghost" onClick={() => setTurn((t) => t + 1)}>
              Rotate
            </button>
            <button className="btn go" onClick={() => setSeed((s) => s + 1)}>
              Shuffle
            </button>
          </div>
          <a className="lineup-back" href="#">
            ← Back to the game
          </a>
        </div>
      </div>
    </div>
  );
}
