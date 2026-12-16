import { create } from 'zustand';
import { DEG } from '../sim/math';
import { Club, generateClub, Mate, MatchPlan, Outcome, planMatch } from '../sim/match';
import { generateMoment, randomMomentType } from '../sim/moments';
import { MomentType, ShotInput, ShotRecord, ShotSetup, simulateShot, solveAim, Tier } from '../sim/shot';
import { live } from './live';
import { TEAM_KITS, TeamKit } from './look';

export type Phase = 'aim' | 'power' | 'runup' | 'cross' | 'flight' | 'result' | 'celebrate' | 'replay' | 'summary';
export type Screen = 'home' | 'prematch' | 'interlude' | 'play' | 'fulltime';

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
}
export type Mode = MomentType | 'mixed';

export interface Banner {
  label: string;
  tier: Tier;
  points: number;
  lines: string[];
}

interface GameState {
  screen: Screen;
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
  mate: Mate | null; // in a match, the teammate you're playing as for this moment

  setAim: (yaw: number, elev: number) => void;
  setContact: (x: number, y: number) => void;
  startPower: () => void;
  lockPower: (power: number) => void;
  swipeShot: (target: { x: number; y: number; z: number }, power: number, curl: number) => void;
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
  startPractice: () => void;
  newMatch: () => void;
  kickOff: () => void;
  playMoment: () => void;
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
const difficultyFor = (league: number, streak: number) => Math.min(1, ((league - 1) / 4) * 0.8 + Math.min(0.2, streak * 0.025));

function streakMult(streak: number) {
  return 1 + Math.min(streak, 10) * 0.25;
}

function freshKick(seed: number, streak: number, mode: Mode, league: number) {
  const type = mode === 'mixed' ? randomMomentType(seed) : mode;
  const setup = generateMoment(type, seed, difficultyFor(league, streak));
  const contact = type === 'corner' ? { x: 0.5, y: -0.1 } : type === 'header' || type === 'pass' ? { x: 0, y: 0 } : { x: 0.45, y: 0 };
  return {
    seed,
    setup,
    yaw: 0,
    elev: setup.aimElev,
    contact,
    contactSet: false,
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
  live.aimT = 0;
  live.tapT = -1;
}

const firstSeed = newSeed();

const PRACTICE_KITS: Kits = { mine: TEAM_KITS.home, opp: TEAM_KITS.away, oppKeeper: TEAM_KITS.keeper };

/** Your club: generated once, kept on this device, at your current league level. */
function loadClub(league: number): Club {
  const seed = loadNum('topbins.clubSeed', 0) || ((Math.random() * 1e9) | 0);
  saveVal('topbins.clubSeed', seed);
  return generateClub(seed, league);
}

export const useGame = create<GameState>((set, get) => {
  const input = (extra: Partial<ShotInput> = {}): ShotInput => {
    const s = get();
    return { yaw: s.yaw, elev: s.elev, contact: s.contact, power: 0, elapsed: live.aimT, ...extra };
  };
  return {
    ...freshKick(firstSeed, 0, loadMode(), loadNum('topbins.league', 1)),
    screen: 'home',
    club: loadClub(loadNum('topbins.league', 1)),
    match: null,
    kits: PRACTICE_KITS,
    mode: loadMode(),
    league: loadNum('topbins.league', 1),
    score: 0,
    streak: 0,
    best: loadNum('topbins.best', 0),
    goals: 0,
    shots: 0,
    kickNo: 1,
    practiceOpen: false,
    mate: null,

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
      if (s.match) {
        const m = s.match.plan.moments[s.match.idx];
        const outcome: Outcome = { minute: m.minute, type: m.type, tier: r.tier, label: r.label, goal: r.isGoal && !r.assist, assist: r.assist, mate: m.mate?.name ?? null };
        set({ match: { ...s.match, outcomes: [...s.match.outcomes, outcome] } });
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
      saveVal('topbins.mode', mode);
      saveVal('topbins.league', league);
      const s = get();
      resetLive();
      live.netHits.length = 0;
      set({ screen: 'play', match: null, mate: null, kits: PRACTICE_KITS, mode, league, practiceOpen: false, ...freshKick(newSeed(), s.streak, mode, league), kickNo: s.kickNo + 1 });
    },
    openPractice: (open) => set({ practiceOpen: open }),
    goHome: () => {
      resetLive();
      set({ screen: 'home', match: null, practiceOpen: false, mate: null });
    },
    startPractice: () => {
      const s = get();
      resetLive();
      live.netHits.length = 0;
      set({ screen: 'play', match: null, mate: null, kits: PRACTICE_KITS, ...freshKick(newSeed(), s.streak, s.mode, s.league), kickNo: s.kickNo + 1 });
    },
    newMatch: () => {
      const s = get();
      const club = s.club.tier === s.league ? s.club : loadClub(s.league);
      const plan = planMatch(newSeed(), club);
      set({
        club,
        screen: 'prematch',
        match: { plan, idx: 0, outcomes: [], shownMinute: 0 },
        kits: { mine: club.kit, opp: plan.opp.kit, oppKeeper: plan.opp.keeperKit },
      });
    },
    kickOff: () => set({ screen: 'interlude' }),
    playMoment: () => {
      const s = get();
      if (!s.match) return;
      const m = s.match.plan.moments[s.match.idx];
      const setup = generateMoment(m.type, m.seed, s.match.plan.level);
      resetLive();
      live.netHits.length = 0;
      const contact = m.type === 'corner' ? { x: 0.5, y: -0.1 } : m.type === 'header' || m.type === 'pass' ? { x: 0, y: 0 } : { x: 0.45, y: 0 };
      set({
        screen: 'play',
        mate: m.mate,
        seed: m.seed,
        setup,
        yaw: 0,
        elev: setup.aimElev,
        contact,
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
      if (!s.match) return;
      resetLive();
      const idx = s.match.idx + 1;
      const done = idx >= s.match.plan.moments.length;
      set({ match: { ...s.match, idx }, screen: done ? 'fulltime' : 'interlude', phase: 'aim', record: null, banner: null });
    },
    celebrate: () => {
      live.celebT = 0;
      set({ phase: 'celebrate' });
    },
    setShownMinute: (m) => {
      const s = get();
      if (s.match) set({ match: { ...s.match, shownMinute: m } });
    },
  };
});
