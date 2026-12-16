import { create } from 'zustand';
import { PUB_TIER } from '../sim/clubs';
import { contractOffers, Offer } from '../sim/contracts';
import { pubTown } from '../sim/places';
import { cardById, drawCard, effectTags, Effects, resolve } from '../sim/events';
import { drillById, drillGrowth, ENERGY, SESSIONS, weeklyPay } from '../sim/week';
import { generateClub } from '../sim/match';
import { MatchContribution, matchGrowth, muscleFor, seasonGrowth, START_AGE, START_STATS, Stats } from '../sim/player';
import { fate, Fate, newSeason, nextWorld, playRound, position, Season, seasonOver, startingWorld, World } from '../sim/season';
import { useProfile } from './profile';

// Your career, autosaved on this device: club, age, stats, this season and past ones.
// One career at a time (DESIGN.md section 1).

// v3: careers start with the pub-league prologue (older saves start afresh).
const KEY = 'topbins.career.v3';

export interface MatchLog {
  round: number;
  opp: string;
  home: boolean;
  score: [number, number]; // yours, theirs
  rating: number;
  goals: number;
  assists: number;
}

export interface SeasonSummary {
  year: number;
  tier: number;
  club: string;
  pos: number;
  fate: Fate;
  played: number;
  goals: number;
  assists: number;
  avgRating: number;
}

export interface CareerData {
  v: 2;
  club: string;
  world: World; // who's in which division this season
  contract?: { wage: number; years: number }; // signed after the pub-league prologue
  age: number;
  stats: Stats;
  season: Season;
  log: MatchLog[]; // this season
  history: SeasonSummary[];
  energy: number; // 0..100: matches and drills use it, rest gets it back
  money: number; // £
  fame: number; // 0..100
  morale: number; // 0..100
  week: { sessions: number; card: string | null }; // sessions left before the next match; an event card waiting
  recentCards: string[]; // so the same thing doesn't keep happening
  best: Record<string, number>; // best drill scores
  begun?: boolean; // you've picked your pub (a career made only so the app has something to show is not begun)
  tutorial?: boolean; // the next match is your first: the coach talks you through it
}

interface Career extends CareerData {
  /** After full time: your result into the table, the round simulated, stats grown. Returns the gains. */
  recordMatch: (score: [number, number], rating: number, c: MatchContribution) => Partial<Stats>;
  /** Birthday, promotion or relegation, and a fresh fixture list. */
  startNextSeason: () => void;
  /** After the pub league: the three League Two clubs who want you. */
  offers: () => Offer[];
  signContract: (offer: Offer) => void;
  newCareer: () => void;
  /** A new career at the pub you picked; your first match is the tutorial. */
  begin: (pub: string) => void;
  finishTutorial: () => void;
  /** A week's session: put your feet up... */
  rest: () => void;
  /** ...or a training drill (hits out of its kicks). Returns the stat gains. */
  finishDrill: (id: string, hits: number, perfects: number) => Partial<Stats>;
  /** Answer the event card: what happened and its effects as labels. */
  answerCard: (choice: number) => { text: string; tags: string[] } | null;
}

const newSeed = () => (Math.random() * 2 ** 31) | 0;

function fresh(pub?: string): CareerData {
  // You start out at your local pub team: ten games to catch a scout's eye (season 0, the prologue).
  const club = pub ?? generateClub(newSeed(), PUB_TIER).name;
  const world = startingWorld();
  return {
    v: 2,
    club,
    world,
    age: START_AGE,
    stats: { ...START_STATS },
    season: newSeason(club, PUB_TIER, 0, newSeed(), world),
    log: [],
    history: [],
    energy: ENERGY.max,
    money: 0,
    fame: 0,
    morale: 60,
    week: { sessions: SESSIONS, card: null },
    recentCards: [],
    best: {},
    begun: !!pub,
    tutorial: !!pub,
  };
}

/** The town your Sunday league is in, while you're still at the pub. */
export const careerTown = (d: Pick<CareerData, 'club' | 'season'>) => (d.season.tier === PUB_TIER ? pubTown(d.club) : null);

function load(): CareerData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as CareerData;
      // Saves from before the title screen were careers already under way.
      if (d.v === 2 && d.season?.rounds && d.world)
        return { ...WEEK_DEFAULTS, ...d, begun: d.begun ?? true };
    }
  } catch {
    /* fall through */
  }
  return fresh();
}

function save(d: CareerData) {
  try {
    const { v, club, world, contract, age, stats, season, log, history, begun, tutorial, energy, money, fame, morale, week, recentCards, best } = d;
    localStorage.setItem(KEY, JSON.stringify({ v, club, world, contract, age, stats, season, log, history, begun, tutorial, energy, money, fame, morale, week, recentCards, best }));
  } catch {
    /* private mode: this session only */
  }
}

/** Your character model ages and fills out with the career (not saved in the look itself). */
function syncBody(d: CareerData) {
  const p = useProfile.getState();
  useProfile.setState({ look: { ...p.look, body: { age: d.age, muscle: muscleFor(d.stats) } } });
}

function summarise(s: CareerData): SeasonSummary {
  const played = s.log.length;
  return {
    year: s.season.year,
    tier: s.season.tier,
    club: s.club,
    pos: position(s.season),
    fate: fate(s.season),
    played,
    goals: s.log.reduce((a, m) => a + m.goals, 0),
    assists: s.log.reduce((a, m) => a + m.assists, 0),
    avgRating: played ? Math.round((s.log.reduce((a, m) => a + m.rating, 0) / played) * 10) / 10 : 0,
  };
}

