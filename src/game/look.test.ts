import { describe, expect, it } from 'vitest';
import { FACIAL, HAIR_STYLES, randomLook, TEAM_KITS } from './look';

describe('looks', () => {
  it('are deterministic per seed and vary across seeds', () => {
    expect(randomLook(5, TEAM_KITS.away)).toEqual(randomLook(5, TEAM_KITS.away));
    const styles = new Set<string>();
    const facial = new Set<string>();
    for (let s = 1; s <= 200; s++) {
      const l = randomLook(s, TEAM_KITS.home);
      styles.add(l.hair.style);
      facial.add(l.face.facial);
      expect(l.kit.number).toBeGreaterThanOrEqual(2);
      expect(l.build.h).toBeGreaterThan(0.9);
    }
    expect(styles.size).toBe(HAIR_STYLES.length);
    expect(facial.size).toBe(FACIAL.length);
  });

  it('keepers get gloves and the number 1', () => {
    const k = randomLook(3, TEAM_KITS.keeper, { keeper: true });
    expect(k.gloves).toBeTruthy();
    expect(k.kit.number).toBe(1);
  });
});
