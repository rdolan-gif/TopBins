import { create } from 'zustand';
import { DEG } from '../sim/math';
import { Club, clubDef, makeClub, MatchPlan, matchRating, Outcome, planMatch, scoreAt, tutorialPlan } from '../sim/match';
import { applyStats, Stats, sweetRadius } from '../sim/player';
import { MAX_TIER } from '../sim/clubs';
import { nextFixture } from '../sim/season';
import { useCareer } from './career';
import { useLegacy } from './legacy';
import type { EndReason } from '../sim/legacy';
import type { Offer } from '../sim/contracts';
import { carrier, inShootingPosition, kickPlay, newPlay, passSetup, PlayState, shotCone, shotSetup, snapshotPlay } from '../sim/play';
import type { BoosterId } from '../sim/boosters';
import { audio } from './audio';
import { carrierOf, firstStep, isMove, makeSquad, moveCarrier, moveTitle, passesFor, PassageWorld, Player, updateWorld, worldShot, worldStep } from '../sim/passage';
import { useProfile } from './profile';
import { generateMoment, randomMomentType } from '../sim/moments';
import { MomentType, ShotInput, ShotRecord, ShotSetup, simulateShot, solveAim, strikeLaunch, sweetSpot, Tier } from '../sim/shot';
import { live } from './live';
import { drillById, drillSetup, fatigue, isHit, moraleFactor } from '../sim/week';
import { TEAM_KITS, TeamKit } from './look';

/** 'contact': drag controls, after you pull back: the close-up of the ball, waiting for your tap.
 * 'live': open play running in the match engine (live.play) until your next decision. */
export type Phase = 'aim' | 'power' | 'contact' | 'live' | 'runup' | 'cross' | 'flight' | 'result' | 'celebrate' | 'replay' | 'summary';
export type Screen = 'title' | 'pubs' | 'home' | 'prematch' | 'interlude' | 'play' | 'fulltime' | 'seasonEnd' | 'drillEnd' | 'window' | 'careerEnd' | 'legacy' | 'hall';
export type HubTab = 'home' | 'season' | 'train' | 'shop';

export interface Kits {
  mine: TeamKit;
  opp: TeamKit;
  oppKeeper: TeamKit;
}

export interface MatchState {
  plan: MatchPlan;
  idx: number; // next / current moment
  outcomes: Outcome[];
  shownMinute: number; // how far the ticker has run
  gains: Partial<Stats> | null; // stat gains from this match, once it's recorded
  dogUsed?: boolean; // the dog's retry, once a match
  boosters?: BoosterId[]; // used up at kick-off for this match
  rewindUsed?: boolean;
}
export type Mode = MomentType | 'mixed';

/** Who's who this step: the player on the ball, and the rest of ours on the pitch. */
export interface Cast {
  hero: Player;
  mates: Player[];
}

/** A passage of play in progress. */
export interface Passage {
  squad: Player[];
  world: PassageWorld | null; // older stitched passages: everyone on the pitch for this move
  passes: number; // passes planned before the chance
  done: number; // passes completed so far
  yours: number; // ...of which you made
  lastPasser: number | null;
}

const castOf = (p: Passage): Cast => ({
  hero: p.squad[carrierOf(p.world!).squad],
  mates: p.world!.players.filter((q) => q.side === 'us' && q.id !== p.world!.carrier).map((q) => p.squad[q.squad]),
});
const contactFor = (type: MomentType) => (type === 'corner' ? { x: 0.5, y: -0.1 } : type === 'header' || type === 'pass' ? { x: 0, y: 0 } : { x: 0.45, y: 0 });

export interface Banner {
  label: string;
  tier: Tier;
  points: number;
  lines: string[];
}

interface GameState {
  screen: Screen;
  /** A training drill in progress (kicks in practice mode that count towards a stat). */
  drill: { id: string; kick: number; hits: number; perfects: number; marks: boolean[] } | null;
  drillResult: { id: string; hits: number; marks: boolean[]; gains: Partial<Stats> } | null;
  hubTab: HubTab;
  club: Club;
  match: MatchState | null;
  kits: Kits;
  phase: Phase;
  seed: number;
  setup: ShotSetup;
  mode: Mode;
  league: number; // 1..5
  yaw: number;
  elev: number;
  contact: { x: number; y: number };
  contactSet: boolean;
  power: number; // drag controls: how far you pulled back (0..1)
  sweet: { x: number; y: number }; // ...the perfect contact for that aim and power
  sweetR: number; // ...and how close counts
  record: ShotRecord | null;
  banner: Banner | null;
  score: number;
  streak: number;
  best: number;
  goals: number;
  shots: number;
  kickNo: number;
  perfect: boolean | null;
  practiceOpen: boolean;
  cast: Cast | null; // in a match: who's on the ball (you or a teammate) and who's making runs
  passage: Passage | null;

