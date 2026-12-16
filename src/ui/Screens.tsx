import { useEffect, useMemo } from 'react';
import { audio } from '../game/audio';
import type { TeamKit } from '../game/look';
import { pubTown } from '../sim/places';
import { PubPicker, Title } from './Title';
import { DrillEnd, energyTone } from './Week';
import { TransferWindow } from './Transfers';
import { BOOSTERS } from '../sim/boosters';
import { CareerEnd, HallOfFame, LegacyScreen } from './Legacy';
import { energyWord } from '../sim/week';
import { useCareer } from '../game/career';
import { useGame } from '../game/store';
import { STAT_NAMES, Stats } from '../sim/player';
import { fate, nextTier, ordinal, position, seasonOver, table, inLeague, leagueName, PUB_GAMES, seasonLabel } from '../sim/season';
import { PUB_TIER } from '../sim/clubs';
import { clubDef } from '../sim/match';
import { completed, MatchPlan, matchRating, Outcome, scoreAt } from '../sim/match';
import { isMove, START_NAMES } from '../sim/passage';
import { Crest } from './Crest';
import { LeagueTable } from './Career';
import { Hub } from './Hub';

// The match wrapper around the moments: home, pre-match, the ticker between your moments,
// and full time with your rating.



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

/** Your pub's town (only while you're at the pub: the league name uses it). */
const myTown = () => pubTown(useCareer.getState().club);

const FATE_TEXT = { champions: 'CHAMPIONS!', promoted: 'PROMOTED!', relegated: 'RELEGATED', stayed: 'SEASON OVER', scouted: 'SCOUTED!' } as const;

