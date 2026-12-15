import { useEffect, useRef, useState } from 'react';
import { audio } from '../game/audio';
import { live } from '../game/live';
import { Mode, useGame } from '../game/store';
import { DEG } from '../sim/math';
import { MOMENT_NAMES, MOMENT_TYPES } from '../sim/moments';
import type { ShotSetup } from '../sim/shot';
import { LiveScore, Screens } from './Screens';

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

/** Full-screen gesture layer: drag to aim in the aim phase, tap to stop the meter in the power phase. */
function GestureLayer() {
  const phase = useGame((s) => s.phase);
  const drag = useRef<{ x: number; y: number; yaw: number; elev: number; id: number } | null>(null);
  const [dragged, setDragged] = useState(false);
  const type = useGame((s) => s.setup.type);
  const controls = useGame((s) => s.setup.controls);
  const active = phase === 'aim' || phase === 'power' || phase === 'cross';
  const hint = controls === 'timing' ? (type === 'header' ? 'Aim your header' : 'Aim your volley') : type === 'pass' ? 'Aim the pass' : type === 'corner' ? 'Aim your delivery' : 'Drag to aim';
  return (
    <div
      className="gesture"
      style={{ pointerEvents: active ? 'auto' : 'none' }}
      onPointerDown={(e) => {
        audio.unlock();
        const s = useGame.getState();
        if (s.phase === 'power') {
          s.lockPower(live.meter);
          return;
        }
        if (s.phase === 'cross') {
          s.tapTiming();
          return;
        }
        if (s.phase !== 'aim') return;
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, yaw: s.yaw, elev: s.elev, id: e.pointerId };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || d.id !== e.pointerId) return;
        const s = useGame.getState();
        s.setAim(d.yaw + (e.clientX - d.x) * YAW_PER_PX, d.elev - (e.clientY - d.y) * ELEV_PER_PX);
        if (!dragged) setDragged(true);
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      {phase === 'aim' && !dragged && <div className="hint">{hint}</div>}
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
  const show = (phase === 'aim' || phase === 'power') && !header;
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
  const show = phase === 'power' || phase === 'aim' || phase === 'cross';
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
  if (phase !== 'aim' && phase !== 'power' && phase !== 'cross') return null;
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
    <div className="pressure" role="timer" aria-label="Time before you're closed down">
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
      return `${s.movers.filter((m) => m.role === 'def').length} defenders closing`;
    case 'oneOnOne':
      return 'Keeper rushing out';
    case 'corner':
      return 'Pick out a teammate';
    case 'header':
      return 'Time your jump';
    case 'volley':
      return 'Cut-back incoming';
    case 'pass':
      return 'Play your teammate in';
  }
}

const LEAGUES = ['Sunday League', 'Non-League', 'League Two', 'Championship', 'Top Flight'];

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
  const [muted, setMuted] = useState(false);
  return (
    <div className="topbar">
      <div className="pill score">
        <span className="k">SCORE</span>
        <span className="v">{score.toLocaleString()}</span>
      </div>
      <button className="center-info" onClick={() => !inMatch && useGame.getState().openPractice(true)} aria-label={inMatch ? setup.title : 'Practice settings'}>
        {inMatch && <LiveScore />}
        <div className="moment">{setup.title}</div>
        <div className="dist">{setup.type === 'corner' || setup.type === 'pass' || inMatch ? '' : `${setup.distance.toFixed(0)}m`}</div>
        <div className="sub">
          {subtitle(setup)}
          {inMatch ? '' : ` · L${league} ▾`}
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

function ContactFlash() {
  const phase = useGame((s) => s.phase);
  const perfect = useGame((s) => s.perfect);
  const kickNo = useGame((s) => s.kickNo);
  const timing = useGame((s) => s.setup.controls === 'timing');
  if (perfect === null || !(phase === 'runup' || (timing && (phase === 'cross' || phase === 'flight')))) return null;
  return (
    <div key={kickNo} className={`contact-flash ${perfect ? 'perfect' : 'off'}`}>
      {perfect ? (timing ? 'PERFECT TIMING!' : 'PERFECT!') : timing ? 'NOT QUITE' : 'SLICED IT'}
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
  return (
    <>
      <div className="replay-tag">
        <span className="rec" /> REPLAY
      </div>
      <button className="skip" onClick={() => useGame.getState().toSummary()}>
        SKIP ▸▸
      </button>
    </>
  );
}

function Summary() {
  const phase = useGame((s) => s.phase);
  const banner = useGame((s) => s.banner);
  const inMatch = useGame((s) => !!s.match);
  if (phase !== 'summary') return null;
  const goal = banner && ['goal', 'topbins', 'screamer', 'assist'].includes(banner.tier);
  if (inMatch)
    return (
      <div className="summary">
        <button className="btn ghost" onClick={() => useGame.getState().startReplay()}>
          ⟲ Replay
        </button>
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
      <PracticeSheet />
    </div>
  );
}
