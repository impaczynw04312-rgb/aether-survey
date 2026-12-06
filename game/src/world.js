// The game's rules and state, with no drawing and no browser in it: the survey ship, the
// seeded sector (a sun, six planets, three anomalies, crystals and fuel canisters), scanning
// with a resonance timing bonus, signal-event choices, survey streaks, corona fuel-scooping,
// boost, a wormhole gate pair, gravity wells with a predicted trajectory, and a comet whose
// tail can be harvested for oxygen,
// the discovery log, fuel, score and the win/lose conditions. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react without the world knowing
// about screens or sound. The sector is rebuilt from the same seed on every reset, so a
// fresh game — and every staged screenshot — always plays the same sector.
import {
  ANOMALY_SCORE, CRYSTAL_VALUE, FIELD, FUEL_START, FUEL_BONUS_PER_UNIT, HULL_START, LOG_PANEL,
  OXYGEN_PER_SECOND, OXYGEN_START, PLANET_SCORE, SCAN_RANGE, SCAN_RANGE_UPGRADED, SHIP, UPGRADE_AT,
} from './config.js';
import { createRandom } from './random.js';
import { applySignalChoice, signalEventAt } from './events.js';

export const EVENT_SCAN = 1;
export const EVENT_CRYSTAL = 2;
export const EVENT_CANISTER = 4;
export const EVENT_WIN = 8;
export const EVENT_OVER = 16;
export const EVENT_LOW_FUEL = 32;
export const EVENT_SIGNAL = 64;
export const EVENT_GATE = 128;
export const EVENT_COMET = 256;
export const EVENT_RESONANCE = 512;

const SUN = { x: 560, y: 340, radius: 46 };

const PLANET_DEFS = [
  { name: 'Virelia', kind: 'desert world', base: '#c98a4b', light: '#eec084', dark: '#7a4e22', ring: false, r: 34, temp: '41°C', grav: '0.8g', atmo: 'thin CO₂', yield: 'silica dunes', moon: false },
  { name: 'Kessho', kind: 'ice world', base: '#a8d8f0', light: '#eef8ff', dark: '#5d8aa8', ring: true, r: 30, temp: '−84°C', grav: '0.6g', atmo: 'nitrogen frost', yield: 'water ice +14 O₂', moon: true },
  { name: 'Talmar', kind: 'jungle world', base: '#4f9e58', light: '#8fd694', dark: '#245c2e', ring: false, r: 38, temp: '27°C', grav: '1.0g', atmo: 'oxygen-rich', yield: 'canopy O₂ +20', moon: false },
  { name: 'Ostryn', kind: 'volcanic world', base: '#a84a34', light: '#ff9a66', dark: '#571d10', ring: false, r: 28, temp: '612°C', grav: '1.2g', atmo: 'sulphur ash', yield: 'obsidian + Aether', moon: false },
  { name: 'Pyralis', kind: 'gas giant', base: '#d8a05c', light: '#f6dd9e', dark: '#8a5c26', ring: true, r: 52, temp: '−108°C', grav: '2.4g', atmo: 'hydrogen storms', yield: 'helium-3 +16 fuel', moon: true },
  { name: 'Nerev', kind: 'ocean world', base: '#3c7ab8', light: '#8fc4ee', dark: '#1d4266', ring: false, r: 36, temp: '14°C', grav: '0.9g', atmo: 'sea-spray O₂', yield: 'plankton O₂ +20', moon: true },
];

const ANOMALY_DEFS = [
  { name: 'The Whisper Nebula', kind: 'anomaly', desc: 'a violet cloud that hums on the long-range band', color: '#b678f2', r: 22, temp: 'signal 1420 MHz', grav: '—', atmo: 'ionised gas', yield: 'star-map fragment' },
  { name: 'Derelict Ark', kind: 'anomaly', desc: 'a silent generation ship, dark for three centuries', color: '#d8c98a', r: 20, temp: 'hull −12°C', grav: '0.0g', atmo: 'sealed decks', yield: 'salvage: hull +25' },
  { name: 'Aether Rift', kind: 'anomaly', desc: 'a tear in space, leaking raw Aether light', color: '#4de8d2', r: 24, temp: 'radiant', grav: 'tidal shear', atmo: 'raw Aether', yield: 'Aether surge +3 ◆' },
];

