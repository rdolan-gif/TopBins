import { useMemo, useState } from 'react';
import { audio } from '../game/audio';
import { useCareer } from '../game/career';
import { useGame } from '../game/store';
import { CLUBS, PUB_TIER } from '../sim/clubs';
import { CLUB_TOWNS, nearestClubs, PUB_TOWNS } from '../sim/places';
import { leagueName, seasonLabel, startingWorld } from '../sim/season';
import { Crest } from './Crest';
import { useLegacy } from '../game/legacy';
import { UNLOCKS } from '../sim/legacy';

const crestOf = (name: string) => {
  const d = CLUBS[PUB_TIER].find((c) => c.name === name) ?? Object.values(CLUBS).flat().find((c) => c.name === name)!;
  return { name: d.name, crest: d.crest, colours: [d.primary, d.secondary] as [string, string] };
};

/** The way in: carry on with your career, or start a new one at a pub of your choice. */
export function Title() {
  const career = useCareer();
  const st = useGame.getState();
  const [sure, setSure] = useState(false);
  const ended = !!career.ended;
  // An ended career has nothing to lose: no need to ask before starting again.
  const begun = !!career.begun && !ended;
  const legacy = useLegacy();
  const go = (f: () => void) => () => {
    audio.unlock();
    f();
  };
  return (
    <div className="screen home title">
      <div>
        <div className="logo">
          TOP
          <br />
          BINS
        </div>
        <div className="tagline">From the pub to the top flight</div>
      </div>
      <div className="menu">
        {ended && (
          <button className="club-card continue" onClick={go(() => st.openCareerEnd())}>
            <Crest club={crestOf(career.club)} size={44} />
            <div className="cc-text">
              <div className="club-name">Career over</div>
              <div className="club-sub">
                Ended at {career.ended!.age} · +{career.ended!.card.legacy} legacy points
              </div>
            </div>
            <div className="cc-go">Card ▸</div>
          </button>
        )}
        {begun && (
          <button className="club-card continue" onClick={go(() => st.openHub('home'))}>
            <Crest club={crestOf(career.club)} size={44} />
            <div className="cc-text">
              <div className="club-name">{career.club}</div>
              <div className="club-sub">
                {seasonLabel(career.season.year)} · {leagueName(career.season.tier, PUB_TOWNS[career.club]?.town)} · age {career.age}
              </div>
            </div>
            <div className="cc-go">Continue ▸</div>
          </button>
        )}
        {begun && sure ? (
          <div className="confirm">
            <p>Start again? Your career at {career.club} will be gone.</p>
            <div className="row">
              <button className="btn ghost" onClick={() => setSure(false)}>
                Keep it
              </button>
              <button className="btn alt" onClick={go(() => st.pickPub())}>
                Start again
              </button>
            </div>
          </div>
        ) : (
          <button className={`btn big ${begun ? 'alt' : 'go'}`} onClick={go(() => (begun ? setSure(true) : st.pickPub()))}>
            New career
          </button>
        )}
        <div className="title-row">
          <button className="btn ghost practice" onClick={go(() => st.startPractice())}>
            Practice
          </button>
          <button className="btn ghost practice" onClick={go(() => st.openLegacy())}>
            Legacy{legacy.points ? ` · ${legacy.points}` : ''}
          </button>
          {legacy.hall.length > 0 && (
            <button className="btn ghost practice" onClick={go(() => st.openHall())}>
              Hall of Fame
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** New career: pick the pub you'll turn out for on Sundays. Scouts come from the clubs nearby. */
export function PubPicker() {
  const st = useGame.getState();
  const world = useMemo(() => startingWorld(), []);
  const pubs = useMemo(
    () =>
      CLUBS[PUB_TIER].map((c) => ({
        name: c.name,
        town: PUB_TOWNS[c.name].town,
        near: nearestClubs(c.name, world[1], 3).map((n) => CLUB_TOWNS[n.club].town),
      })).sort((a, b) => a.town.localeCompare(b.town)),
    [world],
  );
  const [pick, setPick] = useState<string | null>(null);
  const chosen = pubs.find((p) => p.name === pick);
  const legacy = useLegacy();
  const backgrounds = UNLOCKS.filter((u) => u.kind === 'background' && legacy.unlocked.includes(u.id));
  return (
    <div className="screen panel-screen pubs">
      <div className="panel">
        <div className="pubs-head">
          <button className="btn ghost small" onClick={() => st.openTitle()}>
            ◂ Back
          </button>
          <div className="eyebrow">New career</div>
        </div>
        <div className="fate">PICK YOUR PUB</div>
        <p className="blurb center">You're 16. Ten Sunday league games to catch a scout's eye; the League Two clubs nearby are watching.</p>
        {backgrounds.length > 0 && (
          <div className="bg-row">
            <span className="bg-k">Background</span>
            <button className={`chip ${!legacy.background ? 'on' : ''}`} onClick={() => legacy.chooseBackground(null)}>
              None
            </button>
            {backgrounds.map((b) => (
              <button key={b.id} className={`chip ${legacy.background === b.id ? 'on' : ''}`} onClick={() => legacy.chooseBackground(b.id)}>
                {b.name}
              </button>
            ))}
          </div>
        )}
        <div className="pub-list">
          {pubs.map((p) => (
            <button key={p.name} className={`pub ${pick === p.name ? 'on' : ''}`} onClick={() => (audio.unlock(), audio.tick(), setPick(p.name))}>
              <Crest club={crestOf(p.name)} size={36} />
              <div className="pub-text">
                <div className="pub-name">{p.name}</div>
                <div className="pub-town">{p.town}</div>
                <div className="pub-near">Scouts from {p.near.join(', ')}</div>
              </div>
            </button>
          ))}
        </div>
        <button className="btn big go pub-sign" disabled={!chosen} onClick={() => chosen && (audio.unlock(), st.startCareer(chosen.name))}>
          {chosen ? `Sign for the ${chosen.name.replace(/^The /, '')} ▸` : 'Pick a pub'}
        </button>
      </div>
    </div>
  );
}
