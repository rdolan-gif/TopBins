import { useEffect, useState } from 'react';
import { audio } from '../game/audio';
import { useCareer } from '../game/career';
import { useLegacy } from '../game/legacy';
import { useGame } from '../game/store';
import { CareerCard, ENDINGS, UNLOCKS } from '../sim/legacy';
import { clubDef } from '../sim/match';
import { Crest } from './Crest';

// The end of a career: its card (shareable as an image), the legacy it leaves, and the Hall of Fame.

const crestOf = (name: string) => {
  const d = clubDef(name);
  return { name, crest: d.crest, colours: [d.primary, d.secondary] as [string, string] };
};

const TOP = ['Pub league', 'League Two', 'League One', 'Championship', 'Top flight'];

function CardView({ card, compact = false }: { card: CareerCard; compact?: boolean }) {
  const last = card.clubs[card.clubs.length - 1];
  return (
    <div className={`career-card ${compact ? 'compact' : ''}`}>
      <div className="cc-head">
        {last && <Crest club={crestOf(last)} size={compact ? 32 : 44} />}
        <div>
          <div className="cc-ending">{ENDINGS[card.ended]}</div>
          <div className="cc-sub">
            Aged {card.age} · {card.seasons} pro season{card.seasons === 1 ? '' : 's'} · {card.date}
          </div>
        </div>
      </div>
      <div className="cc-grid">
        <div>
          <b>{card.apps}</b>
          <span>apps</span>
        </div>
        <div>
          <b>{card.goals}</b>
          <span>goals</span>
        </div>
        <div>
          <b>{card.assists}</b>
          <span>assists</span>
        </div>
        <div>
          <b>{card.avgRating.toFixed(1)}</b>
          <span>avg</span>
        </div>
        <div>
          <b>{card.peakOvr}</b>
          <span>peak OVR</span>
        </div>
        <div>
          <b className="small">{TOP[card.peakTier]}</b>
          <span>highest</span>
        </div>
      </div>
      {!compact && (
        <>
          <div className="cc-clubs">{card.clubs.join(' → ')}</div>
          {card.honours.length > 0 && (
            <ul className="cc-honours">
              {card.honours.map((h) => (
                <li key={h}>🏆 {h}</li>
              ))}
            </ul>
          )}
          {card.bestSeason && <div className="cc-best">Best: {card.bestSeason}</div>}
        </>
      )}
      <div className="cc-legacy">+{card.legacy} legacy points</div>
    </div>
  );
}

/** Draw the card as an image to share. */
async function cardImage(card: CareerCard): Promise<Blob | null> {
  const W = 720;
  const H = 960;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#14213d';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffcc00';
  g.font = '900 64px Rubik, Arial Black, sans-serif';
  g.textAlign = 'center';
  g.fillText('TOP BINS', W / 2, 100);
  g.fillStyle = '#fff';
  g.font = '800 34px Rubik, Arial, sans-serif';
  g.fillText(ENDINGS[card.ended], W / 2, 170);
  g.font = '600 24px Rubik, Arial, sans-serif';
  g.fillStyle = '#c9d2ea';
  g.fillText(`Aged ${card.age} · ${card.seasons} pro seasons`, W / 2, 210);
  const cells: [string, string][] = [
    [String(card.apps), 'APPS'],
    [String(card.goals), 'GOALS'],
    [String(card.assists), 'ASSISTS'],
    [card.avgRating.toFixed(1), 'AVG RATING'],
    [String(card.peakOvr), 'PEAK OVR'],
    [TOP[card.peakTier].toUpperCase(), 'HIGHEST'],
  ];
  cells.forEach(([v, k], i) => {
    const x = 130 + (i % 3) * 230;
    const y = 300 + Math.floor(i / 3) * 150;
    g.fillStyle = '#ffffff';
    g.font = `900 ${v.length > 6 ? 30 : 64}px Rubik, Arial Black, sans-serif`;
    g.fillText(v, x, y);
    g.fillStyle = '#ffcc00';
    g.font = '800 20px Rubik, Arial, sans-serif';
    g.fillText(k, x, y + 36);
  });
  g.fillStyle = '#fff';
  g.font = '700 22px Rubik, Arial, sans-serif';
  const clubs = card.clubs.join(' → ');
  wrap(g, clubs, W / 2, 640, W - 80, 30);
  g.fillStyle = '#ffcc00';
  card.honours.slice(0, 4).forEach((h, i) => wrap(g, `🏆 ${h}`, W / 2, 740 + i * 34, W - 80, 30));
  g.fillStyle = '#9fb0d9';
  g.font = '700 20px Rubik, Arial, sans-serif';
  g.fillText(`+${card.legacy} legacy points`, W / 2, H - 40);
  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'));
}

function wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
  const words = text.split(' ');
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (g.measureText(t).width > max && line) {
      g.fillText(line, x, y);
      line = w;
      y += lh;
    } else line = t;
  }
  g.fillText(line, x, y);
}

