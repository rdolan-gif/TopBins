// A match: 2-4 moments against a parody club, with a target to hit (DESIGN.md section 3,
// "Matchday"). Deterministic from a seed. No React, no Three.js.

import type { Pattern, TeamKit } from '../game/look';
import { CLUBS, ClubDef, colourDist, CrestShape, MAX_TIER, PUB_TIER, strengthIn } from './clubs';
import { rng } from './math';
import { FIRST, isMove, LAST, PassageStart, randomStart } from './passage';
import type { MomentType, Tier } from './shot';

// ---------------------------------------------------------------------------
// Clubs (parody versions of real clubs, see clubs.ts)

export interface Club {
  name: string;
  short: string; // 3-letter scoreboard code
  kit: TeamKit;
  keeperKit: TeamKit;
  crest: CrestShape;
  colours: [string, string]; // crest colours (home colours, even when wearing the change strip)
  strength: number; // 0..1 within the tier
  tier: number; // 1..MAX_TIER
}

const contrast = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 150 ? '#1d1d3a' : '#ffffff';
};

const BIG: Pattern[] = ['stripes', 'hoops', 'halves'];
/** The colours you'd notice on a pitch: the base colour, plus the second one for busy patterns. */
const looks = (k: TeamKit) => (BIG.includes(k.pattern) ? [k.primary, k.secondary] : [k.primary]);
export const kitsClash = (a: TeamKit, b: TeamKit) => looks(a).some((x) => looks(b).some((y) => colourDist(x, y) < 70));

function homeKit(d: ClubDef): TeamKit {
  return { pattern: d.pattern, primary: d.primary, secondary: d.secondary, shorts: d.shorts, socks: d.socks, sockBand: d.secondary, numberColor: contrast(d.primary) };
}

function awayKit(d: ClubDef, alt?: string): TeamKit {
  const c = alt ?? d.away ?? '#ffffff';
  return { pattern: 'band', primary: c, secondary: d.primary, shorts: c, socks: c, sockBand: d.primary, numberColor: contrast(c) };
}

export function clubsInTier(tier: number) {
  return CLUBS[Math.max(PUB_TIER, Math.min(MAX_TIER, tier))];
}

/** A club as it lines up against `avoid`: home kit, or a change strip if the kits clash. */
export function makeClub(d: ClubDef, tier: number, avoid?: Club): Club {
  let kit = homeKit(d);
  if (avoid && kitsClash(kit, avoid.kit)) {
    kit = awayKit(d);
    for (const alt of ['#ffffff', '#ffd400', '#1d1d3a', '#6cabdd', '#ff7a00']) {
      if (!kitsClash(kit, avoid.kit)) break;
      kit = awayKit(d, alt);
    }
  }
  const gk = ['#c6ff00', '#ff7a00', '#9b5cff', '#00c2a8', '#ff3d6e'].find((c) => colourDist(c, kit.primary) > 90 && (!avoid || colourDist(c, avoid.kit.primary) > 90)) ?? '#c6ff00';
  const keeperKit: TeamKit = { pattern: 'band', primary: gk, secondary: '#1d1d3a', shorts: '#1d1d3a', socks: gk, sockBand: '#1d1d3a', numberColor: '#1d1d3a' };
  return { name: d.name, short: d.short, kit, keeperKit, crest: d.crest, colours: [d.primary, d.secondary], strength: strengthIn(d, tier), tier };
}

/** Any club by name, from whichever tier lists it. */
export function clubDef(name: string): ClubDef {
  for (let t = PUB_TIER; t <= MAX_TIER; t++) {
    const d = CLUBS[t].find((c) => c.name === name);
    if (d) return d;
  }
  return CLUBS[1][0];
}

/** Pick a club from the tier by seed. Opponents avoid you and change strip if the kits clash. */
export function generateClub(seed: number, tier: number, avoid?: Club): Club {
  const r = rng(seed * 2246822519 + 3);
  const list = clubsInTier(tier);
  let d = list[Math.floor(r() * list.length)];
  for (let i = 0; i < 20 && avoid && d.name === avoid.name; i++) d = list[Math.floor(r() * list.length)];
  return makeClub(d, tier, avoid);
}

