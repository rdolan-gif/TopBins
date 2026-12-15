import { describe, expect, it } from 'vitest';
import { HAIR_STYLES } from '../game/look';
import { bodyData, BONES, hairGeometry, kitData, PARENT, physiqueSpec } from './body';

const TEEN = { age: 16, muscle: 0.1 };
const ADULT = { age: 26, muscle: 0.7 };

const closedRatio = (g: import('three').BufferGeometry) => {
  const idx = g.getIndex()!.array;
  const nv = g.getAttribute('position').count;
  const edges = new Map<number, number>();
  for (let i = 0; i < idx.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const a = idx[i + k];
      const b = idx[i + ((k + 1) % 3)];
      const key = Math.min(a, b) * nv + Math.max(a, b);
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  return [...edges.values()].filter((n) => n !== 2).length / edges.size;
};

describe('layered footballer', () => {
  it('skeleton: every bone has a parent chain to the root', () => {
    for (const b of BONES) {
      let n: string | null = b;
      let hops = 0;
      while (n && n !== 'root' && hops < 30) {
        n = PARENT[n as keyof typeof PARENT];
        hops++;
      }
      expect(n).toBe('root');
    }
  });

  for (const [kind, ph] of [['teen', TEEN], ['adult', ADULT]] as const) {
    it(`${kind}: one closed skin, kit over it, within a phone budget`, () => {
      const t0 = performance.now();
      const d = bodyData(ph);
      const t1 = performance.now();
      const k = kitData(ph, { longSleeves: false, gloves: false });
      const t2 = performance.now();
      const tri = (g: import('three').BufferGeometry) => g.getIndex()!.count / 3;
      console.log(kind, 'body', tri(d.body), 'under-kit', tri(k.bodyUnder), 'kit', tri(k.kit), 'ms body', (t1 - t0).toFixed(0), 'ms kit', (t2 - t1).toFixed(0));
      expect(closedRatio(d.body)).toBeLessThan(0.002);
      // Dressed: hidden skin is culled, so skin + kit stays affordable.
      expect(tri(k.bodyUnder)).toBeLessThan(tri(d.body) * 0.75);
      expect(tri(k.bodyUnder) + tri(k.kit)).toBeLessThan(22000);
      const fam = k.kit.getAttribute('fam');
      const ids = new Set<number>();
      for (let i = 0; i < fam.count; i++) ids.add(fam.getX(i));
      expect([...ids].sort()).toEqual([0, 1, 2, 3]); // shirt, shorts, socks, boots
      const sw = d.body.getAttribute('skinWeight');
      for (let i = 0; i < sw.count; i += 37) expect(sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i)).toBeCloseTo(1, 4);
      expect(d.face.getIndex()!.count).toBeGreaterThan(30);
      expect(k.back.getIndex()!.count).toBeGreaterThan(30);
    }, 30000);
  }

  it('keeper kit adds gloves', () => {
    const k = kitData(ADULT, { longSleeves: true, gloves: true });
    const fam = k.kit.getAttribute('fam');
    let gloves = 0;
    for (let i = 0; i < fam.count; i++) if (fam.getX(i) === 4) gloves++;
    expect(gloves).toBeGreaterThan(50);
  }, 30000);

  it('grows with age and training', () => {
    const at = (age: number, muscle: number) => physiqueSpec({ age, muscle }).spec;
    expect(at(22, 0.1).legLen).toBeGreaterThan(at(16, 0.1).legLen); // taller
    expect(at(22, 0.1).shoulderHalf).toBeGreaterThan(at(16, 0.1).shoulderHalf); // broader
    expect(at(16, 0.1).headR[1] / at(16, 0.1).shoulderY).toBeGreaterThan(at(22, 0.1).headR[1] / at(22, 0.1).shoulderY); // head relatively smaller
    expect(at(25, 0.9).muscle).toBeGreaterThan(at(25, 0.2).muscle); // training builds muscle
    expect(at(37, 0.9).muscle).toBeLessThan(at(28, 0.9).muscle); // and it tails off late on
    expect(physiqueSpec({ age: 25, muscle: 0.71 }).key).toBe(physiqueSpec({ age: 26, muscle: 0.69 }).key); // shared meshes
  });

  it('every hairstyle builds', () => {
    for (const s of HAIR_STYLES) {
      const g = hairGeometry(ADULT, s);
      if (s === 'bald') expect(g).toBeNull();
      else expect(g!.getIndex()!.count).toBeGreaterThan(100);
    }
    expect(hairGeometry(TEEN, 'beard')!.getIndex()!.count).toBeGreaterThan(100);
  });
});
