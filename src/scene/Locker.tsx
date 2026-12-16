import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { BOOT_STYLES, BROWS, EYES, FACIAL, HAIR_COLORS, HAIR_STYLES, Look, MOUTHS, SKIN_TONES } from '../game/look';
import { CelebrationChoice, useProfile } from '../game/profile';
import { CELEBRATIONS } from './Celebration';
import { buildCharacter, disposeRig, faceThumbnail, resetPose } from './character';
import { toon } from './textures';

// Locker room (#locker): customise your footballer. Choices save on this device and are
// used by the game straight away.

type Tab = 'face' | 'hair' | 'skin' | 'boots' | 'number' | 'celebrate';
const TABS: { id: Tab; label: string }[] = [
  { id: 'face', label: 'Face' },
  { id: 'hair', label: 'Hair' },
  { id: 'skin', label: 'Skin' },
  { id: 'boots', label: 'Boots' },
  { id: 'number', label: 'Number' },
  { id: 'celebrate', label: 'Celebrate' },
];

const DYED = ['#f5e663', '#3fd46a', '#ff4d6d', '#3a8bff', '#f2f2f2'];
const nice = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------------------
// 3D

function Hero({ look, yaw }: { look: Look; yaw: React.MutableRefObject<number> }) {
  const rig = useMemo(() => buildCharacter(look), [look]);
  useEffect(() => () => disposeRig(rig), [rig]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    resetPose(rig);
    rig.root.rotation.y = yaw.current;
    rig.hips.position.y = rig.hipY + Math.sin(t * 2) * 0.008;
    rig.armL.rotation.z = 0.14 + Math.sin(t * 1.3) * 0.03;
    rig.armR.rotation.z = -0.14 - Math.sin(t * 1.1) * 0.03;
    rig.elbowL.rotation.x = rig.elbowR.rotation.x = -0.15;
    rig.legL.rotation.z = 0.04;
    rig.legR.rotation.z = -0.04;
    rig.head.rotation.y = Math.sin(t * 0.5) * 0.12;
  });
  return <primitive object={rig.root} />;
}

const SHOTS: Record<Tab, { pos: [number, number, number]; look: [number, number, number]; yaw: number }> = {
  face: { pos: [0.15, 1.42, 2.05], look: [0, 1.36, 0], yaw: 0 },
  hair: { pos: [0.8, 1.55, 1.95], look: [0, 1.42, 0], yaw: 0.5 },
  skin: { pos: [0.3, 1.1, 2.9], look: [0, 0.95, 0], yaw: 0 },
  boots: { pos: [0.55, 0.42, 1.45], look: [0, 0.14, 0.05], yaw: 0.35 },
  number: { pos: [0.2, 1.2, 2.6], look: [0, 1.05, 0], yaw: Math.PI },
  celebrate: { pos: [0.4, 1.05, 3.4], look: [0, 0.95, 0], yaw: 0 },
};

function Cam({ tab }: { tab: Tab }) {
  const { camera } = useThree();
  const look = useRef(new THREE.Vector3(0, 1, 0));
  const pos = useMemo(() => new THREE.Vector3(), []);
  const tgt = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    const s = SHOTS[tab];
    pos.set(...s.pos);
    tgt.set(...s.look);
    const a = Math.min(1, dt * 3.5);
    camera.position.lerp(pos, a);
    look.current.lerp(tgt, a);
    camera.lookAt(look.current);
  });
  return null;
}

/** Turns the player to the tab's preferred angle, unless you've spun him yourself. */
function AutoTurn({ tab, yaw, spun }: { tab: Tab; yaw: React.MutableRefObject<number>; spun: React.MutableRefObject<boolean> }) {
  useEffect(() => {
    spun.current = false;
  }, [tab, spun]);
  useFrame((_, dt) => {
    if (spun.current) return;
    const target = SHOTS[tab].yaw;
    yaw.current += (target - yaw.current) * Math.min(1, dt * 4);
  });
  return null;
}