  setAim: (yaw: number, elev: number) => void;
  setContact: (x: number, y: number) => void;
  startPower: () => void;
  lockPower: (power: number) => void;
  swipeShot: (target: { x: number; y: number; z: number }, power: number, curl: number) => void;
  /** Drag controls: let go of the pull-back. Off to the close-up of the ball. */
  releaseAim: (yaw: number, power: number) => void;
  /** Drag controls: tap the ball (contact point on the unit disc, as the kicker sees it). */
  strike: (contact: { x: number; y: number }) => void;
  backToAim: () => void;
  /** Open play: the engine's stopped for your decision. */
  decide: () => void;
  /** Open play: the move broke down without a shot. */
  endPlay: () => void;
  tapTiming: () => void;
  closeDown: () => void;
  beginFlight: () => void;
  reveal: () => void;
  startReplay: () => void;
  toSummary: () => void;
  nextKick: () => void;
  retryKick: () => void;
  setPractice: (mode: Mode, league: number) => void;
  openPractice: (open: boolean) => void;
  goHome: () => void;
  startDrill: (id: string) => void;
  /** After a drill kick: count it, then the next one (or the results). */
  drillNext: () => void;
  startPractice: () => void;
  newMatch: () => void;
  /** The title screen ("Continue" / "New career"), and the pub picker for a new career. */
  openTitle: () => void;
  pickPub: () => void;
  /** Sign for your pub and go straight to your first match (the tutorial). */
  startCareer: (pub: string) => void;
  openHub: (tab: HubTab) => void;
  nextSeason: () => void;
  /** The summer transfer window after the season review; then stay, renew or move. */
  openWindow: () => void;
  finishSummer: (choice: Offer | null) => void;
  /** The end of the career, its card, and what it leaves behind. */
  retire: (reason: EndReason) => void;
  /** Your dog's perk: once a match, take a missed set piece again. */
  dogRetry: () => void;
  openCareerEnd: () => void;
  openLegacy: () => void;
  openHall: () => void;
  sign: (offer: Offer) => void;
  kickOff: () => void;
  /** Boosters ticked on the pre-match screen (used up at kick-off). */
  picked: BoosterId[];
  togglePick: (id: BoosterId) => void;
  /** The Rewind booster: back to your last decision in a chance that's just failed. */
  rewind: () => void;
  playMoment: () => void;
  nextStep: () => void;
  continueMatch: () => void;
  celebrate: () => void;
  setShownMinute: (m: number) => void;
}

const loadNum = (k: string, d: number) => {
  try {
    return Number(localStorage.getItem(k) ?? d) || d;
  } catch {
    return d;
  }
};
const saveVal = (k: string, v: string | number) => {
  try {
    localStorage.setItem(k, String(v));
  } catch {
    /* private mode */
  }
};
const loadMode = (): Mode => {
  try {
    return (localStorage.getItem('topbins.mode') as Mode) || 'mixed';
  } catch {
    return 'mixed';
  }
};

const newSeed = () => (Math.random() * 2 ** 31) | 0;
/** League level sets the baseline; a hot streak nudges it up a little. */
const difficultyFor = (league: number, streak: number) => Math.min(1, ((league - 1) / (MAX_TIER - 1)) * 0.8 + Math.min(0.2, streak * 0.025));

function streakMult(streak: number) {
  return 1 + Math.min(streak, 10) * 0.25;
}

function freshKick(seed: number, streak: number, mode: Mode, league: number, given?: ShotSetup) {
  const type = given ? given.type : mode === 'mixed' ? randomMomentType(seed) : mode;
  const setup = given ?? generateMoment(type, seed, difficultyFor(league, streak));
  const contact = type === 'corner' ? { x: 0.5, y: -0.1 } : type === 'header' || type === 'pass' ? { x: 0, y: 0 } : { x: 0.45, y: 0 };
  return {
    seed,
    setup,
    yaw: 0,
    elev: setup.aimElev,
    contact,
    contactSet: false,
    power: 0.6,
    sweet: { x: 0, y: 0.05 },
    sweetR: 0.16,
    record: null,
    banner: null,
    perfect: null,
    phase: 'aim' as Phase,
  };
}

