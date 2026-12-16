import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { audio } from '../game/audio';
import { DRIBBLE, live, RUNUP } from '../game/live';
import { CELEBRATE_SECONDS, celebrationCamera, celebState } from './Celebration';
import { ballAt } from '../game/playback';
import { yawDir } from '../sim/shot';
import { stepPlay } from '../sim/play';
import { HUB_CAM, HUB_LOOK } from './HubPlayer';
import { useGame } from '../game/store';

/** Playback speed for the current moment: slow motion around the goal, a beat on woodwork. */
function timeScaleAt(t: number, goalT: number | null, woodT: number | null, replay: boolean) {
  let s = replay ? 0.85 : 1;
  if (goalT !== null) {
    const a = goalT - 0.5;
    const b = goalT + 0.35;
    if (t > a - 0.12 && t < b + 0.3) {
      const into = THREE.MathUtils.smoothstep(t, a - 0.12, a);
      const out = 1 - THREE.MathUtils.smoothstep(t, b, b + 0.3);
      s *= THREE.MathUtils.lerp(1, replay ? 0.22 : 0.28, Math.min(into, out));
    }
  }
  if (woodT !== null && t > woodT - 0.05 && t < woodT + 0.25) s *= 0.35;
  return s;
}

/** Advances the game clock, phases, playback and fires audio/FX events. */
export function Director() {
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    live.clock += dt;
    live.excite += (0.15 - live.excite) * Math.min(1, dt * 0.35);
    live.shake = Math.max(0, live.shake - dt * 2.5);
    live.flash = Math.max(0, live.flash - dt * 3);
    const s = useGame.getState();

    // Open play: the match engine runs until it's your decision (or the move ends).
    const play = live.play;
    if (play && s.phase === 'live') {
      // Bullet Time booster: open play at half speed.
      stepPlay(play, s.match?.boosters?.includes('bullet') ? dt * 0.5 : dt);
      while (live.playEv < play.events.length) {
        const e = play.events[live.playEv++];
        if (e.text) live.playMsg = { text: e.text, at: live.clock };
        if (e.type === 'receive') audio.thud(8);
        if (e.type === 'tackle' || e.type === 'intercept' || e.type === 'claim') audio.groan(0.45);
        if (e.type === 'skill') audio.roar(0.25);
      }
      if (play.mode === 'decide') s.decide();
      else if (play.mode === 'over') s.endPlay();
      return;
    }
    // A carry after receiving a pass: control comes back when he's done.
    if (live.dribbleFrom && s.phase === 'aim') {
      live.dribbleT += dt;
      if (live.dribbleT >= DRIBBLE) live.dribbleFrom = null;
    }
    // Open play: the clock runs while you line it up.
    if ((s.phase === 'aim' || s.phase === 'power') && s.setup.window) {
      live.aimT += dt;
      if (live.aimT >= s.setup.window) {
        audio.thud(10);
        s.closeDown();
        return;
      }
    }
    if (s.phase === 'power') {
      // Ping-pong meter, a little faster as difficulty rises.
      live.meterT += dt * (1 + s.setup.difficulty * 0.35);
      const period = 1.15;
      const x = (live.meterT % period) / period;
      live.meter = x < 0.5 ? x * 2 : 2 - x * 2;
      // Ease the ends so the top is reachable but quick in the middle.
      live.meter = 0.5 - 0.5 * Math.cos(live.meter * Math.PI);
      return;
    }
    if (s.phase === 'runup') {
      live.runT += dt;
      if (live.runT >= (s.setup.runup || RUNUP)) {
        audio.kick(s.record?.launch.speed ?? 25);
        audio.whoosh(s.record?.launch.speed ?? 25, Math.min(1.6, (s.record?.result.revealT ?? 1.2) + 0.2));
        live.shake = Math.max(live.shake, 0.15);
        s.beginFlight();
      }
      return;
    }
    const rec = s.record;
    if (!rec) return;
    if (s.phase === 'celebrate') {
      // The Celebration component runs its own clock; hand over to the replay when it's done.
      if (live.celebT >= CELEBRATE_SECONDS) s.startReplay();
      return;
    }
    const playing = s.phase === 'flight' || s.phase === 'cross' || s.phase === 'replay' || (s.phase === 'result' && live.t < rec.duration);
    if (!playing && s.phase !== 'result') return;

    const replay = s.phase === 'replay';
    const woodEv = rec.events.find((e) => e.type === 'post' || e.type === 'bar');
    live.timeScale = timeScaleAt(live.t, rec.result.goalT, woodEv ? woodEv.t : null, replay);
    // Headers & volleys: a touch of slow motion as the ball arrives, so timing is fair and cinematic.
    const cr = s.setup.cross;
    if (cr && !replay && live.t > cr.idealT - 0.45 && live.t < cr.idealT + 0.3 && (rec.result.contactT < 0 || live.t < rec.result.contactT + 0.15)) live.timeScale *= 0.55;
    if (s.phase === 'cross' && cr) live.meter = Math.min(1, (live.t / cr.idealT) * 0.8);
    const prevT = live.t;
    live.t = Math.min(rec.duration, live.t + dt * live.timeScale);

    // Events crossing this frame.
    while (live.evIdx < rec.events.length && rec.events[live.evIdx].t <= live.t) {
      const e = rec.events[live.evIdx++];
      if (e.t < prevT - 1e-6 && e.type === 'kick') continue;
      switch (e.type) {
        case 'kick':
          if (replay || s.setup.controls === 'timing') {
            audio.kick(e.strength * (s.setup.controls === 'timing' ? 0.7 : 1));
            audio.whoosh(e.strength, 1.8);
          }
          break;
        case 'contact':
          // Your header/volley, or a teammate meeting your delivery.
          if (s.setup.cross?.kind === 'header' || s.setup.receive === 'header') audio.thud(16);
          else audio.kick(e.strength);
          audio.whoosh(e.strength, 1.2);
          live.shake = Math.max(live.shake, 0.25);
          live.excite = Math.max(live.excite, 0.5);
          break;
        case 'clear':
        case 'tackle':
          audio.thud(12);
          break;
        case 'ground':
          audio.thud(Math.min(8, e.strength * 2));
          break;
        case 'post':
        case 'bar':
          audio.clang();
          live.shake = Math.max(live.shake, 0.5);
          break;
        case 'wall':
          audio.thud(e.strength);
          live.shake = Math.max(live.shake, 0.2);
          break;
        case 'keeper':
          audio.glove();
          break;
        case 'net':
          audio.swish(e.strength);
          live.netHits.push({ x: e.x, y: e.y, z: e.z, s: e.strength, t0: live.clock });
          break;
        case 'sidenet':
          audio.swish(e.strength * 0.5);
          live.netHits.push({ x: e.x, y: e.y, z: e.z, s: e.strength * 0.6, t0: live.clock });
          break;
        case 'goal':
          live.shake = Math.max(live.shake, replay ? 0.3 : 0.7);
          live.flash = replay ? 0 : 1;
          if (!replay) {
            live.goalAt = live.clock;
            const tier = rec.result.tier;
            const big = tier === 'topbins' || tier === 'screamer' || (tier === 'assist' && rec.result.quality > 0.85);
            audio.roar(tier === 'screamer' ? 1 : big ? 0.8 : 0.55);
            live.excite = 1;
            if (big) live.confettiAt = live.clock;
          }
          break;
      }
    }

    if ((s.phase === 'flight' || s.phase === 'cross') && !live.revealed && live.t >= rec.result.revealT) {
      live.revealed = true;
      const tier = rec.result.tier;
      if (!rec.result.isGoal && !rec.result.received) {
        audio.groan(tier === 'post' || tier === 'saved' ? 0.9 : 0.4);
        live.excite = tier === 'post' ? 0.6 : 0.35;
      }
      s.reveal();
    }

    if (live.t >= rec.duration) {
      live.endWait += dt;
      const cur = useGame.getState();
      const scored = rec.result.isGoal;
      if (cur.phase === 'result' && rec.result.received) {
        // A pass found its man: straight on to the next touch.
        if (live.endWait > 0.25) cur.nextStep();
      } else if (cur.phase === 'result' && live.endWait > (scored ? 0.5 : 0.9)) {
        // Your own goal: celebrate first. A teammate's goal from your assist: straight to the replay.
        if (scored && !rec.result.assist) cur.celebrate();
        else if (scored) cur.startReplay();
        else cur.toSummary();
      } else if (cur.phase === 'replay' && live.endWait > 0.6) {
        // In a match, a goal's replay loops through camera angles until you carry on.
        const goal = rec.result.isGoal;
        if (cur.match && goal) {
          live.replayAngle++;
          cur.startReplay();
        } else cur.toSummary();
      } else if ((cur.phase === 'flight' || cur.phase === 'cross') && !live.revealed) {
        live.revealed = true;
        cur.reveal();
      }
    }
  });
  return null;
}

