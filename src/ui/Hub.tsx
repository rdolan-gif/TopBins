import { useState } from 'react';
import { audio } from '../game/audio';
import { pubTown } from '../sim/places';
import { useCareer } from '../game/career';
import { DrillList, EventCardView, WeekPanel } from './Week';
import { ShopTab } from './Shop';
import { useGame, HubTab, Mode } from '../game/store';
import { MAX_TIER, PUB_TIER } from '../sim/clubs';
import { clubDef, makeClub } from '../sim/match';
import { MOMENT_NAMES } from '../sim/moments';
import { overall } from '../sim/player';
import { leagueName, PUB_GAMES, seasonLabel, nextFixture, ordinal, position, Season, table } from '../sim/season';
import type { MomentType } from '../sim/shot';
import { Crest } from './Crest';
import { LeagueTable, StatBars } from './Career';

// The career hub (DESIGN.md section 2, core loop): you front and centre, your next match,
// and tabs for the season, training and the locker room.

type Result = 'W' | 'D' | 'L';
/** Your pub's town (only while you're at the pub: the league name uses it). */
const myTown = () => pubTown(useCareer.getState().club);

const resultOf = (a: number, b: number): Result => (a > b ? 'W' : a < b ? 'L' : 'D');

/** Your games this season, in order: played ones with the score (yours first). */
function yourGames(season: Season) {
  // Rounds you sit out (a bye in the pub league) aren't your games.
  return season.rounds.flatMap((round, i) => {
    const f = round.find((x) => x.home === 0 || x.away === 0);
    if (!f) return [];
    const home = f.home === 0;
    const opp = season.clubs[home ? f.away : f.home];
    const score = f.score ? ((home ? f.score : [f.score[1], f.score[0]]) as [number, number]) : null;
    return [{ round: i, opp, home, score, result: score ? resultOf(score[0], score[1]) : null }];
  });
}

function Form({ season }: { season: Season }) {
  const last = yourGames(season)
    .filter((g) => g.result)
    .slice(-5);
  if (!last.length) return <span className="form-none">No games yet</span>;
  return (
    <span className="form">
      {last.map((g) => (
        <span key={g.round} className={`res ${g.result}`} title={`${g.opp} ${g.score![0]}-${g.score![1]}`}>
          {g.result}
        </span>
      ))}
    </span>
  );
}

const Icon = ({ d }: { d: string }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const ICONS = {
  home: 'M3 11 L12 3 L21 11 M6 9.5 V20 H18 V9.5',
  season: 'M4 5 H20 M4 10 H20 M4 15 H20 M4 20 H14',
  train: 'M6 8 V16 M18 8 V16 M3 10 V14 M21 10 V14 M6 12 H18',
  locker: 'M8 3 L4 6 L6 10 L8 9 V21 H16 V9 L18 10 L20 6 L16 3 Q12 6 8 3 Z',
  shop: 'M4 8 H20 L18 20 H6 Z M9 8 V6 A3 3 0 0 1 15 6 V8',
};

function TabBar({ tab }: { tab: HubTab }) {
  const st = useGame.getState();
  const items: { id: HubTab | 'locker'; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'season', label: 'Season' },
    { id: 'train', label: 'Train' },
    { id: 'shop', label: 'Shop' },
    { id: 'locker', label: 'Locker' },
  ];
  return (
    <nav className="tabbar" role="tablist">
      {items.map((it) => (
        <button
          key={it.id}
          role="tab"
          aria-selected={tab === it.id}
          className={tab === it.id ? 'on' : ''}
          onClick={() => (it.id === 'locker' ? (window.location.hash = '#locker') : st.openHub(it.id))}
        >
          <Icon d={ICONS[it.id]} />
          <span>{it.label}</span>
        </button>
      ))}
    </nav>
  );
}