function resetLive() {
  live.t = 0;
  live.runT = 0;
  live.evIdx = 0;
  live.revealed = false;
  live.replay = false;
  live.endWait = 0;
  live.timeScale = 1;
  live.aimDirty = true;
  live.dribbleFrom = null;
  live.dribbleT = 0;
  live.pulling = false;
  live.glideFrom = null;
  live.aimT = 0;
  live.tapT = -1;
}

const firstSeed = newSeed();

const PRACTICE_KITS: Kits = { mine: TEAM_KITS.home, opp: TEAM_KITS.away, oppKeeper: TEAM_KITS.keeper };

/** Your club, as the career has it: its kit, at the level you're playing this season. */
function careerClub(): Club {
  const c = useCareer.getState();
  return makeClub(clubDef(c.club), c.season.tier);
}
/** Your stats on a kick you're taking (teammates play as they are). */
/** Tired legs and low morale on matchday: a smaller sweet spot. */
const matchday = () => {
  const c = useCareer.getState();
  return fatigue(c.energy) * moraleFactor(c.morale);
};

/** The man on the ball in open play: in a shooting position it's a shot (aimed inside the cone),
 * anywhere else a pass. The game decides from where he is, not from where you happen to aim. */
function playSetup(play: PlayState, you: boolean, title: string): ShotSetup {
  if (inShootingPosition(play)) {
    const shot = withStats({ ...shotSetup(play), title: 'SHOOT!' }, you);
    return { ...shot, cone: shotCone(shot) };
  }
  return withStats({ ...passSetup(play), title }, you);
}

const withStats = (setup: ShotSetup, you: boolean) => (you ? applyStats(setup, useCareer.getState().stats) : setup);

