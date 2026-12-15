// Player appearance as plain data: a base figure plus swappable parts.
// No Three.js here, so looks can be saved, generated per player and unlocked later.

import { rng } from '../sim/math';

export const HAIR_STYLES = ['bald', 'buzz', 'crop', 'fringe', 'quiff', 'mohawk', 'afro', 'spikes', 'long', 'bun', 'curtains'] as const;
export const EYES = ['oval', 'dot', 'narrow', 'happy', 'sleepy', 'focused'] as const;
export const BROWS = ['flat', 'angry', 'worried', 'thick', 'arched', 'none'] as const;
export const MOUTHS = ['line', 'smile', 'grin', 'frown', 'smirk', 'o', 'open'] as const;
export const FACIAL = ['none', 'stubble', 'moustache', 'goatee', 'beard'] as const;
export const PATTERNS = ['plain', 'stripes', 'hoops', 'halves', 'sash', 'sleeves', 'band'] as const;

export type HairStyle = (typeof HAIR_STYLES)[number];
export type Eyes = (typeof EYES)[number];
export type Brows = (typeof BROWS)[number];
export type Mouth = (typeof MOUTHS)[number];
export type Facial = (typeof FACIAL)[number];
export type Pattern = (typeof PATTERNS)[number];

export interface TeamKit {
  pattern: Pattern;
  primary: string;
  secondary: string;
  shorts: string;
  socks: string;
  sockBand: string;
  numberColor: string;
}

/** How the body has developed: age drives growth, training drives muscle (0..1). */
export interface Physique {
  age: number;
  muscle: number;
}

export interface Look {
  body: Physique;
  skin: string;
  hair: { style: HairStyle; color: string };
  face: { eyes: Eyes; brows: Brows; mouth: Mouth; facial: Facial };
  kit: TeamKit & { number: number };
  boots: { base: string; accent: string; sole: string };
  gloves?: string;
  build: { h: number; w: number };
}

export const SKIN_TONES = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#a86b3c', '#8d5524', '#5c3a1e'];
export const HAIR_COLORS = ['#111111', '#2b1a10', '#4a2c17', '#7a4b22', '#a0522d', '#d9a441', '#3b2f2f', '#e8e0d0'];
const DYED = ['#f5e663', '#3fd46a', '#ff4d6d', '#3a8bff', '#f2f2f2'];
export const BOOT_STYLES = [
  { base: '#111111', accent: '#ffffff', sole: '#ff3d6e' },
  { base: '#ffcc00', accent: '#1d1d3a', sole: '#1d1d3a' },
  { base: '#ffffff', accent: '#ff3d6e', sole: '#c9ced8' },
  { base: '#ff3d6e', accent: '#ffffff', sole: '#ffffff' },
  { base: '#2e7cff', accent: '#c6ff00', sole: '#ffffff' },
  { base: '#ff7a00', accent: '#111111', sole: '#ffffff' },
  { base: '#9b5cff', accent: '#ffffff', sole: '#1d1d3a' },
  { base: '#00c2a8', accent: '#1d1d3a', sole: '#ffffff' },
];

// Fictional clubs' kits for the prototype.
export const TEAM_KITS = {
  home: { pattern: 'stripes', primary: '#ff3d6e', secondary: '#ffffff', shorts: '#1d1d3a', socks: '#ff3d6e', sockBand: '#ffffff', numberColor: '#1d1d3a' },
  away: { pattern: 'hoops', primary: '#2e7cff', secondary: '#1d1d3a', shorts: '#ffffff', socks: '#1d1d3a', sockBand: '#2e7cff', numberColor: '#ffffff' },
  keeper: { pattern: 'band', primary: '#c6ff00', secondary: '#1d1d3a', shorts: '#1d1d3a', socks: '#c6ff00', sockBand: '#1d1d3a', numberColor: '#1d1d3a' },
} satisfies Record<string, TeamKit>;

const pick = <T,>(r: () => number, arr: readonly T[]) => arr[Math.floor(r() * arr.length) % arr.length];

/** A random, deterministic look for a generated player. */
export function randomLook(seed: number, kit: TeamKit, opts: { number?: number; keeper?: boolean; body?: Physique } = {}): Look {
  const r = rng(seed * 2654435761 + 17);
  const skin = pick(r, SKIN_TONES);
  const darkSkin = SKIN_TONES.indexOf(skin) >= 4;
  const style = pick(r, HAIR_STYLES);
  let color = r() < 0.08 ? pick(r, DYED) : pick(r, HAIR_COLORS);
  if (darkSkin && r() < 0.7) color = pick(r, ['#111111', '#2b1a10', '#1b1410']);
  const facial = r() < 0.55 ? 'none' : pick(r, FACIAL);
  return {
    // Grown pros, in a few muscle builds so body meshes are shared between players.
    body: opts.body ?? { age: 26, muscle: [0.5, 0.7, 0.85][Math.floor(r() * 3)] },
    skin,
    hair: { style, color },
    face: { eyes: pick(r, EYES), brows: pick(r, BROWS.slice(0, 5)), mouth: pick(r, MOUTHS), facial },
    kit: { ...kit, number: opts.number ?? (opts.keeper ? 1 : 2 + Math.floor(r() * 24)) },
    boots: pick(r, BOOT_STYLES),
    gloves: opts.keeper ? pick(r, ['#ffffff', '#ff3d6e', '#ffcc00', '#2e7cff']) : undefined,
    build: { h: 0.96 + r() * 0.08, w: 0.94 + r() * 0.12 },
  };
}

/** The player's own hero look (will become the customisation screen's saved choice). */
export const HERO_LOOK: Look = {
  body: { age: 16, muscle: 0.1 }, // the career starts at 16
  skin: '#e0ac69',
  hair: { style: 'quiff', color: '#2b1a10' },
  face: { eyes: 'oval', brows: 'flat', mouth: 'smirk', facial: 'none' },
  kit: { ...TEAM_KITS.home, number: 10 },
  boots: { base: '#ffcc00', accent: '#1d1d3a', sole: '#1d1d3a' },
  build: { h: 1, w: 1 },
};
