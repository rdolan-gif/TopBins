import { describe, expect, it } from 'vitest';
import { makeSquad } from './passage';
import { aimsAtGoal, byId, carrier, kickPlay, newPlay, passSetup, PlayState, shotSetup, stepPlay } from './play';
import { strikeLaunch, sweetSpot, ShotSetup } from './shot';

const yawTo = (s: ShotSetup, x: number, z: number) => {
  const d = { x: x - s.ball.x, z: z - s.ball.z };
  return Math.atan2(s.toGoal.x * d.z - s.toGoal.z * d.x, s.toGoal.x * d.x + s.toGoal.z * d.z);
};

/** Pull back at (x, z) with a weight for the distance, tap the sweet spot, let it play. */
function passTo(st: PlayState, x: number, z: number, power?: number) {
  const s = passSetup(st);
  const yaw = yawTo(s, x, z);
  const pw = power ?? Math.min(1, Math.max(0, (8 + Math.hypot(x - s.ball.x, z - s.ball.z) * 0.38 - s.speed[0]) / (s.speed[1] - s.speed[0])));
  const sw = sweetSpot(s, yaw, pw);
  kickPlay(st, strikeLaunch(s, { yaw, elev: 0, contact: sw, power: pw, sweet: sw, sweetR: 0.16 }));
  let n = 0;
  while (st.mode !== 'decide' && st.mode !== 'over' && n++ < 60 * 20) stepPlay(st, 1 / 60);
}

const fresh = (seed: number, start: 'regain' | 'throwin' | 'counter' = 'regain') => newPlay(start, seed, makeSquad(seed, 10), seed % 5, 0.3);

describe('the match engine (open play)', () => {
  it('waits for you, and is deterministic', () => {
    const a = fresh(4);
    const b = fresh(4);
    expect(a.mode).toBe('decide');
    stepPlay(a, 1 / 60);
    expect(a.t).toBe(0); // nothing moves until you decide
    const m = a.players.find((p) => p.side === 'us' && p.id !== a.owner)!;
    const [mx, mz] = [m.x, m.z];
    passTo(a, mx, mz);
    passTo(b, mx, mz);
    expect(a.players.map((p) => [p.x, p.z])).toEqual(b.players.map((p) => [p.x, p.z]));
    expect(a.ended).toEqual(b.ended);
  });

  it('a weighted pass to a teammate in space is taken, he carries it, then it is your call again', () => {
    let ok = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const st = fresh(seed);
      // The teammate with the most room.
      const them = st.players.filter((p) => p.side !== 'us');
      const mates = st.players.filter((p) => p.side === 'us' && p.id !== st.owner);
      const m = mates.reduce((a, p) => (Math.min(...them.map((q) => Math.hypot(q.x - p.x, q.z - p.z))) > Math.min(...them.map((q) => Math.hypot(q.x - a.x, q.z - a.z))) ? p : a));
      const startT = st.t;
      passTo(st, m.x, m.z);
      if (st.mode === 'decide' && st.passes === 1) {
        ok++;
        expect(st.t).toBeGreaterThan(startT + 0.5); // time passed: it flew, he took it, he carried it
        expect(st.events.some((e) => e.type === 'receive')).toBe(true);
      }
    }
    expect(ok).toBeGreaterThanOrEqual(12);
  });

  it('play goes on around the ball: runners run, defenders press', () => {
    const st = fresh(7, 'counter');
    const before = st.players.map((p) => ({ x: p.x, z: p.z }));
    const m = st.players.find((p) => p.side === 'us' && p.id !== st.owner)!;
    passTo(st, m.x, m.z);
    const moved = st.players.filter((p, i) => Math.hypot(p.x - before[i].x, p.z - before[i].z) > 1.5).length;
    expect(moved).toBeGreaterThanOrEqual(4);
  });

  it('a pass straight at a defender is cut out; one smashed wide goes out of play', () => {
    let cut = 0;
    let out = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const st = fresh(seed);
      const d = st.players.find((p) => p.side === 'them')!;
      passTo(st, d.x, d.z);
      if (st.ended?.reason === 'turnover') cut++;
      const st2 = fresh(seed);
      const c = carrier(st2)!;
      passTo(st2, c.x > 0 ? 60 : -60, c.z + 2, 1);
      if (st2.ended?.reason === 'out') out++;
    }
    expect(cut).toBeGreaterThanOrEqual(8);
    expect(out).toBeGreaterThanOrEqual(10);
  });

  it('pulling back at the goal is a shot, handed over with the same players', () => {
    const st = fresh(3, 'counter');
    const s = passSetup(st);
    expect(aimsAtGoal(st, s, yawTo(s, 0, 0))).toBe(st.ball.p.z <= 38);
    expect(aimsAtGoal(st, s, yawTo(s, 30, st.ball.p.z))).toBe(false);
    const shot = shotSetup(st);
    expect(shot.controls).toBe('drag');
    expect(new Set(shot.movers.map((m) => m.id))).toEqual(new Set(st.players.filter((p) => p.side !== 'gk' && p.id !== st.owner).map((p) => p.id)));
    expect(byId(st, 20).side).toBe('gk');
  });
});