export const useGame = create<GameState>((set, get) => {
  const input = (extra: Partial<ShotInput> = {}): ShotInput => {
    const s = get();
    return { yaw: s.yaw, elev: s.elev, contact: s.contact, power: 0, elapsed: live.aimT, ...extra };
  };
  return {
    ...freshKick(firstSeed, 0, loadMode(), Math.min(MAX_TIER, loadNum('topbins.league', 1))),
    screen: 'title',
    picked: [],
    drill: null,
    drillResult: null,
    hubTab: 'home',
    club: careerClub(),
    match: null,
    kits: PRACTICE_KITS,
    mode: loadMode(),
    league: Math.min(MAX_TIER, loadNum('topbins.league', 1)),
    score: 0,
    streak: 0,
    best: loadNum('topbins.best', 0),
    goals: 0,
    shots: 0,
    kickNo: 1,
    practiceOpen: false,
    cast: null,
    passage: null,

    setAim: (yaw, elev) => {
      live.aimDirty = true;
      set({ yaw: Math.max(-24 * DEG, Math.min(24 * DEG, yaw)), elev: Math.max(-20 * DEG, Math.min(40 * DEG, elev)) });
    },
    setContact: (x, y) => {
      const l = Math.hypot(x, y);
      if (l > 1) {
        x /= l;
        y /= l;
      }
      live.aimDirty = true;
      set({ contact: { x, y }, contactSet: true });
    },
    startPower: () => {
      const s = get();
      if (s.phase !== 'aim') return;
      if (s.setup.controls === 'timing') {
        // The ball is delivered; play it in and wait for the tap.
        const record = simulateShot(s.setup, input({ timing: null }));
        live.t = 0;
        live.evIdx = 0;
        live.meter = 0;
        set({ phase: 'cross', record, perfect: null });
        return;
      }
      live.meterT = 0;
      live.meter = 0;
      set({ phase: 'power' });
    },
    lockPower: (power) => {
      const s = get();
      if (s.phase !== 'power') return;
      const record = simulateShot(s.setup, input({ power }));
      const aimT = live.aimT;
      resetLive();
      live.aimT = aimT;
      set({ phase: s.setup.runup > 0 ? 'runup' : 'flight', record, perfect: record.launch.perfect });
    },
    swipeShot: (target, power, curl) => {
      const s = get();
      if (s.phase !== 'aim' || s.setup.controls !== 'swipe') return;
      // Swipes carry a touch of topspin so a straight one is driven, not an accidental knuckleball.
      const contact = { x: Math.max(-1, Math.min(1, curl)), y: 0.35 };
      const onGround = s.setup.type === 'pass';
      const { yaw, elev } = solveAim(s.setup, target, power, contact, onGround);
      const record = simulateShot(s.setup, { yaw, elev, contact, power, elapsed: live.aimT });
      const aimT = live.aimT;
      resetLive();
      live.aimT = aimT;
      set({ phase: 'runup', record, yaw, elev, contact, perfect: record.launch.perfect });
    },
    releaseAim: (yaw, power) => {
      const s = get();
      if (s.phase !== 'aim' || s.setup.controls !== 'drag') return;
      // A shooting position: the aim stays inside the cone.
      if (s.setup.cone) yaw = Math.max(s.setup.cone[0], Math.min(s.setup.cone[1], yaw));
      const pass = !!s.setup.receive || s.setup.type === 'pass' || s.setup.type === 'corner';
      const you = !s.cast || s.cast.hero.you;
      const stats = you ? useCareer.getState().stats : { shooting: 55, passing: 55, power: 55, composure: 55 };
      set({
        phase: 'contact',
        yaw,
        power,
        sweet: sweetSpot(s.setup, yaw, power),
        sweetR: sweetRadius(pass, stats, s.setup.difficulty) * (s.match && you ? matchday() : 1) * (you && useLegacy.getState().has('luckyboots') ? 1.08 : 1),
      });
    },
    decide: () => {
      const s = get();
      const play = live.play;
      if (!play || !s.passage) return;
      const c = carrier(play);
      if (!c) return;
      const hero = s.passage.squad[c.squad];
      const setup = playSetup(play, hero.you, play.passes ? 'PASS' : s.setup.title);
      live.rewindSnap = { play: snapshotPlay(play), setup, cast: { hero, mates: [] }, passage: s.passage };
      set({
        cast: { hero, mates: [] },
        passage: setup.cone ? { ...s.passage, yours: play.yours, lastPasser: play.lastPasser < 0 ? null : play.lastPasser } : s.passage,
        setup,
        phase: 'aim',
        yaw: 0,
        contact: { x: 0, y: 0 },
        contactSet: false,
        record: null,
        banner: null,
        perfect: null,
        kickNo: s.kickNo + 1,
      });
    },
    endPlay: () => {
      const s = get();
      const play = live.play;
      if (!play?.ended || !s.match) return;
      const m = s.match.plan.moments[s.match.idx];
      const hero = s.cast?.hero;
      const outcome: Outcome = {
        minute: m.minute,
        type: 'pass',
        tier: 'miss',
        label: play.ended.label,
        team: false,
        goal: false,
        assist: false,
        mate: !hero || hero.you ? null : hero.name,
        passes: play.yours,
      };
      const note = play.ended.reason === 'turnover' ? 'They won it back' : play.ended.reason === 'claim' ? 'Too close to the keeper' : play.ended.reason === 'out' ? 'Out of play' : 'It came to nothing';
      set({
        match: { ...s.match, outcomes: [...s.match.outcomes, outcome] },
        phase: 'summary',
        record: null,
        banner: { label: play.ended.label, tier: 'miss', points: 0, lines: [note] },
        shots: s.shots + 1,
        streak: 0,
      });
    },
    backToAim: () => {
      if (get().phase === 'contact') set({ phase: 'aim' });
    },
    strike: (contact) => {
      const s = get();
      if (s.phase !== 'contact') return;
      const play = live.play;
      if (play && s.setup.receive === 'control') {
        // A pass in open play: off his foot and into the match.
        const L = strikeLaunch(s.setup, { yaw: s.yaw, elev: 0, contact, power: s.power, sweet: s.sweet, sweetR: s.sweetR });
        kickPlay(play, L);
        audio.kick(L.speed);
        set({ phase: 'live', contact, contactSet: true, perfect: L.perfect, record: null, banner: null });
        return;
      }
      const record = simulateShot(s.setup, { yaw: s.yaw, elev: 0, contact, power: s.power, sweet: s.sweet, sweetR: s.sweetR, elapsed: 0 });
      resetLive();
      set({ phase: 'runup', record, contact, contactSet: true, perfect: record.launch.perfect });
    },
    tapTiming: () => {
      const s = get();
      if (s.phase !== 'cross' || live.tapT >= 0) return;
      // Same deterministic delivery, now with your contact at this instant.
      live.tapT = Math.round(live.t / (1 / 240)) * (1 / 240);
      const record = simulateShot(s.setup, input({ timing: live.tapT }));
      set({ record, perfect: record.result.contactT >= 0 ? record.result.quality > 0.8 : false });
    },
    closeDown: () => {
      const s = get();
      if (s.phase !== 'aim' && s.phase !== 'power') return;
      const record = simulateShot(s.setup, input({ power: 0.5, elapsed: s.setup.window ?? live.aimT, closed: true }));
      live.t = 0;
      live.evIdx = 0;
      set({ phase: 'flight', record, perfect: null });
    },
    beginFlight: () => {
      live.t = 0;
      live.evIdx = 0;
      set({ phase: 'flight' });
    },
    reveal: () => {
      const s = get();
      const r = s.record?.result;
      if (!r) return;
      const scored = r.isGoal || r.assist;
      const streak = scored ? s.streak + 1 : 0;
      const mult = scored ? streakMult(s.streak) : 1;
      const points = Math.round(r.points * mult);
      const lines: string[] = [];
      if (r.note) lines.push(r.note);
      if (r.isGoal && !r.assist) {
        lines.push(`${r.distance.toFixed(0)} m · ${r.topSpeed.toFixed(0)} km/h`);
        if (r.bend > 1.5) lines.push(`${r.bend.toFixed(1)} m of bend`);
        if (r.knuckle) lines.push('Knuckleball!');
      }
      if (s.setup.controls === 'timing' && r.contactT >= 0) lines.push(r.quality > 0.8 ? 'Perfect timing' : r.quality > 0.45 ? 'Good timing' : 'Scuffed it');
      else if (s.record?.launch.perfect && r.tier !== 'miss') lines.push('Perfect contact');
      if (mult > 1) lines.push(`Streak ×${mult.toFixed(2).replace(/0$/, '').replace(/\.0$/, '')}`);
      if (!scored && lines.length === 0) {
        if (r.tier === 'saved') lines.push('The keeper got there');
        else if (r.label === 'BLOCKED') lines.push(s.setup.type === 'freekick' ? 'Get it over the wall' : 'Find a gap');
        else if (r.tier === 'post') lines.push('So close');
        else if (!s.record?.launch.perfect && s.setup.controls === 'shot') lines.push('Missed the sweet spot');
      }
      const best = Math.max(s.best, streak);
      if (best !== s.best) saveVal('topbins.best', best);
      // A pass that found its man: the move goes on, nothing to record yet.
      if (s.match && !r.received) {
        const m = s.match.plan.moments[s.match.idx];
        const hero = s.cast?.hero;
        const youShot = !hero || hero.you;
        const p = s.passage;
        const outcome: Outcome = {
          minute: m.minute,
          type: s.setup.type,
          tier: r.tier,
          label: r.label,
          team: r.isGoal,
          goal: r.isGoal && !r.assist && youShot,
          assist: r.isGoal && (r.assist ? youShot : !youShot && p?.lastPasser === 0),
          mate: youShot ? null : hero!.name,
          passes: p?.yours ?? 0,
        };
        set({ match: { ...s.match, outcomes: [...s.match.outcomes, outcome] } });
      }
      if (r.received) {
        set({ phase: 'result', banner: { label: r.label, tier: r.tier, points: 0, lines: [] } });
        return;
      }
      set({
        phase: 'result',
        banner: { label: r.label, tier: r.tier, points, lines: lines.slice(0, 4) },
        score: s.score + points,
        streak,
        best,
        goals: s.goals + (scored ? 1 : 0),
        shots: s.shots + 1,
      });
    },
    startReplay: () => {
      live.t = 0;
      live.evIdx = 0;
      live.replay = true;
      live.endWait = 0;
      live.netHits.length = 0;
      set({ phase: 'replay' });
    },
    toSummary: () => {
      live.replay = false;
      set({ phase: 'summary' });
    },
    nextKick: () => {
      const s = get();
      resetLive();
      live.netHits.length = 0;
      set({ ...freshKick(newSeed(), s.streak, s.mode, s.league), kickNo: s.kickNo + 1 });
    },
    retryKick: () => {
      const s = get();
      resetLive();
      live.netHits.length = 0;
      const fresh = freshKick(s.seed, s.streak, s.setup.type, s.league);
      set({ ...fresh, yaw: s.yaw, elev: s.elev, contact: s.contact, contactSet: true, kickNo: s.kickNo + 1 });
    },
    setPractice: (mode, league) => {
      live.play = null;
      saveVal('topbins.mode', mode);
      saveVal('topbins.league', league);
      const s = get();
      resetLive();
      live.netHits.length = 0;
      set({ screen: 'play', match: null, cast: null, passage: null, kits: PRACTICE_KITS, mode, league, practiceOpen: false, ...freshKick(newSeed(), s.streak, mode, league), kickNo: s.kickNo + 1 });
    },
    openPractice: (open) => set({ practiceOpen: open }),
    goHome: () => {
      live.play = null;
      resetLive();
      // No career yet (practice from the title screen): back to the title.
      set({ screen: useCareer.getState().begun && !useCareer.getState().ended ? 'home' : 'title', match: null, practiceOpen: false, cast: null, passage: null, drill: null });
    },
    startDrill: (id) => {
      const drill = drillById(id);
      const club = careerClub();
      live.play = null;
      resetLive();
      live.netHits.length = 0;
      const league = Math.max(1, club.tier);
      set({
        screen: 'play',
        match: null,
        cast: null,
        passage: null,
        practiceOpen: false,
        kits: { ...PRACTICE_KITS, mine: club.kit },
        league,
        drill: { id, kick: 0, hits: 0, perfects: 0, marks: [] },
        drillResult: null,
        ...(() => {
          const seed = newSeed();
          return freshKick(seed, 0, drill.types[0], league, drillSetup(drill.id, 0, seed));
        })(),
        kickNo: get().kickNo + 1,
      });
    },
    drillNext: () => {
      const s = get();
      const d = s.drill;
      if (!d) return;
      const def = drillById(d.id);
      const hit = isHit(s.banner?.tier);
      const perfect = !!s.record?.launch?.perfect;
      const next = { ...d, kick: d.kick + 1, hits: d.hits + (hit ? 1 : 0), perfects: d.perfects + (perfect ? 1 : 0), marks: [...d.marks, hit] };
      resetLive();
      live.netHits.length = 0;
      if (next.kick >= def.kicks) {
        const gains = useCareer.getState().finishDrill(d.id, next.hits, next.perfects);
        set({ screen: 'drillEnd', drill: null, drillResult: { id: d.id, hits: next.hits, marks: next.marks, gains } });
        return;
      }
      const seed = newSeed();
      set({ drill: next, ...freshKick(seed, 0, def.types[0], s.league, drillSetup(def.id, next.kick, seed)), kickNo: s.kickNo + 1 });
    },
    startPractice: () => {
      const s = get();
      live.play = null;
      resetLive();
      live.netHits.length = 0;
      set({ screen: 'play', match: null, cast: null, passage: null, kits: PRACTICE_KITS, ...freshKick(newSeed(), s.streak, s.mode, s.league), kickNo: s.kickNo + 1 });
    },
    newMatch: () => {
      const club = careerClub();
      const fx = nextFixture(useCareer.getState().season);
      if (!fx) {
        set({ club, screen: 'seasonEnd', match: null });
        return;
      }
      const opp = makeClub(clubDef(fx.opp), club.tier, club);
      const plan = (useCareer.getState().tutorial ? tutorialPlan : planMatch)(newSeed(), club, opp, fx.home);
      set({
        club,
        screen: 'prematch',
        match: { plan, idx: 0, outcomes: [], shownMinute: 0, gains: null },
        kits: { mine: club.kit, opp: plan.opp.kit, oppKeeper: plan.opp.keeperKit },
      });
    },
    openTitle: () => {
      resetLive();
      live.play = null;
      set({ screen: 'title', match: null, practiceOpen: false, cast: null, passage: null });
    },
    pickPub: () => set({ screen: 'pubs' }),
    startCareer: (pub) => {
      useCareer.getState().begin(pub);
      const club = careerClub();
      set({ club, league: club.tier, hubTab: 'home' });
      get().newMatch();
    },
    openHub: (hubTab) => {
      resetLive();
      const club = careerClub();
      set({ screen: 'home', hubTab, club, league: club.tier, match: null, practiceOpen: false, cast: null, passage: null, drill: null, drillResult: null });
    },
    nextSeason: () => {
      useCareer.getState().startNextSeason();
      const club = careerClub();
      set({ club, league: club.tier, screen: 'home', hubTab: 'home', match: null });
    },
    openWindow: () => {
      useCareer.getState().openWindow();
      set({ screen: 'window', match: null });
    },
    finishSummer: (choice) => {
      useCareer.getState().finishSummer(choice);
      const club = careerClub();
      set({ club, league: club.tier, screen: 'home', hubTab: 'home', match: null });
    },
    retire: (reason) => {
      useCareer.getState().retire(reason);
      set({ screen: 'careerEnd', match: null });
    },
    dogRetry: () => {
      const s = get();
      if (!s.match || s.match.dogUsed) return;
      // Forget how that one went, and take it again.
      set({ match: { ...s.match, outcomes: s.match.outcomes.slice(0, s.match.idx), dogUsed: true } });
      get().playMoment();
    },
    openCareerEnd: () => set({ screen: 'careerEnd', match: null }),
    openLegacy: () => set({ screen: 'legacy', match: null }),
    openHall: () => set({ screen: 'hall', match: null }),
    sign: (offer) => {
      useCareer.getState().signContract(offer);
      const club = careerClub();
      set({ club, league: club.tier, screen: 'home', hubTab: 'home', match: null });
    },
    togglePick: (id) => {
      const p = get().picked;
      set({ picked: p.includes(id) ? p.filter((x) => x !== id) : [...p, id] });
    },
    kickOff: () => {
      const s = get();
      if (!s.match) return;
      let match = s.match;
      const picks = s.picked.filter((id) => (useCareer.getState().boosters[id] ?? 0) > 0);
      if (picks.length && useCareer.getState().useBoosters(picks)) {
        let plan = match.plan;
        if (picks.includes('extra')) {
          // One more chance near the end, a fresh attack.
          const last = plan.moments[plan.moments.length - 1];
          plan = { ...plan, moments: [...plan.moments, { minute: Math.min(89, last.minute + 3), start: 'counter', seed: last.seed * 31 + 7, mate: null }] };
        }
        match = { ...match, plan, boosters: picks };
      }
      set({ match, picked: [], screen: 'interlude' });
    },
    rewind: () => {
      const s = get();
      const m = s.match;
      if (!m || !m.boosters?.includes('rewind') || m.rewindUsed) return;
      const snap = live.rewindSnap;
      const mom = m.plan.moments[m.idx];
      set({ match: { ...m, outcomes: m.outcomes.slice(0, m.idx), rewindUsed: true } });
      if (!snap || !isMove(mom.start)) {
        // A set piece: take it again.
        get().playMoment();
        return;
      }
      // Open play: back to the decision, everyone where they were.
      resetLive();
      live.netHits.length = 0;
      live.play = snapshotPlay(snap.play);
      live.playEv = live.play.events.length;
      live.rewindSnap = { ...snap, play: snapshotPlay(snap.play) };
      set({
        screen: 'play',
        setup: snap.setup,
        cast: snap.cast as GameState['cast'],
        passage: snap.passage as GameState['passage'],
        phase: 'aim',
        yaw: 0,
        record: null,
        banner: null,
        perfect: null,
        kickNo: get().kickNo + 1,
      });
    },
    playMoment: () => {
      const s = get();
      if (!s.match) return;
      const m = s.match.plan.moments[s.match.idx];
      const L = s.match.plan.level;
      const you = useProfile.getState().look.kit.number;
      let passage: Passage | null = null;
      let cast: Cast;
      const passes = passesFor(m.seed, m.start);
      if (isMove(m.start)) {
        const squad = makeSquad(m.seed, you);
        const c = (m.seed >>> 3) % 5; // 0: you start on the ball
        // One continuous mini-match: you, three teammates, three of theirs and the keeper.
        const stats = useCareer.getState().stats;
        const play = newPlay(m.start, m.seed, squad, c, L, c === 0 ? stats.composure : 55);
        passage = { squad, world: null, passes, done: 0, yours: 0, lastPasser: null };
        cast = { hero: squad[c], mates: [] };
        resetLive();
        live.play = play;
      } else {
        cast = { hero: m.mate ? { ...m.mate, you: false } : { name: 'You', number: you, seed: 0, you: true }, mates: [] };
        resetLive();
        live.play = null;
      }
      const setup = live.play ? playSetup(live.play, cast.hero.you, moveTitle(m.start)) : withStats(firstStep(m.start, m.seed, L, passes), cast.hero.you);
      // The Rewind booster's way back: the start of the move (later, each decision).
      live.rewindSnap = live.play ? { play: snapshotPlay(live.play), setup, cast, passage } : null;
      live.netHits.length = 0;
      set({
        screen: 'play',
        cast,
        passage,
        seed: m.seed,
        setup,
        yaw: 0,
        elev: setup.aimElev,
        contact: contactFor(setup.type),
        contactSet: false,
        record: null,
        banner: null,
        perfect: null,
        phase: 'aim',
        kickNo: s.kickNo + 1,
      });
    },
    nextStep: () => {
      const s = get();
      const p = s.passage;
      const r = s.record?.result;
      if (!s.match || !p || !r?.received) return;
      // Whoever took it is on the ball now; everyone else is where the play left them.
      const receiverId = s.setup.movers[r.contactBy]?.id ?? -1;
      if (receiverId < 0) return;
      const done = p.done + 1;
      const seed = s.seed * 7 + 13 * done;
      const L = s.match.plan.level;
      const at = { x: r.received.x, z: r.received.z };
      if (!p.world) return;
      let world = updateWorld(p.world, s.setup, s.record!, receiverId, at);
      // He takes it in his stride and carries it a few metres towards goal (less with someone close).
      const toward = { x: -at.x * 0.35, z: -at.z };
      const tl = Math.hypot(toward.x, toward.z) || 1;
      let room = 3.5;
      for (const q of world.players) if (q.side === 'them') room = Math.min(room, Math.max(0.5, Math.hypot(q.x - at.x, q.z - at.z) - 1.5));
      const carry = { x: at.x + (toward.x / tl) * room, z: Math.max(8, at.z + (toward.z / tl) * room) };
      // Everyone glides from here to their spots for the next touch while he carries it.
      const glide = new Map(world.players.map((q) => [q.id, { x: q.x, z: q.z }]));
      world = moveCarrier(world, carry.x, carry.z);
      const mine = carrierOf(world).squad === 0;
      const setup =
        done >= p.passes ? withStats(worldShot(world, seed, L), mine) : withStats(worldStep(world, seed, L, p.passes - done === 1, 'PASS!'), mine);
      const passer = carrierOf(p.world!).squad;
      const passage: Passage = { ...p, world, done, yours: p.yours + (passer === 0 ? 1 : 0), lastPasser: passer };
      resetLive();
      live.netHits.length = 0;
      live.dribbleFrom = at;
      live.dribbleT = 0;
      live.glideFrom = glide;
      set({
        cast: castOf(passage),
        passage,
        seed,
        setup,
        yaw: 0,
        elev: setup.aimElev,
        contact: contactFor(setup.type),
        contactSet: false,
        record: null,
        banner: null,
        perfect: null,
        phase: 'aim',
        kickNo: s.kickNo + 1,
      });
    },
    continueMatch: () => {
      const s = get();
      live.play = null;
      if (!s.match) return;
      resetLive();
      const idx = s.match.idx + 1;
      const done = idx >= s.match.plan.moments.length;
      let gains = s.match.gains;
      if (done && !gains) {
        // Full time: the result goes into the season and you learn from the game.
        const { plan, outcomes } = s.match;
        const rating = matchRating(plan, outcomes);
        const end = scoreAt(plan, outcomes, 90).score;
        gains = useCareer.getState().recordMatch([end.you, end.opp], rating.rating, {
          goals: rating.goals,
          assists: rating.assists,
          onTarget: rating.onTarget,
          passes: outcomes.reduce((a, o) => a + o.passes, 0),
          rating: rating.rating,
        });
        if (plan.tutorial) useCareer.getState().finishTutorial();
      }
      set({ match: { ...s.match, idx, gains }, screen: done ? 'fulltime' : 'interlude', phase: 'aim', record: null, banner: null });
    },
    celebrate: () => {
      live.celebT = 0;
      live.replayAngle = 0;
      set({ phase: 'celebrate' });
    },
    setShownMinute: (m) => {
      const s = get();
      if (s.match) set({ match: { ...s.match, shownMinute: m } });
    },
  };
});
