// The game's rules and state, with no drawing and no browser in it: the survey ship, the
// seeded sector (a sun, six planets, three anomalies, crystals and fuel canisters), scanning,
// the discovery log, fuel, score and the win/lose conditions. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react without the world knowing
// about screens or sound. The sector is rebuilt from the same seed on every reset, so a
// fresh game — and every staged screenshot — always plays the same sector.
import {
  ANOMALY_SCORE, CRYSTAL_VALUE, FIELD, FUEL_START, FUEL_BONUS_PER_UNIT, LOG_PANEL,
  PLANET_SCORE, SCAN_RANGE, SHIP,
} from './config.js';
import { createRandom } from './random.js';

export const EVENT_SCAN = 1;
export const EVENT_CRYSTAL = 2;
export const EVENT_CANISTER = 4;
export const EVENT_WIN = 8;
export const EVENT_OVER = 16;
export const EVENT_LOW_FUEL = 32;

const SUN = { x: 560, y: 340, radius: 46 };

const PLANET_DEFS = [
  { name: 'Virelia', kind: 'desert world', base: '#c98a4b', light: '#eec084', dark: '#7a4e22', ring: false, r: 34 },
  { name: 'Kessho', kind: 'ice world', base: '#a8d8f0', light: '#eef8ff', dark: '#5d8aa8', ring: true, r: 30 },
  { name: 'Talmar', kind: 'jungle world', base: '#4f9e58', light: '#8fd694', dark: '#245c2e', ring: false, r: 38 },
  { name: 'Ostryn', kind: 'volcanic world', base: '#a84a34', light: '#ff9a66', dark: '#571d10', ring: false, r: 28 },
  { name: 'Pyralis', kind: 'gas giant', base: '#d8a05c', light: '#f6dd9e', dark: '#8a5c26', ring: true, r: 52 },
  { name: 'Nerev', kind: 'ocean world', base: '#3c7ab8', light: '#8fc4ee', dark: '#1d4266', ring: false, r: 36 },
];

const ANOMALY_DEFS = [
  { name: 'The Whisper Nebula', kind: 'anomaly', desc: 'a violet cloud that hums on the long-range band', color: '#b678f2', r: 22 },
  { name: 'Derelict Ark', kind: 'anomaly', desc: 'a silent generation ship, dark for three centuries', color: '#d8c98a', r: 20 },
  { name: 'Aether Rift', kind: 'anomaly', desc: 'a tear in space, leaking raw Aether light', color: '#4de8d2', r: 24 },
];

