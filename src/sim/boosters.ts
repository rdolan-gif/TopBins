// Match boosters (from Mini Soccer Star's pre-match booster pop-up): bought with your wages, picked
// on the pre-match screen, used up at kick-off. DESIGN.md section 3.

export type BoosterId = 'aimline' | 'rewind' | 'extra' | 'bullet';

export interface Booster {
  id: BoosterId;
  name: string;
  icon: string;
  price: number; // £
  blurb: string;
}

export const BOOSTERS: Booster[] = [
  { id: 'aimline', name: 'Aiming Line', icon: '〰️', price: 40, blurb: 'See the whole path of the ball while you aim, all match.' },
  { id: 'rewind', name: 'Rewind', icon: '⏪', price: 120, blurb: 'Once this match, take a failed chance again from your last decision.' },
  { id: 'extra', name: 'Extra Chance', icon: '➕', price: 150, blurb: 'One more shooting chance this match (the targets stay the same).' },
  { id: 'bullet', name: 'Bullet Time', icon: '⏱️', price: 60, blurb: 'Open play runs at half speed this match: easier to read the runs.' },
];

export const boosterById = (id: string) => BOOSTERS.find((b) => b.id === id) ?? null;

/** A new career starts with a few to try. */
export const STARTER_BOOSTERS: Record<BoosterId, number> = { aimline: 2, rewind: 1, extra: 0, bullet: 1 };
