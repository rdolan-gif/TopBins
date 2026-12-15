// Signed-distance modelling + surface extraction (naive surface nets).
// Used to build smooth, single-piece characters in code. No Three.js here.

export type Vec3 = [number, number, number];
export type SDF = (x: number, y: number, z: number) => number;

// ---------------------------------------------------------------------------
// Primitives (all return approximate signed distance, negative inside)

export function ellipsoid(c: Vec3, r: Vec3): SDF {
  return (x, y, z) => {
    const px = (x - c[0]) / r[0];
    const py = (y - c[1]) / r[1];
    const pz = (z - c[2]) / r[2];
    const k0 = Math.sqrt(px * px + py * py + pz * pz);
    const qx = px / r[0];
    const qy = py / r[1];
    const qz = pz / r[2];
    const k1 = Math.sqrt(qx * qx + qy * qy + qz * qz);
    return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(r[0], r[1], r[2]);
  };
}

/** Tapered capsule from a (radius ra) to b (radius rb). */
export function roundCone(a: Vec3, b: Vec3, ra: number, rb: number): SDF {
  const bx = b[0] - a[0];
  const by = b[1] - a[1];
  const bz = b[2] - a[2];
  const bb = bx * bx + by * by + bz * bz;
  return (x, y, z) => {
    const px = x - a[0];
    const py = y - a[1];
    const pz = z - a[2];
    let t = (px * bx + py * by + pz * bz) / bb;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = px - bx * t;
    const dy = py - by * t;
    const dz = pz - bz * t;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t);
  };
}

export function sphere(c: Vec3, r: number): SDF {
  return (x, y, z) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
}

