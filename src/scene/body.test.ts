import { describe, expect, it } from 'vitest';
import { HAIR_STYLES } from '../game/look';
import { bodyData, BONES, hairGeometry } from './body';

describe('generated body', () => {
  for (const kind of ['teen', 'adult'] as const) {
    it(`${kind}: one closed, skinned mesh within a phone budget`, () => {
      const t0 = performance.now();
      const d = bodyData(kind);
      const ms = performance.now() - t0;
      const g = d.geometry;
      const tris = g.getIndex()!.count / 3;
      console.log(kind, 'tris', tris, 'verts', g.getAttribute('position').count, 'ms', ms.toFixed(0), 'face tris', d.face.getIndex()!.count / 3, 'back tris', d.back.getIndex()!.count / 3);
      expect(tris).toBeGreaterThan(2000);
      expect(tris).toBeLessThan(16000);
      // Closed surface: every edge shared by two triangles (one entity, no holes).
      const idx = g.getIndex()!.array;
      const edges = new Map<number, number>();
      const nv = g.getAttribute('position').count;
      for (let i = 0; i < idx.length; i += 3)
        for (let k = 0; k < 3; k++) {
          const a = idx[i + k];
          const b = idx[i + ((k + 1) % 3)];
          const key = Math.min(a, b) * nv + Math.max(a, b);
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
      const bad = [...edges.values()].filter((n) => n !== 2).length;
      expect(bad / edges.size).toBeLessThan(0.002);
      // Skin weights normalised and pointing at real bones.
      const sw = g.getAttribute('skinWeight');
      const si = g.getAttribute('skinIndex');
      for (let i = 0; i < sw.count; i += 37) {
        expect(sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i)).toBeCloseTo(1, 4);
        expect(si.getX(i)).toBeLessThan(BONES.length);
      }
      expect(d.face.getIndex()!.count).toBeGreaterThan(30);
      expect(d.back.getIndex()!.count).toBeGreaterThan(30);
    });
  }

  it('every hairstyle builds', () => {
    for (const s of HAIR_STYLES) {
      const g = hairGeometry('adult', s);
      if (s === 'bald') expect(g).toBeNull();
      else expect(g!.getIndex()!.count).toBeGreaterThan(100);
    }
    expect(hairGeometry('teen', 'beard')!.getIndex()!.count).toBeGreaterThan(100);
  });
});
