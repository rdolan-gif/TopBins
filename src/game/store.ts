import { create } from 'zustand';
import { DEG } from '../sim/math';
import { DEFAULT_ELEV, generateSetup, ShotRecord, ShotSetup, simulateShot, Tier } from '../sim/shot';
import { live } from './live';

export type Phase = 'aim' | 'power' | 'runup' | 'flight' | 'result' | 'replay' | 'summary';

export interface Banner {
  label: string;
  tier: Tier;
  points: number;
  lines: string[];
}

interface GameState {
  phase: Phase;
  seed: number;
  setup: ShotSetup;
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

  setAim: (yaw: number, elev: number) => void;
  setContact: (x: number, y: number) => void;
  startPower: () => void;
  lockPower: (power: number) => void;
  beginFlight: () => void;
  reveal: () => void;
  startReplay: () => void;
  toSummary: () => void;
  nextKick: () => void;
  retryKick: () => void;
}

const loadBest = () => {
  try {
    return Number(localStorage.getItem('topbins.best') || 0) || 0;
  } catch {
    return 0;
  }
};
const saveBest = (v: number) => {
  try {
    localStorage.setItem('topbins.best', String(v));
  } catch {
    /* private mode */
  }
};

const newSeed = () => (Math.random() * 2 ** 31) | 0;
const difficultyFor = (streak: number) => Math.min(1, streak / 8);

function streakMult(streak: number) {
  return 1 + Math.min(streak, 10) * 0.25;
}

function freshKick(seed: number, streak: number) {
  return {
    seed,
    setup: generateSetup(seed, difficultyFor(streak)),
    yaw: 0,
    elev: DEFAULT_ELEV,
    contact: { x: 0.45, y: -0.2 },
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
}

const firstSeed = newSeed();

export const useGame = create<GameState>((set, get) => ({
  ...freshKick(firstSeed, 0),
  score: 0,
  streak: 0,
  best: loadBest(),
  goals: 0,
  shots: 0,
  kickNo: 1,

  setAim: (yaw, elev) => {
    live.aimDirty = true;
    set({ yaw: Math.max(-22 * DEG, Math.min(22 * DEG, yaw)), elev: Math.max(1 * DEG, Math.min(38 * DEG, elev)) });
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
    if (get().phase !== 'aim') return;
    live.meterT = 0;
    live.meter = 0;
    set({ phase: 'power' });
  },
  lockPower: (power) => {
    const s = get();
    if (s.phase !== 'power') return;
    const record = simulateShot(s.setup, { yaw: s.yaw, elev: s.elev, contact: s.contact, power });
    resetLive();
    set({ phase: 'runup', record, perfect: record.launch.perfect });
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
    const isGoal = r.isGoal;
    const streak = isGoal ? s.streak + 1 : 0;
    const mult = isGoal ? streakMult(s.streak) : 1;
    const points = Math.round(r.points * mult);
    const lines: string[] = [];
    if (isGoal) {
      lines.push(`${r.distance.toFixed(0)} m · ${r.topSpeed.toFixed(0)} km/h`);
      if (r.bend > 1.5) lines.push(`${r.bend.toFixed(1)} m of bend`);
      if (r.knuckle) lines.push('Knuckleball!');
      if (s.record?.launch.perfect) lines.push('Perfect contact');
      if (mult > 1) lines.push(`Streak ×${mult.toFixed(2).replace(/0$/, '').replace(/\.0$/, '')}`);
    } else if (r.tier === 'saved') lines.push('The keeper got there');
    else if (r.label === 'BLOCKED') lines.push('Get it over the wall');
    else if (r.tier === 'post') lines.push('So close');
    else if (!s.record?.launch.perfect) lines.push('Missed the sweet spot');
    const best = Math.max(s.best, streak);
    if (best !== s.best) saveBest(best);
    set({
      phase: 'result',
      banner: { label: r.label, tier: r.tier, points, lines },
      score: s.score + points,
      streak,
      best,
      goals: s.goals + (isGoal ? 1 : 0),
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
    resetLive();
    live.netHits.length = 0;
    set({ ...freshKick(newSeed(), get().streak), kickNo: get().kickNo + 1 });
  },
  retryKick: () => {
    const s = get();
    resetLive();
    live.netHits.length = 0;
    set({ ...freshKick(s.seed, s.streak), yaw: s.yaw, elev: s.elev, contact: s.contact, contactSet: true, kickNo: s.kickNo + 1 });
  },
}));
