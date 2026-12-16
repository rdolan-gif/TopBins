import { useMemo } from 'react';
import type { CrestShape } from '../sim/clubs';
import type { Club } from '../sim/match';

// Generic crest shapes in club colours with the club's initials. Simple on purpose:
// recognisable by colour and silhouette, no copied artwork.

const SHAPES: Record<CrestShape, string> = {
  shield: 'M6 6 H54 V34 Q54 56 30 66 Q6 56 6 34 Z',
  round: 'M30 4 A28 28 0 1 1 29.9 4 Z',
  pointed: 'M6 6 H54 V30 L30 66 L6 30 Z',
  oval: 'M30 3 C48 3 56 18 56 35 C56 52 48 67 30 67 C12 67 4 52 4 35 C4 18 12 3 30 3 Z',
  diamond: 'M30 2 L58 35 L30 68 L2 35 Z',
  ornate: 'M6 10 Q18 10 30 3 Q42 10 54 10 V36 Q54 56 30 67 Q6 56 6 36 Z',
};
const INNER: Record<CrestShape, string> = {
  shield: 'M11 11 H49 V34 Q49 52 30 60 Q11 52 11 34 Z',
  round: 'M30 10 A22 22 0 1 1 29.9 10 Z',
  pointed: 'M11 11 H49 V29 L30 58 L11 29 Z',
  oval: 'M30 9 C44 9 50 21 50 35 C50 49 44 61 30 61 C16 61 10 49 10 35 C10 21 16 9 30 9 Z',
  diamond: 'M30 10 L51 35 L30 60 L9 35 Z',
  ornate: 'M11 15 Q20 15 30 9 Q40 15 49 15 V36 Q49 52 30 61 Q11 52 11 36 Z',
};

const SKIP = new Set(['FC', 'AFC', '&', 'United', 'Town', 'City']);
export function initials(name: string) {
  const w = name.replace(/[?']/g, '').split(' ').filter((x) => !SKIP.has(x));
  return (w.length === 1 ? w[0].slice(0, 2) : w.slice(0, 3).map((x) => x[0]).join('')).toUpperCase();
}

const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
};

export function Crest({ club, size = 40 }: { club: Pick<Club, 'name' | 'crest' | 'colours'>; size?: number }) {
  const id = useMemo(() => `c${Math.random().toString(36).slice(2, 8)}`, []);
  const [a, b] = club.colours;
  // Keep the band readable: if the two colours are too alike, use white/navy.
  const ink = Math.abs(lum(a) - lum(b)) > 60 ? b : lum(a) > 150 ? '#1d1d3a' : '#ffffff';
  const text = initials(club.name);
  return (
    <svg className="crest" width={size} height={(size * 70) / 60} viewBox="0 0 60 70" aria-label={`${club.name} crest`} role="img">
      <defs>
        <clipPath id={id}>
          <path d={INNER[club.crest]} />
        </clipPath>
      </defs>
      <path d={SHAPES[club.crest]} fill={ink} stroke="#1d1d3a" strokeWidth="2.5" strokeLinejoin="round" />
      <path d={INNER[club.crest]} fill={a} />
      <g clipPath={`url(#${id})`}>
        <rect x="0" y="27" width="60" height="16" fill={ink} />
      </g>
      <text x="30" y="40.5" textAnchor="middle" fontFamily="Rubik, Arial Black, sans-serif" fontWeight="900" fontSize={text.length > 2 ? 12 : 14} fill={a} letterSpacing="0.5">
        {text}
      </text>
    </svg>
  );
}