// ---------------------------------------------------------------------------
// Camera

/** Aim camera: behind the ball, pitched down so the goal sits in the upper third and the ball near the bottom. */
export function aimCamera(B: { x: number; z: number }, g: { x: number; z: number }, distance: number, aspect: number, pos: THREE.Vector3, look: THREE.Vector3, height = 2.45, back = 5.2, maxFov = 62) {
  // Offset slightly toward the taker's side (left of the ball) so he's in shot.
  const side = -0.7;
  pos.set(B.x - g.x * back - g.z * side, height, B.z - g.z * back + g.x * side);
  // Higher cameras tilt down further so the action stays in the frame.
  const pitch = (10 + (height - 2.45) * 3.2) * THREE.MathUtils.DEG2RAD;
  look.set(pos.x + g.x * Math.cos(pitch) * 20, pos.y - Math.sin(pitch) * 20, pos.z + g.z * Math.cos(pitch) * 20);
  // Fit ~15 m of width at the goal, never narrower than 26 degrees (keeps the taker in shot).
  const D = distance + back;
  const hfov = Math.max(26 * THREE.MathUtils.DEG2RAD, 2 * Math.atan(7.5 / D));
  const vfov = 2 * Math.atan(Math.tan(hfov / 2) / Math.max(aspect, 0.3));
  return THREE.MathUtils.clamp(vfov * THREE.MathUtils.RAD2DEG, 34, maxFov);
}

