import { describe, expect, it } from 'vitest';
import { drawCard, CARDS } from './events';
import { ITEMS, itemTags, lifestyle, resale, START_OWNED } from './shop';
import { summerWindow } from './transfers';
import { startingWorld } from './season';

describe('shop and lifestyle', () => {
  it('starts at your mum’s, on the bus, with no pets and no costs', () => {
    expect(lifestyle(START_OWNED)).toMatchObject({ weekly: 0, energy: 0, fame: 0, trust: 0 });
  });
  it('a better house means more energy back; a flash car fame but less trust', () => {
    expect(lifestyle({ ...START_OWNED, house: 'mansion' }).energy).toBeGreaterThan(lifestyle({ ...START_OWNED, house: 'semi' }).energy);
    const car = lifestyle({ ...START_OWNED, car: 'supercar' });
    expect(car.fame).toBeGreaterThan(0);
    expect(car.trust).toBeLessThan(0);
    expect(lifestyle({ ...START_OWNED, house: 'villa' }).sessions).toBe(-1);
  });
  it('pets add up and carry their perks', () => {
    const L = lifestyle({ ...START_OWNED, pets: ['dog', 'cat', 'tortoise'] });
    expect(L.perks).toEqual(['retry', 'catMorale', 'slowAgeing']);
    expect(L.weekly).toBe(35);
  });
  it('resale is half price and every item explains itself', () => {
    expect(resale(ITEMS.find((i) => i.id === 'semi')!)).toBe(7500);
    for (const i of ITEMS) expect(i.blurb.length).toBeGreaterThan(10);
    expect(itemTags(ITEMS.find((i) => i.id === 'supercar')!).join(' ')).toMatch(/fame.*trust/);
  });
  it('lifestyle cards only come up when you own the thing', () => {
    const needy = CARDS.filter((c) => c.needs).map((c) => c.id);
    for (let seed = 0; seed < 300; seed++) expect(needy).not.toContain(drawCard(seed, true, []));
    let seen = 0;
    for (let seed = 0; seed < 300; seed++) if (drawCard(seed, true, [], ['supercar', 'parrot', 'dog', 'mansion']) && needy.includes(drawCard(seed, true, [], ['supercar', 'parrot', 'dog', 'mansion'])!)) seen++;
    expect(seen).toBeGreaterThan(10);
  });
  it('no trust, no new deal', () => {
    const world = startingWorld();
    const base = { club: world[1][0], world, seed: 4, stats: { shooting: 60, passing: 55, power: 50, composure: 55 }, age: 22, avgRating: 7, fame: 20, yearsLeft: 0 };
    expect(summerWindow({ ...base, trust: 60 }).renewal).not.toBeNull();
    const low = summerWindow({ ...base, trust: 20 });
    expect(low.renewal).toBeNull();
    expect(low.released).toBe(true);
  });
});
