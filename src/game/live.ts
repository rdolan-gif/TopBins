// Per-frame mutable state shared between the Director, the 3D scene and DOM widgets.
// Deliberately NOT in Zustand: it changes every frame and must not trigger React renders.

export interface NetHit {
  x: number;
  y: number;
  z: number;
  s: number;
  t0: number; // clock time
}

export const live = {
  clock: 0, // wall-clock seconds since start
  meter: 0, // power meter 0..1
  meterT: 0,
  runT: 0, // run-up timer
  t: 0, // playback time into the shot record
  timeScale: 1,
  evIdx: 0,
  revealed: false,
  endWait: 0,
  replay: false,
  shake: 0,
  excite: 0.15, // crowd excitement 0..1
  netHits: [] as NetHit[],
  confettiAt: -1, // clock time confetti burst started
  flash: 0,
  aimDirty: true,
  aimT: 0, // seconds spent lining it up (open play: the defenders keep coming)
  tapT: -1, // header/volley: when you tapped (sim time)
  celebT: 0, // celebration clock
  camera: null as import('three').PerspectiveCamera | null, // for turning touches into the world
  // Drag controls: the pull-back in progress (the arrow and its power read these every frame).
  pulling: false,
  pullYaw: 0,
  pullPower: 0,
  // After receiving a pass, your man carries it a few metres before you get control.
  dribbleFrom: null as { x: number; z: number } | null,
  dribbleT: 0,
  // ...and the rest of the players glide from where they were to their spots for the next touch.
  glideFrom: null as Map<number, { x: number; z: number }> | null,
  // Open play: the match engine for this chance (mutated in place every frame).
  play: null as import('../sim/play').PlayState | null,
  playEv: 0, // how many of its events the HUD has shown
  playMsg: null as { text: string; at: number } | null,
  goalAt: -1, // clock time of the last goal (boards, frame glow, objective panel)
  replayAngle: 0, // which camera the looping replay is on
  // The Rewind booster: the match as it was at your last decision in open play.
  rewindSnap: null as { play: import('../sim/play').PlayState; setup: import('../sim/shot').ShotSetup; cast: unknown; passage: unknown } | null,
  // Looking around while you pick your pass: an orbit around the ball (reset each decision) and a zoom
  // (kept for the match; <1 is closer).
  camOrbit: { yaw: 0, tilt: 0 },
  camZoom: 1,
  camUser: false, // a finger is panning/pinching right now: follow it tightly
};

export const RUNUP = 0.85;
export const DRIBBLE = 0.8; // seconds
