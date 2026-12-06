// The screenshot scenes behind ?shot=start|play|map|event|scan|win|end. Each one plays the
// real rules forward from a fresh sector, steered by an autopilot that picks the nearest
// uncharted body, flies to it and scans it, so every frame is a real moment of play and
// the same seed always gives the same frame. The cover stops mid-route with the drive
// lit; the map scene opens the star chart; the scan scene catches a channel mid-fill.
import { STEP } from './config.js';
import { EVENT_OVER, EVENT_SCAN, EVENT_WIN } from './world.js';
import { signalChoiceIsSafe } from './events.js';
import { SCREEN_MAP, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 5;
const SCAN_LIMIT_SECONDS = 300;
const WIN_LIMIT_SECONDS = 900;
const END_LIMIT_SECONDS = 300;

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
  // The staged captain strikes the resonance tuner when the marker crosses the
  // green, like a player who has read the hint line.
  const res = world.resonanceInfo();
  if (res && !res.attempted && Math.abs(res.marker - res.center) <= res.half * 0.7) {
    return world.step(STEP, { turn: 0, thrust: false, brake: false, scan: true, auto: true }, false);
  }
  // The staged captain answers signal events at once, taking the first trade that
  // leaves every gauge alive — the log then shows the choice like a real run's.
  if (state.pendingEvent) {
    const pick = signalChoiceIsSafe(state, state.pendingEvent, 0) ? 0 : 1;
    world.resolveEvent(pick);
  }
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
/** Fly the staged captain through the nearest Aether Gate once, so the frame's
 *  log and contracts show the transit like a real run's would. */
function rideGateOnce(world) {
  const state = world.state;
  if (state.gateTransits > 0 || state.gates.length !== 2) return;
  const gate = state.gates.reduce((a, b) => (
    Math.hypot(a.x - state.ship.x, a.y - state.ship.y) < Math.hypot(b.x - state.ship.x, b.y - state.ship.y) ? a : b
  ));
  for (let index = 0; index < 30 / STEP; index += 1) {
    if (state.pendingEvent) world.resolveEvent(signalChoiceIsSafe(state, state.pendingEvent, 0) ? 0 : 1);
    state.navTarget = { x: gate.x, y: gate.y };
    const events = world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false, auto: true }, false);
    if (state.gateTransits > 0 || (events & (EVENT_WIN | EVENT_OVER))) break;
  }
  state.navTarget = null;
}

/** Chase Comet Vesper down and skim it once, for the win frame's score line. */
function harvestCometOnce(world) {
  const state = world.state;
  if (state.comet.harvestCooldown > 0) return;
  for (let index = 0; index < 25 / STEP; index += 1) {
    if (state.pendingEvent) world.resolveEvent(signalChoiceIsSafe(state, state.pendingEvent, 0) ? 0 : 1);
    state.navTarget = { x: state.comet.x, y: state.comet.y };
    const events = world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false, auto: true }, false);
    if (state.comet.harvestCooldown > 0 || (events & (EVENT_WIN | EVENT_OVER))) break;
  }
  state.navTarget = null;
}

/** Survey until `count` bodies are charted (or the run ends). */
function surveyUntil(world, count) {
  for (let index = 0; index < WIN_LIMIT_SECONDS / STEP; index += 1) {
    if (world.state.charted >= count) return;
    const events = pilotStep(world, false);
    if (events & (EVENT_WIN | EVENT_OVER)) return;
  }
}