// ---------------------------------------------------------------------------
// Plan: 2-4 moments, a target to hit (DESIGN.md section 3, "Matchday")

/** A teammate you take control of for one moment. */
export interface Mate {
  name: string;
  number: number;
  seed: number; // look
}

export interface PlannedMoment {
  minute: number;
  start: PassageStart;
  seed: number;
  mate: Mate | null; // set pieces: a teammate takes it (null: you). Moves: you control everyone.
}

export interface OppGoal {
  minute: number;
  scorer: string;
}

export interface MatchPlan {
  seed: number;
  you: Club;
  opp: Club;
  youAreHome: boolean;
  level: number; // 0..1 difficulty for the moments
  moments: PlannedMoment[];
  oppGoals: OppGoal[]; // they score these whatever happens
  toWin: number; // moments to complete for a win
  toDraw: number;
  tutorial?: boolean; // your first match: the coach talks you through it
}

/** How many moments you get: more against stronger sides (they score more too). */
export function momentCount(you: Club, opp: Club) {
  const d = opp.strength - you.strength;
  return d < -0.12 ? 2 : d < 0.08 ? 3 : 4;
}

/** Plan a match. `opp` / `home`: a fixture from the season (otherwise a random opponent). */
export function planMatch(seed: number, you: Club, opp?: Club, home?: boolean): MatchPlan {
  const r = rng(seed * 97 + 11);
  opp = opp ?? generateClub(seed + 1, you.tier, you);
  const coin = r() < 0.5;
  const youAreHome = home ?? coin;
  const n = momentCount(you, opp);
  const nOpp = Math.max(1, n - 2);
  const minutes = new Set<number>();
  while (minutes.size < n + nOpp) minutes.add(4 + Math.floor(r() * 85));
  const all = [...minutes];
  const oppMin = all.slice(n).sort((a, b) => a - b);
  const name = () => `${FIRST[Math.floor(r() * FIRST.length)]} ${LAST[Math.floor(r() * LAST.length)]}`;
  // Mostly passages of play; set pieces now and then, some taken by a teammate. Never two pens.
  let pens = 0;
  let mates = 0;
  const used = new Set<number>();
  const moments: PlannedMoment[] = all
    .slice(0, n)
    .sort((a, b) => a - b)
    .map((minute, i) => {
      const ms = seed * 131 + i * 977;
      let start = randomStart(ms);
      if (start === 'penalty' && pens++ > 0) start = 'regain';
      let mate: Mate | null = null;
      if (!isMove(start) && mates < Math.floor(n / 2) && r() < 0.4) {
        mates++;
        let number = 2 + Math.floor(r() * 22);
        while (used.has(number)) number = 2 + Math.floor(r() * 22);
        used.add(number);
        mate = { name: name(), number, seed: ms * 7 + 5 };
      }
      return { minute, start, seed: ms, mate };
    });
  // Their goals are part of the story, not a clock: spread before your chances (they strike first,
  // then answer back), each landing just before the chance it sets up.
  const oppGoals = oppMin.map((_, j) => {
    const k = Math.min(n - 1, Math.round((j * n) / nOpp));
    const lo = k ? moments[k - 1].minute : 0;
    const minute = Math.max(lo + 0.5, moments[k].minute - 1 - Math.floor(r() * 3));
    return { minute, scorer: name() };
  });
  const level = Math.max(0, Math.min(1, ((you.tier - 1) / (MAX_TIER - 1)) * 0.8 + (opp.strength - 0.35) * 0.4 - (you.tier === PUB_TIER ? 0.1 : 0)));
  return { seed, you, opp, youAreHome, level, moments, oppGoals, toWin: nOpp + 1, toDraw: nOpp };
}

/** Your first match: two moves you start on the ball (a regain, then a counter) and a free kick of
 * your own, against gentle opposition. Score two to win. */
export function tutorialPlan(seed: number, you: Club, opp?: Club, home?: boolean): MatchPlan {
  const p = planMatch(seed, you, opp, home);
  // A seed where you (the star) start on the ball: the engine picks the first carrier from it.
  const yours = (base: number) => {
    let ms = base;
    while ((ms >>> 3) % 5 !== 0) ms++;
    return ms;
  };
  const moments: PlannedMoment[] = [
    { minute: 12, start: 'regain', seed: yours(seed * 131 + 1), mate: null },
    { minute: 38, start: 'counter', seed: yours(seed * 131 + 977), mate: null },
    { minute: 71, start: 'freekick', seed: seed * 131 + 1954, mate: null },
  ];
  return { ...p, moments, oppGoals: [{ minute: 55, scorer: p.oppGoals[0]?.scorer ?? 'Their No. 9' }], toWin: 2, toDraw: 1, level: 0, tutorial: true };
}

