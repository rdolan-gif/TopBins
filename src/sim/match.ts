// A match: your 3-6 moments placed in a simulated 90 minutes (DESIGN.md section 3,
// "Match result"). Deterministic from a seed. No React, no Three.js.

import type { Pattern, TeamKit } from '../game/look';
import { rng } from './math';
import { randomMomentType } from './moments';
import type { MomentType, Tier } from './shot';

// ---------------------------------------------------------------------------
// Clubs (fictional names, kits built from parts)

const PLACES = [
  'Brackwell', 'Copperton', 'Dunmere', 'Gallowmere', 'Harrowick', 'Kestlebury', 'Loxford', 'Marrowfield', 'Ondersby', 'Pellingham',
  'Quarrowdale', 'Rookhaven', 'Stanwick', 'Tellbury', 'Wexmoor', 'Yarrowby', 'Ashcombe Vale', 'Fernhollow', 'Grimsditch', 'Holloway Mill',
  'Inchfield', 'Jessop Green', 'Kilnbridge', 'Lantern Bay', 'Mossgate', 'Netherby Cross', 'Oxtail Lane', 'Pinchbeck Moor',
];
const SUFFIX = ['Town', 'Rovers', 'Athletic', 'United', 'Wanderers', 'Albion', 'City', 'Harriers', 'Rangers', 'Villa', 'Celtic', 'Orient'];
const COLOURS = ['#ff3d6e', '#2e7cff', '#ffcc00', '#1d1d3a', '#ffffff', '#00c2a8', '#ff7a00', '#9b5cff', '#c8102e', '#1b8a3a', '#6cace4', '#7a1f3d'];
const PATTERNS: Pattern[] = ['plain', 'plain', 'stripes', 'hoops', 'halves', 'sash', 'sleeves', 'band'];

export interface Club {
  name: string;
  short: string; // 3-letter scoreboard code
  kit: TeamKit;
  keeperKit: TeamKit;
  strength: number; // 0..1 within the tier
  tier: number; // 1..5
}

const contrast = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 150 ? '#1d1d3a' : '#ffffff';
};

export function generateClub(seed: number, tier: number, avoid?: Club): Club {
  const r = rng(seed * 2246822519 + 3);
  let name = '';
  for (let i = 0; i < 10; i++) {
    name = `${PLACES[Math.floor(r() * PLACES.length)]} ${SUFFIX[Math.floor(r() * SUFFIX.length)]}`;
    if (!avoid || avoid.name !== name) break;
  }
  const words = name.replace(/[^A-Za-z ]/g, '').split(' ');
  const short = (words.length > 2 ? words[0][0] + words[1][0] + words[2][0] : words[0].slice(0, 3)).toUpperCase();
  let primary = COLOURS[Math.floor(r() * COLOURS.length)];
  // Opponents must be easy to tell apart from your side.
  for (let i = 0; i < 10 && avoid && (primary === avoid.kit.primary || primary === avoid.kit.secondary); i++) primary = COLOURS[Math.floor(r() * COLOURS.length)];
  let secondary = COLOURS[Math.floor(r() * COLOURS.length)];
  for (let i = 0; i < 10 && secondary === primary; i++) secondary = COLOURS[Math.floor(r() * COLOURS.length)];
  const pattern = PATTERNS[Math.floor(r() * PATTERNS.length)];
  const kit: TeamKit = {
    pattern,
    primary,
    secondary,
    shorts: r() < 0.5 ? secondary : primary === '#1d1d3a' ? '#ffffff' : '#1d1d3a',
    socks: r() < 0.6 ? primary : secondary,
    sockBand: secondary,
    numberColor: contrast(primary),
  };
  const gk = ['#c6ff00', '#ff7a00', '#9b5cff', '#00c2a8', '#ff3d6e'].find((c) => c !== primary && c !== avoid?.kit.primary) ?? '#c6ff00';
  const keeperKit: TeamKit = { pattern: 'band', primary: gk, secondary: '#1d1d3a', shorts: '#1d1d3a', socks: gk, sockBand: '#1d1d3a', numberColor: '#1d1d3a' };
  return { name, short, kit, keeperKit, strength: 0.35 + r() * 0.3, tier };
}

// ---------------------------------------------------------------------------
// Plan

const FIRST = ['Jake', 'Tom', 'Ollie', 'Kai', 'Marcus', 'Leon', 'Danny', 'Ryan', 'Theo', 'Sami', 'Luca', 'Ben', 'Callum', 'Jordan', 'Ade', 'Reece', 'Mo', 'Harvey'];
const LAST = ['Pike', 'Hollins', 'Mbeki', 'Doyle', 'Varga', 'Okafor', 'Price', 'Sato', 'Lund', 'Quinn', 'Ferris', 'Abara', 'Kowal', 'Brannigan', 'Nyland', 'Tully', 'Castell', 'Mercer'];

export interface PlannedMoment {
  minute: number;
  type: MomentType;
  seed: number;
}

export interface BgGoal {
  minute: number;
  forYou: boolean; // your team scored it
  scorer: string;
}

export interface MatchPlan {
  seed: number;
  you: Club;
  opp: Club;
  youAreHome: boolean;
  level: number; // 0..1 difficulty for the moments
  moments: PlannedMoment[];
  bg: BgGoal[]; // goals that happen without you
}

