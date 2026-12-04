// Match field + physics constants (ported 1:1 from the original OVERTIME engine).
export const W = 1600;
export const H = 900;

export const FIELD = { x: 150, y: 105, w: 1300, h: 690, r: 62, goalD: 100, goalH: 240 };

export const BALL_RADIUS = 25;
export const CAR_RADIUS = 20;
export const HUMAN_RADIUS = 22;

export const PHYS = {
  // human
  humanMax: 390,
  humanMaxBoost: 560,
  humanAcc: 610,
  humanDamp: 0.992,
  // ai
  aiMax: 330,
  aiAcc: 400,
  aiDamp: 0.984,
  aiTurnSlow: 2.25,
  aiTurnFast: 2.6,
  // boost
  boostDrain: 31,
  boostRegen: 10,
  boostMax: 100,
  // ball
  ballDamp: 0.992,
  ballRestitution: 0.82,
  ballMaxSpeed: 1100,
  // kickoff
  kickoffTime: 2.1,
  goalPause: 2.5,
  goalInset: 35,
};

export const DEFAULT_DURATION = 300; // seconds of regulation

export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
