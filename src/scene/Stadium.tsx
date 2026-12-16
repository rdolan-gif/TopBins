import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { live } from '../game/live';
import { useGame } from '../game/store';
import { TrainingGround } from './Training';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { adsTexture, fanTexture, goalBoardsTexture, LOCAL_BRANDS, PITCH, pitchTexture, toon, vertexToon } from './textures';
import { TRAINING, useVenue } from './venue';
import { VenueProps } from './Venues';

// A compact, cheap stadium: one pitch quad, stepped stands built from a few boxes,
// one instanced crowd (single draw call) animated in the vertex shader.

interface StandSpec {
  pos: [number, number, number];
  rotY: number; // stand's local -z faces the pitch
  length: number;
  rows: number;
  seat: string;
  roof?: boolean; // false: open terracing
}

/** How each division's ground is built (DESIGN.md "Art direction"): the pub league is a park, League
 * Two a stand and a terrace, up to the full bowl in the top flight. */
interface Layout {
  stands: StandSpec[];
  density: number; // share of places with someone in
  ads: 'none' | 'local' | 'big';
  lights: 'none' | 'wonky' | 'medium' | 'tall';
}

const STEP_D = 0.85;
const STEP_H = 0.5;

const STANDS: StandSpec[] = [
  { pos: [0, 0, -7.5], rotY: Math.PI, length: 84, rows: 12, seat: '#2e7cff', roof: true }, // behind the goal
  { pos: [-40, 0, 30], rotY: -Math.PI / 2, length: 76, rows: 10, seat: '#ff3d6e', roof: true }, // left
  { pos: [40, 0, 30], rotY: Math.PI / 2, length: 76, rows: 10, seat: '#ff3d6e', roof: true }, // right
  { pos: [0, 0, 70], rotY: 0, length: 84, rows: 12, seat: '#ffcc00', roof: true }, // far end
];

export const LAYOUTS: Record<number, Layout> = {
  0: { stands: [], density: 0, ads: 'none', lights: 'none' },
  1: {
    stands: [
      { pos: [-39, 0, 26], rotY: -Math.PI / 2, length: 34, rows: 4, seat: '#7a1f3d', roof: true }, // the main stand
      { pos: [0, 0, -7.5], rotY: Math.PI, length: 30, rows: 3, seat: '#9aa0a8', roof: false }, // a bit of terrace
    ],
    density: 0.32,
    ads: 'local',
    lights: 'wonky',
  },
  2: {
    stands: [
      { pos: [0, 0, -7.5], rotY: Math.PI, length: 58, rows: 6, seat: '#2e7cff', roof: true },
      { pos: [-40, 0, 30], rotY: -Math.PI / 2, length: 56, rows: 6, seat: '#ff3d6e', roof: true },
      { pos: [40, 0, 30], rotY: Math.PI / 2, length: 46, rows: 3, seat: '#9aa0a8', roof: false },
    ],
    density: 0.5,
    ads: 'big',
    lights: 'medium',
  },
  3: { stands: STANDS.map((s) => ({ ...s, rows: s.rows - 4 })), density: 0.72, ads: 'big', lights: 'tall' },
  4: { stands: STANDS, density: 0.9, ads: 'big', lights: 'tall' },
};

function standMatrix(s: StandSpec) {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(...s.pos), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.rotY), new THREE.Vector3(1, 1, 1));
  return m;
}

function boxAt(w: number, h: number, d: number, color: string, m: THREE.Matrix4) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.applyMatrix4(m);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.deleteAttribute('uv');
  return g;
}

/** Every stand (steps, back wall, roof) merged into a single mesh. */
function Stands({ stands }: { stands: StandSpec[] }) {
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const local = new THREE.Matrix4();
    const rot = new THREE.Matrix4();
    for (const s of stands) {
      const base = standMatrix(s);
      const add = (w: number, h: number, d: number, c: string, x: number, y: number, z: number, rx = 0) => {
        local.makeTranslation(x, y, z);
        if (rx) local.multiply(rot.makeRotationX(rx));
        parts.push(boxAt(w, h, d, c, base.clone().multiply(local)));
      };
      for (let i = 0; i < s.rows; i++) {
        const h = (i + 1) * STEP_H + 0.6;
        add(s.length, h, STEP_D, i % 2 ? s.seat : '#e9eef5', 0, h / 2, i * STEP_D + STEP_D / 2);
      }
      const backH = s.rows * STEP_H + 0.6;
      const depth = s.rows * STEP_D;
      if (s.roof === false) {
        // Open terracing: a low back wall and crush barriers.
        add(s.length, backH + 1.2, 0.4, '#6b7280', 0, (backH + 1.2) / 2, depth + 0.2);
        for (let k = -2; k <= 2; k++) add(0.1, 1, 0.1, '#c9ced6', k * (s.length / 5), backH * 0.6, depth * 0.5);
        continue;
      }
      add(s.length, backH + 5, 0.6, '#3a4a6b', 0, backH / 2 + 2.5, depth + 0.3);
      add(s.length + 2, 0.35, depth + 3, '#d8dde8', 0, backH + 4.6, depth / 2, -0.12);
      add(s.length + 2, 0.6, 0.2, s.seat, 0, backH + 4.25, -1.2);
    }
    if (!parts.length) return null;
    const g = mergeGeometries(parts, false)!;
    parts.forEach((p) => p.dispose());
    return g;
  }, [stands]);
  useEffect(() => () => geo?.dispose(), [geo]);
  if (!geo) return null;
  return <mesh geometry={geo} material={vertexToon()} />;
}