/** Expected goals for a side from the strength balance (plus a little home advantage). */
function lambda(mine: number, theirs: number, home: boolean) {
  return 1.05 * (2 * mine) / (mine + theirs) + (home ? 0.15 : 0);
}

function poissonMinutes(r: () => number, lam: number) {
  const out: number[] = [];
  for (let m = 1; m <= 90; m++) if (r() < lam / 90) out.push(m);
  return out;
}

export function planMatch(seed: number, you: Club, oppSeed = seed + 1): MatchPlan {
  const r = rng(seed * 97 + 11);
  const opp = generateClub(oppSeed, you.tier, you);
  const youAreHome = r() < 0.5;
  const n = 3 + Math.floor(r() * 4);
  const minutes = new Set<number>();
  while (minutes.size < n) minutes.add(4 + Math.floor(r() * 85));
  let pens = 0;
  const moments: PlannedMoment[] = [...minutes]
    .sort((a, b) => a - b)
    .map((minute, i) => {
      const ms = seed * 131 + i * 977;
      let type = randomMomentType(ms);
      if (type === 'penalty' && pens++ > 0) type = 'edge';
      return { minute, type, seed: ms };
    });
  // Background goals: your side scores a bit less (your moments are a big part of its threat).
  const mine = poissonMinutes(r, lambda(you.strength, opp.strength, youAreHome) * 0.6);
  const theirs = poissonMinutes(r, lambda(opp.strength, you.strength, !youAreHome) * 0.85);
  const name = () => `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`;
  const bg: BgGoal[] = [...mine.map((minute) => ({ minute, forYou: true, scorer: name() })), ...theirs.map((minute) => ({ minute, forYou: false, scorer: name() }))].sort(
    (a, b) => a.minute - b.minute,
  );
  const level = Math.min(1, ((you.tier - 1) / 4) * 0.8 + (opp.strength - 0.35) * 0.4);
  return { seed, you, opp, youAreHome, level, moments, bg };
}

// ---------------------------------------------------------------------------
// Running score, ticker and rating

export interface Outcome {
  minute: number;
  type: MomentType;
  tier: Tier;
  label: string;
  goal: boolean; // you scored
  assist: boolean; // you set it up
}

export interface TickerItem {
  minute: number;
  text: string;
  kind: 'goal-you' | 'goal-us' | 'goal-them' | 'chance' | 'miss';
}

export interface Score {
  you: number;
  opp: number;
}

export function scoreAt(plan: MatchPlan, outcomes: Outcome[], minute: number): { score: Score; ticker: TickerItem[] } {
  const ticker: TickerItem[] = [];
  const score: Score = { you: 0, opp: 0 };
  for (const g of plan.bg) {
    if (g.minute > minute) continue;
    if (g.forYou) score.you++;
    else score.opp++;
    ticker.push({ minute: g.minute, text: `${g.scorer} scores for ${g.forYou ? plan.you.name : plan.opp.name}`, kind: g.forYou ? 'goal-us' : 'goal-them' });
  }
  for (const o of outcomes) {
    if (o.minute > minute) continue;
    if (o.goal || o.assist) score.you++;
    ticker.push({
      minute: o.minute,
      text: o.goal ? `YOU score! ${o.label.replace(/!$/, '')}` : o.assist ? 'Your assist!' : `Your chance: ${o.label.toLowerCase()}`,
      kind: o.goal ? 'goal-you' : o.assist ? 'goal-us' : 'chance',
    });
  }
  ticker.sort((a, b) => a.minute - b.minute);
  return { score, ticker };
}

export interface Rating {
  rating: number; // 1..10, one decimal
  goals: number;
  assists: number;
  onTarget: number;
  chances: number;
  result: 'win' | 'draw' | 'loss';
  lines: string[];
  potm: boolean; // player of the match
}

const BIG_CHANCE: MomentType[] = ['penalty', 'oneOnOne'];

export function matchRating(plan: MatchPlan, outcomes: Outcome[]): Rating {
  const { score } = scoreAt(plan, outcomes, 90);
  let r = 6.0;
  let goals = 0;
  let assists = 0;
  let onTarget = 0;
  const lines: string[] = [];
  for (const o of outcomes) {
    if (o.goal) {
      goals++;
      onTarget++;
      r += o.type === 'penalty' ? 0.6 : 1.0;
      if (o.tier === 'topbins') r += 0.3;
      if (o.tier === 'screamer') r += 0.5;
    } else if (o.assist) {
      assists++;
      r += 0.7;
    } else if (o.tier === 'saved') {
      onTarget++;
      r += 0.1;
    } else if (o.tier === 'post') r += 0.15;
    else r -= 0.25;
    if (!o.goal && !o.assist && BIG_CHANCE.includes(o.type)) {
      r -= 0.4;
      lines.push(`Missed a big chance (${o.minute}')`);
    }
  }
  const result = score.you > score.opp ? 'win' : score.you < score.opp ? 'loss' : 'draw';
  r += result === 'win' ? 0.3 : result === 'loss' ? -0.3 : 0;
  const rating = Math.round(Math.max(3, Math.min(10, r)) * 10) / 10;
  if (goals) lines.unshift(goals === 1 ? '1 goal' : goals === 2 ? 'Brace!' : `Hat-trick${goals > 3 ? ' and more' : ''}!`);
  if (assists) lines.unshift(`${assists} assist${assists > 1 ? 's' : ''}`);
  return { rating, goals, assists, onTarget, chances: outcomes.length, result, lines, potm: rating >= 8 };
}
