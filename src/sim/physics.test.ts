import { describe, expect, it } from 'vitest';
import { BallState, stepBall } from './ball';
import { BALL_R, DT, GOAL_H, GOAL_HALF_W } from './constants';
import { DEG, v3 } from './math';
import { DEFAULT_ELEV, generateSetup, launch, ShotInput, ShotSetup, simulateShot } from './shot';

const fly = (b: BallState, seconds: number) => {
  let t = 0;
  while (t < seconds) {
    stepBall(b, t, null);
    t += DT;
  }
  return b;
};

/** A central 25 m free kick with no wall/keeper in the way unless asked. */
function openSetup(dist = 25): ShotSetup {
  const s = generateSetup(1234);
  return {
    ...s,
    ball: v3(0, BALL_R, dist),
    distance: dist,
    angleDeg: 0,
    toGoal: v3(0, 0, -1),
    wall: { ...s.wall, players: [] },
    keeper: { ...s.keeper, x0: 40 }, // keeper parked far away
    sweet: { center: 0.7, width: 0.12 },
  };
}

describe('ball flight', () => {
  it('is deterministic for identical inputs', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const setup = generateSetup(seed, (seed % 5) / 4);
      const input: ShotInput = { yaw: 0.05, elev: DEFAULT_ELEV, contact: { x: 0.6, y: -0.2 }, power: 0.73 };
      const a = simulateShot(setup, input);
      const b = simulateShot(generateSetup(seed, (seed % 5) / 4), { ...input, contact: { ...input.contact } });
      expect(a.frames).toBe(b.frames);
      expect(Array.from(a.ball)).toEqual(Array.from(b.ball));
      expect(Array.from(a.keeper)).toEqual(Array.from(b.keeper));
      expect(a.result).toEqual(b.result);
      expect(a.events).toEqual(b.events);
    }
  });

  it('setups are deterministic and legal free-kick spots', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const s = generateSetup(seed);
      expect(s).toEqual(generateSetup(seed));
      expect(s.distance).toBeGreaterThanOrEqual(18);
      expect(s.distance).toBeLessThanOrEqual(35);
      const outsideBox = s.ball.z >= 16.5 || Math.abs(s.ball.x) >= 20.16;
      expect(outsideBox).toBe(true);
      expect(s.wall.players.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('drag slows the ball', () => {
    const b = fly({ p: v3(0, 50, 0), v: v3(0, 0, -30), w: v3() }, 1);
    expect(Math.abs(b.v.z)).toBeLessThan(25);
  });

  it('sidespin from a right-of-centre contact curls the ball left', () => {
    const s = openSetup();
    const L = launch(s, { yaw: 0, elev: DEFAULT_ELEV, contact: { x: 0.9, y: 0 }, power: 0.7 });
    const b = fly(L.ball, 0.8);
    expect(b.p.x).toBeLessThan(-1.5);
    const L2 = launch(s, { yaw: 0, elev: DEFAULT_ELEV, contact: { x: -0.9, y: 0 }, power: 0.7 });
    expect(fly(L2.ball, 0.8).p.x).toBeGreaterThan(1.5);
  });

  it('backspin lifts, topspin dips', () => {
    const s = openSetup();
    const base = { yaw: 0, elev: 12 * DEG, power: 0.7 };
    // Compare against the same launch angle so only the Magnus effect differs.
    const lift = launch(s, { ...base, contact: { x: 0, y: -0.9 } });
    const dip = launch(s, { ...base, contact: { x: 0, y: 0.9 } });
    lift.ball.v = { ...dip.ball.v };
    const a = fly(lift.ball, 0.7).p.y;
    const b = fly(dip.ball, 0.7).p.y;
    expect(a).toBeGreaterThan(b + 1);
  });

  it('a dead-centre, high-power strike knuckles; a curler does not', () => {
    const s = openSetup(30);
    const knuck = simulateShot(s, { yaw: 0, elev: 9 * DEG, contact: { x: 0, y: 0 }, power: 0.72 });
    expect(knuck.result.knuckle).toBe(true);
    const curl = simulateShot(s, { yaw: 0, elev: 9 * DEG, contact: { x: 0.8, y: -0.2 }, power: 0.72 });
    expect(curl.result.knuckle).toBe(false);
  });

  it('bounces and then rolls to a stop', () => {
    const b = fly({ p: v3(0, 2, 0), v: v3(0, 0, -8), w: v3() }, 12);
    expect(b.p.y).toBeCloseTo(BALL_R, 3);
    expect(Math.hypot(b.v.x, b.v.z)).toBeLessThan(0.05);
  });
});

