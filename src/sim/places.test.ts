import { describe, expect, it } from 'vitest';
import { CLUBS } from './clubs';
import { contractOffers } from './contracts';
import { CLUB_TOWNS, nearestClubs, PUB_TOWNS } from './places';
import { startingWorld } from './season';

describe('places', () => {
  it('every pub and every League Two club has a town', () => {
    for (const c of CLUBS[0]) expect(PUB_TOWNS[c.name], c.name).toBeTruthy();
    for (const c of CLUBS[1]) expect(CLUB_TOWNS[c.name], c.name).toBeTruthy();
  });
  it('offers come from the clubs near your pub', () => {
    const world = startingWorld();
    for (const pub of Object.keys(PUB_TOWNS)) {
      const near = nearestClubs(pub, world[1], 4).map((x) => x.club);
      const offers = contractOffers(world, 7, 7, 5, pub);
      expect(offers).toHaveLength(3);
      for (const o of offers) {
        expect(near).toContain(o.club);
        expect(o.miles).toBeLessThan(120);
      }
    }
    // Stroud: Cheltenham's on the doorstep.
    expect(nearestClubs('Red Lion', world[1], 1)[0].club).toBe('Cheltenham Twee');
  });
});
