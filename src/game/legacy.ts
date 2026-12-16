import { create } from 'zustand';
import { CareerCard, UNLOCKS, unlockById } from '../sim/legacy';

// What outlives a career (DESIGN.md section 7): legacy points, unlocks and the Hall of Fame. Kept on
// this device, separately from the career itself.

const KEY = 'topbins.legacy.v1';

interface LegacyData {
  points: number;
  unlocked: string[];
  hall: CareerCard[]; // newest first
  background: string | null; // picked for the next career
}

interface Legacy extends LegacyData {
  /** A career's over: bank its points and put it in the Hall of Fame (once). */
  record: (card: CareerCard) => void;
  unlock: (id: string) => boolean;
  chooseBackground: (id: string | null) => void;
  has: (id: string) => boolean;
}

function load(): LegacyData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { points: 0, unlocked: [], hall: [], background: null, ...JSON.parse(raw) };
  } catch {
    /* fall through */
  }
  return { points: 0, unlocked: [], hall: [], background: null };
}

export const useLegacy = create<Legacy>((set, get) => {
  const commit = (d: Partial<LegacyData>) => {
    set(d);
    const { points, unlocked, hall, background } = get();
    try {
      localStorage.setItem(KEY, JSON.stringify({ points, unlocked, hall, background }));
    } catch {
      /* private mode */
    }
  };
  return {
    ...load(),
    record: (card) => {
      const s = get();
      if (s.hall.some((c) => c.id === card.id)) return;
      commit({ points: s.points + card.legacy, hall: [card, ...s.hall].slice(0, 30) });
    },
    unlock: (id) => {
      const s = get();
      const u = unlockById(id);
      if (!u || s.unlocked.includes(id) || u.cost > s.points) return false;
      if (id === 'nextgen' && !s.hall.length) return false;
      commit({ points: s.points - u.cost, unlocked: [...s.unlocked, id] });
      return true;
    },
    chooseBackground: (id) => {
      const s = get();
      const u = id ? unlockById(id) : null;
      if (id && (!u || u.kind !== 'background' || !s.unlocked.includes(id))) return;
      commit({ background: id });
    },
    has: (id) => get().unlocked.includes(id),
  };
});

export const perksOwned = () => UNLOCKS.filter((u) => u.kind === 'perk' && useLegacy.getState().unlocked.includes(u.id)).map((u) => u.id);