const SHIRTS = ['#ff3d6e', '#ff3d6e', '#ff3d6e', '#ffffff', '#ffffff', '#2e7cff', '#ffcc00', '#1d1d3a', '#ff8fab', '#00c2a8'];

function Crowd({ stands, density }: { stands: StandSpec[]; density: number }) {
  const { mesh, mat } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(0.5, 0.75);
    geo.translate(0, 0.375, 0);
    geo.rotateY(Math.PI); // face local -z (the pitch)
    const mat = new THREE.MeshBasicMaterial({ map: fanTexture(), alphaTest: 0.5, side: THREE.DoubleSide });
    const uniforms = { uTime: { value: 0 }, uExcite: { value: 0.15 } };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = uniforms.uTime;
      sh.uniforms.uExcite = uniforms.uExcite;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uExcite;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float ph = instanceMatrix[3].x * 1.37 + instanceMatrix[3].z * 0.71 + instanceMatrix[3].y * 2.1;
           float sp = 6.0 + fract(ph * 3.1) * 5.0;
           float j = max(0.0, sin(uTime * sp + ph * 6.0));
           float wantJump = step(fract(ph * 7.3), uExcite);
           transformed.y += j * j * (0.08 + 0.4 * wantJump * uExcite) + sin(uTime * 1.3 + ph) * 0.02;
           transformed.x += sin(uTime * 2.0 + ph * 3.0) * 0.03 * uExcite;`,
        );
    };
    (mat.userData as { u: typeof uniforms }).u = uniforms;

    const mats: THREE.Matrix4[] = [];
    const colors: THREE.Color[] = [];
    const tmp = new THREE.Matrix4();
    const rnd = mulberry(99);
    for (const s of stands) {
      const base = standMatrix(s);
      const perRow = Math.floor(s.length / 0.55);
      for (let r = 0; r < s.rows; r++) {
        for (let i = 0; i < perRow; i++) {
          if (rnd() > density) continue; // empty seats
          const x = -s.length / 2 + (i + 0.5) * 0.55 + (rnd() - 0.5) * 0.12;
          const y = (r + 1) * STEP_H + 0.6;
          const z = r * STEP_D + 0.35 + (rnd() - 0.5) * 0.1;
          const sc = 0.9 + rnd() * 0.25;
          tmp.makeScale(sc, sc, sc).setPosition(x, y, z);
          mats.push(base.clone().multiply(tmp));
          const c = new THREE.Color(SHIRTS[Math.floor(rnd() * SHIRTS.length)]);
          c.offsetHSL(0, 0, (rnd() - 0.5) * 0.15);
          colors.push(c);
        }
      }
    }
    const mesh = new THREE.InstancedMesh(geo, mat, mats.length);
    mats.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, colors[i]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.frustumCulled = false;
    return { mesh, mat };
  }, [stands, density]);
  useEffect(
    () => () => {
      mesh.dispose();
    },
    [mesh],
  );

  useFrame(() => {
    const u = (mat.userData as { u: { uTime: { value: number }; uExcite: { value: number } } }).u;
    u.uTime.value = live.clock;
    u.uExcite.value += (live.excite - u.uExcite.value) * 0.08;
  });
  return <primitive object={mesh} />;
}

function mulberry(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function Ads({ local }: { local: boolean }) {
  const tex = useMemo(() => adsTexture(local ? LOCAL_BRANDS : undefined), [local]);
  const goalTex = useMemo(() => goalBoardsTexture(), []);
  const mats = useMemo(() => {
    const a = new THREE.MeshBasicMaterial({ map: tex });
    const b = new THREE.MeshBasicMaterial({ map: tex.clone() });
    b.map!.repeat.set(2, 1);
    b.map!.needsUpdate = true;
    a.map!.repeat.set(1.5, 1);
    return [a, b];
  }, [tex]);
  const normal = useMemo(() => mats.map((m) => m.map), [mats]);
  // After a goal the boards go red and GOAL!! scrolls round them.
  useFrame((_, dt) => {
    const s = useGame.getState();
    const on = live.goalAt >= 0 && live.clock - live.goalAt < 12 && ['flight', 'result', 'celebrate', 'replay', 'summary'].includes(s.phase) && !!s.record?.result.isGoal;
    mats.forEach((m, i) => {
      const want = on ? goalTex : normal[i];
      if (m.map !== want) {
        m.map = want;
        m.needsUpdate = true;
      }
    });
    if (on) {
      goalTex.repeat.set(3, 1);
      goalTex.offset.x = (goalTex.offset.x + dt * 0.35) % 1;
    }
  });
  return (
    <group>
      <mesh position={[0, 0.45, -4.5]} rotation={[0, 0, 0]} material={mats[0]}>
        <planeGeometry args={[64, 0.9]} />
      </mesh>
      <mesh position={[-36, 0.45, 30]} rotation={[0, Math.PI / 2, 0]} material={mats[1]}>
        <planeGeometry args={[70, 0.9]} />
      </mesh>
      <mesh position={[36, 0.45, 30]} rotation={[0, -Math.PI / 2, 0]} material={mats[1]}>
        <planeGeometry args={[70, 0.9]} />
      </mesh>
      <mesh position={[0, 0.45, 66]} rotation={[0, Math.PI, 0]} material={mats[0]}>
        <planeGeometry args={[64, 0.9]} />
      </mesh>
    </group>
  );
}

function Sky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {},
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `varying vec3 vP; void main(){
          float h = clamp(vP.y, 0.0, 1.0);
          vec3 top = vec3(0.16, 0.48, 0.98);
          vec3 hor = vec3(0.78, 0.92, 1.0);
          vec3 c = mix(hor, top, pow(h, 0.55));
          gl_FragColor = vec4(c, 1.0);
        }`,
      }),
    [],
  );
  return (
    <mesh material={mat} renderOrder={-1}>
      <sphereGeometry args={[300, 16, 10]} />
    </mesh>
  );
}

function Floodlights({ kind }: { kind: Layout['lights'] }) {
  if (kind === 'none') return null;
  // Lower down they're shorter, and in League Two one of them leans.
  const h = kind === 'tall' ? 30 : kind === 'medium' ? 20 : 13;
  const spots: [number, number][] =
    kind === 'wonky'
      ? [
          [-41, -10],
          [41, -10],
          [-41, 60],
          [41, 60],
        ]
      : [
          [-44, -14],
          [44, -14],
          [-44, 74],
          [44, 74],
        ];
  return (
    <group>
      {spots.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]} rotation={[kind === 'wonky' && i === 1 ? 0.12 : 0, 0, kind === 'wonky' && i === 1 ? -0.09 : 0]}>
          <mesh position={[0, h / 2, 0]} material={toon('#8a94a8')}>
            <boxGeometry args={[0.6, h, 0.6]} />
          </mesh>
          <mesh position={[0, h + 0.5, 0]} rotation={[0, Math.atan2(-x, 30 - z), 0]} scale={kind === 'tall' ? 1 : 0.6}>
            <boxGeometry args={[5, 2.6, 0.4]} />
            <meshBasicMaterial color="#fffbe6" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function Stadium() {
  const pitch = useMemo(() => pitchTexture(), []);
  const venue = useVenue();
  const training = venue === TRAINING;
  const layout = LAYOUTS[Math.max(0, Math.min(4, venue))];
  return (
    <group>
      <Sky />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, PITCH.z0 + PITCH.l / 2]}>
        <planeGeometry args={[PITCH.w, PITCH.l]} />
        <meshLambertMaterial map={pitch} />
      </mesh>
      {/* surround outside the textured pitch */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 30]}>
        <planeGeometry args={[160, 160]} />
        <meshLambertMaterial color="#2f8a3a" />
      </mesh>
      {training ? (
        <TrainingGround />
      ) : (
        <>
          {layout.ads !== 'none' && <Ads local={layout.ads === 'local'} />}
          <Stands stands={layout.stands} />
          {layout.density > 0 && <Crowd stands={layout.stands} density={layout.density} />}
          <Floodlights kind={layout.lights} />
          <VenueProps tier={venue} />
        </>
      )}
    </group>
  );
}
