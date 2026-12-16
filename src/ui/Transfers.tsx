import { useEffect } from "react";
import { audio } from "../game/audio";
import { useCareer } from "../game/career";
import { useGame } from "../game/store";
import type { Offer } from "../sim/contracts";
import { clubDef } from "../sim/match";
import { leagueName } from "../sim/season";
import { Crest } from "./Crest";

const crestOf = (name: string) => {
  const d = clubDef(name);
  return {
    name,
    crest: d.crest,
    colours: [d.primary, d.secondary] as [string, string],
  };
};

function OfferCard({
  o,
  label,
  note,
  onSign,
}: {
  o: Offer;
  label: string;
  note?: string;
  onSign: () => void;
}) {
  return (
    <div className="offer">
      <div className="offer-top">
        <Crest club={crestOf(o.club)} size={40} />
        <div>
          <div className="offer-name">{o.club}</div>
          <div className="offer-sub">
            {o.tier ? leagueName(o.tier) : ""}
            {o.town ? ` · ${o.town}` : ""}
          </div>
          <div className="offer-sub">{note ?? o.outlook}</div>
        </div>
      </div>
      <div className="offer-terms">
        <span>
          <b>£{o.wage.toLocaleString()}</b> a week
        </span>
        <span>
          <b>{o.years}</b> yr{o.years === 1 ? "" : "s"}
        </span>
      </div>
      <button
        className="btn go"
        onClick={() => (audio.unlock(), audio.tick(), onSign())}
      >
        {label}
      </button>
    </div>
  );
}

/** The summer: your contract, your club's new deal (if it's up), and who's bidding. */
export function TransferWindow() {
  const c = useCareer();
  const st = useGame.getState();
  const sm = c.summer;
  useEffect(() => {
    if (sm?.window.offers.length) audio.roar(0.35);
  }, [sm]);
  if (!sm) return null;
  const { window: w, yearsLeft } = sm;
  const avg = c.log.length
    ? (c.log.reduce((a, m) => a + m.rating, 0) / c.log.length).toFixed(1)
    : "–";
  const nextTier = Number(
    Object.keys(sm.world).find((t) => sm.world[Number(t)].includes(c.club)),
  );
  return (
    <div className="screen panel-screen window-screen">
      <div className="panel">
        <div className="eyebrow">
          Summer · before season {c.season.year + 1}
        </div>
        <div className="fate">TRANSFER WINDOW</div>
        <div className="tw-me">
          <Crest club={crestOf(c.club)} size={44} />
          <div className="tw-me-text">
            <div className="offer-name">{c.club}</div>
            <div className="offer-sub">
              {leagueName(nextTier)} next season · avg rating {avg} · fame{" "}
              {Math.round(c.fame)}
            </div>
            <div
              className={`tw-contract ${yearsLeft > 0 ? "" : w.released ? "bad" : "warn"}`}
            >
              {yearsLeft > 0
                ? `£${(c.contract?.wage ?? 0).toLocaleString()} a week · ${yearsLeft} year${yearsLeft === 1 ? "" : "s"} left`
                : w.released
                  ? "Released: the club are letting you go"
                  : "Your contract is up"}
            </div>
          </div>
        </div>
        {sm.mustRetire && (
          <div className="tw-end">
            <p>
              {sm.injured
                ? "Bad news from the physio. The scan shows the knee won\u2019t take another season."
                : c.age + 1 >= 38
                  ? "Thirty-eight. The legs have done their bit."
                  : "Nobody wants a player your age on the books. That\u2019s it."}
            </p>
            <button
              className="btn go big"
              onClick={() => (
                audio.unlock(),
                st.retire(
                  sm.injured
                    ? "injury"
                    : c.age + 1 >= 38
                      ? "retired"
                      : "released",
                )
              )}
            >
              See your career ▸
            </button>
          </div>
        )}
        {!sm.mustRetire && yearsLeft > 0 && (
          <button
            className="btn ghost tw-stay"
            onClick={() => (audio.unlock(), st.finishSummer(null))}
          >
            Stay at {c.club} ▸
          </button>
        )}
        {!sm.mustRetire && w.renewal && (
          <>
            <h3>Your club's offer</h3>
            <div className="offers">
              <OfferCard
                o={w.renewal}
                label="Sign"
                note="A new deal to stay"
                onSign={() => st.finishSummer(w.renewal)}
              />
            </div>
          </>
        )}
        {!sm.mustRetire && (
          <>
            <h3>
              {w.offers.length
                ? `${w.offers.length} club${w.offers.length === 1 ? "" : "s"} want you`
                : "No bids this summer"}
            </h3>
            <div className="offers">
              {w.offers.map((o) => (
                <OfferCard
                  key={o.club}
                  o={o}
                  label="Sign"
                  onSign={() => st.finishSummer(o)}
                />
              ))}
            </div>
            {w.locked && <p className="note tw-locked">🔒 {w.locked}</p>}
            {sm.canRetire && (
              <button
                className="btn ghost tw-retire"
                onClick={() => (audio.unlock(), st.retire("retired"))}
              >
                Hang up your boots
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