/** Polynomial smooth minimum: blends two surfaces within distance k. */
export function smin(a: number, b: number, k: number) {
  if (k <= 0 || a === Infinity) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

// ---------------------------------------------------------------------------
// Bounded shapes: primitives that carry an axis-aligned box, so a union can skip
// anything too far away to matter (big speed-up with dozens of muscles).

export interface Shape {
  f: SDF;
  lo: Vec3;
  hi: Vec3;
  k: number; // blend radius into the union
}

export const bEllipsoid = (c: Vec3, r: Vec3, k = 0): Shape => ({
  f: ellipsoid(c, r),
  lo: [c[0] - r[0], c[1] - r[1], c[2] - r[2]],
  hi: [c[0] + r[0], c[1] + r[1], c[2] + r[2]],
  k,
});
export const bSphere = (c: Vec3, r: number, k = 0): Shape => bEllipsoid(c, [r, r, r], k);
export const bCone = (a: Vec3, b: Vec3, ra: number, rb: number, k = 0): Shape => {
  const m = Math.max(ra, rb);
  return {
    f: roundCone(a, b, ra, rb),
    lo: [Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.min(a[2], b[2]) - m],
    hi: [Math.max(a[0], b[0]) + m, Math.max(a[1], b[1]) + m, Math.max(a[2], b[2]) + m],
    k,
  };
};

function boxDist(x: number, y: number, z: number, lo: Vec3, hi: Vec3) {
  const dx = Math.max(lo[0] - x, 0, x - hi[0]);
  const dy = Math.max(lo[1] - y, 0, y - hi[1]);
  const dz = Math.max(lo[2] - z, 0, z - hi[2]);
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

/** Smooth union of shapes; shapes whose box is further than (current + k) can't change the result. */
export function blend(shapes: Shape[], kScale = 1): SDF {
  return (x, y, z) => {
    let d = Infinity;
    for (const s of shapes) {
      const k = s.k * kScale;
      if (boxDist(x, y, z, s.lo, s.hi) > d + k) continue;
      d = smin(d, s.f(x, y, z), k);
    }
    return d;
  };
}

// ---------------------------------------------------------------------------
// Surface nets

export interface Mesh {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
}

export function gradient(f: SDF, x: number, y: number, z: number, e = 1e-3): Vec3 {
  return [
    (f(x + e, y, z) - f(x - e, y, z)) / (2 * e),
    (f(x, y + e, z) - f(x, y - e, z)) / (2 * e),
    (f(x, y, z + e) - f(x, y, z - e)) / (2 * e),
  ];
}

const CORNERS: Vec3[] = [
  [0, 0, 0],
  [1, 0, 0],
  [0, 1, 0],
  [1, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [0, 1, 1],
  [1, 1, 1],
];
const EDGES: [number, number][] = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  [0, 2],
  [1, 3],
  [4, 6],
  [5, 7],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

/** Extract the zero surface of f inside [min, max] at the given grid step. */
export function surfaceNets(f: SDF, min: Vec3, max: Vec3, step: number, relax = 2): Mesh {
  const nx = Math.ceil((max[0] - min[0]) / step) + 1;
  const ny = Math.ceil((max[1] - min[1]) / step) + 1;
  const nz = Math.ceil((max[2] - min[2]) / step) + 1;
  const vals = new Float32Array(nx * ny * nz);
  const idx = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  for (let z = 0; z < nz; z++)
    for (let y = 0; y < ny; y++)
      for (let x = 0; x < nx; x++) vals[idx(x, y, z)] = f(min[0] + x * step, min[1] + y * step, min[2] + z * step);

  const cx = nx - 1;
  const cy = ny - 1;
  const cz = nz - 1;
  const cellVert = new Int32Array(cx * cy * cz).fill(-1);
  const cidx = (x: number, y: number, z: number) => x + cx * (y + cy * z);
  const pos: number[] = [];
  const v = new Float64Array(8);
  for (let z = 0; z < cz; z++)
    for (let y = 0; y < cy; y++)
      for (let x = 0; x < cx; x++) {
        let mask = 0;
        for (let i = 0; i < 8; i++) {
          const c = CORNERS[i];
          v[i] = vals[idx(x + c[0], y + c[1], z + c[2])];
          if (v[i] < 0) mask |= 1 << i;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0;
        let sy = 0;
        let sz = 0;
        let n = 0;
        for (const [a, b] of EDGES) {
          if (v[a] < 0 === v[b] < 0) continue;
          const t = v[a] / (v[a] - v[b]);
          const ca = CORNERS[a];
          const cb = CORNERS[b];
          sx += ca[0] + (cb[0] - ca[0]) * t;
          sy += ca[1] + (cb[1] - ca[1]) * t;
          sz += ca[2] + (cb[2] - ca[2]) * t;
          n++;
        }
        cellVert[cidx(x, y, z)] = pos.length / 3;
        pos.push(min[0] + (x + sx / n) * step, min[1] + (y + sy / n) * step, min[2] + (z + sz / n) * step);
      }

  // Snap vertices onto the true surface for smoothness.
  for (let i = 0; i < pos.length; i += 3) {
    for (let k = 0; k < relax; k++) {
      const d = f(pos[i], pos[i + 1], pos[i + 2]);
      const g = gradient(f, pos[i], pos[i + 1], pos[i + 2]);
      const gg = g[0] * g[0] + g[1] * g[1] + g[2] * g[2];
      if (gg < 1e-12) break;
      const s = Math.max(-step, Math.min(step, d / gg));
      pos[i] -= g[0] * s;
      pos[i + 1] -= g[1] * s;
      pos[i + 2] -= g[2] * s;
    }
  }

  const ind: number[] = [];
  const quad = (a: number, b: number, c: number, d: number) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    // Wind so the face normal points outward (along the SDF gradient).
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const e1 = [pos[b * 3] - ax, pos[b * 3 + 1] - ay, pos[b * 3 + 2] - az];
    const e2 = [pos[c * 3] - ax, pos[c * 3 + 1] - ay, pos[c * 3 + 2] - az];
    const nrm = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const mx = (ax + pos[c * 3]) / 2, my = (ay + pos[c * 3 + 1]) / 2, mz = (az + pos[c * 3 + 2]) / 2;
    const g = gradient(f, mx, my, mz);
    if (nrm[0] * g[0] + nrm[1] * g[1] + nrm[2] * g[2] >= 0) ind.push(a, b, c, a, c, d);
    else ind.push(a, c, b, a, d, c);
  };
  for (let z = 0; z < cz; z++)
    for (let y = 0; y < cy; y++)
      for (let x = 0; x < cx; x++) {
        const v0 = vals[idx(x, y, z)] < 0;
        // Edge along +x from this grid point.
        if (y > 0 && z > 0 && x < cx && v0 !== vals[idx(x + 1, y, z)] < 0)
          quad(cellVert[cidx(x, y - 1, z - 1)], cellVert[cidx(x, y, z - 1)], cellVert[cidx(x, y, z)], cellVert[cidx(x, y - 1, z)]);
        if (x > 0 && z > 0 && y < cy && v0 !== vals[idx(x, y + 1, z)] < 0)
          quad(cellVert[cidx(x - 1, y, z - 1)], cellVert[cidx(x, y, z - 1)], cellVert[cidx(x, y, z)], cellVert[cidx(x - 1, y, z)]);
        if (x > 0 && y > 0 && z < cz && v0 !== vals[idx(x, y, z + 1)] < 0)
          quad(cellVert[cidx(x - 1, y - 1, z)], cellVert[cidx(x, y - 1, z)], cellVert[cidx(x, y, z)], cellVert[cidx(x - 1, y, z)]);
      }

  const normals = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const g = gradient(f, pos[i], pos[i + 1], pos[i + 2]);
    const l = Math.hypot(g[0], g[1], g[2]) || 1;
    normals[i] = g[0] / l;
    normals[i + 1] = g[1] / l;
    normals[i + 2] = g[2] / l;
  }
  return { positions: new Float32Array(pos), normals, indices: new Uint32Array(ind) };
}
