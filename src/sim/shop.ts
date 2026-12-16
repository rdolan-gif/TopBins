// Off-pitch life (DESIGN.md section 6): where you live, what you drive and who's waiting at home.
// Each feeds a system you already have: a house your energy, a car your fame and the manager's
// trust, a pet one small perk. Bought outright (sold back at half price) with a weekly cost.

export type ShopKind = 'house' | 'car' | 'pet';

export interface Item {
  id: string;
  kind: ShopKind;
  name: string;
  price: number; // £ up front
  weekly: number; // £ a week (rent, fuel, food)
  blurb: string;
  // Effects (per week unless said)
  energy?: number; // extra recovery each week
  rest?: number; // extra from a rest
  sessions?: number; // change to sessions a week
  fame?: number;
  trust?: number;
  perk?: 'retry' | 'catMorale' | 'slowAgeing';
}

export const ITEMS: Item[] = [
  // Houses: one at a time. Everyone starts in their mum's spare room.
  { id: 'mums', kind: 'house', name: "Mum's spare room", price: 0, weekly: 0, blurb: 'Free, warm, and she does your washing. Your posters are still up.' },
  { id: 'flatshare', kind: 'house', name: 'Flat-share', price: 0, weekly: 60, blurb: 'Independence! Two flatmates, one with a drum kit.', energy: -5, rest: -5 },
  { id: 'semi', kind: 'house', name: 'Semi in the suburbs', price: 15000, weekly: 40, blurb: 'A garden, a driveway and neighbours who stop to say well done.', energy: 5 },
  { id: 'mansion', kind: 'house', name: 'Gated mansion', price: 250000, weekly: 600, blurb: 'Cinema room, hot tub, a fridge that talks.', energy: 10, rest: 10 },
  { id: 'villa', kind: 'house', name: 'Island villa', price: 2000000, weekly: 4000, blurb: 'Paradise. The commute to training is a helicopter, so one less session a week.', energy: 15, rest: 10, sessions: -1, fame: 0.5 },
  // Cars: one at a time. Until then it's the bus.
  { id: 'bus', kind: 'car', name: 'The bus', price: 0, weekly: 0, blurb: 'The 47. Never on time.' },
  { id: 'hatchback', kind: 'car', name: 'Used hatchback', price: 3000, weekly: 25, blurb: 'Three previous owners and a tape deck. Better than the bus.', energy: 3 },
  { id: 'estate', kind: 'car', name: 'Sensible estate', price: 12000, weekly: 40, blurb: 'Room for the kit bags. The gaffer approves.', trust: 1.5 },
  { id: 'suv', kind: 'car', name: 'Blacked-out SUV', price: 45000, weekly: 90, blurb: 'Tinted windows. People wonder who you are.', fame: 0.4, trust: -0.5 },
  { id: 'supercar', kind: 'car', name: 'Gold-wrapped supercar', price: 280000, weekly: 500, blurb: 'Everyone knows who you are. Including the gaffer, who is not impressed.', fame: 1.2, trust: -2 },
  // Pets: keep as many as you like.
  { id: 'dog', kind: 'pet', name: 'Dog', price: 600, weekly: 20, blurb: 'Fetches the ball. Once a match, retry a set piece you missed.', perk: 'retry' },
  { id: 'cat', kind: 'pet', name: 'Cat', price: 300, weekly: 10, blurb: 'Indifferent to football, which helps. Morale back after a defeat.', perk: 'catMorale' },
  { id: 'parrot', kind: 'pet', name: 'Parrot', price: 900, weekly: 15, blurb: 'Says your name. Goes viral. Also says other words.', fame: 0.5 },
  { id: 'tortoise', kind: 'pet', name: 'Tortoise', price: 150, weekly: 5, blurb: 'Lives to 120. Wisdom rubs off: you decline more slowly after 30.', perk: 'slowAgeing' },
];

export const itemById = (id: string) => ITEMS.find((i) => i.id === id) ?? null;

export interface Owned {
  house: string;
  car: string;
  pets: string[];
}

export const START_OWNED: Owned = { house: 'mums', car: 'bus', pets: [] };

export const ownedItems = (o: Owned) => [itemById(o.house), itemById(o.car), ...o.pets.map(itemById)].filter((x): x is Item => !!x);

/** What everything you own adds up to, each week. */
export function lifestyle(o: Owned) {
  const items = ownedItems(o);
  const sum = (k: 'weekly' | 'energy' | 'rest' | 'sessions' | 'fame' | 'trust') => items.reduce((a, i) => a + (i[k] ?? 0), 0);
  return {
    weekly: sum('weekly'),
    energy: sum('energy'),
    rest: sum('rest'),
    sessions: sum('sessions'),
    fame: sum('fame'),
    trust: sum('trust'),
    perks: items.map((i) => i.perk).filter(Boolean) as NonNullable<Item['perk']>[],
  };
}

/** Selling something back: half what you paid. */
export const resale = (i: Item) => Math.round(i.price / 2);

/** Effects of an item as short labels. */
export function itemTags(i: Item): string[] {
  const t: string[] = [];
  const sg = (v: number) => (v > 0 ? '+' : '−');
  if (i.energy) t.push(`${sg(i.energy)}${Math.abs(i.energy)} energy a week`);
  if (i.rest) t.push(`${sg(i.rest)}${Math.abs(i.rest)} from a rest`);
  if (i.sessions) t.push(`${sg(i.sessions)}${Math.abs(i.sessions)} session a week`);
  if (i.fame) t.push(`${sg(i.fame)}${Math.abs(i.fame)} fame a week`);
  if (i.trust) t.push(`${sg(i.trust)}${Math.abs(i.trust)} manager trust a week`);
  if (i.weekly) t.push(`£${i.weekly.toLocaleString()} a week`);
  return t;
}
