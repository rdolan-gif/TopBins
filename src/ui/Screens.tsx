import { useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../game/audio';
import type { TeamKit } from '../game/look';
import { CelebrationChoice, useProfile } from '../game/profile';
import { useGame } from '../game/store';
import { completed, MatchPlan, matchRating, Outcome, scoreAt } from '../sim/match';
import { isMove, START_NAMES } from '../sim/passage';
import { CELEBRATIONS } from '../scene/Celebration';
import { Crest } from './Crest';

// The match wrapper around the moments: home, pre-match, the ticker between your moments,
// and full time with your rating.

export const LEAGUES = ['Sunday League', 'Non-League', 'League Two', 'Championship', 'Top Flight'];

/** A little shirt in club colours. */
export function Shirt({ kit, size = 54, number }: { kit: TeamKit; size?: number; number?: number }) {
  const id = useMemo(() => `s${Math.random().toString(36).slice(2, 8)}`, []);
  const stripe = (() => {
    switch (kit.pattern) {
      case 'stripes':
        return [14, 26, 38].map((x) => <rect key={x} x={x} y="0" width="6" height="60" fill={kit.secondary} />);
      case 'hoops':
        return [18, 32, 46].map((y) => <rect key={y} x="0" y={y} width="60" height="6" fill={kit.secondary} />);
      case 'halves':
        return <rect x="30" y="0" width="30" height="60" fill={kit.secondary} />;
      case 'sash':
        return <polygon points="8,8 18,8 52,56 42,56" fill={kit.secondary} />;
      case 'band':
        return <rect x="0" y="24" width="60" height="9" fill={kit.secondary} />;
      case 'sleeves':
        return (
          <>
            <rect x="0" y="0" width="14" height="60" fill={kit.secondary} />
            <rect x="46" y="0" width="14" height="60" fill={kit.secondary} />
          </>
        );
      default:
        return null;
    }
  })();
  const path = 'M18 4 L24 2 Q30 8 36 2 L42 4 L58 16 L51 26 L46 22 L46 58 L14 58 L14 22 L9 26 L2 16 Z';
  return (
    <svg width={size} height={size} viewBox="0 0 60 60" aria-hidden="true">
      <defs>
        <clipPath id={id}>
          <path d={path} />
        </clipPath>
      </defs>
      <path d={path} fill={kit.primary} />
      <g clipPath={`url(#${id})`}>{stripe}</g>
      <path d={path} fill="none" stroke="#1d1d3a" strokeWidth="3" strokeLinejoin="round" />
      {number !== undefined && (
        <text x="30" y="44" textAnchor="middle" fontFamily="Rubik, Arial Black, sans-serif" fontWeight="900" fontSize="18" fill={kit.numberColor} stroke={kit.primary} strokeWidth="1">
          {number}
        </text>
      )}
    </svg>
  );
}

function Home() {
  const club = useGame((s) => s.club);
  const league = useGame((s) => s.league);
  const best = useGame((s) => s.best);
  const st = useGame.getState();
  return (
    <div className="screen home">
      <div className="logo">
        TOP
        <br />
        BINS
      </div>
      <div className="club-card">
        <Crest club={club} size={48} />
        <Shirt kit={club.kit} size={56} number={useProfile.getState().look.kit.number} />
        <div>
          <div className="club-name">{club.name}</div>
          <div className="club-sub">
            {LEAGUES[league - 1]} · best streak {best}
          </div>
        </div>
      </div>
      <div className="menu">
        <button className="btn go big" onClick={() => (audio.unlock(), st.newMatch())}>
          Play match ▸
        </button>
        <button className="btn ghost big" onClick={() => (audio.unlock(), st.startPractice())}>
          Practice
        </button>
        <a className="btn alt big" href="#locker">
          Locker room
        </a>
      </div>
    </div>
  );
}

function Fixture({ compact = false }: { compact?: boolean }) {
  const match = useGame((s) => s.match)!;
  const { plan } = match;
  const home = plan.youAreHome ? plan.you : plan.opp;
  const away = plan.youAreHome ? plan.opp : plan.you;
  return (
    <div className={`fixture ${compact ? 'compact' : ''}`}>
      {[home, away].map((c, i) => (
        <div key={c.name} className="team" style={{ gridColumn: i ? 3 : 1, gridRow: 1 }}>
          <div className="badges">
            <Crest club={c} size={compact ? 30 : 44} />
            <Shirt kit={c.kit} size={compact ? 34 : 50} />
          </div>
          <div className={`team-name ${c === plan.you ? 'you' : ''}`}>{c.name}</div>
        </div>
      ))}
      <div className="vs" style={{ gridColumn: 2, gridRow: 1 }}>
        v
      </div>
    </div>
  );
}

function Prematch() {
  const league = useGame((s) => s.league);
  const celebration = useProfile((s) => s.celebration);
  const match = useGame((s) => s.match)!;
  const st = useGame.getState();
  return (
    <div className="screen panel-screen">
      <div className="panel">
        <div className="eyebrow">{LEAGUES[league - 1]} · {match.plan.youAreHome ? 'Home' : 'Away'}</div>
        <Fixture />
        <div className="objective">
          <div className="obj-big">
            {match.plan.moments.length} attacks
          </div>
          <div className="obj-rows">
            <span className="win">
              Score <b>{match.plan.toWin}</b> to win
            </span>
            <span className="draw">
              <b>{match.plan.toDraw}</b> to draw
            </span>
          </div>
        </div>
        <p className="blurb">
          {match.plan.opp.name} will score {match.plan.oppGoals.length === 1 ? 'once' : `${match.plan.oppGoals.length} times`}. Every attack you finish is a goal for us. You control the whole move: swipe passes between teammates, then shoot. You're the one with the ★.
        </p>
        <h3>League level</h3>
        <div className="opt-row">
          {LEAGUES.map((name, i) => (
            <button
              key={name}
              className={`chip ${league === i + 1 ? 'on' : ''}`}
              aria-pressed={league === i + 1}
              onClick={() => {
                useGame.setState({ league: i + 1 });
                try {
                  localStorage.setItem('topbins.league', String(i + 1));
                } catch {
                  /* ignore */
                }
                st.newMatch();
              }}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <h3>Goal celebration</h3>
        <div className="opt-row">
          {[{ id: 'random', name: 'Surprise me' }, ...CELEBRATIONS].map((c) => (
            <button key={c.id} className={`chip ${celebration === c.id ? 'on' : ''}`} aria-pressed={celebration === c.id} onClick={() => useProfile.getState().setCelebration(c.id as CelebrationChoice)}>
              {c.name}
            </button>
          ))}
        </div>
        <div className="row-actions">
          <button className="btn ghost" onClick={() => st.goHome()}>
            Back
          </button>
          <button className="btn go" onClick={() => (audio.unlock(), audio.tick(true), st.kickOff())}>
            Kick off ▸
          </button>
        </div>
      </div>
    </div>
  );
}

/** Progress towards the target: one pip per moment. */
export function Pips({ plan, outcomes, idx }: { plan: MatchPlan; outcomes: Outcome[]; idx: number }) {
  const done = outcomes.filter(completed).length;
  const status = done >= plan.toWin ? 'win' : done >= plan.toDraw && outcomes.length === plan.moments.length ? 'draw' : '';
  return (
    <div className={`pips ${status}`} aria-label={`${done} of ${plan.moments.length} done, ${plan.toWin} to win`}>
      {plan.moments.map((m, i) => {
        const o = outcomes[i];
        const cls = o ? (completed(o) ? 'ok' : 'x') : i === idx ? 'now' : '';
        return (
          <span key={i} className={`pip ${cls} ${i + 1 === plan.toWin ? 'target' : ''}`} title={m.mate ? m.mate.name : 'You'}>
            {o ? (completed(o) ? '✓' : '✕') : m.mate ? m.mate.number : '•'}
          </span>
        );
      })}
      <span className="pip-k">
        {done}/{plan.toWin} to win
      </span>
    </div>
  );
}

function Scoreboard({ minute }: { minute: number }) {
  const match = useGame((s) => s.match)!;
  const { plan, outcomes } = match;
  const { score } = scoreAt(plan, outcomes, minute);
  const home = plan.youAreHome ? plan.you : plan.opp;
  const away = plan.youAreHome ? plan.opp : plan.you;
  const hs = plan.youAreHome ? score.you : score.opp;
  const as = plan.youAreHome ? score.opp : score.you;
  return (
    <div className="scoreboard" aria-live="polite">
      <span className={`code ${home === plan.you ? 'you' : ''}`} style={{ borderColor: home.kit.primary }}>
        {home.short}
      </span>
      <span className="score">
        {hs}–{as}
      </span>
      <span className={`code ${away === plan.you ? 'you' : ''}`} style={{ borderColor: away.kit.primary }}>
        {away.short}
      </span>
      <span className="minute">{minute >= 90 ? 'FT' : minute === 0 ? 'KO' : `${minute}'`}</span>
    </div>
  );
}

function Interlude() {
  const match = useGame((s) => s.match)!;
  const st = useGame.getState();
  const next = match.plan.moments[match.idx];
  const target = next ? next.minute : 90;
  const [minute, setMinute] = useState(match.shownMinute);
  const lastGoals = useRef(scoreAt(match.plan, match.outcomes, match.shownMinute).score);
  useEffect(() => {
    // Run the clock quickly up to your next moment.
    const startM = match.shownMinute;
    const span = Math.max(0, target - startM);
    const dur = Math.min(3, Math.max(0.9, span / 28)) * 1000;
    const t0 = performance.now();
    let raf = 0;
    const loop = () => {
      const k = Math.min(1, (performance.now() - t0) / dur);
      const m = Math.round(startM + span * k);
      setMinute(m);
      const sc = scoreAt(match.plan, match.outcomes, m).score;
      if (sc.you > lastGoals.current.you) audio.roar(0.4);
      if (sc.opp > lastGoals.current.opp) audio.groan(0.7);
      lastGoals.current = sc;
      if (k < 1) raf = requestAnimationFrame(loop);
      else st.setShownMinute(target);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.idx]);
  const { ticker } = scoreAt(match.plan, match.outcomes, minute);
  const arrived = minute >= target;
  return (
    <div className="screen panel-screen">
      <div className="panel">
        <Fixture compact />
        <Scoreboard minute={minute} />
        <Pips plan={match.plan} outcomes={match.outcomes} idx={match.idx} />
        <ul className="ticker">
          {ticker.length === 0 && <li className="quiet">{minute === 0 ? 'Kick-off…' : 'Cagey start…'}</li>}
          {[...ticker].reverse().map((t, i) => (
            <li key={`${t.minute}-${i}-${t.text}`} className={t.kind}>
              <span className="tm">{t.minute}'</span> {t.text}
            </li>
          ))}
        </ul>
        {next && (
          <div className={`next-moment ${arrived ? 'ready' : ''}`}>
            <div className="nm-min">{next.minute}'</div>
            <div className="nm-text">
              <div className="nm-k">{next.mate ? `Taken by #${next.mate.number} ${next.mate.name}` : isMove(next.start) ? 'Attack · pass and shoot' : 'Your set piece'}</div>
              <div className="nm-type">{START_NAMES[next.start]}</div>
            </div>
            <button className="btn go" disabled={!arrived} onClick={() => (audio.unlock(), st.playMoment())}>
              Play ▸
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function Fulltime() {
  const match = useGame((s) => s.match)!;
  const st = useGame.getState();
  const { plan, outcomes } = match;
  const rating = matchRating(plan, outcomes);
  const { ticker } = scoreAt(plan, outcomes, 90);
  useEffect(() => {
    if (rating.result === 'win') audio.roar(0.6);
    else if (rating.result === 'loss') audio.groan(0.6);
  }, [rating.result]);
  const ratingClass = rating.rating >= 8 ? 'great' : rating.rating >= 6.5 ? 'good' : rating.rating >= 5.5 ? 'ok' : 'poor';
  return (
    <div className="screen panel-screen">
      <div className="panel">
        <div className="eyebrow">Full time</div>
        <Fixture compact />
        <Scoreboard minute={90} />
        <Pips plan={plan} outcomes={outcomes} idx={-1} />
        <div className={`result-chip ${rating.result}`}>{rating.result === 'win' ? 'WIN' : rating.result === 'loss' ? 'DEFEAT' : 'DRAW'}</div>
        <div className="rating-row">
          <div className={`rating ${ratingClass}`} aria-label={`Match rating ${rating.rating.toFixed(1)}`}>
            {rating.rating.toFixed(1)}
          </div>
          <div>
            <div className="rating-k">Match rating</div>
            {rating.potm && <div className="potm">Player of the match</div>}
            <div className="stat-line">
              {rating.goals} goal{rating.goals === 1 ? '' : 's'} · {rating.assists} assist{rating.assists === 1 ? '' : 's'} · {rating.onTarget}/{rating.chances} on target{rating.chances < outcomes.length ? ` · team ${rating.completed}/${outcomes.length}` : ''}
            </div>
          </div>
        </div>
        <ul className="ticker short">
          {rating.lines.map((l) => (
            <li key={l} className="chance">
              {l}
            </li>
          ))}
          {ticker
            .filter((t) => t.kind !== 'chance')
            .map((t, i) => (
              <li key={i} className={t.kind}>
                <span className="tm">{t.minute}'</span> {t.text}
              </li>
            ))}
        </ul>
        <div className="row-actions">
          <button className="btn ghost" onClick={() => st.goHome()}>
            Home
          </button>
          <button className="btn go" onClick={() => st.newMatch()}>
            Next match ▸
          </button>
        </div>
      </div>
    </div>
  );
}

export function Screens() {
  const screen = useGame((s) => s.screen);
  if (screen === 'home') return <Home />;
  if (screen === 'prematch') return <Prematch />;
  if (screen === 'interlude') return <Interlude />;
  if (screen === 'fulltime') return <Fulltime />;
  return null;
}

/** Small live scoreboard shown over the action during a match. */
export function LiveScore() {
  const match = useGame((s) => s.match);
  if (!match) return null;
  const m = match.plan.moments[Math.min(match.idx, match.plan.moments.length - 1)];
  return (
    <>
      <Scoreboard minute={m.minute} />
      <Pips plan={match.plan} outcomes={match.outcomes} idx={match.idx} />
    </>
  );
}