describe('shots', () => {
  it('a clean strike at the top corner with no defenders is a top-bins goal', () => {
    const s = openSetup(22);
    // Search for an aim that lands top right; the point is that physics can produce one.
    let best = null;
    for (let yaw = 0; yaw <= 14; yaw += 0.5) {
      for (let el = 6; el <= 16; el += 0.5) {
        const r = simulateShot(s, { yaw: yaw * DEG, elev: el * DEG, contact: { x: 0, y: -0.1 }, power: 0.7 });
        if (r.result.tier === 'topbins') {
          best = r;
          break;
        }
      }
      if (best) break;
    }
    expect(best).not.toBeNull();
    expect(best!.result.isGoal).toBe(true);
    expect(Math.abs(best!.result.crossing!.x)).toBeLessThan(GOAL_HALF_W);
    expect(best!.result.crossing!.y).toBeLessThan(GOAL_H);
    expect(best!.events.some((e) => e.type === 'net')).toBe(true);
  });

  it('a low drilled shot into the wall is blocked', () => {
    const setup = generateSetup(42);
    const wallP = setup.wall.players[0];
    const toWall = Math.atan2(wallP.x - setup.ball.x, -(wallP.z - setup.ball.z));
    const goalAng = Math.atan2(-setup.ball.x, setup.ball.z);
    const r = simulateShot(setup, { yaw: toWall - goalAng, elev: 9 * DEG, contact: { x: 0, y: 0 }, power: setup.sweet.center });
    expect(r.result.hitWall).toBe(true);
    expect(r.events.some((e) => e.type === 'wall')).toBe(true);
  });

  it('the keeper saves a soft shot straight at him', () => {
    const s = { ...openSetup(25), keeper: { x0: 0, z: 0.55, react: 0.3, reach: 1, readNoise: 0 } };
    const r = simulateShot(s, { yaw: 0, elev: 8 * DEG, contact: { x: 0, y: 0 }, power: 0.55 });
    expect(r.result.keeperTouched).toBe(true);
    expect(r.result.isGoal).toBe(false);
    expect(r.result.tier).toBe('saved');
  });

  it('can hit the post', () => {
    const s = openSetup(20);
    let found = false;
    for (let yaw = 6; yaw <= 14 && !found; yaw += 0.1) {
      const r = simulateShot(s, { yaw: yaw * DEG, elev: 5 * DEG, contact: { x: 0, y: 0.2 }, power: 0.7 });
      if (r.result.hitWoodwork) found = true;
    }
    expect(found).toBe(true);
  });

  it('missing the sweet spot sprays the shot', () => {
    const s = openSetup(25);
    const input = { yaw: 0, elev: DEFAULT_ELEV, contact: { x: 0.5, y: 0 } };
    const good = launch(s, { ...input, power: s.sweet.center });
    const bad = launch(s, { ...input, power: s.sweet.center + 0.3 });
    expect(good.perfect).toBe(true);
    expect(bad.perfect).toBe(false);
    expect(bad.spray).toBeGreaterThan(0.5);
  });

  it('every wall has at least one jumper', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const w = generateSetup(seed).wall;
      expect(w.jumps.length).toBe(w.players.length);
      expect(w.jumps.some(Boolean)).toBe(true);
    }
  });

  it('the keeper gets to a firm shot just off his body', () => {
    const s = { ...openSetup(24), keeper: { x0: 0, z: 0.55, react: 0.3, reach: 1, readNoise: 0.38 } };
    let saves = 0;
    for (let yaw = -2; yaw <= 2; yaw += 0.5) {
      const r = simulateShot(s, { yaw: yaw * DEG, elev: 9 * DEG, contact: { x: 0, y: 0.3 }, power: 0.65 });
      if (r.result.keeperTouched) saves++;
    }
    expect(saves).toBeGreaterThanOrEqual(8);
  });
});