/** Side contracts: each pays out once and nudges the next route decision. */
const CONTRACT_DEFS = [
  { id: 'giant', text: 'Chart the gas giant Pyralis', reward: '+150 pts · +16 fuel' },
  { id: 'aether5', text: 'Collect 5 Aether crystals', reward: '+120 pts' },
  { id: 'anomalies', text: 'Chart all 3 anomalies', reward: '+200 pts · hull +25' },
  { id: 'gate', text: 'Ride an Aether Gate', reward: '+100 pts · cross the sector free' },
];

const CRYSTAL_COUNT = 15;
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
    ship: { x: 0, y: 0, vx: 0, vy: 0, angle: 0, thrusting: false, boosting: false, bank: 0 },
    bodies: [],
    crystals: [],
    canisters: [],
    stars: [],
    nebulas: [],
    asteroids: [],
    particles: [],
    contracts: [],
    gates: [],
    gateCooldown: 0,
    gateTransits: 0,
    comet: { x: 0, y: 0, vx: 0, vy: 0, harvestCooldown: 0 },
    shake: 0,
    flash: 0,
    resonanceAttempted: false,
    resonanceResult: '',
    pendingEvent: null,
    eventsSeen: [],
    popups: [],
    streak: 0,
    lastChartAt: -999,
    scooping: false,
    scoreParts: { bodies: 0, crystals: 0, contracts: 0, streak: 0, events: 0, gates: 0, resonance: 0, comet: 0, fuelBonus: 0 },
    fuel: FUEL_START,
    oxygen: OXYGEN_START,
    hull: HULL_START,
    upgrades: [],
    lastScan: null,
    hazard: '',
    crystalsCollected: 0,
    score: 0,
    charted: 0,
    totalBodies: PLANET_DEFS.length + ANOMALY_DEFS.length,
    elapsed: 0,
    scanCooldown: 0,
    scanFlash: 0,
    scanTarget: null,
    scanning: null,
    scanProgress: 0,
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
        r: 0.5 + random() * 1.7,
        tw: random() * Math.PI * 2,
        bright: 0.35 + random() * 0.65,
        layer: i % 3,
        tint: ['#ffffff', '#cfe4ff', '#ffe9c4'][i % 3],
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
        temp: def.temp, grav: def.grav, atmo: def.atmo, yield: def.yield, moon: def.moon,
        moonPhase: 0,
      });
    }
    for (const def of ANOMALY_DEFS) {
      const pos = placeBody(random, 200, 470, 120, def.r + 46);
      state.bodies.push({
        kind: 'anomaly', name: def.name, type: def.kind, desc: def.desc, color: def.color,
        radius: def.r, x: pos.x, y: pos.y, charted: false, phase: random() * Math.PI * 2,
        temp: def.temp, grav: def.grav, atmo: def.atmo, yield: def.yield,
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
    // Asteroid belt last, so its dice never move the planets. It bites the hull.
    state.asteroids = [];
    for (let i = 0; i < 17; i += 1) {
      const a = random() * Math.PI * 2;
      const rr = 300 + random() * 90;
      state.asteroids.push({
        x: SUN.x + Math.cos(a) * rr, y: SUN.y + Math.sin(a) * rr * 0.72,
        r: 3.5 + random() * 6.5, rot: random() * Math.PI * 2, spin: (random() - 0.5) * 0.8,
        seed: random(),
      });
    }
    // Extra faint stars last, so their dice never move anything placed above.
    for (let i = 0; i < 130; i += 1) {
      state.stars.push({
        x: random() * FIELD.width,
        y: random() * FIELD.height,
        r: 0.4 + random() * 1.1,
        tw: random() * Math.PI * 2,
        bright: 0.25 + random() * 0.55,
        layer: i % 3,
        tint: ['#ffffff', '#cfe4ff', '#ffe9c4', '#ffc4e0'][i % 4],
      });
    }
    // The Aether Gates: a wormhole pair on opposite sides of the sector. Fly into
    // one and exit its twin with your velocity kept — the free crossing that makes
    // route-planning a real choice. Placed last, clear of every body and the sun.
    state.gates = [];
    const gateDefs = [
      { name: 'Gate Vesper', color: '#b678f2', zone: { x0: 90, x1: 330, y0: 120, y1: 300 } },
      { name: 'Gate Ember', color: '#4de8d2', zone: { x0: 640, x1: 890, y0: 430, y1: 620 } },
    ];
    for (const def of gateDefs) {
      let placed = null;
      for (let attempt = 0; attempt < 80 && placed === null; attempt += 1) {
        const x = def.zone.x0 + random() * (def.zone.x1 - def.zone.x0);
        const y = def.zone.y0 + random() * (def.zone.y1 - def.zone.y0);
        if (dist(x, y, SUN.x, SUN.y) < 190) continue;
        if (dist(x, y, 150, 380) < 150) continue;
        let ok = true;
        for (const b of state.bodies) {
          if (dist(x, y, b.x, b.y) < b.radius + 95) { ok = false; break; }
        }
        if (ok) placed = { x, y };
      }
      if (placed === null) placed = { x: (def.zone.x0 + def.zone.x1) / 2, y: (def.zone.y0 + def.zone.y1) / 2 };
      state.gates.push({ name: def.name, color: def.color, x: placed.x, y: placed.y, radius: 26 });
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
    state.ship.boosting = false;
    state.ship.bank = 0;
    state.fuel = FUEL_START;
    state.oxygen = OXYGEN_START;
    state.hull = HULL_START;
    state.upgrades = [];
    state.lastScan = null;
    state.hazard = '';
    state.particles = [];
    state.contracts = CONTRACT_DEFS.map((c) => ({ ...c, done: false }));
    state.pendingEvent = null;
    state.eventsSeen = [];
    state.popups = [];
    state.streak = 0;
    state.lastChartAt = -999;
    state.scooping = false;
    state.scoreParts = { bodies: 0, crystals: 0, contracts: 0, streak: 0, events: 0, gates: 0, resonance: 0, comet: 0, fuelBonus: 0 };
    state.gateCooldown = 0;
    state.gateTransits = 0;
    state.comet.harvestCooldown = 0;
    state.shake = 0;
    state.flash = 0;
    state.resonanceAttempted = false;
    state.resonanceResult = '';
    state.crystalsCollected = 0;
    state.score = 0;
    state.charted = 0;
    state.elapsed = 0;
    state.scanCooldown = 0;
    state.scanFlash = 0;
    state.scanTarget = null;
    state.scanning = null;
    state.scanProgress = 0;
    state.lowFuelWarned = false;
    state.log = [];
    state.navTarget = null;
    state.message = '';
    state.messageTimer = 0;
    updateComet();
    log('Survey launched. Sector Aether-7: 6 planets, 3 anomalies.', 'info');
    log('Aether Gates charted — fly through one, exit its twin. Comet Vesper is on its long orbit: skim its tail for O₂.', 'anomaly');
    log('Contracts posted. Watch fuel, O₂ and hull.', 'contract');
  }

  /** Current scanner reach; the long-range upgrade stretches it. */
  function scanRange() {
    return state.upgrades.includes('scanner') ? SCAN_RANGE_UPGRADED : SCAN_RANGE;
  }

  /**
   * Gravity: Aether Prime and the gas giant Pyralis pull the ship, gently enough
   * that thrust always wins but strongly enough that a corona skim becomes a real
   * slingshot and a lazy drift near the giant curves. Returns [ax, ay] in px/s².
   */
  function gravityAccel(x, y) {
    let ax = 0;
    let ay = 0;
    const wells = [{ x: SUN.x, y: SUN.y, mu: 260000, range: 300 }];
    const giant = state.bodies.find((b) => b.name === 'Pyralis');
    if (giant) wells.push({ x: giant.x, y: giant.y, mu: 90000, range: 200 });
    for (const w of wells) {
      const dx = w.x - x;
      const dy = w.y - y;
      const d = Math.hypot(dx, dy);
      if (d < 30 || d > w.range) continue;
      const a = Math.min(30, w.mu / (d * d));
      ax += (dx / d) * a;
      ay += (dy / d) * a;
    }
    return [ax, ay];
  }

  /**
   * Where inertia plus gravity will take the ship over the next ~2.2 s with no
   * thrust — the dotted trajectory the helm draws, so a slingshot can be aimed.
   */
  function predictPath() {
    const ship = state.ship;
    const points = [];
    let { x, y, vx, vy } = ship;
    const dt = 1 / 30;
    for (let i = 0; i < 66; i += 1) {
      const [ax, ay] = gravityAccel(x, y);
      vx = (vx + ax * dt) * Math.max(0, 1 - SHIP.drag * dt);
      vy = (vy + ay * dt) * Math.max(0, 1 - SHIP.drag * dt);
      x += vx * dt;
      y += vy * dt;
      if (i % 3 === 2) points.push({ x, y });
    }
    return points;
  }

  /** Comet Vesper on its long ellipse around Aether Prime; position is a pure
   *  function of the survey clock, so every run and screenshot agrees. */
  function updateComet() {
    const ang = 0.7 + state.elapsed * 0.055;
    const rx = 335;
    const ry = 238;
    state.comet.x = SUN.x + Math.cos(ang) * rx;
    state.comet.y = SUN.y + Math.sin(ang) * ry;
    state.comet.vx = -Math.sin(ang) * rx * 0.055;
    state.comet.vy = Math.cos(ang) * ry * 0.055;
  }

  /**
   * The resonance tuner: while a scan channels, a marker sweeps a bar and each
   * body has a green zone. One press of F (or E again) per scan — land the marker
   * in the green for a perfect resonance: +50 pts and the channel surges.
   */
  function resonanceInfo() {
    if (!state.scanning) return null;
    const body = state.scanning;
    const seed = body.band !== undefined ? body.band : body.phase || 0;
    const center = 0.28 + 0.44 * ((seed * 7.13) % 1);
    const sweep = (state.elapsed * 0.55) % 2;
    const marker = sweep < 1 ? sweep : 2 - sweep;
    return { marker, center, half: 0.09, attempted: state.resonanceAttempted, result: state.resonanceResult };
  }

  function attemptResonance() {
    const info = resonanceInfo();
    if (!info || info.attempted) return 0;
    state.resonanceAttempted = true;
    const body = state.scanning;
    if (Math.abs(info.marker - info.center) <= info.half) {
      state.resonanceResult = 'perfect';
      state.score += 50;
      state.scoreParts.resonance += 50;
      state.scanProgress = Math.min(1, state.scanProgress + 0.35);
      state.shake = Math.max(state.shake, 0.12);
      popup(body.x, body.y - body.radius - 52, 'PERFECT RESONANCE +50', '#7CFC9A');
      burst(body.x, body.y, '#7CFC9A', 18, 70);
      log(`Perfect resonance on ${body.name} — channel surging, +50 pts.`, 'win');
      return EVENT_RESONANCE;
    }
    state.resonanceResult = 'missed';
    popup(body.x, body.y - body.radius - 52, 'resonance missed', '#9aa7c4');
    return 0;
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + state.elapsed;
      state.particles.push({
        x, y, vx: Math.cos(a) * speed * (0.4 + (i % 5) / 6), vy: Math.sin(a) * speed * (0.4 + (i % 5) / 6),
        life: 0.9, maxLife: 0.9, color, r: 2.2,
      });
    }
    if (state.particles.length > 260) state.particles.splice(0, state.particles.length - 260);
  }

  /** A floating score readout where the points landed: a discovery you can see. */
  function popup(x, y, text, color) {
    state.popups.push({ x, y, text, color: color || '#f2c94c', life: 1.7, maxLife: 1.7 });
    if (state.popups.length > 12) state.popups.splice(0, state.popups.length - 12);
  }

  function completeContract(id) {
    const c = state.contracts.find((k) => k.id === id);
    if (!c || c.done) return;
    c.done = true;
    if (id === 'giant') { state.score += 150; state.scoreParts.contracts += 150; state.fuel = Math.min(FUEL_START, state.fuel + 16); }
    if (id === 'aether5') { state.score += 120; state.scoreParts.contracts += 120; }
    if (id === 'anomalies') { state.score += 200; state.scoreParts.contracts += 200; state.hull = Math.min(HULL_START, state.hull + 25); }
    if (id === 'gate') { state.score += 100; state.scoreParts.contracts += 100; }
    popup(state.ship.x, state.ship.y - 34, 'CONTRACT ✓', '#ff9de2');
    log(`Contract complete: ${c.text} (${c.reward})`, 'contract');
  }

  function checkUpgrades() {
    if (state.charted >= UPGRADE_AT[0] && !state.upgrades.includes('scanner')) {
      state.upgrades.push('scanner');
      log('Upgrade fitted: Long-range scanner (range 128).', 'win');
    }
    if (state.charted >= UPGRADE_AT[1] && !state.upgrades.includes('ion')) {
      state.upgrades.push('ion');
      log('Upgrade fitted: Ion drive (thrust −35% fuel).', 'win');
    }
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

  /** Pressing scan starts a channel: stay in range for SHIP.scanSeconds to chart. */
  function tryScan() {
    if (state.scanCooldown > 0 || state.fuel <= 0 || state.scanning) return 0;
    const found = nearestScannable();
    if (found === null || found.edge > scanRange()) {
      state.message = 'Nothing in scan range — fly closer to a planet or anomaly.';
      state.messageTimer = 2;
      return 0;
    }
    state.scanning = found.body;
    state.scanProgress = 0;
    state.resonanceAttempted = false;
    state.resonanceResult = '';
    return 0;
  }

  function completeScan(body) {
    body.charted = true;
    state.charted += 1;
    state.fuel = Math.max(0, state.fuel - SHIP.scanFuel);
    state.scanCooldown = 0.6;
    state.scanFlash = 0.9;
    state.scanTarget = body;
    let gained = 0;
    state.lastScan = body;
    burst(body.x, body.y, body.kind === 'planet' ? '#f2c94c' : body.color, 26, 90);
    if (body.kind === 'planet') {
      gained = PLANET_SCORE;
      log(`Charted ${body.name} — ${body.type}, ${body.temp}, ${body.grav}. ${body.yield}. +${gained} pts`, 'planet');
    } else {
      gained = ANOMALY_SCORE;
      log(`Charted ${body.name} — ${body.desc}. ${body.yield}. +${gained} pts`, 'anomaly');
    }
    state.score += gained;
    state.scoreParts.bodies += gained;
    popup(body.x, body.y - body.radius - 26, `+${gained}`, body.kind === 'planet' ? '#f2c94c' : '#c9a6ff');
    // Survey streak: charting again within 30 s pays escalating bonus points, so a
    // tight route that keeps the scanner busy beats a cautious one.
    if (state.elapsed - state.lastChartAt <= 30) {
      state.streak += 1;
      const bonus = Math.min(100, 25 * state.streak);
      state.score += bonus;
      state.scoreParts.streak += bonus;
      log(`Survey streak ×${state.streak} — quick charting +${bonus} pts`, 'win');
      popup(body.x, body.y - body.radius - 48, `STREAK ×${state.streak} +${bonus}`, '#7CFC9A');
    } else {
      state.streak = 0;
    }
    state.lastChartAt = state.elapsed;
    // Discoveries change the next move: air, fuel, hull and Aether come from the chart.
    if (body.name === 'Talmar' || body.name === 'Nerev') state.oxygen = Math.min(OXYGEN_START, state.oxygen + 20);
    if (body.name === 'Kessho') state.oxygen = Math.min(OXYGEN_START, state.oxygen + 14);
    if (body.name === 'Derelict Ark') state.hull = Math.min(HULL_START, state.hull + 25);
    if (body.name === 'Aether Rift') { state.crystalsCollected += 3; state.score += 75; state.scoreParts.crystals += 75; }
    if (state.crystalsCollected >= 5) completeContract('aether5');
    if (body.name === 'Pyralis') completeContract('giant');
    if (state.bodies.filter((b) => b.kind === 'anomaly' && b.charted).length === 3) completeContract('anomalies');
    checkUpgrades();
    if (state.charted === state.totalBodies) {
      const fuelBonus = Math.round(state.fuel) * FUEL_BONUS_PER_UNIT;
      state.score += fuelBonus;
      state.scoreParts.fuelBonus += fuelBonus;
      log(`Survey complete! Fuel bonus +${fuelBonus} pts`, 'win');
      return EVENT_SCAN | EVENT_WIN;
    }
    // A signal event answers some discoveries: the sector offers a choice, and the
    // survey waits (the caller holds the clock) until the captain picks.
    const signal = signalEventAt(state.charted);
    if (signal && !state.eventsSeen.includes(signal.id)) {
      state.eventsSeen.push(signal.id);
      state.pendingEvent = signal;
      log(`${signal.title} — awaiting your call, Captain.`, 'warn');
      return EVENT_SCAN | EVENT_SIGNAL;
    }
    return EVENT_SCAN;
  }

  /**
   * Answer the pending signal event with option 0 or 1: the trade lands at once,
   * the log records it, and the returned flags say whether the choice stranded or
   * broke the ship. No pending event is a no-op.
   */
  function resolveEvent(optionIndex) {
    const signal = state.pendingEvent;
    if (!signal) return 0;
    state.pendingEvent = null;
    log(applySignalChoice(state, signal, optionIndex), 'contract');
    if (state.crystalsCollected >= 5) completeContract('aether5');
    popup(state.ship.x, state.ship.y - 40, signal.title.replace(/^[^A-Z]+/, ''), '#ff9de2');
    if (state.fuel <= 0 || state.oxygen <= 0 || state.hull <= 0) return EVENT_OVER;
    return 0;
  }

  /**
   * One fixed step. `ctl` is { turn (-1..1), thrust (bool), brake (bool), scan (bool),
   * auto (bool: autopilot toward navTarget) }. With `harmless` set (the title screen's
   * backdrop) the ship drifts and crystals sparkle, but nothing is collected or scanned.
   */
  function step(dt, ctl, harmless) {
    let events = 0;
    // While a signal event awaits the captain's call the survey clock holds: no
    // drain, no drift — only the particle field and score popups settle.
    if (state.pendingEvent && !harmless) {
      for (const p of state.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
      state.particles = state.particles.filter((p) => p.life > 0);
      for (const p of state.popups) { p.y -= 26 * dt; p.life -= dt; }
      state.popups = state.popups.filter((p) => p.life > 0);
      return 0;
    }
    state.elapsed += dt;
    updateComet();
    if (state.gateCooldown > 0) state.gateCooldown = Math.max(0, state.gateCooldown - dt);
    if (state.comet.harvestCooldown > 0) state.comet.harvestCooldown = Math.max(0, state.comet.harvestCooldown - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.6);
    if (state.scanCooldown > 0) state.scanCooldown = Math.max(0, state.scanCooldown - dt);
    if (state.scanFlash > 0) state.scanFlash = Math.max(0, state.scanFlash - dt);
    if (state.messageTimer > 0) state.messageTimer = Math.max(0, state.messageTimer - dt);
    const ship = state.ship;

    // Autopilot: steer toward the nav target, thrust when lined up, scan when in range.
    let turn = ctl.turn || 0;
    let thrust = !!ctl.thrust;
    if (ctl.auto && state.navTarget && !harmless) {
      // The autopilot prices the Aether Gates too: when crossing via a gate pair
      // is clearly shorter than flying direct, it steers for the near gate and
      // lets the transit drop it beside the far one.
      let aim = state.navTarget;
      let viaGate = false;
      const direct = dist(ship.x, ship.y, aim.x, aim.y);
      if (state.gates.length === 2 && state.gateCooldown <= 0) {
        for (let i = 0; i < 2; i += 1) {
          const near = state.gates[i];
          const far = state.gates[1 - i];
          const via = dist(ship.x, ship.y, near.x, near.y) + dist(far.x, far.y, aim.x, aim.y);
          if (via < direct - 110) { aim = near; viaGate = true; }
        }
      }
      const dx = aim.x - ship.x;
      const dy = aim.y - ship.y;
      const d = Math.hypot(dx, dy);
      const want = Math.atan2(dy, dx);
      const diff = angleDiff(want, ship.angle);
      turn = Math.abs(diff) > 0.08 ? Math.sign(diff) : 0;
      // Efficient autopilot: burn only until the closing speed suits the distance,
      // then coast (drift is free) and brake gently on final approach.
      const closing = (ship.vx * dx + ship.vy * dy) / Math.max(1, d);
      const desired = Math.min(SHIP.maxSpeed, 26 + d * 0.55);
      thrust = Math.abs(diff) < 0.55 && (d > 46 || viaGate) && closing < desired;
      if (!viaGate && d < 120 && closing > desired + 26) {
        ship.vx *= Math.max(0, 1 - 1.7 * dt);
        ship.vy *= Math.max(0, 1 - 1.7 * dt);
      }
      if (d <= 42 && !viaGate) state.navTarget = null;
      const near = nearestScannable();
      if (near && near.edge <= scanRange()) events |= tryScan();
    }

    ship.angle += turn * SHIP.turnSpeed * dt;
    // Banking: the hull leans into a turn and settles level, so steering reads on screen.
    ship.bank += ((turn * 0.55) - ship.bank) * Math.min(1, 7 * dt);
    if (ctl.brake) {
      ship.vx *= Math.max(0, 1 - 3.2 * dt);
      ship.vy *= Math.max(0, 1 - 3.2 * dt);
    }
    ship.thrusting = false;
    ship.boosting = false;
    if (thrust && state.fuel > 0 && !harmless) {
      // Boost (Shift): near-double thrust at near-triple burn — crossing the sector
      // fast is always available, and always priced.
      const boost = !!ctl.boost;
      const accel = SHIP.accel * (boost ? 1.9 : 1);
      ship.vx += Math.cos(ship.angle) * accel * dt;
      ship.vy += Math.sin(ship.angle) * accel * dt;
      const burn = SHIP.fuelPerSecond * (state.upgrades.includes('ion') ? 0.65 : 1) * (boost ? 2.6 : 1);
      state.fuel = Math.max(0, state.fuel - burn * dt);
      ship.thrusting = true;
      ship.boosting = boost;
      // Exhaust trail: sparks behind the nozzle, ion-blue once the ion drive is
      // fitted, white-hot under boost; a longer plume the harder the burn.
      const plume = boost ? 3 : 2;
      for (let i = 0; i < plume; i += 1) {
        const spread = (i - (plume - 1) / 2) * 0.16;
        const back = ship.angle + Math.PI + spread;
        state.particles.push({
          x: ship.x - Math.cos(ship.angle) * 16, y: ship.y - Math.sin(ship.angle) * 16,
          vx: Math.cos(back) * (boost ? 150 : 85) + ship.vx * 0.35,
          vy: Math.sin(back) * (boost ? 150 : 85) + ship.vy * 0.35,
          life: boost ? 0.8 : 0.65, maxLife: boost ? 0.8 : 0.65,
          color: boost ? '#cfe9ff' : (state.upgrades.includes('ion') ? '#4de8d2' : '#ffb347'),
          r: boost ? 3.1 : 2.6,
        });
      }
      if (state.particles.length > 340) state.particles.splice(0, state.particles.length - 340);
      if (state.fuel <= 0) events |= EVENT_OVER;
    }
    // Oxygen always ticks; the sun's corona and the asteroid belt wear the hull.
    if (!harmless) {
      state.oxygen = Math.max(0, state.oxygen - OXYGEN_PER_SECOND * dt);
      if (state.oxygen <= 0) events |= EVENT_OVER;
      state.hazard = '';
      if (dist(ship.x, ship.y, SUN.x, SUN.y) < SUN.radius + 64) {
        // Corona scoop: skimming the sun refills the tanks while it cooks the hull —
        // the risky shortcut when a route runs dry far from a canister.
        state.hull = Math.max(0, state.hull - 3.2 * dt);
        state.fuel = Math.min(FUEL_START, state.fuel + 1.7 * dt);
        state.hazard = '☀ CORONA SCOOP — +fuel, hull heating';
        if (!state.scooping) {
          state.scooping = true;
          log('Corona scoop: skimming Aether Prime for fuel. Hull is heating.', 'warn');
        }
      } else {
        state.scooping = false;
      }
      for (const a of state.asteroids) {
        a.rot += a.spin * dt;
        if (dist(ship.x, ship.y, a.x, a.y) < a.r + SHIP.radius) {
          state.hull = Math.max(0, state.hull - 5 * dt);
          state.hazard = '⚠ ASTEROID BELT — hull scraping';
        }
      }
      if (state.hull <= 0) events |= EVENT_OVER;
    }
    for (const p of state.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    state.particles = state.particles.filter((p) => p.life > 0);
    for (const p of state.popups) { p.y -= 26 * dt; p.life -= dt; }
    state.popups = state.popups.filter((p) => p.life > 0);
    // E/F starts a scan — or, mid-channel, strikes the resonance tuner.
    if (ctl.scan && !harmless) events |= state.scanning ? attemptResonance() : tryScan();
    // Scan channel: progress only while the target stays inside scanner range.
    if (state.scanning && !harmless) {
      const b = state.scanning;
      const edge = dist(ship.x, ship.y, b.x, b.y) - b.radius;
      if (edge <= scanRange() + 18) {
        state.scanProgress += dt / SHIP.scanSeconds;
        if (state.scanProgress >= 1) {
          state.scanning = null;
          state.scanProgress = 0;
          events |= completeScan(b);
        }
      } else {
        state.scanning = null;
        state.scanProgress = 0;
        state.message = 'Scan lost — target left scanner range.';
        state.messageTimer = 2;
      }
    }

    // Gravity bends the drift; then gentle drag and a speed cap.
    const [gax, gay] = gravityAccel(ship.x, ship.y);
    ship.vx += gax * dt;
    ship.vy += gay * dt;
    ship.vx *= Math.max(0, 1 - SHIP.drag * dt);
    ship.vy *= Math.max(0, 1 - SHIP.drag * dt);
    const speed = Math.hypot(ship.vx, ship.vy);
    const cap = SHIP.maxSpeed * (ship.boosting ? 1.5 : 1);
    if (speed > cap) {
      ship.vx = (ship.vx / speed) * cap;
      ship.vy = (ship.vy / speed) * cap;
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
          state.scoreParts.crystals += CRYSTAL_VALUE;
          popup(c.x, c.y - 20, `+${CRYSTAL_VALUE} ◆`, '#4de8d2');
          burst(c.x, c.y, '#4de8d2', 10, 55);
          log(`Aether crystal secured (+${CRYSTAL_VALUE} pts, ${state.crystalsCollected} total)`, 'crystal');
          if (state.crystalsCollected >= 5) completeContract('aether5');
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
          state.oxygen = Math.min(OXYGEN_START, state.oxygen + 15);
          popup(c.x, c.y - 22, '+25 fuel', '#ffb347');
          log('Supply canister recovered (+25 fuel, +15 O₂)', 'info');
          events |= EVENT_CANISTER;
        }
      }
      // Aether Gate transit: enter one gate, exit its twin keeping your velocity.
      // The cooldown stops the exit gate from swallowing you straight back.
      if (state.gateCooldown <= 0 && state.gates.length === 2) {
        for (let i = 0; i < 2; i += 1) {
          const gate = state.gates[i];
          if (dist(ship.x, ship.y, gate.x, gate.y) < gate.radius) {
            const twin = state.gates[1 - i];
            burst(gate.x, gate.y, gate.color, 26, 110);
            const speed = Math.hypot(ship.vx, ship.vy) || 1;
            ship.x = twin.x + (ship.vx / speed) * (twin.radius + 14);
            ship.y = twin.y + (ship.vy / speed) * (twin.radius + 14);
            burst(twin.x, twin.y, twin.color, 26, 110);
            state.gateCooldown = 3;
            state.gateTransits += 1;
            state.shake = 0.35;
            state.flash = 0.55;
            if (state.gateTransits === 1) {
              state.score += 75;
              state.scoreParts.gates += 75;
              popup(ship.x, ship.y - 40, 'GATE TRANSIT +75', twin.color);
              log(`Gate transit charted: ${gate.name} → ${twin.name}, velocity kept. +75 pts`, 'anomaly');
              completeContract('gate');
            } else {
              popup(ship.x, ship.y - 40, `${gate.name} → ${twin.name}`, twin.color);
              log(`Gate transit: ${gate.name} → ${twin.name}.`, 'anomaly');
            }
            events |= EVENT_GATE;
            break;
          }
        }
      }
      // Comet Vesper: skim the head/tail and the ice tops up oxygen, once a pass.
      if (state.comet.harvestCooldown <= 0 && dist(ship.x, ship.y, state.comet.x, state.comet.y) < 50) {
        state.comet.harvestCooldown = 25;
        state.oxygen = Math.min(OXYGEN_START, state.oxygen + 18);
        state.score += 60;
        state.scoreParts.comet += 60;
        popup(state.comet.x, state.comet.y - 30, 'COMET ICE +18 O₂ · +60', '#aee6ff');
        burst(state.comet.x, state.comet.y, '#aee6ff', 16, 65);
        log('Skimmed Comet Vesper: ice harvested, +18 O₂, +60 pts.', 'crystal');
        events |= EVENT_COMET;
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
  return { state, reset, step, tryScan, nearestScannable, scanRange, resolveEvent, predictPath, resonanceInfo, SUN, log };
}
