// Canyon Run: every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends
// on the screen size. The jet flies down a sunset canyon: a corridor of gates ahead, a
// glowing ring on every third gate, 12 rings to clear the canyon.

export const FIELD = { width: 1280, height: 720, horizonY: 300 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How far ahead, in world units, the canyon is drawn. */
export const VIEW_DEPTH = 700;
/** How many tunnel slices are drawn between the horizon and the jet. */
export const SLICES = 26;
/** Distance, in world units, between one canyon gate and the next. */
export const NODE_SPACING = 60;
/** How many gates are kept ahead of the jet at any time. */
export const NODES_AHEAD = 16;

export const JET = {
  /** Normalised lateral speed (cross-section units per second). */
  lateral: 1.6,
  /** Normalised vertical speed. */
  vertical: 1.3,
  /** Cruise speed in world units per second, and afterburner speed. */
  cruise: 90,
  boost: 150,
  /** How fast the speed chases its target. */
  accel: 120,
  invulnerable: 1.5,
};

export const LIVES = 3;
/** Rings in the canyon: threading the twelfth ends the run. */
export const RINGS_TOTAL = 12;
/** Every fourth gate carries a ring. */
export const RING_EVERY = 4;

export const RING = {
  /** Ring radius in cross-section units (shrinks a little as the canyon tightens). */
  radius: 0.3,
  radiusPerLevel: 0.01,
  minRadius: 0.22,
  points: 100,
  /** Bonus for clearing the canyon, plus this per ring threaded. */
  clearBonus: 250,
  clearPerRing: 50,
};

/** How many rings must be threaded for the run to count as cleared. */
export const CLEAR_MIN_RINGS = 10;

export const WALL = {
  /** The jet must stay this far inside the gap, in cross-section units. */
  margin: 0.06,
};

/** Seconds of play per level, and the last level: the gap stops tightening there. */
export const LEVEL = { seconds: 14, max: 8 };

export const PALETTE = {
  backdrop: '#160a24',
  skyTop: '#1a1033',
  skyMid: '#7b2d5e',
  skyLow: '#ff7e3d',
  horizon: '#ffc46b',
  sun: '#ffd27a',
  sunCore: '#fff3c4',
  mesaFar: '#4a2547',
  mesaNear: '#33203a',
  rockFar: '#6b3a26',
  rockMid: '#7d4527',
  rockNear: '#93522c',
  rockEdge: '#c98a4b',
  floorFar: '#8a5a30',
  floorNear: '#c98a4b',
  floorLine: '#ffe9b0',
  ring: '#ffd94d',
  ringHot: '#fff3c4',
  ringGlow: '#ff9d2e',
  jetBody: '#232a38',
  jetRim: '#ffb37a',
  jetGlass: '#8ef7d0',
  flame: '#ffb13d',
  flameCore: '#fff3c4',
  hud: '#8ef7d0',
  hudDim: '#5fb89a',
  text: '#fff3e0',
  muted: '#e8b98a',
  panel: '#1d1226',
  danger: '#ff5a4d',
  gold: '#ffd94d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'canyon-run.best';