export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'map' && name !== 'event' && name !== 'scan' && name !== 'win' && name !== 'end') {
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
  if (name === 'event') {
    // Signal event: two bodies charted and the distress beacon awaiting the
    // captain's call, choice card up over the dimmed sector.
    surveyUntil(world, 2);
    return { screen: SCREEN_PLAY, best: world.state.score, scanReady: false };
  }
  if (name === 'scan') return stageScanShot(world);
  if (name === 'map') {
    // Star chart mid-survey: five bodies charted, route plotted to the next target.
    surveyUntil(world, 5);
    if (world.state.pendingEvent) world.resolveEvent(0);
    const target = pickTarget(world.state, false);
    world.state.navTarget = target === null ? null : { x: target.x, y: target.y };
    return { screen: SCREEN_MAP, best: world.state.score, scanReady: false };
  }
  if (name === 'win') {
    for (let index = 0; index < WIN_LIMIT_SECONDS / STEP; index += 1) {
      // Mid-survey detours a real captain would take: ride a gate, skim the comet.
      if (world.state.charted >= 5 && world.state.gateTransits === 0 && !world.state.scanning) rideGateOnce(world);
      if (world.state.charted >= 7 && world.state.comet.harvestCooldown <= 0 && !world.state.scanning) harvestCometOnce(world);
      const events = pilotStep(world, false);
      if (events & EVENT_WIN) break;
      if (events & EVENT_OVER) break;
    }
    const won = world.state.charted === world.state.totalBodies;
    return { screen: won ? SCREEN_WIN : SCREEN_PLAY, best: world.state.score, scanReady: false };
  }
  // Cover: five bodies charted, a gate transit ridden, then keep flying until the
  // drive is lit mid-route with a score popup still in the air, so the frame shows
  // thrust, exhaust trail, trajectory curve, route line, gates, comet, a rich log
  // and points landing all at once.
  surveyUntil(world, 5);
  if (world.state.pendingEvent) world.resolveEvent(signalChoiceIsSafe(world.state, world.state.pendingEvent, 0) ? 0 : 1);
  rideGateOnce(world);
  // Final leg: plot a course for the farthest uncharted body and stop mid-flight
  // at speed in open space — ship hero, drive lit, trajectory curve long.
  {
    const s = world.state;
    let far = null;
    let farD = -1;
    for (const b of s.bodies) {
      if (b.charted) continue;
      const d = Math.hypot(b.x - s.ship.x, b.y - s.ship.y);
      if (d > farD) { farD = d; far = b; }
    }
    if (far) s.navTarget = { x: far.x, y: far.y };
    for (let index = 0; index < 14 / STEP; index += 1) {
      if (s.pendingEvent) world.resolveEvent(signalChoiceIsSafe(s, s.pendingEvent, 0) ? 0 : 1);
      const res = world.resonanceInfo();
      const strike = res && !res.attempted && Math.abs(res.marker - res.center) <= res.half * 0.7;
      world.step(STEP, { turn: 0, thrust: false, brake: false, scan: !!strike, auto: true }, false);
      const clear = s.bodies.every((b) => Math.hypot(b.x - s.ship.x, b.y - s.ship.y) > b.radius + 88);
      const inFrame = s.ship.x > 210 && s.ship.x < 830 && s.ship.y > 205 && s.ship.y < 550;
      const fast = Math.hypot(s.ship.vx, s.ship.vy) > 78;
      if (index > 1.2 / STEP && s.ship.thrusting && s.navTarget && clear && inFrame && !s.scanning && fast) break;
      if (s.charted >= s.totalBodies) break;
    }
  }
  const near = world.nearestScannable();
  return {
    screen: SCREEN_PLAY,
    best: world.state.score,
    scanReady: near !== null && near.edge <= world.scanRange(),
  };
}

/** The scan scene: chart three bodies, then stop mid-channel on the next scan, so the
 * frame catches the progress arc, the beam and the last readout card together. */
export function stageScanShot(world) {
  world.reset();
  surveyUntil(world, 3);
  for (let index = 0; index < SCAN_LIMIT_SECONDS / STEP; index += 1) {
    pilotStep(world, false);
    const s = world.state;
    // Stop mid-channel with the ship itself in open space, not hidden behind a planet.
    const shipClear = s.bodies.every((b) => b === s.scanning || Math.hypot(b.x - s.ship.x, b.y - s.ship.y) > b.radius + 42);
    if (s.scanning && s.scanProgress > 0.5 && shipClear) break;
  }
  return {
    screen: SCREEN_PLAY,
    best: world.state.score,
    scanReady: true,
  };
}