export function CameraRig() {
  const { camera, size } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  const state = useRef({ pos: new THREE.Vector3(0, 3, 40), look: new THREE.Vector3(0, 1, 0), fov: 50, init: false, lastPhase: '' });
  const ballOut = useMemo(() => [0, 0, 0], []);
  const tmpPos = useMemo(() => new THREE.Vector3(), []);
  const tmpLook = useMemo(() => new THREE.Vector3(), []);
  const aimLook = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 1 / 20);
    live.camera = cam;
    const s = useGame.getState();
    const B = s.setup.view.from;
    const g = s.setup.view.dir;
    // Open play (passes in a move, and the shot at the end): one high camera that takes in the runs
    // and the goal. Set pieces keep the view from behind the ball.
    const t0 = s.setup.type;
    const wide = s.setup.receive === 'control' || (s.setup.controls === 'drag' && (t0 === 'edge' || t0 === 'oneOnOne' || t0 === 'pass'));
    const dist = wide ? 10 : Math.max(8, Math.hypot(B.x, B.z));
    const aspect = size.width / size.height;
    const baseFov = aimCamera(B, g, dist, aspect, tmpPos, tmpLook, s.setup.view.height, s.setup.view.back, wide ? 76 : 62);
    if (wide) {
      // High and behind, looking at the middle of the runs so every option is on screen.
      let cx = B.x;
      let cz = B.z;
      let n = 1;
      for (const m of s.setup.movers)
        if (m.role === 'mate') {
          cx += (m.from.x + m.to.x) / 2;
          cz += (m.from.z + m.to.z) / 2;
          n++;
        }
      cx /= n;
      cz /= n;
      // A shot: look between the ball and the goal.
      if (n === 1) {
        cx = B.x * 0.45;
        cz = B.z * 0.45;
      }
      const dx = cx - B.x;
      const dz = cz - B.z;
      const dl = Math.max(1, Math.hypot(dx, dz));
      tmpPos.set(B.x - (dx / dl) * 9, 13, B.z - (dz / dl) * 9);
      tmpLook.set(cx * 0.8 + B.x * 0.2, 0, cz * 0.8 + B.z * 0.2);
    }
    let setFov = 0;
    if (!wide && s.setup.controls === 'drag' && (t0 === 'penalty' || t0 === 'freekick' || t0 === 'corner' || s.setup.target)) {
      // Set pieces (and training targets): high behind the ball, looking up at the target, the way
      // Mini Soccer Star frames them. Taker and ball low in the frame, goal or box at the top.
      const shot = t0 === 'penalty' ? { back: 6.5, up: 9.5, ahead: 0.6, half: 5.5 } : t0 === 'freekick' ? { back: 8.5, up: 11, ahead: 0.4, half: 8 } : t0 === 'corner' ? { back: 6, up: 9.5, ahead: 0, half: 9 } : { back: 6, up: 8, ahead: 0.55, half: 5 };
      // Anchored on the ball itself (a corner's view anchor sits infield); corners look at the box.
      const P = s.setup.ball;
      let d = g;
      if (t0 === 'corner') {
        const bx = 0 - P.x;
        const bz = 9 - P.z;
        const bl = Math.hypot(bx, bz) || 1;
        d = new THREE.Vector3(bx / bl, 0, bz / bl);
      }
      const lat = t0 === 'freekick' ? Math.sign(P.x || 1) * 1.6 : 0;
      const back = t0 === 'corner' ? 3.5 : shot.back;
      const ahead = t0 === 'corner' ? 7.5 : dist * shot.ahead;
      tmpPos.set(P.x - d.x * back - d.z * lat, shot.up, P.z - d.z * back + d.x * lat);
      tmpLook.set(P.x + d.x * ahead, 0, P.z + d.z * ahead);
      const D = Math.hypot(tmpLook.x - tmpPos.x, tmpLook.y - tmpPos.y, tmpLook.z - tmpPos.z);
      const hf = 2 * Math.atan(shot.half / D);
      setFov = THREE.MathUtils.clamp(2 * Math.atan(Math.tan(hf / 2) / Math.max(aspect, 0.3)) * THREE.MathUtils.RAD2DEG, 40, 72);
    }
    aimLook.copy(tmpLook);
    let fov = setFov || baseFov;
    let follow = 6; // smoothing rate
    const replay = s.phase === 'replay';

    if (s.phase === 'contact') {
      // The close-up: low behind the ball, looking where it's going. Tap where you strike it.
      const d = yawDir(s.setup.toGoal, s.yaw);
      const bp = s.setup.ball;
      tmpPos.set(bp.x - d.x * 1.35, 0.4, bp.z - d.z * 1.35);
      tmpLook.set(bp.x + d.x * 8, 0.75, bp.z + d.z * 8);
      fov = 50;
      follow = 9;
    } else if (s.phase === 'runup') {
      const u = Math.min(1, live.runT / (s.setup.runup || RUNUP));
      tmpPos.y -= u * 0.2;
      fov = (setFov || baseFov) - u * 3;
    } else if (s.record && (s.phase === 'flight' || s.phase === 'cross' || s.phase === 'result' || s.phase === 'summary') && !replay) {
      const rec = s.record;
      const t = Math.min(live.t, rec.duration);
      ballAt(rec, t, ballOut);
      // Headers/volleys: hold the shot and watch the delivery come in until it's struck.
      const struck = s.setup.controls !== 'timing' || (rec.result.contactT >= 0 && t >= rec.result.contactT);
      const travelled = struck ? Math.hypot(ballOut[0] - B.x, ballOut[2] - B.z) : 0;
      const k = Math.min(1, travelled / dist);
      if (!struck) {
        tmpLook.lerp(new THREE.Vector3(ballOut[0], Math.max(0.5, ballOut[1]), ballOut[2]), 0.4);
      }
      // Dolly a little and crane up so we look over the wall (corners: towards the box).
      const dl = s.setup.type === 'corner' ? 3 : Math.min(5, dist * 0.15);
      const dd = s.setup.type === 'corner' ? aimLook.clone().sub(tmpPos).setY(0).normalize() : g;
      tmpPos.x += dd.x * k * dl;
      tmpPos.z += dd.z * k * dl;
      tmpPos.y += k * 1.4;
      // Track the ball, but keep the goal in the shot when it flies off.
      const bx = THREE.MathUtils.clamp(ballOut[0], -7, 7);
      const by = THREE.MathUtils.clamp(ballOut[1], 0, 4.5);
      const bz = Math.max(ballOut[2], -1);
      const w = struck ? Math.min(1, k * 1.6) : 0;
      // A corner: hold the box in shot and drift only a little towards the ball.
      const track = s.setup.type === 'corner' && s.setup.controls === 'drag' ? 0.3 : 0.8;
      if (struck) tmpLook.set(
        THREE.MathUtils.lerp(aimLook.x, bx, w * track),
        THREE.MathUtils.lerp(aimLook.y, by, w * track),
        THREE.MathUtils.lerp(aimLook.z, bz, w * track),
      );
      fov = (setFov || baseFov) * (1 - 0.12 * k);
      follow = 5;
      // Punch in on goals during the slow-mo.
      const goalT = rec.result.goalT;
      if (goalT !== null && t > goalT - 0.6) {
        // Swoop: fly over the wall toward the scoring corner while time slows.
        const p = THREE.MathUtils.smoothstep(t, goalT - 0.6, goalT - 0.1);
        const cx = rec.result.crossing?.x ?? 0;
        const sx = cx * 0.45 + B.x * 0.12;
        tmpPos.set(
          THREE.MathUtils.lerp(tmpPos.x, sx, p),
          THREE.MathUtils.lerp(tmpPos.y, 2.1, p),
          THREE.MathUtils.lerp(tmpPos.z, 7.5, p),
        );
        fov = THREE.MathUtils.lerp(fov, 56, p);
        // Frame the scoring point itself, slightly above centre, so the corner sits in the upper middle.
        const cy = rec.result.crossing?.y ?? 1.2;
        tmpLook.set(
          THREE.MathUtils.lerp(tmpLook.x, cx * 0.85, p),
          THREE.MathUtils.lerp(tmpLook.y, cy * 0.75 + 0.2, p),
          THREE.MathUtils.lerp(tmpLook.z, -0.4, p),
        );
        follow = 4 + p * 6;
      }
    } else if (s.phase === 'celebrate') {
      celebrationCamera(live.celebT, celebState.pos, celebState.side, tmpPos, tmpLook);
      fov = 48;
      follow = live.celebT < 0.1 ? 60 : 6;
    } else if (replay && s.record) {
      // Second angle: from behind the goal, looking back up the pitch past the keeper.
      const rec = s.record;
      const t = Math.min(live.t, rec.duration);
      ballAt(rec, t, ballOut);
      const side = B.x > 0 ? 1 : -1;
      const angle = live.replayAngle % 3;
      if (angle === 1) {
        // Side-on, high: the TV gantry.
        tmpPos.set(ballOut[0] * 0.4 + side * 16, 7, ballOut[2] + 5);
      } else if (angle === 2) {
        // Low behind the shooter, along the flight.
        tmpPos.set(B.x - g.x * 3.2, 1.1, B.z - g.z * 3.2);
      } else tmpPos.set(side * 2.4 + (rec.result.crossing?.x ?? 0) * 0.3, 1.6, -7.5);
      tmpLook.set(ballOut[0], Math.max(0.5, ballOut[1]), ballOut[2]);
      // TV-style zoom: keep ~9 m of width framed around the ball.
      const dist = Math.hypot(ballOut[0] - tmpPos.x, ballOut[1] - tmpPos.y, ballOut[2] - tmpPos.z);
      const hf = 2 * Math.atan(4.5 / Math.max(dist, 0.5));
      const vf = 2 * Math.atan(Math.tan(hf / 2) / Math.max(aspect, 0.3));
      fov = THREE.MathUtils.clamp(vf * THREE.MathUtils.RAD2DEG, 18, 75);
      follow = 10;
    }

    if (live.play && !s.record && (s.phase === 'live' || s.phase === 'aim') && s.screen === 'play') {
      // Open play: anchored on the ball, behind it, looking up the pitch at the goal.
      const play = live.play;
      const b = play.ball.p;
      const d = Math.hypot(b.x, b.z) || 1;
      if (s.phase === 'aim' && s.setup.cone) {
        // A shooting position: the free-kick view, the goal and the whole cone in front of you.
        const dx = -b.x / d;
        const dz = -b.z / d;
        tmpPos.set(b.x - dx * 7.5, 9.5, b.z - dz * 7.5);
        tmpLook.set(b.x + dx * d * 0.45, 0, b.z + dz * d * 0.45);
        const D = Math.hypot(tmpLook.x - tmpPos.x, tmpLook.y - tmpPos.y, tmpLook.z - tmpPos.z);
        const hf = 2 * Math.atan(8.5 / D);
        fov = THREE.MathUtils.clamp(2 * Math.atan(Math.tan(hf / 2) / Math.max(aspect, 0.3)) * THREE.MathUtils.RAD2DEG, 42, 72);
        follow = 5;
      } else {
        // Passing, and the ball moving: high behind the ball, up the pitch.
        const gx = -b.x * 0.35;
        const gz = -b.z;
        const gl = Math.hypot(gx, gz) || 1;
        const dx = gx / gl;
        const dz = gz / gl;
        tmpPos.set(b.x - dx * 9, 13, b.z - dz * 9);
        tmpLook.set(b.x + dx * 9, 0, b.z + dz * 9);
        fov = 56;
        follow = s.phase === 'aim' ? 5 : 3.2;
      }
    }
    if (s.screen === 'home' && s.hubTab === 'home') {
      // The hub: you, centre stage, with a gentle drift so it feels alive.
      const a = live.clock * 0.25;
      tmpPos.set(HUB_CAM.x + Math.sin(a) * 0.25, HUB_CAM.y + Math.sin(a * 0.7) * 0.04, HUB_CAM.z);
      tmpLook.copy(HUB_LOOK);
      fov = 46;
      follow = 3;
    } else if (s.screen !== 'play') {
      // Menus: a slow orbit over the stadium.
      const a = live.clock * 0.06;
      tmpPos.set(Math.sin(a) * 26, 11 + Math.sin(a * 0.7) * 2, 30 + Math.cos(a) * 8);
      tmpLook.set(0, 1.5, 6);
      fov = 50;
      follow = 2;
    }
    if (s.screen === 'play' && !replay && (s.phase === 'aim' || (s.phase === 'live' && live.play))) {
      // Your view while you line it up: pan across the pitch, pinch to zoom.
      tmpPos.sub(tmpLook).multiplyScalar(live.camZoom).add(tmpLook);
      if (s.phase === 'aim') {
        // Orbit around the ball: the ball stays put on screen, the view swings round it.
        const B = s.setup.ball;
        const { yaw, tilt } = live.camOrbit;
        const c = Math.cos(yaw);
        const sn = Math.sin(yaw);
        const rot = (v: THREE.Vector3) => {
          const x = v.x - B.x;
          const z = v.z - B.z;
          v.x = B.x + x * c + z * sn;
          v.z = B.z - x * sn + z * c;
        };
        rot(tmpPos);
        rot(tmpLook);
        if (tilt) {
          // Up or down around the ball, keeping the distance.
          const ox = tmpPos.x - B.x;
          const oy = tmpPos.y - B.y;
          const oz = tmpPos.z - B.z;
          const flat = Math.hypot(ox, oz) || 1;
          const r = Math.hypot(flat, oy);
          const el = THREE.MathUtils.clamp(Math.atan2(oy, flat) + tilt, 0.12, 1.45);
          const nf = Math.cos(el) * r;
          tmpPos.set(B.x + (ox / flat) * nf, B.y + Math.sin(el) * r, B.z + (oz / flat) * nf);
        }
      }
      tmpPos.y = Math.max(tmpPos.y, 0.6);
      if (live.camUser) follow = Math.max(follow, 14);
    }
    const st = state.current;
    const snap = !st.init || (replay && st.lastPhase !== 'replay') || (s.phase === 'celebrate' && st.lastPhase !== 'celebrate');
    st.lastPhase = s.phase;
    if (snap) {
      st.pos.copy(tmpPos);
      st.look.copy(tmpLook);
      st.fov = fov;
      st.init = true;
    }
    const a = 1 - Math.exp(-dt * follow);
    st.pos.lerp(tmpPos, a);
    st.look.lerp(tmpLook, Math.min(1, a * 1.6));
    st.fov += (fov - st.fov) * (1 - Math.exp(-dt * 7));
    cam.position.copy(st.pos);
    if (live.shake > 0) {
      const k = live.shake * live.shake * 0.12;
      cam.position.x += (Math.random() - 0.5) * k;
      cam.position.y += (Math.random() - 0.5) * k;
    }
    cam.lookAt(st.look);
    if (Math.abs(cam.fov - st.fov) > 0.01) {
      cam.fov = st.fov;
      cam.updateProjectionMatrix();
    }
  });
  return null;
}

/** Drops the pixel ratio a notch if the frame rate sags (mid-range phones). */
export function AdaptiveDpr() {
  const setDpr = useThree((s) => s.setDpr);
  const viewportDpr = useThree((s) => s.viewport.dpr);
  const acc = useRef({ t: 0, n: 0, dpr: 0 });
  useFrame((_, dt) => {
    const a = acc.current;
    if (!a.dpr) a.dpr = viewportDpr;
    a.t += dt;
    a.n++;
    if (a.t >= 1.5) {
      const fps = a.n / a.t;
      if (fps < 48 && a.dpr > 1) {
        a.dpr = Math.max(1, a.dpr - 0.25);
        setDpr(a.dpr);
      }
      a.t = 0;
      a.n = 0;
    }
  });
  return null;
}
