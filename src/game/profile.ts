import { create } from 'zustand';
import { BOOT_STYLES, HERO_LOOK, Look, randomLook, SKIN_TONES, TEAM_KITS } from './look';

// The player's own footballer: chosen in the locker room, saved on this device.
// (The career milestone will add age/training here as the run progresses.)

const KEY = 'topbins.hero.v1';

function load(): Look {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return HERO_LOOK;
    const saved = JSON.parse(raw) as Partial<Look>;
    // Merge onto the default so older saves pick up new fields.
    return {
      ...HERO_LOOK,
      ...saved,
      hair: { ...HERO_LOOK.hair, ...saved.hair },
      face: { ...HERO_LOOK.face, ...saved.face },
      boots: { ...HERO_LOOK.boots, ...saved.boots },
      kit: { ...HERO_LOOK.kit, number: saved.kit?.number ?? HERO_LOOK.kit.number },
      body: HERO_LOOK.body,
    };
  } catch {
    return HERO_LOOK;
  }
}

export type CelebrationChoice = 'random' | 'slide' | 'aeroplane' | 'badge' | 'shush';

interface Profile {
  look: Look;
  celebration: CelebrationChoice;
  setCelebration: (c: CelebrationChoice) => void;
  setLook: (l: Look) => void;
  randomise: () => void;
}

export const useProfile = create<Profile>((set, get) => ({
  look: load(),
  celebration: (() => {
    try {
      return (localStorage.getItem('topbins.celebration') as CelebrationChoice) || 'random';
    } catch {
      return 'random' as CelebrationChoice;
    }
  })(),
  setCelebration: (c) => {
    try {
      localStorage.setItem('topbins.celebration', c);
    } catch {
      /* private mode */
    }
    set({ celebration: c });
  },
  setLook: (look) => {
    try {
      localStorage.setItem(KEY, JSON.stringify(look));
    } catch {
      /* private mode: keep it for this session */
    }
    set({ look });
  },
  randomise: () => {
    const cur = get().look;
    const r = randomLook((Math.random() * 1e9) | 0, TEAM_KITS.home);
    get().setLook({ ...cur, skin: r.skin, hair: r.hair, face: { ...r.face, facial: Math.random() < 0.8 ? 'none' : 'stubble' }, boots: r.boots });
  },
}));

export { BOOT_STYLES, SKIN_TONES };