/** End of the pub league: three League Two clubs want to sign you. */
function Offers() {
  const career = useCareer();
  const st = useGame.getState();
  const offers = useMemo(() => career.offers(), [career]);
  const log = career.log;
  const goals = log.reduce((a, m) => a + m.goals, 0);
  const avg = log.length ? (log.reduce((a, m) => a + m.rating, 0) / log.length).toFixed(1) : '–';
  useEffect(() => audio.roar(0.7), []);
  return (
    <div className="screen panel-screen">
      <div className="panel">
        <div className="eyebrow">Prologue · {leagueName(career.season.tier, myTown())}</div>
        <div className="fate scouted">SCOUTED!</div>
        <p className="blurb center">
          {log.length} games for {career.club.startsWith('The ') ? '' : 'the '}{career.club}: {goals} goal{goals === 1 ? '' : 's'}, average rating {avg}. Word got round. Three local League Two clubs want you in their academy.
        </p>
        <div className="offers">
          {offers.map((o) => {
            const d = clubDef(o.club);
            const club = { name: o.club, crest: d.crest, colours: [d.primary, d.secondary] as [string, string] };
            return (
              <div key={o.club} className="offer">
                <div className="offer-top">
                  <Crest club={club} size={40} />
                  <div>
                    <div className="offer-name">{o.club}</div>
                    {o.town && (
                      <div className="offer-sub">
                        {o.town}
                        {o.miles !== undefined ? ` · ${o.miles} miles from home` : ''}
                      </div>
                    )}
                    <div className="offer-sub">{o.outlook}</div>
                  </div>
                </div>
                <div className="offer-terms">
                  <span>
                    <b>£{o.wage}</b> a week
                  </span>
                  <span>
                    <b>{o.years}</b> years
                  </span>
                </div>
                <button className="btn go" onClick={() => (audio.unlock(), st.sign(o))}>
                  Sign ▸
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function SeasonEnd() {
  const career = useCareer();
  if (career.season.tier === PUB_TIER) return <Offers />;
  return <SeasonReview />;
}

function SeasonReview() {
  const career = useCareer();
  const st = useGame.getState();
  const season = career.season;
  const f = fate(season);
  const pos = position(season);
  const log = career.log;
  const next = nextTier(season);
  const avg = log.length ? (log.reduce((a, m) => a + m.rating, 0) / log.length).toFixed(1) : '–';
  useEffect(() => {
    if (f === 'promoted' || f === 'champions') audio.roar(0.8);
    else if (f === 'relegated') audio.groan(0.8);
  }, [f]);
  return (
    <div className="screen panel-screen">
      <div className="panel">
        <div className="eyebrow">
          {seasonLabel(season.year)} · {leagueName(season.tier, myTown())}
        </div>
        <div className={`fate ${f}`}>{FATE_TEXT[f]}</div>
        <p className="blurb center">
          {career.club} finished <b>{ordinal(pos)}</b>.{' '}
          {next !== season.tier ? (
            <>
              Next season: <b>{leagueName(next)}</b>.
            </>
          ) : (
            <>Another season in {inLeague(season.tier, myTown())}.</>
          )}
        </p>
        <LeagueTable season={season} />
        <h3>Your season</h3>
        <div className="stat-line season-line">
          {log.length} played · {log.reduce((a, m) => a + m.goals, 0)} goals · {log.reduce((a, m) => a + m.assists, 0)} assists · avg rating {avg}
        </div>
        <p className="blurb center">
          Happy birthday: you turn <b>{career.age + 1}</b>.
        </p>
        <div className="row-actions">
          <button className="btn go" onClick={() => (audio.unlock(), st.openWindow())}>
            Summer transfer window ▸
          </button>
        </div>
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

/** Where both sides stand going into the game. */
function FixtureContext({ opp }: { opp: string }) {
  const season = useCareer((s) => s.season);
  const played = useCareer.getState().log.length;
  const total = season.tier === PUB_TIER ? PUB_GAMES : season.rounds.length;
  const label = season.tier === PUB_TIER ? 'Game' : 'Matchday';
  if (played === 0) return <div className="context">{label} 1 of {total} · first game of the season</div>;
  const rows = table(season);
  const you = rows.findIndex((r) => r.club === 0) + 1;
  const them = rows.findIndex((r) => r.name === opp) + 1;
  return (
    <div className="context">
      {label} {season.tier === PUB_TIER ? played + 1 : season.round + 1} of {total} · you're {ordinal(you)}, they're {ordinal(them)}
    </div>
  );
}

/** How you are going into the game: tired legs mean a smaller sweet spot. */
function EnergyLine() {
  const energy = useCareer((s) => s.energy);
  const morale = useCareer((s) => s.morale);
  return (
    <div className={`energy-line ${energyTone(energy)}`}>
      Energy {Math.round(energy)} · {energyWord(energy)} · morale {Math.round(morale)}
      {energy < 35 ? ' · tired legs: smaller sweet spot' : ''}
    </div>
  );
}

/** Boosters for this match: tick the ones you've got, or buy one. Used up at kick-off. */
function BoosterPicker() {
  const bag = useCareer((s) => s.boosters);
  const money = useCareer((s) => s.money);
  const picked = useGame((s) => s.picked);
  const st = useGame.getState();
  return (
    <div className="boosters">
      <h3>Boosters</h3>
      <div className="bst-row">
        {BOOSTERS.map((b) => {
          const have = bag[b.id] ?? 0;
          const on = picked.includes(b.id);
          return (
            <button
              key={b.id}
              className={`bst ${on ? 'on' : ''} ${have ? '' : 'none'}`}
              aria-pressed={on}
              title={b.blurb}
              onClick={() => {
                audio.unlock();
                audio.tick();
                if (have) st.togglePick(b.id);
                else if (b.price <= money) useCareer.getState().buyBooster(b.id);
              }}
            >
              <span className="bst-icon">{b.icon}</span>
              <span className="bst-name">{b.name}</span>
              <span className="bst-n">{have ? (on ? 'Using' : `×${have}`) : `£${b.price}`}</span>
            </button>
          );
        })}
      </div>
      {picked.length > 0 && <p className="note">{picked.map((id) => BOOSTERS.find((b) => b.id === id)!.blurb).join(' ')}</p>}
    </div>
  );
}

function Prematch() {
  const league = useCareer((s) => s.season.tier);
  const match = useGame((s) => s.match)!;
  const st = useGame.getState();
  return (
    <div className="screen panel-screen">
      <div className="panel">
        <div className="eyebrow">
          {leagueName(league, myTown())} · {match.plan.youAreHome ? 'Home' : 'Away'}
        </div>
        <Fixture />
        <div className="objective">
          <div className="obj-big">
            {match.plan.moments.length} <small>shooting chances</small>
          </div>
          <div className="obj-rows">
            <span className="win">
              Win <b>{match.plan.toWin}</b>
            </span>
            <span className="draw">
              Draw <b>{match.plan.toDraw}</b>
            </span>
          </div>
        </div>
        <p className="blurb">
          {match.plan.opp.name} will score {match.plan.oppGoals.length === 1 ? 'once' : `${match.plan.oppGoals.length} times`}. Every attack you finish is a goal for us. You make every pass in the move, then shoot. You're the one with the ★.
          {match.plan.tutorial && <b className="tut-note"> Your first game: the gaffer will talk you through it.</b>}
        </p>
        <FixtureContext opp={match.plan.opp.name} />
        <EnergyLine />
        <BoosterPicker />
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
      <span className="pip-k">{done >= plan.toWin ? 'target hit' : `${done}/${plan.toWin} to win`}</span>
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
      {minute >= 90 && <span className="minute">FT</span>}
    </div>
  );
}

function Interlude() {
  const match = useGame((s) => s.match)!;
  const st = useGame.getState();
  const { plan, outcomes } = match;
  const next = plan.moments[match.idx];
  const target = next ? next.minute : 90;
  // No clock: the score as it stands going into your next chance, and what's happened since the last.
  const prevMin = match.idx ? plan.moments[match.idx - 1].minute : 0;
  const before = scoreAt(plan, outcomes, prevMin).score;
  const now = scoreAt(plan, outcomes, target).score;
  const theyScored = now.opp > before.opp;
  useEffect(() => {
    if (theyScored) audio.groan(0.7);
    st.setShownMinute(target);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.idx]);
  const opp = plan.opp.name;
  const story = theyScored
    ? now.opp > now.you
      ? match.idx === 0
        ? `${opp} have taken an early lead.`
        : now.opp - now.you === 1 && now.you > 0
          ? `${opp} have gone back in front.`
          : `${opp} have scored. You're behind.`
      : now.opp === now.you
        ? `${opp} have equalised.`
        : `${opp} pull one back.`
    : match.idx === 0
      ? 'Kick-off. Your first chance is coming.'
      : now.you > now.opp
        ? 'You\u2019re ahead. Keep it going.'
        : now.you === now.opp
          ? 'All square.'
          : 'Still behind. Time to respond.';
  const totalOpp = plan.oppGoals.length;
  const left = plan.moments.length - match.idx;
  const toWin = totalOpp + 1 - now.you;
  const toDraw = totalOpp - now.you;
  const need =
    toWin <= 0
      ? 'The win is yours. Go for more.'
      : `${toWin} more to win${toDraw > 0 ? `, ${toDraw} to draw` : toDraw === 0 ? ' (a draw as it stands)' : ''} · ${left} chance${left === 1 ? '' : 's'} left`;
  return (
    <div className="screen panel-screen">
      <div className="panel">
        <Fixture compact />
        <Scoreboard minute={target} />
        <Pips plan={plan} outcomes={outcomes} idx={match.idx} />
        <div className={`story ${theyScored ? 'bad' : ''}`}>{story}</div>
        <div className="story-need">{need}</div>
        {next && (
          <div className="next-moment ready">
            <div className="nm-min">
              {match.idx + 1}/{plan.moments.length}
            </div>
            <div className="nm-text">
              <div className="nm-k">{next.mate ? `Taken by #${next.mate.number} ${next.mate.name}` : isMove(next.start) ? 'Attack · pass and shoot' : 'Your set piece'}</div>
              <div className="nm-type">{START_NAMES[next.start]}</div>
            </div>
            <button className="btn go" onClick={() => (audio.unlock(), st.playMoment())}>
              Play ▸
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const seasonOverNow = () => seasonOver(useCareer.getState().season);

/** What you learned from the game, and where it leaves you in the table. */
function Gains({ gains }: { gains: Partial<Stats> | null }) {
  const season = useCareer((s) => s.season);
  const keys = gains ? (Object.keys(gains) as (keyof Stats)[]) : [];
  return (
    <div className="gains">
      <span className="pos">
        {ordinal(position(season))} in {leagueName(season.tier, myTown())}
      </span>
      {keys.map((k) => (
        <span key={k} className="gain">
          +{gains![k]} {STAT_NAMES[k]}
        </span>
      ))}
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
        {plan.tutorial && (
          <div className="coach static">
            <div className="coach-who">GAFFER</div>
            <div className="coach-text">That's the basics. Nine games left to get yourself noticed: the scouts from the clubs round here will be watching.</div>
          </div>
        )}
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
                {t.text}
              </li>
            ))}
        </ul>
        <Gains gains={match.gains} />
        <div className="row-actions">
          <button className="btn ghost" onClick={() => st.openHub('season')}>
            Table
          </button>
          <button className="btn go" onClick={() => st.newMatch()}>
            {seasonOverNow() ? 'Season review ▸' : 'Next match ▸'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Screens() {
  const screen = useGame((s) => s.screen);
  if (screen === 'title') return <Title />;
  if (screen === 'pubs') return <PubPicker />;
  if (screen === 'home') return <Hub />;
  if (screen === 'drillEnd') return <DrillEnd />;
  if (screen === 'window') return <TransferWindow />;
  if (screen === 'careerEnd') return <CareerEnd />;
  if (screen === 'legacy') return <LegacyScreen />;
  if (screen === 'hall') return <HallOfFame />;
  if (screen === 'prematch') return <Prematch />;
  if (screen === 'interlude') return <Interlude />;
  if (screen === 'fulltime') return <Fulltime />;
  if (screen === 'seasonEnd') return <SeasonEnd />;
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