function Header() {
  const club = useGame((s) => s.club);
  const career = useCareer();
  const season = career.season;
  return (
    <header className="hub-head">
      <button className="hub-menu" aria-label="Main menu" onClick={() => useGame.getState().openTitle()}>
        ☰
      </button>
      <Crest club={club} size={34} />
      <div className="hub-club">
        <div className="hub-name">{club.name}</div>
        <div className="hub-sub">
          {leagueName(season.tier, myTown())} · {season.round ? ordinal(position(season)) : seasonLabel(season.year)}
        </div>
      </div>
      <div className="hub-me" onClick={() => useGame.getState().openHub('season')}>
        <b>{overall(career.stats)}</b>
        <span>OVR</span>
        <b>{career.age}</b>
        <span>yrs</span>
      </div>
    </header>
  );
}

function NextMatch() {
  const club = useGame((s) => s.club);
  const career = useCareer();
  const season = career.season;
  const st = useGame.getState();
  const fx = nextFixture(season);
  if (!fx) {
    return (
      <div className="next-card done">
        <div className="nc-k">{seasonLabel(season.year)} is over</div>
        <div className="nc-title">{season.tier === PUB_TIER ? 'The scouts have been watching…' : `You finished ${ordinal(position(season))}`}</div>
        <button className="btn go big" onClick={() => (audio.unlock(), st.newMatch())}>
          {season.tier === PUB_TIER ? 'See your offers ▸' : 'Season review ▸'}
        </button>
      </div>
    );
  }
  const opp = makeClub(clubDef(fx.opp), club.tier, club);
  const rows = table(season);
  const theirPos = rows.findIndex((r) => r.name === fx.opp) + 1;
  const [home, away] = fx.home ? [club, opp] : [opp, club];
  return (
    <div className="next-card">
      <div className="nc-row">
        <span className="nc-k">
          {season.tier === PUB_TIER ? `Pub league · game ${career.log.length + 1} of ${PUB_GAMES}` : `Matchday ${fx.round + 1}/${season.rounds.length}`} · {fx.home ? 'Home' : 'Away'}
        </span>
        <Form season={season} />
      </div>
      <div className="nc-teams">
        <div className="nc-team">
          <Crest club={home} size={36} />
          <span className={home === club ? 'you' : ''}>{home.name}</span>
        </div>
        <span className="nc-v">v</span>
        <div className="nc-team">
          <Crest club={away} size={36} />
          <span className={away === club ? 'you' : ''}>{away.name}</span>
        </div>
      </div>
      {season.round > 0 && (
        <div className="nc-k center">
          You're {ordinal(position(season))} · they're {ordinal(theirPos)}
        </div>
      )}
      <button className="btn go big" onClick={() => (audio.unlock(), st.newMatch())}>
        Play match ▸
      </button>
    </div>
  );
}