// ---------------------------------------------------------------------------
// Running score, ticker and rating

export interface Outcome {
  minute: number;
  type: MomentType; // the last kick of the move
  tier: Tier;
  label: string;
  team: boolean; // we scored
  goal: boolean; // you scored
  assist: boolean; // you set it up
  mate: string | null; // who took the last kick, if not you
  passes: number; // passes you completed in the move
}

/** A moment counts if it ends in a goal for your side. */
export const completed = (o: Outcome) => o.team;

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
  for (const g of plan.oppGoals) {
    if (g.minute > minute) continue;
    score.opp++;
    ticker.push({ minute: g.minute, text: `${g.scorer} scores for ${plan.opp.name}`, kind: 'goal-them' });
  }
  for (const o of outcomes) {
    if (o.minute > minute) continue;
    if (completed(o)) score.you++;
    const who = o.mate ? o.mate.split(' ').pop()! : '';
    const text = o.goal
      ? `YOU score! ${o.label.replace(/!$/, '')}`
      : o.team
        ? `${o.mate ?? 'We'} score${o.mate ? 's' : ''}!${o.assist ? ' Your assist' : ''}`
        : o.mate
          ? `${who}'s chance: ${o.label.toLowerCase()}`
          : `Your chance: ${o.label.toLowerCase()}`;
    ticker.push({ minute: o.minute, text, kind: o.goal ? 'goal-you' : o.team ? 'goal-us' : 'chance' });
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
  completed: number; // all moments, yours and teammates'
  result: 'win' | 'draw' | 'loss';
  lines: string[];
  potm: boolean; // player of the match
}

const BIG_CHANCE: MomentType[] = ['penalty', 'oneOnOne'];

/** Your rating: your own moments count fully, teammates' only a little (you were on the pitch). */
export function matchRating(plan: MatchPlan, outcomes: Outcome[]): Rating {
  const { score } = scoreAt(plan, outcomes, 90);
  let r = 6.0;
  let goals = 0;
  let assists = 0;
  let onTarget = 0;
  let chances = 0;
  const lines: string[] = [];
  for (const o of outcomes) {
    r += Math.min(3, o.passes) * 0.08;
    if (o.assist) {
      assists++;
      r += 0.8;
    }
    if (o.mate) {
      // Someone else took the last kick: a little credit for being part of it.
      if (o.team && !o.assist) r += 0.1;
      continue;
    }
    chances++;
    if (o.goal) {
      goals++;
      onTarget++;
      r += o.type === 'penalty' ? 0.7 : 1.1;
      if (o.tier === 'topbins') r += 0.3;
      if (o.tier === 'screamer') r += 0.5;
    } else if (o.assist) {
      // Your delivery, finished by a teammate (corner).
    } else if (o.tier === 'saved') {
      onTarget++;
      r += 0.1;
    } else if (o.tier === 'post') r += 0.15;
    else r -= 0.3;
    if (!o.team && BIG_CHANCE.includes(o.type)) {
      r -= 0.4;
      lines.push(`Missed a big chance (${o.minute}')`);
    }
  }
  const result = score.you > score.opp ? 'win' : score.you < score.opp ? 'loss' : 'draw';
  r += result === 'win' ? 0.4 : result === 'loss' ? -0.3 : 0;
  const rating = Math.round(Math.max(3, Math.min(10, r)) * 10) / 10;
  if (goals) lines.unshift(goals === 1 ? '1 goal' : goals === 2 ? 'Brace!' : `Hat-trick${goals > 3 ? ' and more' : ''}!`);
  if (assists) lines.unshift(`${assists} assist${assists > 1 ? 's' : ''}`);
  return { rating, goals, assists, onTarget, chances, completed: outcomes.filter(completed).length, result, lines, potm: rating >= 8 };
}
