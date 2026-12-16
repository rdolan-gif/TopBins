import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { audio } from '../game/audio';
import { live } from '../game/live';
import { Mode, useGame } from '../game/store';
import { DEG } from '../sim/math';
import { MOMENT_NAMES, MOMENT_TYPES } from '../sim/moments';
import { yawDir, type ShotSetup } from '../sim/shot';
import { BALL_R } from '../sim/constants';
import { arrowLength } from '../scene/Actors';
import { LiveScore, Screens } from './Screens';
import { Coach, SweetMarker } from './Coach';
import { drillById } from '../sim/week';
import { isMove } from '../sim/passage';
import { useCareer } from '../game/career';
import { LEAGUE_NAMES } from '../sim/season';

const YAW_PER_PX = 0.085 * DEG;
const ELEV_PER_PX = 0.065 * DEG;

function spinLabel(x: number, y: number) {
  const o = Math.hypot(x, y);
  if (o < 0.12) return 'Knuckle';
  const parts: string[] = [];
  if (x > 0.22) parts.push('Curl ←');
  else if (x < -0.22) parts.push('Curl →');
  if (y > 0.28) parts.push('Dip');
  else if (y < -0.28) parts.push('Lift');
  return parts.length ? parts.join(' + ') : 'Driven';
}

/** Where the ball is on screen (px), for deciding whether a touch is a pull-back or a look around. */
function ballOnScreen(el: HTMLElement) {
  const cam = live.camera;
  if (!cam) return null;
  const B = useGame.getState().setup.ball;
  const r = el.getBoundingClientRect();
  const sp = new THREE.Vector3(B.x, B.y, B.z).project(cam);
  return { x: r.left + ((sp.x + 1) / 2) * r.width, y: r.top + ((1 - sp.y) / 2) * r.height };
}

/** Swing the camera round the ball by a finger's movement: across the screen turns, up and down tilts. */
function orbitBy(dx: number, dy: number) {
  const o = live.camOrbit;
  o.yaw += (dx / window.innerWidth) * Math.PI;
  o.tilt = Math.max(-0.9, Math.min(0.9, o.tilt + (dy / window.innerHeight) * 1.6));
}

const ZOOM_MIN = 0.6;
const ZOOM_MAX = 1.9;
const zoomTo = (z: number) => (live.camZoom = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)));

/** Drag controls: the screen direction of a pull-back -> a yaw for the ball (it goes the other way). */
function pullToYaw(dx: number, dy: number, el: HTMLElement): number | null {
  const s = useGame.getState();
  const cam = live.camera;
  if (!cam) return null;
  const B = s.setup.ball;
  const r = el.getBoundingClientRect();
  const sp = new THREE.Vector3(B.x, B.y, B.z).project(cam);
  const sx = r.left + ((sp.x + 1) / 2) * r.width;
  const sy = r.top + ((1 - sp.y) / 2) * r.height;
  // Pulling back: the ball goes opposite the drag.
  const l = Math.hypot(dx, dy) || 1;
  const tx = sx - (dx / l) * 140;
  const ty = sy - (dy / l) * 140;
  const ndc = new THREE.Vector2(((tx - r.left) / r.width) * 2 - 1, -((ty - r.top) / r.height) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, cam);
  const hit = new THREE.Vector3();
  if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit)) hit.copy(ray.ray.at(200, new THREE.Vector3()));
  const d = { x: hit.x - B.x, z: hit.z - B.z };
  if (Math.hypot(d.x, d.z) < 1e-3) return null;
  const g = s.setup.toGoal;
  return Math.atan2(g.x * d.z - g.z * d.x, g.x * d.x + g.z * d.z);
}

/** Drag controls: where a tap on the close-up lands on the ball, as you see it on screen (unit
 * disc: +x right, +y up). The centre of the ball you see is the centre of the strike. */