type Downloads = { save: (r: { filename: string; data: Blob }) => Promise<{ status: string }> };

/** In the claude.ai viewer, files are saved through its `downloads` capability (null elsewhere). */
async function viewerDownloads(): Promise<Downloads | null> {
  const c = (window as unknown as { claude?: { use: (n: string) => Promise<unknown> } }).claude;
  if (!c?.use) return null;
  const t = new Promise<null>((res) => setTimeout(() => res(null), 4000));
  return ((await Promise.race([c.use('downloads'), t])) as Downloads | null) ?? null;
}

async function share(card: CareerCard): Promise<string> {
  const blob = await cardImage(card);
  if (!blob) return 'Could not make the image';
  const dl = await viewerDownloads();
  if (dl) {
    try {
      const r = await dl.save({ filename: 'top-bins-career.png', data: blob });
      return r.status === 'saved' ? 'Saved the card' : 'Sent';
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'declined') return '';
      if (code === 'host_unavailable') return 'Open this in a browser to save the card';
      return 'Could not save the card here';
    }
  }
  const file = new File([blob], 'top-bins-career.png', { type: 'image/png' });
  try {
    const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
    if (nav.share && nav.canShare?.({ files: [file] })) {
      await nav.share({ files: [file], title: 'My Top Bins career' });
      return 'Shared';
    }
  } catch {
    /* fall back to a download */
  }
  // Running outside the viewer (the dev server): a plain download.
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'top-bins-career.png';
  a.click();
  return 'Saved the image';
}

/** The career's over. */
export function CareerEnd() {
  const ended = useCareer((s) => s.ended);
  const st = useGame.getState();
  const [msg, setMsg] = useState('');
  useEffect(() => audio.roar(0.5), []);
  if (!ended) return null;
  return (
    <div className="screen panel-screen">
      <div className="panel">
        <div className="eyebrow">Career over</div>
        <div className="fate">THE FINAL WHISTLE</div>
        <CardView card={ended.card} />
        {msg && <div className="cc-msg">{msg}</div>}
        <div className="row-actions">
          <button className="btn ghost" onClick={async () => setMsg(await share(ended.card))}>
            Share card
          </button>
          <button className="btn go" onClick={() => (audio.unlock(), st.openLegacy())}>
            Legacy ▸
          </button>
        </div>
      </div>
    </div>
  );
}

/** Spend legacy points; pick the background for the next career. */
export function LegacyScreen() {
  const lg = useLegacy();
  const career = useCareer();
  const st = useGame.getState();
  const bgs = UNLOCKS.filter((u) => u.kind === 'background');
  const perks = UNLOCKS.filter((u) => u.kind === 'perk');
  const row = (u: (typeof UNLOCKS)[number]) => {
    const owned = lg.unlocked.includes(u.id);
    const blocked = u.id === 'nextgen' && !lg.hall.length;
    return (
      <div key={u.id} className={`lg-item ${owned ? 'owned' : ''}`}>
        <div className="lg-text">
          <div className="lg-name">{u.name}</div>
          <div className="lg-blurb">{u.blurb}</div>
        </div>
        {owned ? (
          u.kind === 'background' ? (
            <button className={`btn small ${lg.background === u.id ? 'go' : 'ghost'}`} onClick={() => (audio.tick(), lg.chooseBackground(lg.background === u.id ? null : u.id))}>
              {lg.background === u.id ? 'Picked' : 'Pick'}
            </button>
          ) : (
            <span className="lg-owned">Owned</span>
          )
        ) : (
          <button className="btn small go" disabled={blocked || u.cost > lg.points} onClick={() => (audio.unlock(), audio.tick(), lg.unlock(u.id))}>
            {u.cost ? `${u.cost} pts` : 'Free'}
          </button>
        )}
      </div>
    );
  };
  return (
    <div className="screen panel-screen">
      <div className="panel">
        <div className="eyebrow">What you leave behind</div>
        <div className="fate">LEGACY</div>
        <div className="lg-points">{lg.points} points</div>
        <h3>Starting backgrounds (pick one for your next career)</h3>
        {bgs.map(row)}
        <h3>Perks (every career from now on)</h3>
        {perks.map(row)}
        <div className="row-actions">
          <button className="btn ghost" onClick={() => st.openTitle()}>
            Title
          </button>
          {career.ended && (
            <button className="btn go" onClick={() => (audio.unlock(), st.pickPub())}>
              New career ▸
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function HallOfFame() {
  const hall = useLegacy((s) => s.hall);
  const st = useGame.getState();
  return (
    <div className="screen panel-screen">
      <div className="panel">
        <div className="eyebrow">Careers gone by</div>
        <div className="fate">HALL OF FAME</div>
        {hall.length ? hall.map((c) => <CardView key={c.id} card={c} compact />) : <p className="note">No careers yet. Go and make one.</p>}
        <div className="row-actions">
          <button className="btn go" onClick={() => st.openTitle()}>
            Back
          </button>
        </div>
      </div>
    </div>
  );
}

