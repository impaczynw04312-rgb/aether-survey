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
  accel: 205,
  maxSpeed: 128,
  drag: 0.85,
  turnSpeed: 2.9,
  /** Fuel burned per second of main thrust. */
  fuelPerSecond: 5.6,
  /** Fuel burned by one scan. */
  scanFuel: 5,
  /** Seconds a scan must channel in range before the body is charted. */
  scanSeconds: 2.1,
  /** Fuel burned by one second of autopilot thrust (same as manual thrust). */
  autoFuelPerSecond: 2.6,
};

export const FUEL_START = 100;
export const OXYGEN_START = 100;
/** Oxygen drains slowly even while drifting, so a route is a time decision too. */
export const OXYGEN_PER_SECOND = 0.9;
export const HULL_START = 100;
export const SCAN_RANGE = 86;
/** Long-range scanner upgrade (chart 3 bodies): scan from further away. */
export const SCAN_RANGE_UPGRADED = 128;
export const CRYSTAL_VALUE = 25;
export const PLANET_SCORE = 100;
export const ANOMALY_SCORE = 150;
export const FUEL_BONUS_PER_UNIT = 10;
/** Charting this many bodies unlocks each ship upgrade, in order. */
export const UPGRADE_AT = [3, 6];

export const LOG_PANEL = { x: 968, width: 312, top: 64, maxEntries: 6 };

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
  oxygen: '#5ec8ff',
  hull: '#b8e986',
  contract: '#ff9de2',
  route: '#ffd67e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'aether-survey.best';
