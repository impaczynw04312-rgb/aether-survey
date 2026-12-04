// The screenshot scenes behind ?shot=start|play|win|end. Each one plays the real rules
// forward from a fresh sector for a fixed number of steps, steered by an autopilot that
// picks the nearest uncharted body, flies to it and scans it, so the frame is what a real
// game looks like and the same seed always gives the same frame. The play scene aims for a
// ringed planet first, so the cover shows the ship mid-flight beside rings.
import { STEP } from './config.js';
import { EVENT_OVER, EVENT_SCAN, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 12;
const SCAN_MIN_SECONDS = 8;
const SCAN_LIMIT_SECONDS = 150;
const WIN_LIMIT_SECONDS = 900;
const END_LIMIT_SECONDS = 180;

/** The nearest uncharted body, preferring a ringed planet when `preferRinged` is set. */
function pickTarget(state, preferRinged) {
  let best = null;
  let bestD = Infinity;
  let ringed = null;
  let ringedD = Infinity;
  for (const body of state.bodies) {
    if (body.charted) continue;
    const d = Math.hypot(body.x - state.ship.x, body.y - state.ship.y);
    if (d < bestD) { bestD = d; best = body; }
    if (preferRinged && body.ring && d < ringedD) { ringedD = d; ringed = body; }
  }
  return ringed || best;
}

/** One autopilot step: retarget the nearest uncharted body and let the world fly there.
 * Low on fuel, it detours to a nearby fuel canister first. */
function pilotStep(world, preferRinged) {
  const state = world.state;
  if (state.fuel < 35) {
    let can = null;
    let canD = 520;
    for (const c of state.canisters) {
      if (!c.active) continue;
      const d = Math.hypot(c.x - state.ship.x, c.y - state.ship.y);
      if (d < canD) { canD = d; can = c; }
    }
    if (can !== null) {
      state.navTarget = { x: can.x, y: can.y };
      return world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false, auto: true }, false);
    }
  }
  const target = pickTarget(state, preferRinged);
  state.navTarget = target === null ? null : { x: target.x, y: target.y };
  return world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false, auto: true }, false);
}

/**
 * Set `world` to the named scene (start, play, scan, win or end; any other name is start)
 * and return the screen to draw over it, the best score to show, and whether the scan
 * button should look armed.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'scan' && name !== 'win' && name !== 'end') {
    // Title backdrop: the ship drifts slowly across the sector while the panel sits over it.
    world.state.ship.vx = 26;
    world.state.ship.vy = 10;
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false, auto: false }, true);
    }
    return { screen: SCREEN_TITLE, best: 0, scanReady: false };
  }
  if (name === 'end') {
    // A stranded surveyor: almost no fuel left, the autopilot burns the last of it.
    world.state.fuel = 5;
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      if (pilotStep(world, false) & EVENT_OVER) break;
    }
    return { screen: world.state.fuel <= 0 ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score, scanReady: false };
  }
  if (name === 'scan') return stageScanShot(world);
  if (name === 'win') {
    for (let index = 0; index < WIN_LIMIT_SECONDS / STEP; index += 1) {
      const events = pilotStep(world, false);
      if (events & EVENT_WIN) break;
      if (events & EVENT_OVER) break;
    }
    const won = world.state.charted === world.state.totalBodies;
    return { screen: won ? SCREEN_WIN : SCREEN_PLAY, best: world.state.score, scanReady: false };
  }
  // Play: 34 seconds of real surveying, ringed planet first.
  for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
    pilotStep(world, true);
  }
  const near = world.nearestScannable();
  return {
    screen: SCREEN_PLAY,
    best: world.state.score,
    scanReady: near !== null && near.edge <= 78,
  };
}

/** The scan scene: survey for at least 8 seconds, then stop on the very next scan, so the
 * frame catches the scan flash ring around the body with a growing discovery log. */
export function stageScanShot(world) {
  world.reset();
  for (let index = 0; index < SCAN_LIMIT_SECONDS / STEP; index += 1) {
    const events = pilotStep(world, false);
    if (index > SCAN_MIN_SECONDS / STEP && (events & EVENT_SCAN)) break;
  }
  const near = world.nearestScannable();
  return {
    screen: SCREEN_PLAY,
    best: world.state.score,
    scanReady: near !== null && near.edge <= 78,
  };
}