function tapToContact(cx: number, cy: number, el: HTMLElement): { x: number; y: number } | null {
  const s = useGame.getState();
  const cam = live.camera;
  if (!cam) return null;
  const r = el.getBoundingClientRect();
  const B = s.setup.ball;
  const c = new THREE.Vector3(B.x, B.y, B.z);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  const sc = c.clone().project(cam);
  const se = c.clone().addScaledVector(up, BALL_R).project(cam);
  const px = r.left + ((sc.x + 1) / 2) * r.width;
  const py = r.top + ((1 - sc.y) / 2) * r.height;
  const R = Math.abs(se.y - sc.y) * 0.5 * r.height;
  if (R < 4) return null;
  const x = (cx - px) / R;
  const y = -(cy - py) / R;
  // A touch generous: fingers are big.
  if (Math.hypot(x, y) > 1.15) return null;
  const m = Math.max(1, Math.hypot(x, y));
  return { x: x / m, y: y / m };
}

/** The power on the end of the pull-back arrow. */
function PullLabel() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const tip = new THREE.Vector3();
    const loop = () => {
      const el = ref.current;
      const s = useGame.getState();
      const cam = live.camera;
      if (el) {
        const on = live.pulling && s.phase === 'aim' && s.setup.controls === 'drag' && !!cam;
        el.style.display = on ? 'block' : 'none';
        if (on) {
          const B = s.setup.ball;
          const d = yawDir(s.setup.toGoal, live.pullYaw);
          const L = arrowLength(live.pullPower) + 0.6;
          tip.set(B.x + d.x * L, 0.3, B.z + d.z * L).project(cam!);
          el.style.left = `${((tip.x + 1) / 2) * 100}%`;
          el.style.top = `${((1 - tip.y) / 2) * 100}%`;
          el.textContent = `${Math.round(live.pullPower * 100)}%`;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div ref={ref} className="pull-label" aria-live="off" />;
}

/** Full-screen gesture layer: pull back and tap (drag controls), drag to aim and tap the timing
 * (headers and volleys), or tap to stop the meter. */
function GestureLayer() {
  const layer = useRef<HTMLDivElement>(null);
  const phase = useGame((s) => s.phase);
  const drag = useRef<{ x: number; y: number; yaw: number; elev: number; id: number; mode: 'pull' | 'orbit' } | null>(null);
  // Every finger on the glass (for the pinch), and the pinch in progress.
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; zoom: number; mx: number; my: number } | null>(null);
  const lastPhase = useRef(phase);
  const [dragged, setDragged] = useState(false);
  const type = useGame((s) => s.setup.type);
  const controls = useGame((s) => s.setup.controls);
  const active = phase === 'aim' || phase === 'power' || phase === 'cross' || phase === 'contact';
  const pass = useGame((s) => !!s.setup.receive || s.setup.type === 'pass' || s.setup.type === 'corner');
  const hint =
    controls === 'drag'
      ? pass
        ? 'Pull back to pass'
        : 'Pull back to shoot'
      : controls === 'timing'
        ? type === 'header'
          ? 'Aim your header'
          : 'Aim your volley'
        : 'Drag to aim';
  useEffect(() => {
    if (phase === 'aim') {
      setDragged(false);
      live.pulling = false;
      // A new decision looks from the default spot again (coming back from the strike screen keeps it).
      if (lastPhase.current !== 'contact') live.camOrbit = { yaw: 0, tilt: 0 };
    }
    lastPhase.current = phase;
  }, [phase]);
  useEffect(() => {
    // Desktop: the mouse wheel zooms.
    const el = layer.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (useGame.getState().phase !== 'aim') return;
      e.preventDefault();
      zoomTo(live.camZoom * Math.exp(e.deltaY * 0.0012));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);
  const pinchState = () => {
    const [a, b] = [...touches.current.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
  };
  const lift = (id: number) => {
    touches.current.delete(id);
    if (touches.current.size < 2) pinch.current = null;
    if (touches.current.size === 0) live.camUser = false;
  };
  return (
    <div
      ref={layer}
      className="gesture"
      style={{ pointerEvents: active ? 'auto' : 'none' }}
      onPointerDown={(e) => {
        audio.unlock();
        const s = useGame.getState();
        if (s.phase === 'contact') {
          const c = tapToContact(e.clientX, e.clientY, layer.current!);
          if (c) s.strike(c);
          return;
        }
        if (s.phase === 'power') {
          s.lockPower(live.meter);
          return;
        }
        if (s.phase === 'cross') {
          s.tapTiming();
          return;
        }
        if (s.phase !== 'aim' || live.dribbleFrom) return;
        try {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
        } catch {
          /* capture is a nicety */
        }
        touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.current.size >= 2) {
          // Two fingers: pinch to zoom. Drops any pull in progress.
          drag.current = null;
          live.pulling = false;
          live.camUser = true;
          const p = pinchState();
          pinch.current = { ...p, zoom: live.camZoom };
          return;
        }
        // One finger: on or near your man it's a pull-back; anywhere else it looks around.
        let mode: 'pull' | 'orbit' = 'pull';
        if (s.setup.controls === 'drag') {
          const b = ballOnScreen(layer.current!);
          const near = Math.max(90, window.innerWidth * 0.22);
          if (b && Math.hypot(e.clientX - b.x, e.clientY - b.y) > near) mode = 'orbit';
        }
        if (mode === 'orbit') live.camUser = true;
        drag.current = { x: e.clientX, y: e.clientY, yaw: s.yaw, elev: s.elev, id: e.pointerId, mode };
      }}
      onPointerMove={(e) => {
        const prev = touches.current.get(e.pointerId);
        if (prev) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch.current && touches.current.size >= 2) {
          const p = pinchState();
          zoomTo(pinch.current.zoom * Math.pow(pinch.current.d / Math.max(20, p.d), 0.7));
          pinch.current.mx = p.mx;
          pinch.current.my = p.my;
          return;
        }
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const s = useGame.getState();
        if (d.mode === 'orbit') {
          if (prev) orbitBy(e.clientX - prev.x, e.clientY - prev.y);
          return;
        }
        if (s.setup.controls === 'drag') {
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          const l = Math.hypot(dx, dy);
          if (l < 14) return;
          let yaw = pullToYaw(dx, dy, layer.current!);
          if (yaw === null) return;
          // In a shooting position the arrow stops at the edges of the cone.
          const cone = s.setup.cone;
          if (cone) yaw = Math.max(cone[0], Math.min(cone[1], yaw));
          live.pulling = true;
          live.pullYaw = yaw;
          live.pullPower = Math.max(0, Math.min(1, (l - 14) / (0.3 * window.innerHeight)));
          if (!dragged) setDragged(true);
          return;
        }
        s.setAim(d.yaw + (e.clientX - d.x) * YAW_PER_PX, d.elev - (e.clientY - d.y) * ELEV_PER_PX);
        if (!dragged) setDragged(true);
      }}
      onPointerUp={(e) => {
        lift(e.pointerId);
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        drag.current = null;
        const s = useGame.getState();
        if (d.mode === 'pull' && s.setup.controls === 'drag' && live.pulling) {
          live.pulling = false;
          if (live.pullPower > 0.04) {
            audio.tick();
            s.releaseAim(live.pullYaw, live.pullPower);
          }
        }
      }}
      onPointerCancel={(e) => {
        lift(e.pointerId);
        drag.current = null;
        live.pulling = false;
      }}
    >
      {phase === 'aim' && !dragged && <div className={`hint ${controls === 'drag' ? 'no-arrows' : ''}`}>{hint}</div>}
      {phase === 'aim' && controls === 'drag' && <div className="look-hint">Drag away from the ball to turn · pinch to zoom</div>}
      {phase === 'contact' && (
        <>
          <div className="hint tap-hint no-arrows">Tap the ball to strike</div>
          <div className="contact-guide">Low: lift · Middle: driven · Top: skids · Sides: curl</div>
          <button
            className="btn ghost small reaim"
            onPointerDown={(e) => {
              e.stopPropagation();
              useGame.getState().backToAim();
            }}
          >
            ↩ Aim again
          </button>
        </>
      )}
    </div>
  );
}

function BallWidget() {
  const contact = useGame((s) => s.contact);
  const phase = useGame((s) => s.phase);
  const contactSet = useGame((s) => s.contactSet);
  const ref = useRef<HTMLDivElement>(null);
  const set = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1;
    const y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    useGame.getState().setContact(x * 1.08, y * 1.08);
  };
  const header = useGame((s) => s.setup.type === 'header');
  const swipeMode = useGame((s) => s.setup.controls === 'swipe' || s.setup.controls === 'drag');
  const show = (phase === 'aim' || phase === 'power') && !header && !swipeMode;
  return (
    <div className={`ballwidget ${show ? '' : 'hidden'}`}>
      <div
        ref={ref}
        className={`ballface ${!contactSet && phase === 'aim' ? 'pulse' : ''}`}
        onPointerDown={(e) => {
          audio.unlock();
          const st = useGame.getState();
          if (st.phase === 'power') return st.lockPower(live.meter);
          if (st.phase !== 'aim') return;
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          set(e);
        }}
        onPointerMove={(e) => {
          if (e.buttons && useGame.getState().phase === 'aim') set(e);
        }}
      >
        <div className="cross h" />
        <div className="cross v" />
        <div className="dot" style={{ left: `${50 + contact.x * 46}%`, top: `${50 - contact.y * 46}%` }} />
      </div>
      <div className="spinlabel">{spinLabel(contact.x, contact.y)}</div>
    </div>
  );
}

