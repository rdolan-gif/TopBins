import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { audio } from '../game/audio';
import { live } from '../game/live';
import { useGame } from '../game/store';
import { toon } from './textures';
import { Bench, Car, Tree } from './Training';

// The comedy around each division's ground (DESIGN.md "Art direction"): the park in the pub league,
// the tea hut and the superfan's drum in League Two, the mascot in League One, the big screen above.
// Cheap meshes and a few canvas signs, only for the ground you're at.

/** A canvas sign as a texture. */
function signTexture(lines: string[], bg: string, fg: string, w = 256, h = 128, font = 34) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${font}px Rubik, Arial Black, sans-serif`;
  lines.forEach((l, i) => g.fillText(l, w / 2, (h / (lines.length + 1)) * (i + 1), w - 16));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Sign({ lines, bg, fg, pos, rotY = 0, size = [2.2, 1.1], post = 1.2 }: { lines: string[]; bg: string; fg: string; pos: [number, number, number]; rotY?: number; size?: [number, number]; post?: number }) {
  const tex = useMemo(() => signTexture(lines, bg, fg), [lines, bg, fg]);
  return (
    <group position={pos} rotation={[0, rotY, 0]}>
      {post > 0 && (
        <mesh position={[0, post / 2, -0.03]} material={toon('#6b7280')}>
          <boxGeometry args={[0.08, post, 0.08]} />
        </mesh>
      )}
      <mesh position={[0, post + size[1] / 2, 0]}>
        <planeGeometry args={size} />
        <meshBasicMaterial map={tex} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** A simple standing person (spectators, Big Dave, the drummer). */
function Person({ pos, shirt, rotY = 0, seated = false, scale = 1 }: { pos: [number, number, number]; shirt: string; rotY?: number; seated?: boolean; scale?: number }) {
  return (
    <group position={pos} rotation={[0, rotY, 0]} scale={scale}>
      {!seated && (
        <mesh position={[0, 0.45, 0]} material={toon('#2a2f45')}>
          <boxGeometry args={[0.32, 0.9, 0.22]} />
        </mesh>
      )}
      <mesh position={[0, seated ? 0.75 : 1.2, 0]} material={toon(shirt)}>
        <boxGeometry args={[0.46, 0.65, 0.28]} />
      </mesh>
      <mesh position={[0, seated ? 1.25 : 1.7, 0]} material={toon('#e7b48f')}>
        <sphereGeometry args={[0.17, 10, 8]} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// The pub league: a council park.

function Swings({ x, z }: { x: number; z: number }) {
  const red = toon('#d33a2c');
  return (
    <group position={[x, 0, z]}>
      {[-1.6, 1.6].map((sx) => (
        <group key={sx} position={[sx, 0, 0]}>
          <mesh position={[0, 1.2, 0.5]} rotation={[-0.4, 0, 0]} material={red}>
            <cylinderGeometry args={[0.06, 0.06, 2.6, 6]} />
          </mesh>
          <mesh position={[0, 1.2, -0.5]} rotation={[0.4, 0, 0]} material={red}>
            <cylinderGeometry args={[0.06, 0.06, 2.6, 6]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 2.4, 0]} rotation={[0, 0, Math.PI / 2]} material={red}>
        <cylinderGeometry args={[0.06, 0.06, 3.3, 6]} />
      </mesh>
      {[-0.7, 0.7].map((sx) => (
        <mesh key={sx} position={[sx, 0.5, 0]} material={toon('#222')}>
          <boxGeometry args={[0.5, 0.05, 0.22]} />
        </mesh>
      ))}
    </group>
  );
}

function IceCreamVan({ x, z }: { x: number; z: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, 0.2, 0]}>
      <mesh position={[0, 1.4, 0]} material={toon('#fbfbf6')}>
        <boxGeometry args={[4.6, 2.2, 2]} />
      </mesh>
      <mesh position={[0, 0.5, 0]} material={toon('#ff8fab')}>
        <boxGeometry args={[4.62, 0.4, 2.02]} />
      </mesh>
      <mesh position={[0.6, 3, 0]} material={toon('#f5d38a')}>
        <coneGeometry args={[0.35, 1, 10]} />
      </mesh>
      <mesh position={[0.6, 3.55, 0]} material={toon('#ff8fab')}>
        <sphereGeometry args={[0.4, 10, 8]} />
      </mesh>
      {[-1.5, 1.5].map((wx) => (
        <mesh key={wx} position={[wx, 0.35, 0]} rotation={[Math.PI / 2, 0, 0]} material={toon('#222428')}>
          <cylinderGeometry args={[0.35, 0.35, 2.1, 10]} />
        </mesh>
      ))}
    </group>
  );
}

/** Big Dave from behind the bar, in a deckchair with a pint. */
function BigDave() {
  return (
    <group position={[-37, 0, 16]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 0.4, -0.1]} rotation={[-0.5, 0, 0]}>
        <boxGeometry args={[0.8, 1, 0.05]} />
        <meshLambertMaterial color="#3a8bff" />
      </mesh>
      <Person pos={[0, -0.1, 0]} shirt="#e0201b" seated scale={1.25} />
      <mesh position={[0.45, 0.95, 0.15]} material={toon('#d9a441')}>
        <cylinderGeometry args={[0.07, 0.06, 0.2, 8]} />
      </mesh>
    </group>
  );
}

/** A low-poly dog. */
function makeDog() {
  const g = new THREE.Group();
  const fur = toon('#a0672f');
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.75), fur);
  body.position.y = 0.45;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.3), fur);
  head.position.set(0, 0.68, 0.45);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.3), fur);
  tail.position.set(0, 0.6, -0.45);
  tail.rotation.x = -0.6;
  tail.name = 'tail';
  g.add(body, head, tail);
  for (const [x, z] of [
    [-0.12, 0.28],
    [0.12, 0.28],
    [-0.12, -0.28],
    [0.12, -0.28],
  ]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.08), fur);
    leg.position.set(x, 0.16, z);
    leg.name = 'leg';
    g.add(leg);
  }
  return g;
}

/** Every so often a dog gets on the pitch, does a lap of glory and leaves. */
function PitchDog() {
  const dog = useMemo(makeDog, []);
  const run = useRef({ next: 8, t: -1, z: 20, dir: 1 });
  useFrame((_, dt) => {
    const r = run.current;
    const s = useGame.getState();
    const inPlay = s.screen === 'play';
    if (r.t < 0) {
      dog.visible = false;
      r.next -= dt;
      if (r.next <= 0 && inPlay) {
        r.t = 0;
        r.z = 14 + Math.random() * 26;
        r.dir = Math.random() < 0.5 ? 1 : -1;
        audio.bark();
      }
      return;
    }
    r.t += dt;
    const x = -r.dir * 40 + r.dir * r.t * 7;
    dog.visible = true;
    dog.position.set(x, Math.abs(Math.sin(r.t * 14)) * 0.12, r.z + Math.sin(r.t * 2) * 3);
    dog.rotation.y = r.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    dog.children.forEach((c) => {
      if (c.name === 'leg') c.rotation.x = Math.sin(r.t * 20 + c.position.z * 10) * 0.7;
      if (c.name === 'tail') c.rotation.y = Math.sin(r.t * 25) * 0.6;
    });
    if (Math.abs(x) > 41) {
      r.t = -1;
      r.next = 30 + Math.random() * 30;
    }
  });
  return <primitive object={dog} />;
}

/** A pensioner on a mobility scooter, going the long way round. */
function Scooter() {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const t = (live.clock * 0.6) % 140;
    const z = t < 70 ? t - 5 : 135 - t;
    g.position.set(37.5, 0, z);
    g.rotation.y = t < 70 ? 0 : Math.PI;
  });
  return (
    <group ref={ref}>
      <mesh position={[0, 0.35, 0]} material={toon('#c22f4a')}>
        <boxGeometry args={[0.6, 0.3, 1.2]} />
      </mesh>
      <mesh position={[0, 0.8, 0.55]} rotation={[0.3, 0, 0]} material={toon('#333')}>
        <cylinderGeometry args={[0.03, 0.03, 0.8, 6]} />
      </mesh>
      <mesh position={[0, 0.45, 0.65]} material={toon('#dddddd')}>
        <boxGeometry args={[0.4, 0.3, 0.3]} />
      </mesh>
      <Person pos={[0, 0.1, -0.15]} shirt="#7a8fa6" seated />
    </group>
  );
}

function Park() {
  const worn = useMemo(() => new THREE.MeshLambertMaterial({ color: '#8a7a4e', transparent: true, opacity: 0.75, depthWrite: false }), []);
  const puddle = useMemo(() => new THREE.MeshLambertMaterial({ color: '#7d93a8', transparent: true, opacity: 0.8, depthWrite: false }), []);
  // The ice-cream van over the road strikes up during a run-up now and then.
  const phase = useGame((s) => s.phase);
  useEffect(() => {
    if (phase === 'runup' && Math.random() < 0.25) audio.chime();
  }, [phase]);
  return (
    <group>
      {/* Bald goalmouth and penalty spot, and the puddles that never dry. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 3]} material={worn}>
        <circleGeometry args={[3.2, 16]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 11]} material={worn}>
        <circleGeometry args={[1.2, 12]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-9, 0.014, 21]} scale={[1.6, 1, 1]} material={puddle}>
        <circleGeometry args={[1, 14]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[13, 0.014, 34]} scale={[1, 0.6, 1]} material={puddle}>
        <circleGeometry args={[1.4, 14]} />
      </mesh>
      <Sign lines={['NO BALL', 'GAMES']} bg="#ffffff" fg="#d1123f" pos={[5.2, 0, -2.6]} rotY={0} size={[2.6, 1.5]} post={1.7} />
      <Sign lines={['DOGS MUST BE', 'KEPT ON LEADS']} bg="#1b5e20" fg="#ffffff" pos={[-36.5, 0, 40]} rotY={Math.PI / 2} size={[1.8, 0.9]} post={1.1} />
      <Swings x={-24} z={-13} />
      <Bench x={-10} z={-8} />
      <BigDave />
      <Person pos={[-37, 0, 22]} shirt="#ffcc00" rotY={Math.PI / 2} />
      <Person pos={[-37.6, 0, 23]} shirt="#2e7cff" rotY={Math.PI / 2} />
      <Person pos={[-37, 0, 31]} shirt="#ff8fab" rotY={Math.PI / 2} />
      <Person pos={[37, 0, 12]} shirt="#00c2a8" rotY={-Math.PI / 2} />
      <Car x={-4} z={-17} color="#e0201b" />
      <Car x={-14} z={-17.5} color="#7a8fa6" />
      <IceCreamVan x={10} z={-17} />
      {[-34, -20, 22, 32].map((x, i) => (
        <Tree key={x} x={x} z={-10 - (i % 2) * 3} s={0.95 + (i % 3) * 0.15} />
      ))}
      {[6, 26, 48].map((z, i) => (
        <group key={z}>
          <Tree x={-44} z={z} s={1 + (i % 2) * 0.2} />
          <Tree x={45} z={z + 7} s={1.1 - (i % 2) * 0.15} />
        </group>
      ))}
      <PitchDog />
      <Scooter />
    </group>
  );
}

// ---------------------------------------------------------------------------
// League Two: a tea hut, a portakabin, a chalkboard, and the superfan with the drum.

function SmallGround() {
  const drummer = useRef<THREE.Group>(null);
  const beat = useRef(12);
  useFrame((_, dt) => {
    const s = useGame.getState();
    if (s.screen !== 'play') return;
    beat.current -= dt;
    if (beat.current <= 0) {
      audio.drum();
      beat.current = 18 + Math.random() * 14;
    }
    const arm = drummer.current?.getObjectByName('stick');
    if (arm) arm.rotation.x = beat.current > 17 ? Math.sin(live.clock * 15) * 0.8 : 0;
  });
  return (
    <group>
      {/* The tea hut */}
      <group position={[-30, 0, -9]}>
        <mesh position={[0, 1.3, 0]} material={toon('#2f6f4f')}>
          <boxGeometry args={[4, 2.6, 2.4]} />
        </mesh>
        <mesh position={[0, 2.8, 0]} rotation={[0.15, 0, 0]} material={toon('#5b4636')}>
          <boxGeometry args={[4.4, 0.15, 2.9]} />
        </mesh>
      </group>
      <Sign lines={['PIES £3.50', 'BOVRIL £2']} bg="#f5f0dc" fg="#2a2a2a" pos={[-30, 1.2, -7.7]} size={[2.6, 1.2]} post={0} />
      {/* The portakabin (the club offices) */}
      <group position={[24, 0, -11]}>
        <mesh position={[0, 1.4, 0]} material={toon('#8fa3b8')}>
          <boxGeometry args={[7, 2.8, 2.6]} />
        </mesh>
        {[-2, 0, 2].map((wx) => (
          <mesh key={wx} position={[wx, 1.7, 1.31]} material={toon('#bfe3ff')}>
            <boxGeometry args={[1, 0.7, 0.02]} />
          </mesh>
        ))}
      </group>
      <Sign lines={['SCORE?', 'ASK DAVE']} bg="#1f2a24" fg="#f2f2f2" pos={[12, 0, -9.5]} size={[2.4, 1.3]} post={1.6} />
      {/* The superfan, every game, with the drum */}
      <group ref={drummer} position={[8, 1.6, -8.9]} rotation={[0, Math.PI, 0]}>
        <Person pos={[0, 0, 0]} shirt="#7a1f3d" />
        <mesh position={[0, 1.1, -0.45]} rotation={[Math.PI / 2, 0, 0]} material={toon('#d33a2c')}>
          <cylinderGeometry args={[0.35, 0.35, 0.4, 14]} />
        </mesh>
        <mesh name="stick" position={[0.25, 1.45, -0.3]} material={toon('#d9c08a')}>
          <boxGeometry args={[0.04, 0.04, 0.5]} />
        </mesh>
      </group>
      {[-30, 26].map((x, i) => (
        <Tree key={x} x={x} z={-18 - i * 2} s={1.1} />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------
// League One: the mascot, doing keepy-ups badly.

function Mascot() {
  const ref = useRef<THREE.Group>(null);
  const ball = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const t = live.clock;
    const g = ref.current;
    if (g) {
      g.position.y = Math.abs(Math.sin(t * 3)) * 0.15;
      g.rotation.z = Math.sin(t * 1.5) * 0.08;
    }
    // Two touches, then it rolls away and he waddles after it.
    const c = t % 6;
    const b = ball.current;
    if (b) {
      if (c < 2.2) b.position.set(0.3, 0.3 + Math.abs(Math.sin(c * 4.3)) * 1.2, 0.6);
      else b.position.set(0.3 + (c - 2.2) * 0.9, 0.12, 0.6 + (c - 2.2) * 0.3);
    }
  });
  return (
    <group position={[-12, 0, -2.2]} rotation={[0, 0.3, 0]}>
      <group ref={ref}>
        <mesh position={[0, 1.2, 0]} material={toon('#ffcc00')}>
          <sphereGeometry args={[0.85, 14, 10]} />
        </mesh>
        <mesh position={[0, 2.2, 0.05]} material={toon('#ffcc00')}>
          <sphereGeometry args={[0.5, 12, 10]} />
        </mesh>
        <mesh position={[0, 2.15, 0.55]} rotation={[Math.PI / 2, 0, 0]} material={toon('#ff7a1a')}>
          <coneGeometry args={[0.14, 0.4, 8]} />
        </mesh>
        {[-0.18, 0.18].map((x) => (
          <group key={x}>
            <mesh position={[x, 2.35, 0.42]} material={toon('#ffffff')}>
              <sphereGeometry args={[0.13, 10, 8]} />
            </mesh>
            <mesh position={[x + 0.03, 2.33, 0.53]} material={toon('#111111')}>
              <sphereGeometry args={[0.06, 8, 6]} />
            </mesh>
          </group>
        ))}
        {[-0.3, 0.3].map((x) => (
          <mesh key={x} position={[x, 0.2, 0.1]} material={toon('#ff7a1a')}>
            <boxGeometry args={[0.25, 0.4, 0.45]} />
          </mesh>
        ))}
      </group>
      <mesh ref={ball} material={toon('#f2f2f2')}>
        <sphereGeometry args={[0.12, 10, 8]} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// The Championship and the top flight: the big screen, and what it shows.

const SCREEN_LINES: Record<number, string[][]> = {
  3: [
    ['WILL YOU MARRY ME,', 'KAREN?'],
    ['SHE SAID...', 'MAYBE'],
    ['PIE OF THE DAY:', 'CHICKEN BALTI'],
    ['ATTENDANCE: 14,207', '(AND A DOG)'],
    ['PLEASE STOP THROWING', 'SAUSAGE ROLLS'],
  ],
  4: [
    ['VAR CHECK:', 'VIBES'],
    ['CHECKING...', 'STILL CHECKING'],
    ['KISS CAM', '(PLEASE NOT THE STEWARDS)'],
    ['CORPORATE GUESTS:', 'THE MATCH IS ON'],
    ['CHANT OF THE DAY:', '(INAUDIBLE)'],
  ],
};

function BigScreen({ tier }: { tier: number }) {
  const lines = SCREEN_LINES[tier];
  const texes = useMemo(() => [...lines, ['GOAL!!!', '']].map((l) => signTexture(l, '#0b1020', l[0] === 'GOAL!!!' ? '#ffcc00' : '#7ee0ff', 512, 256, 46)), [lines]);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: texes[0] }), [texes]);
  useFrame(() => {
    const goal = live.goalAt >= 0 && live.clock - live.goalAt < 10;
    const want = goal ? texes[texes.length - 1] : texes[Math.floor(live.clock / 6) % lines.length];
    if (mat.map !== want) {
      mat.map = want;
      mat.needsUpdate = true;
    }
  });
  // Up on the roof of the stand behind the goal.
  const h = tier === 4 ? 4.5 : 3.4;
  return (
    <group position={[-22, tier === 4 ? 11.2 + h / 2 + 0.4 : 9.2 + h / 2 + 0.4, tier === 4 ? -12.6 : -10.9]}>
      <mesh material={toon('#1d1d2a')}>
        <boxGeometry args={[h * 2 + 0.6, h + 0.6, 0.5]} />
      </mesh>
      <mesh position={[0, 0, 0.26]} material={mat}>
        <planeGeometry args={[h * 2, h]} />
      </mesh>
    </group>
  );
}

/** Top flight: flags along the stand roofs. */
function Flags() {
  const flags = useMemo(() => {
    const out: { pos: [number, number, number]; color: string; rot: number }[] = [];
    const cols = ['#ff3d6e', '#ffffff', '#2e7cff', '#ffcc00'];
    for (let i = 0; i < 8; i++) if (Math.abs(-35 + i * 10 + 22) > 6) out.push({ pos: [-35 + i * 10, 11.3, -12], color: cols[i % 4], rot: 0 });
    return out;
  }, []);
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(() => refs.current.forEach((m, i) => m && (m.rotation.y = Math.sin(live.clock * 2 + i) * 0.35)));
  return (
    <group>
      {flags.map((f, i) => (
        <group key={i} position={f.pos}>
          <mesh position={[0, 1, 0]} material={toon('#cccccc')}>
            <cylinderGeometry args={[0.04, 0.04, 2, 6]} />
          </mesh>
          <mesh ref={(m) => (refs.current[i] = m)} position={[0, 1.6, 0]}>
            <planeGeometry args={[1.2, 0.7]} />
            <meshLambertMaterial color={f.color} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** What's around the pitch, by division. */
export function VenueProps({ tier }: { tier: number }) {
  if (tier === 0) return <Park />;
  if (tier === 1) return <SmallGround />;
  if (tier === 2) return <Mascot />;
  return (
    <>
      <BigScreen tier={tier} />
      {tier === 4 && <Flags />}
    </>
  );
}