const CRYSTAL_COUNT = 22;
const CANISTER_COUNT = 4;
const STAR_COUNT = 210;
const NEBULA_COUNT = 5;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function createWorld(seed) {
  const state = {
    seed,
    ship: { x: 0, y: 0, vx: 0, vy: 0, angle: 0, thrusting: false },
    bodies: [],
    crystals: [],
    canisters: [],
    stars: [],
    nebulas: [],
    fuel: FUEL_START,
    crystalsCollected: 0,
    score: 0,
    charted: 0,
    totalBodies: PLANET_DEFS.length + ANOMALY_DEFS.length,
    elapsed: 0,
    scanCooldown: 0,
    scanFlash: 0,
    scanTarget: null,
    lowFuelWarned: false,
    log: [],
    navTarget: null,
    message: '',
    messageTimer: 0,
  };

  function log(text, kind) {
    state.log.push({ text, kind: kind || 'info' });
    if (state.log.length > 40) state.log.shift();
  }

  function placeBody(random, minR, maxR, minGap, bottomPad) {
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const radius = minR + random() * (maxR - minR);
      const x = SUN.x + Math.cos(angle) * radius;
      const y = SUN.y + Math.sin(angle) * radius * 0.82;
      if (x < 70 || x > 920 || y < 110 || y > FIELD.height - (bottomPad || 60)) continue;
      if (dist(x, y, SUN.x, SUN.y) < SUN.radius + 90) continue;
      // Never spawn a body within scan range of the ship's berth: the first scan must be earned.
      if (dist(x, y, 150, 380) < 190) continue;
      let ok = true;
      for (const b of state.bodies) {
        if (dist(x, y, b.x, b.y) < b.radius + minGap) { ok = false; break; }
      }
      if (ok) return { x, y };
    }
    return { x: 200 + random() * 600, y: 150 + random() * 450 };
  }

  function buildSector() {
    const random = createRandom(seed);
    state.bodies = [];
    state.crystals = [];
    state.canisters = [];
    state.stars = [];
    state.nebulas = [];
    for (let i = 0; i < STAR_COUNT; i += 1) {
      state.stars.push({
        x: random() * FIELD.width,
        y: random() * FIELD.height,
        r: 0.5 + random() * 1.4,
        tw: random() * Math.PI * 2,
        bright: 0.35 + random() * 0.65,
      });
    }
    const nebColors = ['#3a2a6e', '#123a4e', '#4e1a3a', '#1a3a2a', '#2a1a5e'];
    for (let i = 0; i < NEBULA_COUNT; i += 1) {
      state.nebulas.push({
        x: 80 + random() * 820,
        y: 100 + random() * 520,
        r: 120 + random() * 180,
        color: nebColors[i % nebColors.length],
      });
    }
    for (const def of PLANET_DEFS) {
      const pos = placeBody(random, 190, 480, 140, def.r + 44);
      state.bodies.push({
        kind: 'planet', name: def.name, type: def.kind, base: def.base, light: def.light,
        dark: def.dark, ring: def.ring, radius: def.r, x: pos.x, y: pos.y,
        charted: false, band: random() * Math.PI * 2, bandSeed: random(),
      });
    }
    for (const def of ANOMALY_DEFS) {
      const pos = placeBody(random, 200, 470, 120, def.r + 46);
      state.bodies.push({
        kind: 'anomaly', name: def.name, type: def.kind, desc: def.desc, color: def.color,
        radius: def.r, x: pos.x, y: pos.y, charted: false, phase: random() * Math.PI * 2,
      });
    }
    for (let i = 0; i < CRYSTAL_COUNT; i += 1) {
      let x = 0;
      let y = 0;
      for (let attempt = 0; attempt < 40; attempt += 1) {
        x = 60 + random() * 860;
        y = 100 + random() * 560;
        let ok = dist(x, y, SUN.x, SUN.y) > SUN.radius + 40;
        for (const b of state.bodies) {
          if (dist(x, y, b.x, b.y) < b.radius + 34) { ok = false; break; }
        }
        if (ok) break;
      }
      state.crystals.push({ x, y, active: true, phase: random() * Math.PI * 2 });
    }
    for (let i = 0; i < CANISTER_COUNT; i += 1) {
      let x = 0;
      let y = 0;
      for (let attempt = 0; attempt < 40; attempt += 1) {
        x = 80 + random() * 820;
        y = 110 + random() * 540;
        let ok = dist(x, y, SUN.x, SUN.y) > SUN.radius + 40;
        for (const b of state.bodies) {
          if (dist(x, y, b.x, b.y) < b.radius + 34) { ok = false; break; }
        }
        if (ok) break;
      }
      state.canisters.push({ x, y, active: true, phase: random() * Math.PI * 2 });
    }
  }

  function reset() {
    buildSector();
    state.ship.x = 150;
    state.ship.y = 380;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.angle = -0.5;
    state.ship.thrusting = false;
    state.fuel = FUEL_START;
    state.crystalsCollected = 0;
    state.score = 0;
    state.charted = 0;
    state.elapsed = 0;
    state.scanCooldown = 0;
    state.scanFlash = 0;
    state.scanTarget = null;
    state.lowFuelWarned = false;
    state.log = [];
    state.navTarget = null;
    state.message = '';
    state.messageTimer = 0;
    log('Survey launched. Sector Aether-7: 6 planets, 3 anomalies.', 'info');
    log('Scan every body before the fuel runs out.', 'info');
  }

  function nearestScannable() {
    let best = null;
    let bestD = Infinity;
    for (const b of state.bodies) {
      if (b.charted) continue;
      const d = dist(state.ship.x, state.ship.y, b.x, b.y) - b.radius;
      if (d < bestD) { bestD = d; best = b; }
    }
    return best === null ? null : { body: best, edge: bestD };
  }

  function tryScan() {
    if (state.scanCooldown > 0 || state.fuel <= 0) return 0;
    const found = nearestScannable();
    if (found === null || found.edge > SCAN_RANGE) {
      state.message = 'Nothing in scan range — fly closer to a planet or anomaly.';
      state.messageTimer = 2;
      return 0;
    }
    const body = found.body;
    body.charted = true;
    state.charted += 1;
    state.fuel = Math.max(0, state.fuel - SHIP.scanFuel);
    state.scanCooldown = 0.6;
    state.scanFlash = 0.9;
    state.scanTarget = body;
    let gained = 0;
    if (body.kind === 'planet') {
      gained = PLANET_SCORE;
      log(`Charted ${body.name} — ${body.type}. +${gained} pts`, 'planet');
    } else {
      gained = ANOMALY_SCORE;
      log(`Charted ${body.name} — ${body.desc}. +${gained} pts`, 'anomaly');
    }
    state.score += gained;
    if (state.charted === state.totalBodies) {
      state.score += Math.round(state.fuel) * FUEL_BONUS_PER_UNIT;
      log(`Survey complete! Fuel bonus +${Math.round(state.fuel) * FUEL_BONUS_PER_UNIT} pts`, 'win');
      return EVENT_SCAN | EVENT_WIN;
    }
    return EVENT_SCAN;
  }

  /**
   * One fixed step. `ctl` is { turn (-1..1), thrust (bool), brake (bool), scan (bool),
   * auto (bool: autopilot toward navTarget) }. With `harmless` set (the title screen's
   * backdrop) the ship drifts and crystals sparkle, but nothing is collected or scanned.
   */
  function step(dt, ctl, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.scanCooldown > 0) state.scanCooldown = Math.max(0, state.scanCooldown - dt);
    if (state.scanFlash > 0) state.scanFlash = Math.max(0, state.scanFlash - dt);
    if (state.messageTimer > 0) state.messageTimer = Math.max(0, state.messageTimer - dt);
    const ship = state.ship;

    // Autopilot: steer toward the nav target, thrust when lined up, scan when in range.
    let turn = ctl.turn || 0;
    let thrust = !!ctl.thrust;
    if (ctl.auto && state.navTarget && !harmless) {
      const dx = state.navTarget.x - ship.x;
      const dy = state.navTarget.y - ship.y;
      const d = Math.hypot(dx, dy);
      const want = Math.atan2(dy, dx);
      const diff = angleDiff(want, ship.angle);
      turn = Math.abs(diff) > 0.08 ? Math.sign(diff) : 0;
      thrust = Math.abs(diff) < 0.7 && d > 42;
      if (d <= 42) state.navTarget = null;
      const near = nearestScannable();
      if (near && near.edge <= SCAN_RANGE) events |= tryScan();
    }

    ship.angle += turn * SHIP.turnSpeed * dt;
    if (ctl.brake) {
      ship.vx *= Math.max(0, 1 - 3.2 * dt);
      ship.vy *= Math.max(0, 1 - 3.2 * dt);
    }
    ship.thrusting = false;
    if (thrust && state.fuel > 0 && !harmless) {
      ship.vx += Math.cos(ship.angle) * SHIP.accel * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.accel * dt;
      state.fuel = Math.max(0, state.fuel - SHIP.fuelPerSecond * dt);
      ship.thrusting = true;
      if (state.fuel <= 0) events |= EVENT_OVER;
    }
    if (ctl.scan && !harmless) events |= tryScan();

    // Gentle drag and a speed cap.
    ship.vx *= Math.max(0, 1 - SHIP.drag * dt);
    ship.vy *= Math.max(0, 1 - SHIP.drag * dt);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    // Bounce softly off the sun and the planets; the log panel's edge is a wall too.
    const keepOut = [{ x: SUN.x, y: SUN.y, r: SUN.radius + SHIP.radius }];
    for (const b of state.bodies) keepOut.push({ x: b.x, y: b.y, r: b.radius + SHIP.radius });
    for (const o of keepOut) {
      const d = dist(ship.x, ship.y, o.x, o.y);
      if (d < o.r && d > 0.01) {
        const nx = (ship.x - o.x) / d;
        const ny = (ship.y - o.y) / d;
        ship.x = o.x + nx * o.r;
        ship.y = o.y + ny * o.r;
        const dot = ship.vx * nx + ship.vy * ny;
        if (dot < 0) {
          ship.vx -= 1.6 * dot * nx;
          ship.vy -= 1.6 * dot * ny;
        }
      }
    }
    ship.x = Math.min(LOG_PANEL.x - SHIP.radius - 2, Math.max(SHIP.radius + 2, ship.x));
    ship.y = Math.min(FIELD.height - SHIP.radius - 2, Math.max(64 + SHIP.radius, ship.y));

    if (!harmless) {
      for (const c of state.crystals) {
        if (!c.active) continue;
        if (dist(ship.x, ship.y, c.x, c.y) < SHIP.radius + 12) {
          c.active = false;
          state.crystalsCollected += 1;
          state.score += CRYSTAL_VALUE;
          log(`Aether crystal secured (+${CRYSTAL_VALUE} pts, ${state.crystalsCollected} total)`, 'crystal');
          events |= EVENT_CRYSTAL;
        }
      }
      for (const c of state.canisters) {
        if (!c.active) continue;
        // A generous scoop radius: the autopilot calls a canister "reached" at 42 px, so
        // the pickup must trigger from at least that far, or the ship parks beside it.
        if (dist(ship.x, ship.y, c.x, c.y) < 46) {
          c.active = false;
          state.fuel = Math.min(FUEL_START, state.fuel + 25);
          log('Fuel canister recovered (+25 fuel)', 'info');
          events |= EVENT_CANISTER;
        }
      }
      if (state.fuel <= 20 && !state.lowFuelWarned) {
        state.lowFuelWarned = true;
        log('Warning: fuel low. Finish the survey soon.', 'warn');
        events |= EVENT_LOW_FUEL;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step, tryScan, nearestScannable, SUN, log };
}