function SeasonTab() {
  const career = useCareer();
  const season = career.season;
  const [view, setView] = useState<'table' | 'fixtures' | 'you'>('table');
  const log = career.log;
  const avg = log.length ? (log.reduce((a, m) => a + m.rating, 0) / log.length).toFixed(1) : '–';
  const games = yourGames(season);
  return (
    <div className="hub-panel">
      <div className="seg" role="tablist">
        {(['table', 'fixtures', 'you'] as const).map((v) => (
          <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'on' : ''} onClick={() => setView(v)}>
            {v === 'table' ? 'Table' : v === 'fixtures' ? 'Fixtures' : 'You'}
          </button>
        ))}
      </div>
      {view === 'table' && (
        <>
          <div className="eyebrow">
            {leagueName(season.tier, myTown())} · {seasonLabel(season.year)} ·{' '}
            {season.tier === PUB_TIER ? `game ${career.log.length}/${PUB_GAMES}` : `Matchday ${Math.min(season.round, season.rounds.length)}/${season.rounds.length}`}
          </div>
          <LeagueTable season={season} />
          <div className="legend">
            {season.tier === PUB_TIER ? (
              <span>Ten games. The scouts are watching.</span>
            ) : (
              <span className="up">{season.tier < MAX_TIER ? 'Promotion' : 'Champions'}</span>
            )}
            {season.tier > 1 && <span className="down">Relegation</span>}
          </div>
        </>
      )}
      {view === 'fixtures' && (
        <ul className="fixtures">
          {games.map((g, i) => {
            const d = clubDef(g.opp);
            return (
              <li key={g.round} className={g.round === season.round ? 'next' : ''}>
                <span className="fx-md">{i + 1}</span>
                <span className="fx-ha">{g.home ? 'H' : 'A'}</span>
                <Crest club={{ name: g.opp, crest: d.crest, colours: [d.primary, d.secondary] }} size={18} />
                <span className="fx-opp">{g.opp}</span>
                {g.score ? (
                  <span className={`res ${g.result}`}>
                    {g.score[0]}-{g.score[1]}
                  </span>
                ) : g.round === season.round ? (
                  <span className="fx-next">Next</span>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {view === 'you' && (
        <>
          <div className="you-head">
            <div>
              <b>{career.age}</b>
              <span>years old</span>
            </div>
            <div>
              <b className="ovr">{overall(career.stats)}</b>
              <span>overall</span>
            </div>
          </div>
          <StatBars stats={career.stats} />
          <h3>This season</h3>
          <div className="stat-line">
            {log.length} played · {log.reduce((a, m) => a + m.goals, 0)} goals · {log.reduce((a, m) => a + m.assists, 0)} assists · avg rating {avg}
          </div>
          {career.history.length > 0 && (
            <>
              <h3>Past seasons</h3>
              <ul className="history">
                {[...career.history].reverse().map((h) => (
                  <li key={h.year}>
                    <span className="h-year">{h.year === 0 ? 'Pub' : `S${h.year}`}</span>
                    <span className="h-league">
                      {leagueName(h.tier, pubTown(h.club))}, {ordinal(h.pos)}
                      {h.fate !== 'stayed' ? ` · ${h.fate}` : ''}
                    </span>
                    <span className="h-stats">
                      {h.goals}G {h.assists}A · {h.avgRating.toFixed(1)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}

const PRACTICE: { mode: Mode; blurb: string }[] = [
  { mode: 'mixed', blurb: 'A bit of everything' },
  { mode: 'freekick', blurb: 'Curl it over the wall' },
  { mode: 'penalty', blurb: 'Beat the keeper from 12 yards' },
  { mode: 'edge', blurb: 'Shoot with defenders closing' },
  { mode: 'oneOnOne', blurb: 'Through on goal' },
  { mode: 'pass', blurb: 'Weight a through ball' },
  { mode: 'corner', blurb: 'Pick out a teammate' },
  { mode: 'header', blurb: 'Time your jump' },
  { mode: 'volley', blurb: 'Hit it first time' },
];

function TrainTab() {
  const tier = useCareer((s) => s.season.tier);
  const st = useGame.getState();
  return (
    <div className="hub-panel">
      <DrillList />
      <div className="eyebrow practice-k">Free practice: any situation, no stat gains ({leagueName(tier, myTown())})</div>
      <div className="drills">
        {PRACTICE.map((d) => (
          <button key={d.mode} className="drill" onClick={() => (audio.unlock(), st.setPractice(d.mode, Math.max(1, tier)))}>
            <b>{d.mode === 'mixed' ? 'Mixed' : MOMENT_NAMES[d.mode as MomentType]}</b>
            <span>{d.blurb}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Hub() {
  const tab = useGame((s) => s.hubTab);
  return (
    <div className={`screen hub tab-${tab}`}>
      <Header />
      <div className="hub-body">
        {tab === 'home' && (
          <>
            <NextMatch />
            <WeekPanel />
            <EventCardView />
          </>
        )}
        {tab === 'season' && <SeasonTab />}
        {tab === 'train' && <TrainTab />}
        {tab === 'shop' && <ShopTab />}
      </div>
      <TabBar tab={tab} />
    </div>
  );
}
