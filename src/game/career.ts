import { create } from 'zustand';
import { PUB_TIER } from '../sim/clubs';
import { contractOffers, Offer } from '../sim/contracts';
import { pubTown } from '../sim/places';
import { cardById, drawCard, effectTags, Effects, resolve } from '../sim/events';
import { drillById, drillGrowth, ENERGY, SESSIONS, weeklyPay } from '../sim/week';
import { Summer, summerWindow } from '../sim/transfers';
import { buildCard, CareerCard, careerEndingInjury, EndReason, RETIRE_AT, RETIRE_FROM, startFor } from '../sim/legacy';
import { perksOwned, useLegacy } from './legacy';
import { itemById, lifestyle, Owned, resale, START_OWNED } from '../sim/shop';
import { BoosterId, boosterById, STARTER_BOOSTERS } from '../sim/boosters';
import { overall } from '../sim/player';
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
  /** The summer transfer window, once the season's over: next season's divisions and who wants you. */
  summer?: { seed: number; world: World; window: Summer; yearsLeft: number; injured: boolean; canRetire: boolean; mustRetire: boolean };
  peakOvr: number; // best overall you reached
  owned: Owned; // house, car, pets
  trust: number; // 0..100: the manager's faith in you (a new deal needs some)
  boosters: Record<BoosterId, number>; // match boosters in your bag
  ended?: { reason: EndReason; age: number; card: CareerCard }; // the career's over
  begun?: boolean; // you've picked your pub (a career made only so the app has something to show is not begun)
  tutorial?: boolean; // the next match is your first: the coach talks you through it
}

interface Career extends CareerData {
  /** After full time: your result into the table, the round simulated, stats grown. Returns the gains. */
  recordMatch: (score: [number, number], rating: number, c: MatchContribution) => Partial<Stats>;
  /** Birthday, promotion or relegation, and a fresh fixture list (staying put, or the new deal). */
  startNextSeason: () => void;
  /** Season over: work out next season's divisions and who's bidding for you. */
  openWindow: () => void;
  /** Stay (null), sign the new deal, or move: then the new season starts. */
  finishSummer: (choice: Offer | null) => void;
  /** Buy a house, car or pet (a new house or car replaces the old one, sold at half price). */
  buy: (id: string) => boolean;
  /** Match boosters: buy one, or use up the ones picked for a match (false if you haven't got them). */
  buyBooster: (id: BoosterId) => boolean;
  useBoosters: (ids: BoosterId[]) => boolean;
  /** Sell a pet back (half price); houses and cars go when you replace them. */
  sell: (id: string) => void;
  /** The end: retire (or it's forced on you). Banks the legacy and returns the career card. */
  retire: (reason: EndReason) => CareerCard | null;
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
  // Legacy: the background you picked and the perks you've unlocked.
  const start = pub ? startFor(useLegacy.getState().background, perksOwned(), START_STATS) : { stats: { ...START_STATS }, fame: 0 };
  return {
    v: 2,
    club,
    world,
    age: START_AGE,
    stats: start.stats,
    peakOvr: overall(start.stats),
    owned: { ...START_OWNED, pets: [] },
    trust: 60,
    boosters: { ...STARTER_BOOSTERS },
    season: newSeason(club, PUB_TIER, 0, newSeed(), world),
    log: [],
    history: [],
    energy: ENERGY.max,
    money: 0,
    fame: start.fame,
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
    const { v, club, world, contract, age, stats, season, log, history, begun, tutorial, energy, money, fame, morale, week, recentCards, best, summer, peakOvr, ended, owned, trust, boosters } = d;
    localStorage.setItem(KEY, JSON.stringify({ v, club, world, contract, age, stats, season, log, history, begun, tutorial, energy, money, fame, morale, week, recentCards, best, summer, peakOvr, ended, owned, trust, boosters }));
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
const WEEK_DEFAULTS = { peakOvr: 40, owned: START_OWNED, trust: 60, boosters: STARTER_BOOSTERS, energy: ENERGY.max, money: 0, fame: 0, morale: 60, week: { sessions: SESSIONS, card: null }, recentCards: [] as string[], best: {} as Record<string, number> };

/** A birthday's worth of growth (or decline); a tortoise at home softens the decline. */
function ageStats(s: CareerData): Stats {
  const next = seasonGrowth(s.stats, s.age);
  if (!lifestyle(s.owned).perks.includes('slowAgeing')) return next;
  const out = { ...next };
  (Object.keys(out) as (keyof Stats)[]).forEach((k) => {
    const d = next[k] - s.stats[k];
    if (d < 0) out[k] = s.stats[k] + d * 0.6;
  });
  return out;
}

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
    trust: clamp(s.trust + (e.trust ?? 0)),
    stats,
  };
}