function PowerMeter() {
  const phase = useGame((s) => s.phase);
  const sweet = useGame((s) => s.setup.sweet);
  const timing = useGame((s) => s.setup.controls === 'timing');
  const needle = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  const running = phase === 'power' || phase === 'cross';
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    const loop = () => {
      if (needle.current) needle.current.style.bottom = `${live.meter * 100}%`;
      if (fill.current) fill.current.style.height = `${live.meter * 100}%`;
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [running]);
  const swipeMode = useGame((s) => s.setup.controls === 'swipe' || s.setup.controls === 'drag');
  const show = (phase === 'power' || phase === 'aim' || phase === 'cross') && !swipeMode;
  return (
    <div className={`meter ${show ? '' : 'hidden'} ${running ? 'live' : ''}`}>
      <div className="meter-track">
        <div ref={fill} className="meter-fill" style={{ height: running ? undefined : '0%' }} />
        <div
          className="meter-sweet"
          style={{ bottom: `${(sweet.center - sweet.width / 2) * 100}%`, height: `${sweet.width * 100}%` }}
        />
        <div ref={needle} className="meter-needle" style={{ bottom: running ? undefined : '0%' }} />
      </div>
      <div className="meter-label">{timing ? 'TIMING' : 'POWER'}</div>
    </div>
  );
}

