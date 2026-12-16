import * as THREE from 'three';

const canvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
};

/** Pitch: mowing stripes + markings. Covers x in [-PW/2, PW/2], z in [Z0, Z0 + PL]. */
export const PITCH = { w: 76, l: 72, z0: -6 };

export function pitchTexture() {
  const S = 2048;
  const [c, g] = canvas(S, S);
  const px = (m: number) => (m / PITCH.w) * S; // x metres -> px
  const pz = (m: number) => ((m - PITCH.z0) / PITCH.l) * S; // z metres -> px
  const X = (x: number) => px(x + PITCH.w / 2);
  // Stripes across the pitch (parallel to the goal line), 5.5 m wide.
  for (let i = 0; i < 20; i++) {
    g.fillStyle = i % 2 ? '#3fae4a' : '#4cbd55';
    g.fillRect(0, pz(i * 5.5 - 5.5), S, pz(5.5) - pz(0) + 1);
  }
  // Behind the goal line: darker.
  g.fillStyle = '#3a9e44';
  g.fillRect(0, 0, S, pz(0));
  // Speckle for texture.
  for (let i = 0; i < 26000; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,40,0,0.05)';
    g.fillRect(Math.random() * S, Math.random() * S, 2, 2);
  }
  g.strokeStyle = '#f4fff2';
  g.lineWidth = px(0.13);
  g.lineCap = 'square';
  const line = (x1: number, z1: number, x2: number, z2: number) => {
    g.beginPath();
    g.moveTo(X(x1), pz(z1));
    g.lineTo(X(x2), pz(z2));
    g.stroke();
  };
  line(-34, 0, 34, 0); // goal line
  line(-34, 0, -34, 66); // touchlines (pitch is 68 wide)
  line(34, 0, 34, 66);
  // Penalty area 40.32 x 16.5, six-yard box 18.32 x 5.5
  line(-20.16, 0, -20.16, 16.5);
  line(20.16, 0, 20.16, 16.5);
  line(-20.16, 16.5, 20.16, 16.5);
  line(-9.16, 0, -9.16, 5.5);
  line(9.16, 0, 9.16, 5.5);
  line(-9.16, 5.5, 9.16, 5.5);
  // Penalty spot + D
  g.fillStyle = '#f4fff2';
  g.beginPath();
  g.arc(X(0), pz(11), px(0.2), 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  const a = Math.acos(5.5 / 9.15);
  g.arc(X(0), pz(11), px(9.15), Math.PI / 2 - (Math.PI / 2 - a), Math.PI / 2 + (Math.PI / 2 - a));
  g.stroke();
  // Corner arcs
  g.beginPath();
  g.arc(X(-34), pz(0), px(1), 0, Math.PI / 2);
  g.stroke();
  g.beginPath();
  g.arc(X(34), pz(0), px(1), Math.PI / 2, Math.PI);
  g.stroke();
  // Halfway line hint (beyond view, but cheap)
  line(-34, 52.5, 34, 52.5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function netTexture() {
  const [c, g] = canvas(64, 64);
  g.clearRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(255,255,255,1)';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(64, 64);
  g.moveTo(64, 0);
  g.lineTo(0, 64);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/**
 * The match ball, styled after the Mitre Ultimax look (no maker's marks): a white ball with three
 * bold swept fins in navy, each with a yellow and a red accent stripe, over faint panel seams.
 * Equirectangular, high enough resolution for the close-up when you strike it.
 */
export function ballTexture() {
  const W = 1024;
  const H = 512;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#fbfbf6';
  g.fillRect(0, 0, W, H);
  // Panel seams: gently curved meridians and a wavy equator.
  g.strokeStyle = '#d4d7de';
  g.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const x0 = (i / 6) * W;
    g.beginPath();
    for (let y = 0; y <= H; y += 8) g.lineTo(x0 + Math.sin((y / H) * Math.PI * 2 + i) * 22, y);
    g.stroke();
  }
  g.beginPath();
  for (let x = 0; x <= W; x += 8) g.lineTo(x, H / 2 + Math.sin((x / W) * Math.PI * 6) * 26);
  g.stroke();
  // A fin: a swept crescent, mirrored on alternate sides of the ball so it wraps all the way round.
  const fin = (cx: number, cy: number, flip: number, scale: number, color: string) => {
    const f = (dx: number, dy: number): [number, number] => [cx + dx * scale, cy + dy * flip * scale];
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(...f(-150, 70));
    g.bezierCurveTo(...f(-120, -60), ...f(40, -120), ...f(170, -95));
    g.bezierCurveTo(...f(70, -30), ...f(-30, 40), ...f(-150, 70));
    g.closePath();
    g.fill();
  };
  for (let k = 0; k < 3; k++) {
    const cx = (k / 3) * W + W / 6;
    const flip = k % 2 ? -1 : 1;
    const cy = H / 2 + flip * 40;
    for (const dx of [-W, 0, W]) {
      fin(cx + dx, cy, flip, 1.0, '#14213d');
      fin(cx + dx + 22, cy + flip * 26, flip, 0.72, '#ffc21a');
      fin(cx + dx + 40, cy + flip * 44, flip, 0.46, '#e0201b');
    }
  }
  // Keep the poles clean (they pinch on a sphere).
  g.fillStyle = '#fbfbf6';
  g.fillRect(0, 0, W, 18);
  g.fillRect(0, H - 18, W, 18);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const BRANDS = [
  ['TOP BINS', '#ff3d6e', '#fff'],
  ['BOOT MONEY', '#ffcc00', '#1d1d3a'],
  ['KEBAB KING', '#1d1d3a', '#ffcc00'],
  ['SCREAMER COLA', '#2e7cff', '#fff'],
  ['WONDERKID BANK', '#00c2a8', '#1d1d3a'],
  ['HOT STREAK', '#ff7a00', '#fff'],
  ['CURLER TYRES', '#9b5cff', '#fff'],
  ['PARROT AIR', '#fff', '#ff3d6e'],
];

/** Lower-league boards: whoever local would pay for one. */
export const LOCAL_BRANDS = [
  ["BIG KEV'S TYRES", '#1d1d3a', '#ffcc00'],
  ["DAVE'S KEBABS", '#e0201b', '#fff'],
  ["SANDRA'S NAILS", '#ff8fab', '#1d1d3a'],
  ['J.R. PLUMBING', '#2e7cff', '#fff'],
  ['THE RED LION', '#fff', '#e0201b'],
  ["GARY'S VANS", '#1b8a3a', '#fff'],
];

export function adsTexture(brands: string[][] = BRANDS) {
  const W = 2048;
  const H = 64;
  const [c, g] = canvas(W, H);
  const n = brands.length;
  const bw = W / n;
  brands.forEach(([name, bg, fg], i) => {
    g.fillStyle = bg;
    g.fillRect(i * bw, 0, bw, H);
    g.fillStyle = fg;
    g.font = '900 40px Rubik, Arial Black, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(name, i * bw + bw / 2, H / 2 + 2, bw - 20);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** White head-and-shoulders silhouette; tinted per instance. */
export function fanTexture() {
  const [c, g] = canvas(32, 48);
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(16, 12, 8, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(2, 48);
  g.quadraticCurveTo(2, 22, 16, 22);
  g.quadraticCurveTo(30, 22, 30, 48);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft, smooth ramp for rounded characters: a matte vinyl look with a lifted shadow side. */
let softRamp: THREE.DataTexture | null = null;
export function softGradient() {
  if (softRamp) return softRamp;
  const v = [150, 185, 215, 238, 252, 255];
  const d = new Uint8Array(v.flatMap((x) => [x, x, x, 255]));
  softRamp = new THREE.DataTexture(d, v.length, 1, THREE.RGBAFormat);
  softRamp.minFilter = THREE.LinearFilter;
  softRamp.magFilter = THREE.LinearFilter;
  softRamp.needsUpdate = true;
  return softRamp;
}

/** 3-step ramp for MeshToonMaterial. */
let toonRamp: THREE.DataTexture | null = null;
export function toonGradient() {
  if (toonRamp) return toonRamp;
  const d = new Uint8Array([110, 110, 110, 255, 190, 190, 190, 255, 255, 255, 255, 255]);
  toonRamp = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  toonRamp.minFilter = THREE.NearestFilter;
  toonRamp.magFilter = THREE.NearestFilter;
  toonRamp.needsUpdate = true;
  return toonRamp;
}

const toonCache = new Map<string, THREE.MeshToonMaterial>();
export function toon(color: string) {
  let m = toonCache.get(color);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() });
    toonCache.set(color, m);
  }
  return m;
}

let vToon: THREE.MeshToonMaterial | null = null;
/** Shared toon material driven by vertex colours (for merged meshes). */
export function vertexToon() {
  vToon ??= new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() });
  return vToon;
}

/** The boards after a goal: GOAL!! scrolling round the ground. */
export function goalBoardsTexture() {
  const W = 1024;
  const H = 64;
  const [c, g] = canvas(W, H);
  g.fillStyle = '#d6193b';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffd400';
  g.font = 'italic 900 44px Rubik, Arial Black, sans-serif';
  g.textBaseline = 'middle';
  for (let i = 0; i < 4; i++) g.fillText('GOAL!!', 20 + i * (W / 4), H / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