/** Older saves (from before the week existed) start with these. */
const WEEK_DEFAULTS = { energy: ENERGY.max, money: 0, fame: 0, morale: 60, week: { sessions: SESSIONS, card: null }, recentCards: [] as string[], best: {} as Record<string, number> };

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

/** Whole-point stat gains between two stat lines (what the screens show). */
function gainsOf(before: Stats, after: Stats): Partial<Stats> {
  const gains: Partial<Stats> = {};
  (Object.keys(after) as (keyof Stats)[]).forEach((k) => {
    const d = Math.floor(after[k]) - Math.floor(before[k]);
    if (d > 0) gains[k] = d;
  });
  return gains;
}

function applyEffects(s: CareerData, e: Effects): Partial<CareerData> {
  const stats = { ...s.stats };
  for (const [k, v] of Object.entries(e.stats ?? {})) stats[k as keyof Stats] = clamp(stats[k as keyof Stats] + (v ?? 0), 1, 99);
  return {
    money: Math.max(0, s.money + (e.money ?? 0)),
    energy: clamp(s.energy + (e.energy ?? 0)),
    fame: clamp(s.fame + (e.fame ?? 0)),
    morale: clamp(s.morale + (e.morale ?? 0)),
    stats,
  };
}

export const useCareer = create<Career>((set, get) => {
  const initial = load();
  save(initial);
  queueMicrotask(() => syncBody(initial));
  const commit = (d: Partial<CareerData>) => {
    set(d);
    const all = get();
    save(all);
    syncBody(all);
  };
  return {
    ...initial,
    recordMatch: (score, rating, c) => {
      const s = get();
      if (seasonOver(s.season)) return {};
      const before = s.stats;
      const stats = matchGrowth(before, s.age, c);
      const season = playRound(s.season, score);
      const f = s.season.rounds[s.season.round].find((x) => x.home === 0 || x.away === 0)!;
      const home = f.home === 0;
      const opp = s.season.clubs[home ? f.away : f.home];
      const log = [...s.log, { round: s.season.round, opp, home, score, rating, goals: c.goals, assists: c.assists }];
      // A new week: wages in, legs heavy, two sessions before the next one, and maybe something happens.
      const card = drawCard(s.season.seed + s.season.round * 7919, s.season.tier > PUB_TIER, s.recentCards);
      commit({
        stats,
        season,
        log,
        energy: clamp(s.energy - ENERGY.match + ENERGY.weekly),
        money: s.money + weeklyPay(s.contract?.wage),
        week: { sessions: SESSIONS, card },
        recentCards: card ? [...s.recentCards, card].slice(-6) : s.recentCards,
      });
      const gains: Partial<Stats> = {};
      (Object.keys(stats) as (keyof Stats)[]).forEach((k) => {
        const d = Math.floor(stats[k]) - Math.floor(before[k]);
        if (d > 0) gains[k] = d;
      });
      return gains;
    },
    startNextSeason: () => {
      const s = get();
      if (!seasonOver(s.season) || s.season.tier === PUB_TIER) return;
      const summary = summarise(s);
      const seed = newSeed();
      const world = nextWorld(s.world, s.season, seed);
      const tier = Number(Object.keys(world).find((t) => world[Number(t)].includes(s.club)));
      commit({
        world,
        age: s.age + 1,
        stats: seasonGrowth(s.stats, s.age),
        season: newSeason(s.club, tier, s.season.year + 1, seed, world),
        log: [],
        history: [...s.history, summary],
      });
    },
    offers: () => {
      const s = get();
      const sum = summarise(s);
      return contractOffers(s.world, s.season.seed, sum.avgRating || 6, sum.goals, s.club);
    },
    signContract: (offer) => {
      const s = get();
      if (!seasonOver(s.season) || s.season.tier !== PUB_TIER) return;
      // Signed: same summer, same age. Season 1 starts in League Two.
      commit({
        club: offer.club,
        contract: { wage: offer.wage, years: offer.years },
        season: newSeason(offer.club, 1, 1, newSeed(), s.world),
        log: [],
        history: [...s.history, summarise(s)],
      });
    },
    newCareer: () => commit(fresh()),
    begin: (pub) => commit({ ...fresh(pub) }),
    finishTutorial: () => commit({ tutorial: false }),
    rest: () => {
      const s = get();
      if (s.week.sessions <= 0) return;
      commit({ energy: clamp(s.energy + ENERGY.rest), week: { ...s.week, sessions: s.week.sessions - 1 } });
    },
    finishDrill: (id, hits, perfects) => {
      const s = get();
      const drill = drillById(id);
      const before = s.stats;
      const stats = drillGrowth(before, s.age, drill, hits, perfects);
      commit({
        stats,
        energy: clamp(s.energy - ENERGY.drill),
        week: { ...s.week, sessions: Math.max(0, s.week.sessions - 1) },
        best: { ...s.best, [id]: Math.max(s.best[id] ?? 0, hits) },
      });
      return gainsOf(before, stats);
    },
    answerCard: (i) => {
      const s = get();
      const card = s.week.card ? cardById(s.week.card) : null;
      const choice = card?.choices[i];
      if (!card || !choice) return null;
      const out = resolve(choice, s.season.seed + s.season.round * 31 + i);
      commit({ ...applyEffects(s, out.effects), week: { ...s.week, card: null } });
      return { text: out.text, tags: effectTags(out.effects) };
    },
  };
});
