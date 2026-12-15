import { useEffect, useRef, useState } from 'react';
import { audio } from '../game/audio';
import { live } from '../game/live';
import { useGame } from '../game/store';
import { DEG } from '../sim/math';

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
  const active = phase === 'aim' || phase === 'power';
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
      {phase === 'aim' && !dragged && <div className="hint">Drag to aim</div>}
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
  const show = phase === 'aim' || phase === 'power';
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
  const needle = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (phase !== 'power') return;
    let raf = 0;
    const loop = () => {
      if (needle.current) needle.current.style.bottom = `${live.meter * 100}%`;
      if (fill.current) fill.current.style.height = `${live.meter * 100}%`;
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [phase]);
  const show = phase === 'power' || phase === 'aim';
  return (
    <div className={`meter ${show ? '' : 'hidden'} ${phase === 'power' ? 'live' : ''}`}>
      <div className="meter-track">
        <div ref={fill} className="meter-fill" style={{ height: phase === 'power' ? undefined : '0%' }} />
        <div
          className="meter-sweet"
          style={{ bottom: `${(sweet.center - sweet.width / 2) * 100}%`, height: `${sweet.width * 100}%` }}
        />
        <div ref={needle} className="meter-needle" style={{ bottom: phase === 'power' ? undefined : '0%' }} />
      </div>
      <div className="meter-label">POWER</div>
    </div>
  );
}

function StrikeButton() {
  const phase = useGame((s) => s.phase);
  if (phase !== 'aim' && phase !== 'power') return null;
  return (
    <button
      className={`strike ${phase === 'power' ? 'tap' : ''}`}
      onPointerDown={(e) => {
        e.stopPropagation();
        audio.unlock();
        const s = useGame.getState();
        if (s.phase === 'aim') {
          audio.tick();
          s.startPower();
        } else if (s.phase === 'power') s.lockPower(live.meter);
      }}
    >
      {phase === 'power' ? 'TAP!' : 'STRIKE'}
    </button>
  );
}

function TopBar() {
  const score = useGame((s) => s.score);
  const streak = useGame((s) => s.streak);
  const best = useGame((s) => s.best);
  const setup = useGame((s) => s.setup);
  const goals = useGame((s) => s.goals);
  const shots = useGame((s) => s.shots);
  const [muted, setMuted] = useState(false);
  const side = Math.abs(setup.angleDeg) < 8 ? 'central' : setup.angleDeg > 0 ? 'right side' : 'left side';
  return (
    <div className="topbar">
      <div className="pill score">
        <span className="k">SCORE</span>
        <span className="v">{score.toLocaleString()}</span>
      </div>
      <div className="center-info">
        <div className="dist">{setup.distance.toFixed(0)}m</div>
        <div className="sub">
          {side} · {setup.wall.players.length}-man wall
        </div>
      </div>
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
      <a className="locker-link" href="#locker">
        Locker
      </a>
    </div>
  );
}

function ContactFlash() {
  const phase = useGame((s) => s.phase);
  const perfect = useGame((s) => s.perfect);
  const kickNo = useGame((s) => s.kickNo);
  if (phase !== 'runup' || perfect === null) return null;
  return (
    <div key={kickNo} className={`contact-flash ${perfect ? 'perfect' : 'off'}`}>
      {perfect ? 'PERFECT!' : 'SLICED IT'}
    </div>
  );
}

function ResultBanner() {
  const banner = useGame((s) => s.banner);
  const phase = useGame((s) => s.phase);
  if (!banner || (phase !== 'result' && phase !== 'summary' && phase !== 'replay')) return null;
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
  if (phase !== 'summary') return null;
  const goal = banner && ['goal', 'topbins', 'screamer'].includes(banner.tier);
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
  return (
    <div className="hud">
      <GestureLayer />
      <Flash />
      <TopBar />
      <ContactFlash />
      <ResultBanner />
      <ReplayTag />
      <div className="controls">
        <BallWidget />
        <StrikeButton />
        <PowerMeter />
      </div>
      <Summary />
    </div>
  );
}
