// World units are metres and seconds.
// Coordinate frame: goal line is z = 0, the pitch extends toward +z, x is across the goal
// (+x is to the right when looking at the goal from the pitch), y is up.

// Gravity is a touch above real so the ball feels heavy and driven, not floaty.
export const G = 11.2;
// Stylised: ~35% bigger than a real ball so it reads on a phone.
export const BALL_R = 0.15;

/** Fixed simulation step. Small enough that a 34 m/s ball can't tunnel through a post. */
export const DT = 1 / 480;
/** Recorded playback rate. */
export const REC_FPS = 60;
export const STEPS_PER_FRAME = Math.round(1 / DT / REC_FPS);

// Aerodynamics (folded into per-mass coefficients).
// drag accel   = -K_DRAG * |v| * v           (Cd ~0.25, rho 1.2, A 0.038, m 0.43)
// magnus accel =  K_MAGNUS * (w x v)
export const K_DRAG = 0.0118;
export const K_MAGNUS = 0.0052;
/** Spin decay per second (fraction). */
export const SPIN_DECAY = 0.08;

// Knuckle: low spin + high speed => unstable wobble.
export const KNUCKLE_MAX_SPIN = 9; // rad/s
export const KNUCKLE_MIN_SPEED = 21; // m/s
export const KNUCKLE_ACCEL = 5.5; // m/s^2 at full effect

// Ground contact.
export const GROUND_RESTITUTION = 0.48;
export const GROUND_FRICTION = 0.78; // tangential speed kept per bounce
export const ROLL_DECEL = 1.4; // m/s^2 while rolling

// Goal.
export const GOAL_HALF_W = 3.66; // inner edge of the posts
export const GOAL_H = 2.44; // underside of the crossbar
export const POST_R = 0.06;
export const POST_X = GOAL_HALF_W + POST_R; // post centre line
export const BAR_Y = GOAL_H + POST_R; // crossbar centre line
export const NET_DEPTH = 2.0;
export const POST_RESTITUTION = 0.68;

// Top-bins zone (crossing point on the goal line).
export const TOPBINS_X = 2.7;
export const TOPBINS_Y = 1.55;
export const SCREAMER_DIST = 26;

// Wall.
export const WALL_DIST = 9.15;
export const WALL_HALF_W = 0.25;
export const WALL_HEIGHT = 1.86;
export const WALL_HALF_D = 0.15;
export const WALL_SPACING = 0.52;
export const WALL_RESTITUTION = 0.32;

// Keeper.
export const KEEPER_Z = 0.55;
export const KEEPER_BODY_R = 0.24;
export const KEEPER_HAND_R = 0.27;
export const KEEPER_STAND_R = 0.34;