function shirtTexture(look: Look) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = look.kit.primary;
  g.beginPath();
  g.moveTo(34, 18);
  g.lineTo(52, 12);
  g.quadraticCurveTo(64, 22, 76, 12);
  g.lineTo(94, 18);
  g.lineTo(122, 42);
  g.lineTo(108, 58);
  g.lineTo(96, 50);
  g.lineTo(96, 122);
  g.lineTo(32, 122);
  g.lineTo(32, 50);
  g.lineTo(20, 58);
  g.lineTo(6, 42);
  g.closePath();
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = look.kit.secondary;
  for (let x = 40; x < 96; x += 16) g.fillRect(x, 0, 7, 128);
  g.restore();
  g.font = '900 44px Rubik, "Arial Black", sans-serif';
  g.textAlign = 'center';
  g.lineWidth = 6;
  g.strokeStyle = look.kit.primary;
  g.strokeText(String(look.kit.number), 64, 92);
  g.fillStyle = look.kit.numberColor;
  g.fillText(String(look.kit.number), 64, 92);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Room({ look }: { look: Look }) {
  const floor = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        g.fillStyle = (x + y) % 2 ? '#c9d3e3' : '#dde4ef';
        g.fillRect(x * 32, y * 32, 32, 32);
      }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(4, 4);
    return t;
  }, []);
  const shirt = useMemo(() => shirtTexture(look), [look]);
  const lockers = [-1.6, -0.8, 0, 0.8, 1.6];
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[12, 12]} />
        <meshLambertMaterial map={floor} />
      </mesh>
      {/* turntable rug */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
        <circleGeometry args={[0.55, 40]} />
        <meshLambertMaterial color="#ff3d6e" />
      </mesh>
      <mesh position={[0, 2.2, -1.45]} material={toon('#2a3b6e')}>
        <boxGeometry args={[12, 4.4, 0.1]} />
      </mesh>
      {lockers.map((x) => (
        <group key={x} position={[x, 0, -1.2]}>
          {/* cubby frame */}
          <mesh position={[0, 1.15, 0]} material={toon('#1d1d3a')}>
            <boxGeometry args={[0.76, 2.3, 0.45]} />
          </mesh>
          <mesh position={[0, 1.25, 0.06]} material={toon('#33448a')}>
            <boxGeometry args={[0.66, 1.75, 0.36]} />
          </mesh>
          {/* nameplate */}
          <mesh position={[0, 2.18, 0.23]} material={toon(x === 0 ? '#ffcc00' : '#e9eef5')}>
            <boxGeometry args={[0.5, 0.12, 0.02]} />
          </mesh>
          {/* hanging shirt in your locker; plain in the others */}
          <mesh position={[0, 1.55, 0.12]}>
            <planeGeometry args={[0.5, 0.5]} />
            {x === 0 ? <meshLambertMaterial map={shirt} transparent alphaTest={0.4} /> : <meshLambertMaterial color="#e9eef5" transparent opacity={0.0} />}
          </mesh>
        </group>
      ))}
      {/* bench */}
      <mesh position={[0, 0.42, -0.75]} material={toon('#c98a4b')}>
        <boxGeometry args={[4.2, 0.08, 0.36]} />
      </mesh>
      {[-1.8, 0, 1.8].map((x) => (
        <mesh key={x} position={[x, 0.2, -0.75]} material={toon('#8a5a2b')}>
          <boxGeometry args={[0.08, 0.4, 0.3]} />
        </mesh>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// UI

function Swatch({ color, on, onClick, label, children }: { color?: string; on: boolean; onClick: () => void; label: string; children?: React.ReactNode }) {
  return (
    <button className={`swatch ${on ? 'on' : ''}`} style={color ? { background: color } : undefined} onClick={onClick} aria-label={label} aria-pressed={on} title={label}>
      {children}
    </button>
  );
}

function FacePart<K extends keyof Look['face']>({ part, options, look, set }: { part: K; options: readonly Look['face'][K][]; look: Look; set: (l: Look) => void }) {
  return (
    <div className="opt-row">
      {options.map((o) => {
        const variant: Look = { ...look, face: { ...look.face, [part]: o } };
        return (
          <button key={String(o)} className={`face-opt ${look.face[part] === o ? 'on' : ''}`} onClick={() => set(variant)} aria-label={`${String(part)}: ${String(o)}`} aria-pressed={look.face[part] === o}>
            <img src={faceThumbnail(variant)} alt="" />
          </button>
        );
      })}
    </div>
  );
}

function Panel({ tab, look, set }: { tab: Tab; look: Look; set: (l: Look) => void }) {
  if (tab === 'face')
    return (
      <>
        <h3>Eyes</h3>
        <FacePart part="eyes" options={EYES} look={look} set={set} />
        <h3>Brows</h3>
        <FacePart part="brows" options={BROWS} look={look} set={set} />
        <h3>Mouth</h3>
        <FacePart part="mouth" options={MOUTHS} look={look} set={set} />
        <h3>Facial hair</h3>
        <FacePart part="facial" options={FACIAL} look={look} set={set} />
      </>
    );
  if (tab === 'hair')
    return (
      <>
        <h3>Style</h3>
        <div className="opt-row">
          {HAIR_STYLES.map((s) => (
            <button key={s} className={`chip ${look.hair.style === s ? 'on' : ''}`} onClick={() => set({ ...look, hair: { ...look.hair, style: s } })} aria-pressed={look.hair.style === s}>
              {nice(s)}
            </button>
          ))}
        </div>
        <h3>Colour</h3>
        <div className="opt-row">
          {[...HAIR_COLORS, ...DYED].map((c) => (
            <Swatch key={c} color={c} label={`Hair colour ${c}`} on={look.hair.color === c} onClick={() => set({ ...look, hair: { ...look.hair, color: c } })} />
          ))}
        </div>
      </>
    );
  if (tab === 'skin')
    return (
      <>
        <h3>Skin tone</h3>
        <div className="opt-row">
          {SKIN_TONES.map((c) => (
            <Swatch key={c} color={c} label={`Skin tone ${c}`} on={look.skin === c} onClick={() => set({ ...look, skin: c })} />
          ))}
        </div>
      </>
    );
  if (tab === 'boots')
    return (
      <>
        <h3>Boots</h3>
        <div className="opt-row">
          {BOOT_STYLES.map((b, i) => {
            const on = look.boots.base === b.base && look.boots.accent === b.accent;
            return (
              <Swatch key={i} label={`Boots ${i + 1}`} on={on} onClick={() => set({ ...look, boots: b })}>
                <span className="boot" style={{ background: b.base }}>
                  <span style={{ background: b.accent }} />
                  <i style={{ background: b.sole }} />
                </span>
              </Swatch>
            );
          })}
        </div>
      </>
    );
  if (tab === 'celebrate') return <CelebrationPicker />;
  const n = look.kit.number;
  const setN = (v: number) => set({ ...look, kit: { ...look.kit, number: Math.max(1, Math.min(99, v)) } });
  return (
    <>
      <h3>Shirt number</h3>
      <div className="number-pick">
        <button className="step" onClick={() => setN(n - 1)} aria-label="Lower number">
          −
        </button>
        <div className="big-number">{n}</div>
        <button className="step" onClick={() => setN(n + 1)} aria-label="Higher number">
          +
        </button>
      </div>
      <div className="opt-row">
        {[7, 9, 10, 11, 17, 23, 77, 99].map((v) => (
          <button key={v} className={`chip ${n === v ? 'on' : ''}`} onClick={() => setN(v)} aria-pressed={n === v}>
            {v}
          </button>
        ))}
      </div>
    </>
  );
}

/** How you celebrate a goal (used in every match). */
function CelebrationPicker() {
  const celebration = useProfile((s) => s.celebration);
  return (
    <>
      <h3>Goal celebration</h3>
      <div className="opt-row">
        {[{ id: 'random', name: 'Surprise me' }, ...CELEBRATIONS].map((c) => (
          <button key={c.id} className={`chip ${celebration === c.id ? 'on' : ''}`} aria-pressed={celebration === c.id} onClick={() => useProfile.getState().setCelebration(c.id as CelebrationChoice)}>
            {c.name}
          </button>
        ))}
      </div>
    </>
  );
}

export function Locker() {
  const look = useProfile((s) => s.look);
  const setLook = useProfile((s) => s.setLook);
  const randomise = useProfile((s) => s.randomise);
  const [tab, setTab] = useState<Tab>('face');
  const yaw = useRef(0);
  const spun = useRef(false);
  const drag = useRef<{ x: number; yaw: number } | null>(null);
  return (
    <div className="app">
      <div className="stage locker">
        <div
          className="locker-canvas"
          onPointerDown={(e) => {
            drag.current = { x: e.clientX, yaw: yaw.current };
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!drag.current) return;
            spun.current = true;
            yaw.current = drag.current.yaw + (e.clientX - drag.current.x) * 0.012;
          }}
          onPointerUp={() => (drag.current = null)}
        >
          <Canvas dpr={[1, 1.6]} camera={{ fov: 38, position: [0.15, 1.42, 2.05] }}>
            <color attach="background" args={['#2a3b6e']} />
            <hemisphereLight args={['#fff6e6', '#6b7aa6', 1.3]} />
            <directionalLight position={[2, 4, 3]} intensity={1.9} color="#fff2dc" />
            <pointLight position={[-1.5, 2.4, 1.2]} intensity={6} color="#ffd9a8" distance={6} />
            <Room look={look} />
            <Hero look={look} yaw={yaw} />
            <Cam tab={tab} />
            <AutoTurn tab={tab} yaw={yaw} spun={spun} />
          </Canvas>
        </div>
        <div className="locker-top">
          <div>
            <div className="locker-title">Locker room</div>
            <div className="locker-sub">Drag to spin him round</div>
          </div>
          <div className="locker-actions">
            <button className="btn ghost small" onClick={randomise} aria-label="Random look">
              Random
            </button>
            <a className="btn go small" href="#">
              Done
            </a>
          </div>
        </div>
        <div className="locker-sheet">
          <div className="locker-tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="locker-panel">
            <Panel tab={tab} look={look} set={setLook} />
          </div>
        </div>
      </div>
    </div>
  );
}