export const useCareer = create<Career>((set, get) => {
  const initial = load();
  save(initial);
  queueMicrotask(() => syncBody(initial));
  const commit = (d: Partial<CareerData>) => {
    if (d.stats) d = { ...d, peakOvr: Math.max(get().peakOvr ?? 0, overall(d.stats)) };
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
      const L = lifestyle(s.owned);
      const owns = [s.owned.house, s.owned.car, ...s.owned.pets];
      const card = drawCard(s.season.seed + s.season.round * 7919, s.season.tier > PUB_TIER, s.recentCards, owns);
      const won = score[0] > score[1];
      const lost = score[0] < score[1];
      commit({
        stats,
        season,
        log,
        // Your house sets how much you get back over the week.
        energy: clamp(s.energy - ENERGY.match + ENERGY.weekly + L.energy),
        // Goals and big games get you noticed, more so the higher you play (and so does a gold car).
        fame: clamp(s.fame + (0.35 * c.goals + 0.2 * c.assists + (rating >= 8 ? 1 : 0)) * (1 + 0.3 * s.season.tier) + L.fame),
        money: Math.max(0, s.money + weeklyPay(s.contract?.wage) - L.weekly),
        morale: clamp(s.morale + (won ? 2 : lost ? (L.perks.includes('catMorale') ? 1 : -3) : 0)),
        // The gaffer: good games earn trust, bad ones and flash cars cost it.
        trust: clamp(s.trust + L.trust + (rating >= 7.5 ? 1 : rating < 5.5 ? -1.5 : 0)),
        week: { sessions: Math.max(1, SESSIONS + L.sessions), card },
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
      // Straight through the summer: stay if you can, otherwise take the new deal or the best bid.
      get().openWindow();
      const sm = get().summer;
      if (!sm) return;
      get().finishSummer(sm.yearsLeft > 0 ? null : (sm.window.renewal ?? sm.window.offers[0] ?? null));
    },
    openWindow: () => {
      const s = get();
      if (s.summer || !seasonOver(s.season) || s.season.tier === PUB_TIER) return;
      const seed = newSeed();
      const world = nextWorld(s.world, s.season, seed);
      const yearsLeft = (s.contract?.years ?? 1) - 1;
      const sum = summarise(s);
      const age = s.age + 1; // the birthday comes with the summer
      const window = summerWindow({
        club: s.club,
        world,
        seed,
        stats: s.stats,
        age,
        avgRating: sum.avgRating || 6,
        fame: s.fame,
        yearsLeft,
        extraBids: useLegacy.getState().has('agent') ? 1 : 0,
        trust: s.trust,
        noFallback: age >= 34,
      });
      const injured = careerEndingInjury(age, seed);
      const nothing = yearsLeft <= 0 && !window.renewal && !window.offers.length;
      commit({ summer: { seed, world, window, yearsLeft, injured, canRetire: age >= RETIRE_FROM, mustRetire: injured || age >= RETIRE_AT || nothing } });
    },
    finishSummer: (choice) => {
      const s = get();
      const sm = s.summer;
      if (!sm || sm.mustRetire) return;
      // Out of contract with nothing signed: not allowed.
      if (!choice && sm.yearsLeft <= 0) return;
      const club = choice ? choice.club : s.club;
      const contract = choice ? { wage: choice.wage, years: choice.years } : { wage: s.contract?.wage ?? 0, years: sm.yearsLeft };
      const tier = Number(Object.keys(sm.world).find((t) => sm.world[Number(t)].includes(club)));
      commit({
        club,
        contract,
        world: sm.world,
        age: s.age + 1,
        stats: ageStats(s),
        season: newSeason(club, tier, s.season.year + 1, sm.seed, sm.world),
        log: [],
        history: [...s.history, summarise(s)],
        summer: undefined,
        week: { sessions: SESSIONS, card: null },
        energy: ENERGY.max, // a summer off
        // A move up (or a new deal) lifts you; staying after a bad season doesn't.
        morale: clamp(s.morale + (choice ? 10 : 0)),
      });
    },
    buy: (id) => {
      const s = get();
      const item = itemById(id);
      if (!item) return false;
      const owned = { ...s.owned, pets: [...s.owned.pets] };
      if (item.kind === 'pet' && owned.pets.includes(id)) return false;
      if ((item.kind === 'house' && owned.house === id) || (item.kind === 'car' && owned.car === id)) return false;
      // Trading in what it replaces.
      const old = item.kind === 'house' ? itemById(owned.house) : item.kind === 'car' ? itemById(owned.car) : null;
      const cost = item.price - (old ? resale(old) : 0);
      if (cost > s.money) return false;
      if (item.kind === 'house') owned.house = id;
      else if (item.kind === 'car') owned.car = id;
      else owned.pets.push(id);
      commit({ owned, money: s.money - cost, morale: clamp(s.morale + 4) });
      return true;
    },
    buyBooster: (id) => {
      const s = get();
      const b = boosterById(id);
      if (!b || b.price > s.money) return false;
      commit({ money: s.money - b.price, boosters: { ...s.boosters, [id]: (s.boosters[id] ?? 0) + 1 } });
      return true;
    },
    useBoosters: (ids) => {
      const s = get();
      if (ids.some((id) => (s.boosters[id] ?? 0) < 1)) return false;
      const next = { ...s.boosters };
      for (const id of ids) next[id]--;
      commit({ boosters: next });
      return true;
    },
    sell: (id) => {
      const s = get();
      const item = itemById(id);
      if (!item || item.kind !== 'pet' || !s.owned.pets.includes(id)) return;
      commit({ owned: { ...s.owned, pets: s.owned.pets.filter((p) => p !== id) }, money: s.money + resale(item), morale: clamp(s.morale - 8) });
    },
    retire: (reason) => {
      const s = get();
      if (s.ended) return s.ended.card;
      // This season counts if it was played.
      const history = s.log.length ? [...s.history, summarise(s)] : s.history;
      const age = s.summer ? s.age + 1 : s.age;
      const card = buildCard({ history, ended: reason, age, peakOvr: Math.max(s.peakOvr ?? 0, overall(s.stats)) });
      useLegacy.getState().record(card);
      commit({ ended: { reason, age, card }, summer: undefined, history, log: [] });
      return card;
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
    // A clean slate: nothing carries over from the last career but its legacy.
    begin: (pub) => commit({ ...fresh(pub), contract: undefined, ended: undefined, summer: undefined }),
    finishTutorial: () => commit({ tutorial: false }),
    rest: () => {
      const s = get();
      if (s.week.sessions <= 0) return;
      commit({ energy: clamp(s.energy + ENERGY.rest + lifestyle(s.owned).rest), week: { ...s.week, sessions: s.week.sessions - 1 } });
    },
    finishDrill: (id, hits, perfects) => {
      const s = get();
      const drill = drillById(id);
      const before = s.stats;
      const stats = drillGrowth(before, s.age, drill, hits, perfects);
      commit({
        stats,
        energy: clamp(s.energy - ENERGY.drill + (useLegacy.getState().has('ironlegs') ? 5 : 0)),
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