const ACTION: Record<ShotSetup['type'], [string, string]> = {
  freekick: ['STRIKE', 'TAP!'],
  penalty: ['SHOOT', 'TAP!'],
  edge: ['SHOOT', 'TAP!'],
  oneOnOne: ['SHOOT', 'TAP!'],
  corner: ['CROSS', 'TAP!'],
  pass: ['PASS', 'TAP!'],
  header: ['GO', 'HEAD IT!'],
  volley: ['GO', 'HIT IT!'],
};

function StrikeButton() {
  const phase = useGame((s) => s.phase);
  const type = useGame((s) => s.setup.type);
  const swipeMode = useGame((s) => s.setup.controls === 'swipe' || s.setup.controls === 'drag');
  if (phase !== 'aim' && phase !== 'power' && phase !== 'cross') return null;
  if (swipeMode) return null;
  const [idle, live2] = ACTION[type];
  return (
    <button
      className={`strike ${phase !== 'aim' ? 'tap' : ''}`}
      onPointerDown={(e) => {
        e.stopPropagation();
        audio.unlock();
        const s = useGame.getState();
        if (s.phase === 'aim') {
          audio.tick();
          s.startPower();
        } else if (s.phase === 'power') s.lockPower(live.meter);
        else if (s.phase === 'cross') s.tapTiming();
      }}
    >
      {phase === 'aim' ? idle : live2}
    </button>
  );
}

