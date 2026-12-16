import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { live } from '../game/live';
import { useGame } from '../game/store';
import { BALL_R } from '../sim/constants';

// Your first match is the tutorial: the gaffer talks you through each new thing the first time it
// comes up (DESIGN.md "Career structure"). Tips never block a touch; they go when the play moves on.

type TipId = 'star' | 'contact' | 'live' | 'camera' | 'shoot' | 'spin' | 'freekick' | 'goal' | 'miss';

const TIPS: Record<TipId, string> = {
  star: "That's you with the ★. In open play you make every pass. Pull back from the ball like a slingshot and let go: the longer the pull, the harder the pass.",
  contact: 'Now tap the ball where your boot meets it. Hit the glowing ring, the sweet spot, for a perfect strike.',
  live: 'The game plays on. Your teammates make runs and their defenders try to cut it out. Wait for the ball to come to you again.',
  camera: 'Need a better look? Drag away from the ball to turn the camera round it. Pinch to zoom.',
  shoot: "You're in range! Aim at the goal instead of a teammate and it's a shot. Go for the corners.",
  spin: 'Low on the ball lifts it, the top keeps it down and skidding, the sides bend it.',
  freekick: 'Free kick! Aim around the wall, then tap the side of the ball to curl it back in.',
  goal: "Get in! That's how it's done.",
  miss: "Don't worry about it. Every attack's a fresh chance.",
};

/** Which tips this match has already given (a new tutorial match starts afresh). */
const said = { match: -1, tips: new Set<TipId>(), aims: 0, contacts: 0, key: '', tip: null as TipId | null };

/** What the gaffer says now. Asking again about the same moment gives the same answer (React may
 * run the effect twice). */
function tipFor(): TipId | null {
  const s = useGame.getState();
  const b = s.setup.ball;
  const key = `${s.match?.plan.seed}:${s.match?.idx}:${s.phase}:${b.x.toFixed(3)},${b.z.toFixed(3)}:${s.power}:${s.yaw}`;
  if (key === said.key) return said.tip;
  const tip = pick();
  if (tip) said.tips.add(tip);
  said.key = key;
  said.tip = tip;
  return tip;
}

function pick(): TipId | null {
  const s = useGame.getState();
  const plan = s.match?.plan;
  if (!plan?.tutorial) return null;
  if (said.match !== plan.seed) {
    said.match = plan.seed;
    said.tips.clear();
    said.aims = 0;
    said.contacts = 0;
  }
  const first = (...ids: TipId[]) => ids.find((id) => !said.tips.has(id)) ?? null;
  switch (s.phase) {
    case 'aim': {
      said.aims++;
      if (s.setup.type === 'freekick') return first('freekick');
      if (live.play) {
        const b = s.setup.ball;
        if (said.tips.has('star') && Math.hypot(b.x, b.z) < 26) return first('shoot');
        return said.aims > 1 ? first('star', 'camera') : first('star');
      }
      return null;
    }
    case 'contact':
      said.contacts++;
      return said.contacts > 1 ? first('contact', 'spin') : first('contact');
    case 'live':
      return first('live');
    case 'celebrate':
      return first('goal');
    case 'summary':
      return said.tips.has('goal') ? null : first('miss');
    default:
      return null;
  }
}

/** The gaffer's speech bubble. */
export function Coach() {
  const phase = useGame((s) => s.phase);
  const tutorial = useGame((s) => !!s.match?.plan.tutorial);
  const [tip, setTip] = useState<TipId | null>(null);
  useEffect(() => {
    if (!tutorial) return setTip(null);
    const t = tipFor();
    setTip(t);
    // Results don't hang about.
    if (t === 'goal' || t === 'miss') {
      const id = setTimeout(() => setTip(null), 3200);
      return () => clearTimeout(id);
    }
  }, [phase, tutorial]);
  if (!tip) return null;
  return (
    <div className={`coach coach-${phase}`} key={tip}>
      <div className="coach-who">GAFFER</div>
      <div className="coach-text">{TIPS[tip]}</div>
    </div>
  );
}

/** Tutorial only: the sweet spot drawn on the close-up ball. */
export function SweetMarker() {
  const ref = useRef<HTMLDivElement>(null);
  const show = useGame((s) => s.phase === 'contact' && !!s.match?.plan.tutorial);
  useEffect(() => {
    if (!show) return;
    let raf = 0;
    const c = new THREE.Vector3();
    const up = new THREE.Vector3();
    const loop = () => {
      const el = ref.current;
      const cam = live.camera;
      const s = useGame.getState();
      if (el && cam) {
        const B = s.setup.ball;
        c.set(B.x, B.y, B.z);
        up.set(0, 1, 0).applyQuaternion(cam.quaternion);
        const sc = c.clone().project(cam);
        const se = c.clone().addScaledVector(up, BALL_R).project(cam);
        const r = el.parentElement!.getBoundingClientRect();
        const R = Math.abs(se.y - sc.y) * 0.5 * r.height;
        const px = ((sc.x + 1) / 2) * r.width + s.sweet.x * R;
        const py = ((1 - sc.y) / 2) * r.height - s.sweet.y * R;
        const d = Math.max(22, s.sweetR * 2 * R);
        el.style.transform = `translate(${px - d / 2}px, ${py - d / 2}px)`;
        el.style.width = el.style.height = `${d}px`;
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [show]);
  if (!show) return null;
  return <div ref={ref} className="sweet-marker" />;
}
