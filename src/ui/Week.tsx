import { useState } from 'react';
import { audio } from '../game/audio';
import { useCareer } from '../game/career';
import { useGame } from '../game/store';
import { cardById, effectTags } from '../sim/events';
import { STAT_NAMES, Stats } from '../sim/player';
import { DRILLS, drillById, ENERGY, energyWord, SESSIONS } from '../sim/week';

// The week between matches: energy, sessions, training drills, and whatever life throws at you.

function Meter({ label, value, word, tone }: { label: string; value: number; word?: string; tone: string }) {
  return (
    <div className="meter-row">
      <span className="mr-k">{label}</span>
      <div className="mr-bar">
        <div className={`mr-fill ${tone}`} style={{ width: `${Math.round(value)}%` }} />
      </div>
      <span className="mr-v">{word ?? Math.round(value)}</span>
    </div>
  );
}

export const energyTone = (e: number) => (e >= 60 ? 'good' : e >= 35 ? 'ok' : 'bad');

/** Hub home: how you are and what's left to do before the match. */
export function WeekPanel() {
  const c = useCareer();
  const st = useGame.getState();
  const left = c.week.sessions;
  return (
    <div className="week-panel">
      <div className="wp-head">
        <span className="wp-title">This week</span>
        <span className="wp-money">£{c.money.toLocaleString()}</span>
      </div>
      <div className="wp-contract">
        {c.contract
          ? `Contract: £${c.contract.wage.toLocaleString()} a week · ${c.contract.years <= 1 ? 'up this summer' : `${c.contract.years} seasons left`}`
          : 'No contract: playing for petrol money'}
      </div>
      <Meter label="Energy" value={c.energy} word={energyWord(c.energy)} tone={energyTone(c.energy)} />
      <Meter label="Morale" value={c.morale} tone={c.morale >= 50 ? 'good' : 'ok'} />
      <Meter label="Fame" value={c.fame} tone="fame" />
      {c.season.tier > 0 && <Meter label="Trust" value={c.trust} tone={c.trust >= 45 ? 'good' : c.trust >= 30 ? 'ok' : 'bad'} />}
      <div className="wp-sessions">
        <span className="wp-k">Sessions before the match</span>
        <span className="wp-dots">
          {Array.from({ length: SESSIONS }, (_, i) => (
            <span key={i} className={i < left ? 'on' : ''} />
          ))}
        </span>
      </div>
      <div className="wp-actions">
        <button className="btn go" disabled={left <= 0} onClick={() => (audio.unlock(), st.openHub('train'))}>
          Train
        </button>
        <button className="btn ghost" disabled={left <= 0 || c.energy >= ENERGY.max} onClick={() => (audio.unlock(), audio.tick(), c.rest())}>
          Rest +{ENERGY.rest}
        </button>
      </div>
      {left <= 0 && <div className="wp-note">That's your week. Matchday next.</div>}
      {c.season.tier > 0 && c.trust < 35 && <div className="wp-note warn">The gaffer’s losing faith. Under 30 trust and there’s no new deal when your contract’s up.</div>}
      {c.energy < 35 && left > 0 && <div className="wp-note warn">You're running on empty: tired legs shrink your sweet spot. Have a rest.</div>}
    </div>
  );
}

/** Something's happened: a card with two or three choices. */
export function EventCardView() {
  const c = useCareer();
  const [result, setResult] = useState<{ text: string; tags: string[] } | null>(null);
  const card = c.week.card ? cardById(c.week.card) : null;
  if (!card && !result) return null;
  return (
    <div className="sheet-backdrop event-backdrop">
      <div className="event-card" role="dialog" aria-label={card?.title ?? 'Event'}>
        {result ? (
          <>
            <div className="ec-k">What happened</div>
            <p className="ec-text">{result.text}</p>
            {result.tags.length > 0 && (
              <div className="ec-tags">
                {result.tags.map((t) => (
                  <span key={t} className={t.startsWith('+') ? 'up' : 'down'}>
                    {t}
                  </span>
                ))}
              </div>
            )}
            <button className="btn go" onClick={() => setResult(null)}>
              OK
            </button>
          </>
        ) : (
          card && (
            <>
              <div className="ec-k">This week</div>
              <div className="ec-title">{card.title}</div>
              <p className="ec-text">{card.text}</p>
              <div className="ec-choices">
                {card.choices.map((ch, i) => {
                  const cost = ch.effects.money && ch.effects.money < 0 ? -ch.effects.money : 0;
                  const broke = cost > c.money;
                  return (
                    <button
                      key={ch.label}
                      className="ec-choice"
                      disabled={broke}
                      onClick={() => {
                        audio.unlock();
                        audio.tick();
                        setResult(c.answerCard(i));
                      }}
                    >
                      <b>{ch.label}</b>
                      <span className="ec-fx">
                        {broke ? `Need £${cost}` : effectTags(ch.effects).join(' · ') || 'No change'}
                        {ch.risk ? ' · a gamble' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
}

/** A drill's star rating: one per successful attempt. */
export function Stars({ n, of, big = false }: { n: number; of: number; big?: boolean }) {
  return (
    <span className={`stars ${big ? 'big' : ''}`} aria-label={`${n} of ${of} stars`}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={i < n ? 'on' : ''}>
          ★
        </span>
      ))}
    </span>
  );
}

/** Train tab: the drills that raise your stats. */
export function DrillList() {
  const c = useCareer();
  const st = useGame.getState();
  const left = c.week.sessions;
  const tooTired = c.energy < ENERGY.drill;
  return (
    <div className="drill-list">
      <div className="dl-head">
        <span>
          Training · {left} session{left === 1 ? '' : 's'} left
        </span>
        <span className={`dl-energy ${energyTone(c.energy)}`}>Energy {Math.round(c.energy)}</span>
      </div>
      {DRILLS.map((d) => (
        <div key={d.id} className="dl-drill">
          <div className="dl-text">
            <div className="dl-name">
              {d.name} <span className="dl-stat">+{STAT_NAMES[d.stat]}</span>
            </div>
            <div className="dl-blurb">{d.blurb}</div>
            <div className="dl-best">
              Best <Stars n={Math.min(d.kicks, c.best[d.id] ?? 0)} of={d.kicks} />
            </div>
          </div>
          <button className="btn go small" disabled={left <= 0 || tooTired} onClick={() => (audio.unlock(), st.startDrill(d.id))}>
            Go
            <small>−{ENERGY.drill} energy</small>
          </button>
        </div>
      ))}
      {left <= 0 && <p className="note">No sessions left this week. Play your match to start a new week.</p>}
      {left > 0 && tooTired && <p className="note">Too tired to train. Rest first.</p>}
    </div>
  );
}

/** After a drill: how it went and what you learned. */
export function DrillEnd() {
  const r = useGame((s) => s.drillResult);
  const c = useCareer();
  const st = useGame.getState();
  if (!r) return null;
  const d = drillById(r.id);
  const grade = r.hits === d.kicks ? 'PERFECT SESSION!' : r.hits === 2 ? 'GOOD SESSION' : r.hits === 1 ? 'KEEP WORKING' : 'ONE TO FORGET';
  const gains = Object.entries(r.gains) as [keyof Stats, number][];
  return (
    <div className="screen panel-screen">
      <div className="panel">
        <div className="eyebrow">{d.name} drill</div>
        <div className="fate">{grade}</div>
        <Stars n={r.hits} of={d.kicks} big />
        <div className="gains">
          {gains.length ? (
            gains.map(([k, v]) => (
              <span key={k} className="gain">
                {STAT_NAMES[k]} +{v}
              </span>
            ))
          ) : (
            <span className="gain small">{STAT_NAMES[d.stat]} a little better</span>
          )}
        </div>
        <p className="blurb center">
          Energy {Math.round(c.energy)} ({energyWord(c.energy)}) · {c.week.sessions} session{c.week.sessions === 1 ? '' : 's'} left this week
        </p>
        <div className="row-actions">
          <button className="btn go" onClick={() => st.openHub('home')}>
            Back to the week ▸
          </button>
        </div>
      </div>
    </div>
  );
}
