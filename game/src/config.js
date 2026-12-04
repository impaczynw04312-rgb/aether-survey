// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.
// The right 300 px are the discovery-log panel: planets and anomalies are placed left of it.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The seed that makes every fresh game — and every staged screenshot — the same sector. */
export const DEFAULT_SEED = 20261204;

export const SHIP = {
  radius: 13,
  accel: 280,
  maxSpeed: 210,
  drag: 1.1,
  turnSpeed: 3.2,
  /** Fuel burned per second of main thrust. */
  fuelPerSecond: 3.4,
  /** Fuel burned by one scan. */
  scanFuel: 4,
  /** Fuel burned by one second of autopilot thrust (same as manual thrust). */
  autoFuelPerSecond: 2.6,
};

export const FUEL_START = 100;
export const SCAN_RANGE = 78;
export const CRYSTAL_VALUE = 25;
export const PLANET_SCORE = 100;
export const ANOMALY_SCORE = 150;
export const FUEL_BONUS_PER_UNIT = 10;

export const LOG_PANEL = { x: 968, width: 312, top: 64, maxEntries: 7 };

export const PALETTE = {
  backdrop: '#05070f',
  skyTop: '#0a1030',
  skyBottom: '#04050c',
  panel: 'rgba(10, 16, 34, 0.82)',
  panelBorder: '#2a3a66',
  text: '#eef1f5',
  muted: '#9aa7c4',
  dim: '#6b7894',
  fuel: '#ffb347',
  fuelLow: '#ff5a4e',
  crystal: '#4de8d2',
  gold: '#f2c94c',
  accent: '#7fb2ff',
  danger: '#ff5a4e',
  scan: '#7CFC9A',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'aether-survey.best';