/** Open play: how long until you're closed down. */
function PressureBar() {
  const phase = useGame((s) => s.phase);
  const window = useGame((s) => s.setup.window);
  const bar = useRef<HTMLDivElement>(null);
  const active = !!window && (phase === 'aim' || phase === 'power');
  useEffect(() => {
    if (!active || !window) return;
    let raf = 0;
    const loop = () => {
      const left = Math.max(0, 1 - live.aimT / window);
      if (bar.current) {
        bar.current.style.width = `${left * 100}%`;
        bar.current.style.background = left < 0.35 ? 'var(--pink)' : 'var(--yellow)';
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [active, window]);
  if (!active) return null;
  return (
    <div className={`pressure ${useGame.getState().match ? 'low' : ''}`} role="timer" aria-label="Time before you're closed down">
      <div className="pressure-label">CLOSING IN</div>
      <div className="pressure-track">
        <div ref={bar} className="pressure-fill" />
      </div>
    </div>
  );
}

function subtitle(s: ShotSetup) {
  const side = Math.abs(s.angleDeg) < 8 ? 'central' : s.angleDeg > 0 ? 'right side' : 'left side';
  switch (s.type) {
    case 'freekick':
      return `${side} · ${s.wall.players.length}-man wall`;
    case 'penalty':
      return 'Keeper on his line';
    case 'edge':
      return 'Find the corner';
    case 'oneOnOne':
      return 'Keeper rushing out';
    case 'corner':
      return 'Pick out a teammate';
    case 'header':
      return 'Time your jump';
    case 'volley':
      return 'Cut-back incoming';
    case 'pass':
      return s.target ? 'Through the cones' : s.receive === 'control' ? 'Pick your pass' : 'Play your teammate in';
  }
}

const LEAGUES = LEAGUE_NAMES;

function PracticeSheet() {
  const open = useGame((s) => s.practiceOpen);
  const mode = useGame((s) => s.mode);
  const league = useGame((s) => s.league);
  const [m, setM] = useState<Mode>(mode);
  const [l, setL] = useState(league);
  useEffect(() => {
    if (open) {
      setM(mode);
      setL(league);
    }
  }, [open, mode, league]);
  if (!open) return null;
  const st = useGame.getState();
  return (
    <div className="sheet-backdrop" onPointerDown={(e) => e.target === e.currentTarget && st.openPractice(false)}>
      <div className="practice" role="dialog" aria-label="Practice settings">
        <h2>Practice</h2>
        <h3>Moment</h3>
        <div className="opt-row">
          {(['mixed', ...MOMENT_TYPES] as Mode[]).map((t) => (
            <button key={t} className={`chip ${m === t ? 'on' : ''}`} aria-pressed={m === t} onClick={() => setM(t)}>
              {t === 'mixed' ? 'Mixed' : MOMENT_NAMES[t]}
            </button>
          ))}
        </div>
        <h3>League level</h3>
        <div className="opt-row">
          {LEAGUES.map((name, i) => (
            <button key={name} className={`chip ${l === i + 1 ? 'on' : ''}`} aria-pressed={l === i + 1} onClick={() => setL(i + 1)}>
              {i + 1} · {name}
            </button>
          ))}
        </div>
        <div className="practice-actions">
          <button className="btn ghost" onClick={() => st.openPractice(false)}>
            Cancel
          </button>
          <button className="btn go" onClick={() => st.setPractice(m, l)}>
            Play ▸
          </button>
        </div>
      </div>
    </div>
  );
}

function TopBar() {
  const score = useGame((s) => s.score);
  const streak = useGame((s) => s.streak);
  const best = useGame((s) => s.best);
  const setup = useGame((s) => s.setup);
  const goals = useGame((s) => s.goals);
  const shots = useGame((s) => s.shots);
  const league = useGame((s) => s.league);
  const inMatch = useGame((s) => !!s.match);
  const drill = useGame((s) => s.drill);
  const hero = useGame((s) => s.cast?.hero);
  const mate = hero && !hero.you ? hero : null;
  const [muted, setMuted] = useState(false);
  return (
    <div className="topbar">
      <div className="pill score">
        <span className="k">SCORE</span>
        <span className="v">{score.toLocaleString()}</span>
      </div>
      <button className="center-info" onClick={() => !inMatch && !drill && useGame.getState().openPractice(true)} aria-label={inMatch ? setup.title : 'Practice settings'}>
        {inMatch && <LiveScore />}
        {drill && <DrillProgress />}
        <div className="moment">{setup.title}</div>
        <div className="dist">{setup.type === 'corner' || setup.type === 'pass' || inMatch ? '' : `${setup.distance.toFixed(0)}m`}</div>
        {mate && (
          <div className="playing-as">
            On the ball: #{mate.number} {mate.name}
          </div>
        )}
        <div className="sub">
          {subtitle(setup)}
          {inMatch || drill ? '' : ` · L${league} ▾`}
        </div>
      </button>
      <div className={`pill streak ${streak >= 3 ? 'hot' : ''}`}>
        <span className="k">{streak >= 3 ? '🔥 STREAK' : 'STREAK'}</span>
        <span className="v">{streak}</span>
        <span className="best">
          best {best} · {goals}/{shots}
        </span>
      </div>
      <button
        className="mute"
        onClick={() => {
          audio.unlock();
          audio.setMuted(!muted);
          setMuted(!muted);
        }}
        aria-label={muted ? 'Unmute' : 'Mute'}
      >
        {muted ? '🔇' : '🔊'}
      </button>
      {!inMatch && (
        <button className="locker-link" onClick={() => useGame.getState().goHome()}>
          Menu
        </button>
      )}
    </div>
  );
}

/** Swipe feedback: too hard or too soft. */
/** What the contact felt like, the moment you strike it. */
function contactMsg() {
  const s = useGame.getState();
  if (s.setup.controls !== 'drag' || !s.record) return 'SLICED IT';
  return s.record.launch.spray > 0.5 ? 'SCUFFED IT' : 'DECENT CONTACT';
}

function ContactFlash() {
  const phase = useGame((s) => s.phase);
  const perfect = useGame((s) => s.perfect);
  const kickNo = useGame((s) => s.kickNo);
  const timing = useGame((s) => s.setup.controls === 'timing');
  const beat = useGame((s) => s.record?.result.beat ?? null);
  if (perfect === null || !(phase === 'runup' || phase === 'flight' || (timing && phase === 'cross'))) return null;
  if (phase === 'flight' && !timing && !beat) return null;
  return (
    <div key={kickNo} className={`contact-flash ${perfect ? 'perfect' : 'off'}`}>
      {beat && phase !== 'runup' ? beat : perfect ? (timing ? 'PERFECT TIMING!' : 'PERFECT CONTACT!') : timing ? 'NOT QUITE' : contactMsg()}
    </div>
  );
}

function ResultBanner() {
  const banner = useGame((s) => s.banner);
  const phase = useGame((s) => s.phase);
  if (!banner || (phase !== 'result' && phase !== 'summary' && phase !== 'replay')) return null;
  // (hidden while you celebrate)
  return (
    <div className={`banner tier-${banner.tier} ${phase === 'replay' ? 'small' : ''}`}>
      <div className="label">{banner.label}</div>
      {banner.points > 0 && <div className="points">+{banner.points}</div>}
      {phase !== 'replay' && (
        <div className="lines">
          {banner.lines.map((l) => (
            <div key={l}>{l}</div>
          ))}
        </div>
      )}
    </div>
  );
}

function ReplayTag() {
  const phase = useGame((s) => s.phase);
  if (phase === 'celebrate')
    return (
      <button className="skip" onClick={() => useGame.getState().startReplay()}>
        SKIP ▸▸
      </button>
    );
  if (phase !== 'replay') return null;
  const loop = !!useGame.getState().match;
  return (
    <>
      <div className="replay-tag">
        <span className="rec" /> REPLAY
      </div>
      {!loop && (
        <button className="skip" onClick={() => useGame.getState().toSummary()}>
          SKIP ▸▸
        </button>
      )}
    </>
  );
}

/** Training: which drill, and a pip per kick (filled for a hit). */
function DrillProgress() {
  const drill = useGame((s) => s.drill)!;
  const def = drillById(drill.id);
  return (
    <div className="drill-progress">
      <div className="dp-name">
        {def.name} drill · {Math.min(drill.kick + 1, def.kicks)}/{def.kicks}
      </div>
      <div className="dp-pips">
        {Array.from({ length: def.kicks }, (_, i) => (
          <span key={i} className={`hex ${i < drill.marks.length ? (drill.marks[i] ? 'hit' : 'miss') : i === drill.kick ? 'now' : ''}`}>
            <i>{i < drill.marks.length ? (drill.marks[i] ? '✓' : '✕') : ''}</i>
          </span>
        ))}
      </div>
    </div>
  );
}

function Summary() {
  const phase = useGame((s) => s.phase);
  const banner = useGame((s) => s.banner);
  const inMatch = useGame((s) => !!s.match);
  // In a match, a goal's replay loops until you carry on.
  if (phase !== 'summary' && !(inMatch && phase === 'replay')) return null;
  const goal = banner && ['goal', 'topbins', 'screamer', 'assist'].includes(banner.tier);
  const drill = useGame.getState().drill;
  if (drill) {
    const last = drill.kick + 1 >= drillById(drill.id).kicks;
    return (
      <div className="summary">
        <button className="btn ghost" onClick={() => useGame.getState().startReplay()}>
          ⟲ Replay
        </button>
        <button className="btn go" onClick={() => useGame.getState().drillNext()}>
          {last ? 'Finish drill ▸' : 'Next ▸'}
        </button>
      </div>
    );
  }
  // The dog: once a match, a missed set piece can be taken again.
  const st = useGame.getState();
  const m = st.match;
  const dogRetry =
    inMatch && m && !m.dogUsed && !goal && phase === 'summary' && !isMove(m.plan.moments[m.idx].start) && !m.plan.moments[m.idx].mate && useCareer.getState().owned.pets.includes('dog');
  // The Rewind booster: a chance that's just failed can be taken again from the last decision.
  const rewind = inMatch && m && !goal && phase === 'summary' && !!m.boosters?.includes('rewind') && !m.rewindUsed;
  if (inMatch)
    return (
      <div className="summary">
        {rewind && (
          <button className="btn alt" onClick={() => useGame.getState().rewind()}>
            ⏪ Rewind
          </button>
        )}
        {dogRetry && !rewind && (
          <button className="btn alt" onClick={() => useGame.getState().dogRetry()}>
            🐶 Retry
          </button>
        )}
        {useGame.getState().record && phase !== 'replay' && (
          <button className="btn ghost" onClick={() => useGame.getState().startReplay()}>
            ⟲ Replay
          </button>
        )}
        <button className="btn go" onClick={() => useGame.getState().continueMatch()}>
          Continue ▸
        </button>
      </div>
    );
  return (
    <div className="summary">
      <button className="btn ghost" onClick={() => useGame.getState().startReplay()}>
        ⟲ Replay
      </button>
      {!goal && (
        <button className="btn alt" onClick={() => useGame.getState().retryKick()}>
          Retry
        </button>
      )}
      <button className="btn go" onClick={() => useGame.getState().nextKick()}>
        Next kick ▸
      </button>
    </div>
  );
}

/** A goal in a match: the target, big, with the pip ticking over; then it tucks away to the bottom. */
function GoalPanel() {
  const phase = useGame((s) => s.phase);
  const match = useGame((s) => s.match);
  const [, tick] = useState(0);
  const scored = useGame((s) => !!s.record?.result.isGoal);
  const show = !!match && scored && (phase === 'celebrate' || phase === 'replay' || phase === 'summary' || phase === 'result');
  useEffect(() => {
    if (!show) return;
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, [show]);
  if (!show || !match) return null;
  const { plan, outcomes } = match;
  const done = outcomes.filter((o) => o.team).length;
  // Big while the celebration gets going (or the start of the replay, for an assist), then tucked away.
  const big = (phase === 'celebrate' && live.celebT < 2.4) || (phase === 'replay' && live.replayAngle === 0 && live.t < 1.2 && !!useGame.getState().record?.result.assist);
  return (
    <div className={`goal-panel ${big ? 'big' : 'small'}`}>
      <div className="gp-pips">
        {plan.moments.map((_, i) => {
          const o = outcomes[i];
          return <span key={i} className={`gp-pip ${o ? (o.team ? 'ok' : 'x') : ''} ${i === outcomes.length - 1 && o?.team ? 'new' : ''}`}><i>{o ? (o.team ? '✓' : '✕') : ''}</i></span>;
        })}
      </div>
      <div className="gp-counts">
        <span className={done >= plan.toWin ? 'met' : ''}>
          <small>WIN</small>
          <b>
            {Math.min(done, plan.toWin)}/{plan.toWin}
          </b>
        </span>
        <span className={done >= plan.toDraw ? 'met' : ''}>
          <small>DRAW</small>
          <b>
            {Math.min(done, plan.toDraw)}/{plan.toDraw}
          </b>
        </span>
      </div>
    </div>
  );
}

/** Open play: what just happened (a reception, a skill, a tackle), floating up for a moment. */
function PlayMsg() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    let shown = '';
    const loop = () => {
      const el = ref.current;
      const m = live.playMsg;
      if (el) {
        const age = m ? live.clock - m.at : 99;
        const on = !!m && age < 1.3 && !!live.play;
        el.style.display = on ? 'block' : 'none';
        if (on) {
          if (shown !== `${m!.text}${m!.at}`) {
            shown = `${m!.text}${m!.at}`;
            el.textContent = m!.text;
          }
          el.style.opacity = String(Math.min(1, (1.3 - age) * 3));
          el.style.transform = `translate(-50%, ${-age * 30}px) scale(${1 + Math.max(0, 0.15 - age) * 2})`;
        }
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div ref={ref} className="play-msg" />;
}

function Flash() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      if (ref.current) ref.current.style.opacity = String(live.flash * 0.55);
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);
  return <div ref={ref} className="flash" />;
}

export function Hud() {
  const screen = useGame((s) => s.screen);
  if (screen !== 'play')
    return (
      <div className="hud">
        <Screens />
      </div>
    );
  return (
    <div className="hud">
      <GestureLayer />
      <SweetMarker />
      <PullLabel />
      <PlayMsg />
      <GoalPanel />
      <Flash />
      <TopBar />
      <PressureBar />
      <ContactFlash />
      <ResultBanner />
      <ReplayTag />
      <div className="controls">
        <BallWidget />
        <StrikeButton />
        <PowerMeter />
      </div>
      <Summary />
      <Coach />
      <PracticeSheet />
    </div>
  );
}
