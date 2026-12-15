import { describe, expect, it } from 'vitest';
import { sphere, surfaceNets } from './sdf';

describe('surface nets', () => {
  it('meshes a sphere: vertices on the surface, outward normals, closed', () => {
    const m = surfaceNets(sphere([0, 0, 0], 0.5), [-0.7, -0.7, -0.7], [0.7, 0.7, 0.7], 0.05);
    expect(m.indices.length).toBeGreaterThan(1000);
    for (let i = 0; i < m.positions.length; i += 3) {
      const r = Math.hypot(m.positions[i], m.positions[i + 1], m.positions[i + 2]);
      expect(Math.abs(r - 0.5)).toBeLessThan(0.005);
    }
    // Outward winding: signed volume is positive and close to 4/3 pi r^3.
    let vol = 0;
    const p = m.positions;
    for (let i = 0; i < m.indices.length; i += 3) {
      const [a, b, c] = [m.indices[i] * 3, m.indices[i + 1] * 3, m.indices[i + 2] * 3];
      vol += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
    }
    expect(vol).toBeGreaterThan(0.5);
    expect(vol).toBeLessThan(0.53);
    // Closed: every edge is shared by exactly two triangles.
    const edges = new Map<string, number>();
    for (let i = 0; i < m.indices.length; i += 3)
      for (let k = 0; k < 3; k++) {
        const a = m.indices[i + k];
        const b = m.indices[i + ((k + 1) % 3)];
        const key = a < b ? `${a}_${b}` : `${b}_${a}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    expect([...edges.values()].every((n) => n === 2)).toBe(true);
  });
});
