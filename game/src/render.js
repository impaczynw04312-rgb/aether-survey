// Drawing only: the sector's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. This file orchestrates a frame — backdrop, orbits, the banking survey ship with
// its drift vector and engine flame, score popups, panels, the star chart, the signal-event
// choice card and the victory catalogue — while bodies.js paints the sun, planets and
// anomalies and hud.js paints the gauges, scan readout and discovery log.
import { FIELD, FONT, LOG_PANEL, PALETTE } from './config.js';
import { createRandom } from './random.js';
import { drawAnomaly, drawAsteroids, drawCanister, drawComet, drawCrystal, drawGate, drawPlanet, drawSun } from './bodies.js';
import { drawHud, drawLog, drawMessage, drawScanCard, HUD_H, SCAN_BUTTON } from './hud.js';
import { surveyorGrade } from './events.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';
export const SCREEN_MAP = 'map';

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function font(size, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  // The bundle handed to bodies.js and hud.js: the context plus the text helpers.
  const gfx = { ctx: context, text, font, roundRect };

  function drawBackground(state) {
    const g = context.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = g;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const neb of state.nebulas) {
      // Two overlapping lobes per nebula, so the clouds have structure, not discs.
      for (const [ox, oy, scale, alpha] of [[0, 0, 1, 0.42], [neb.r * 0.38, -neb.r * 0.22, 0.62, 0.3]]) {
        const ng = context.createRadialGradient(neb.x + ox, neb.y + oy, 0, neb.x + ox, neb.y + oy, neb.r * scale);
        ng.addColorStop(0, neb.color);
        ng.addColorStop(1, 'rgba(0,0,0,0)');
        context.globalAlpha = alpha;
        context.fillStyle = ng;
        context.fillRect(neb.x + ox - neb.r * scale, neb.y + oy - neb.r * scale, neb.r * scale * 2, neb.r * scale * 2);
      }
    }
    context.globalAlpha = 1;
    // Three parallax star layers drift against the ship, so thrust reads as motion.
    for (const s of state.stars) {
      const tw = 0.7 + 0.3 * Math.sin(state.elapsed * 1.5 + s.tw);
      const px = s.x - (state.ship.x - 480) * 0.012 * (s.layer + 1);
      const py = s.y - (state.ship.y - 360) * 0.012 * (s.layer + 1);
      context.globalAlpha = s.bright * tw;
      context.fillStyle = s.tint || '#ffffff';
      context.beginPath();
      context.arc(px, py, s.r, 0, Math.PI * 2);
      context.fill();
      if (s.r > 1.9) { // sparkle cross on the brightest stars
        context.globalAlpha *= 0.5;
        context.fillRect(px - 5, py - 0.5, 10, 1);
        context.fillRect(px - 0.5, py - 5, 1, 10);
      }
    }
    context.globalAlpha = 1;
  }

  /** Dashed orbit rings around the sun: the sector reads as a chart, not a void. */
  function drawOrbits(sun) {
    context.strokeStyle = 'rgba(127, 178, 255, 0.16)';
    context.lineWidth = 1.2;
    context.setLineDash([5, 9]);
    for (const r of [150, 240, 335, 435]) {
      context.beginPath();
      context.ellipse(sun.x, sun.y, r, r * 0.78, 0, 0, Math.PI * 2);
      context.stroke();
    }
    context.setLineDash([]);
  }

  function drawParticles(state) {
    for (const p of state.particles || []) {
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.beginPath();
      context.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  /** The survey ship: a banking dart with swept wings, nav lights and an engine flame
   *  that stretches white-hot under boost. */
  function drawShip(ship, elapsed, shielded) {
    const { x, y, angle } = ship;
    // Soft glow so the ship reads at a glance, even shrunk on a contact sheet.
    const glow = context.createRadialGradient(x, y, 0, x, y, 44);
    glow.addColorStop(0, 'rgba(127, 220, 255, 0.35)');
    glow.addColorStop(1, 'rgba(127, 220, 255, 0)');
    context.fillStyle = glow;
    context.beginPath(); context.arc(x, y, 44, 0, Math.PI * 2); context.fill();
    // Shield bubble while the corona or the belt is chewing the hull.
    if (shielded) {
      context.strokeStyle = `rgba(127, 220, 255, ${0.45 + 0.25 * Math.sin(elapsed * 9)})`;
      context.lineWidth = 2;
      context.setLineDash([10, 7]);
      context.beginPath();
      context.arc(x, y, 30, elapsed * 1.4, elapsed * 1.4 + Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
    }
    context.save();
    context.translate(x, y);
    // Banking into the turn: the hull rolls, foreshortening the far wing.
    context.rotate(angle + (ship.bank || 0) * 0.14);
    context.scale(1.68, 1.68 * (1 - Math.abs(ship.bank || 0) * 0.36));
    if (ship.thrusting) {
      const flame = (ship.boosting ? 40 : 22) + 9 * Math.sin(elapsed * 40);
      const fg = context.createLinearGradient(-12, 0, -12 - flame, 0);
      fg.addColorStop(0, ship.boosting ? '#eaf6ff' : '#ffd67e');
      fg.addColorStop(0.5, ship.boosting ? '#7fb2ff' : '#ffb347');
      fg.addColorStop(1, ship.boosting ? 'rgba(77, 140, 255, 0)' : 'rgba(255, 90, 60, 0)');
      context.fillStyle = fg;
      context.beginPath();
      context.moveTo(-12, -5);
      context.lineTo(-12 - flame, 0);
      context.lineTo(-12, 5);
      context.closePath();
      context.fill();
    }
    // Hull: a sleek dart with swept wings.
    const hg = context.createLinearGradient(-14, 0, 16, 0);
    hg.addColorStop(0, '#8fa8d8');
    hg.addColorStop(0.6, '#dfe8f8');
    hg.addColorStop(1, '#ffffff');
    context.fillStyle = hg;
    context.beginPath();
    context.moveTo(18, 0);
    context.lineTo(-10, -11);
    context.lineTo(-5, -4);
    context.lineTo(-13, -3);
    context.lineTo(-13, 3);
    context.lineTo(-5, 4);
    context.lineTo(-10, 11);
    context.closePath();
    context.fill();
    context.strokeStyle = 'rgba(10, 20, 44, 0.85)';
    context.lineWidth = 1.1;
    context.stroke();
    // Wing stripes + tail fin in survey teal and gold.
    context.fillStyle = '#1d7a8c';
    context.beginPath();
    context.moveTo(-4, -4); context.lineTo(-10, -11); context.lineTo(-6, -3); context.closePath(); context.fill();
    context.beginPath();
    context.moveTo(-4, 4); context.lineTo(-10, 11); context.lineTo(-6, 3); context.closePath(); context.fill();
    context.fillStyle = '#f2c94c';
    context.fillRect(-13, -3, 3, 6);
    context.fillStyle = '#4de8d2';
    context.beginPath();
    context.arc(4, 0, 3.6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(5.2, -1.2, 1.3, 0, Math.PI * 2);
    context.fill();
    // Blinking nav lights on the wingtips.
    const blink = Math.floor(elapsed * 2.4) % 2 === 0;
    context.fillStyle = blink ? '#ff5a4e' : '#5c1a14';
    context.beginPath(); context.arc(-10, -11, 1.8, 0, Math.PI * 2); context.fill();
    context.fillStyle = blink ? '#123d22' : '#7CFC9A';
    context.beginPath(); context.arc(-10, 11, 1.8, 0, Math.PI * 2); context.fill();
    context.restore();
  }

  /** Drift vector: where inertia is actually taking the ship, dashed white with a
   *  chevron — thrust and drift are different directions and the frame says so. */
  function drawDriftVector(state) {
    const ship = state.ship;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed < 16) return;
    const tx = ship.x + ship.vx * 0.62;
    const ty = ship.y + ship.vy * 0.62;
    context.strokeStyle = 'rgba(238, 241, 245, 0.55)';
    context.lineWidth = 2;
    context.setLineDash([3, 6]);
    context.beginPath();
    context.moveTo(ship.x, ship.y);
    context.lineTo(tx, ty);
    context.stroke();
    context.setLineDash([]);
    const a = Math.atan2(ship.vy, ship.vx);
    context.strokeStyle = 'rgba(238, 241, 245, 0.8)';
    context.beginPath();
    context.moveTo(tx, ty);
    context.lineTo(tx - Math.cos(a - 0.45) * 11, ty - Math.sin(a - 0.45) * 11);
    context.moveTo(tx, ty);
    context.lineTo(tx - Math.cos(a + 0.45) * 11, ty - Math.sin(a + 0.45) * 11);
    context.stroke();
  }

  /** Predicted trajectory: where inertia + gravity take the ship over the next
   *  ~2.2 s, dotted cyan with an end ring — a slingshot around the sun or the
   *  gas giant can be aimed before a drop of fuel is spent. */
  function drawTrajectory(state, predicted) {
    const ship = state.ship;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed < 22 || !predicted || predicted.length === 0) return;
    predicted.forEach((p, i) => {
      const t = i / predicted.length;
      context.globalAlpha = 0.95 * (1 - t * 0.7);
      context.fillStyle = '#7fe8ff';
      context.beginPath();
      context.arc(p.x, p.y, 3.4 - t * 1.6, 0, Math.PI * 2);
      context.fill();
    });
    context.globalAlpha = 1;
    const end = predicted[predicted.length - 1];
    context.strokeStyle = 'rgba(127, 232, 255, 0.65)';
    context.lineWidth = 1.8;
    context.beginPath();
    context.arc(end.x, end.y, 7, 0, Math.PI * 2);
    context.stroke();
  }

  /** Floating score popups where the points landed, rising and fading. */
  function drawPopups(state) {
    for (const p of state.popups || []) {
      context.globalAlpha = Math.min(1, (p.life / p.maxLife) * 1.6);
      text(p.text, p.x, p.y, 16, p.color, 'center', 'bold');
    }
    context.globalAlpha = 1;
  }

  /** The two option cards of a signal event, in field coordinates (click targets). */
  function eventOptionRects() {
    const x = (LOG_PANEL.x - 640) / 2;
    return [
      { x: x + 24, y: 386, w: 284, h: 104 },
      { x: x + 332, y: 386, w: 284, h: 104 },
    ];
  }

  /** Signal-event choice card: the survey holds its breath until the captain picks
   *  one of two trades, by click or keys 1 / 2. */
  function drawSignalEvent(state) {
    const signal = state.pendingEvent;
    if (!signal) return;
    context.fillStyle = 'rgba(4, 6, 14, 0.66)';
    context.fillRect(0, HUD_H, LOG_PANEL.x, FIELD.height - HUD_H);
    const w = 640;
    const h = 330;
    const x = (LOG_PANEL.x - w) / 2;
    const y = 196;
    context.fillStyle = 'rgba(12, 14, 36, 0.97)';
    roundRect(x, y, w, h, 16); context.fill();
    context.strokeStyle = PALETTE.contract; context.lineWidth = 2;
    roundRect(x, y, w, h, 16); context.stroke();
    text(signal.title, LOG_PANEL.x / 2, y + 46, 27, PALETTE.contract, 'center', 'bold');
    text('SIGNAL EVENT — the survey clock holds while you decide', LOG_PANEL.x / 2, y + 72, 12.5, PALETTE.muted, 'center', 'bold');
    // Fiction line, wrapped by hand to the card width.
    context.font = font(15.5);
    const words = signal.body.split(' ');
    let line = '';
    let ly = y + 104;
    for (const word of words) {
      const test = line === '' ? word : `${line} ${word}`;
      if (context.measureText(test).width > w - 72 && line !== '') {
        text(line, LOG_PANEL.x / 2, ly, 15.5, PALETTE.text, 'center');
        ly += 23;
        line = word;
      } else line = test;
    }
    if (line !== '') text(line, LOG_PANEL.x / 2, ly, 15.5, PALETTE.text, 'center');
    eventOptionRects().forEach((r, i) => {
      const option = signal.options[i];
      context.fillStyle = 'rgba(22, 32, 58, 0.95)';
      roundRect(r.x, r.y, r.w, r.h, 12); context.fill();
      context.strokeStyle = i === 0 ? PALETTE.accent : PALETTE.crystal;
      context.lineWidth = 1.8;
      roundRect(r.x, r.y, r.w, r.h, 12); context.stroke();
      text(`${i + 1}`, r.x + 22, r.y + 34, 20, i === 0 ? PALETTE.accent : PALETTE.crystal, 'center', 'bold');
      text(option.label, r.x + 44, r.y + 34, 16.5, PALETTE.text, 'left', 'bold');
      text(option.detail, r.x + 44, r.y + 62, 13.5, PALETTE.gold, 'left');
      text(`press ${i + 1} or click`, r.x + 44, r.y + 86, 11.5, PALETTE.muted, 'left');
    });
  }

  function drawPanel(title, lines, prompt, accent) {
    const lineH = 30;
    const width = 640;
    const height = 150 + lines.length * lineH + 70;
    const x = (LOG_PANEL.x - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(4, 6, 14, 0.82)';
    context.fillRect(0, HUD_H, LOG_PANEL.x, FIELD.height - HUD_H);
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, width, height, 14);
    context.fill();
    context.strokeStyle = accent || PALETTE.panelBorder;
    context.lineWidth = 2;
    roundRect(x, y, width, height, 14);
    context.stroke();
    text(title, LOG_PANEL.x / 2, y + 64, 42, accent || PALETTE.text, 'center', 'bold');
    lines.forEach((line, i) => {
      text(line, LOG_PANEL.x / 2, y + 108 + i * lineH, 19, PALETTE.muted, 'center');
    });
    text(prompt, LOG_PANEL.x / 2, y + height - 32, 20, PALETTE.gold, 'center', 'bold');
  }

  /** Full star-chart overlay (Tab/C): orbits, every body named, route + fuel estimate. */
  function drawStarChart(state, sun) {
    drawBackground(state);
    context.fillStyle = 'rgba(4, 6, 16, 0.72)';
    context.fillRect(0, 0, LOG_PANEL.x, FIELD.height);
    text('STAR CHART — SECTOR AETHER-7', 36, 48, 26, PALETTE.text, 'left', 'bold');
    text('Gold = charted · ◆ Aether · ⛽ canister · ◎ Aether Gates · ☄ comet · red ring = corona scoop · dashed gold = route', 36, 74, 14, PALETTE.muted, 'left');
    drawOrbits(sun);
    // Corona scoop zone: the red ring a dry ship can skim for fuel, at hull cost.
    context.strokeStyle = 'rgba(255, 90, 78, 0.65)';
    context.lineWidth = 1.8;
    context.setLineDash([7, 6]);
    context.beginPath();
    context.arc(sun.x, sun.y, sun.radius + 64, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    text('corona — scoops fuel, burns hull', sun.x, sun.y - sun.radius - 74, 12, '#ff8a7e', 'center', 'bold');
    // Gravity wells: the sun and Pyralis bend a drift — slingshot country.
    context.strokeStyle = 'rgba(127, 232, 255, 0.28)';
    context.lineWidth = 1.4;
    context.setLineDash([3, 8]);
    context.beginPath();
    context.arc(sun.x, sun.y, 300, 0, Math.PI * 2);
    context.stroke();
    const giant = state.bodies.find((b) => b.name === 'Pyralis');
    if (giant) {
      context.beginPath();
      context.arc(giant.x, giant.y, 200, 0, Math.PI * 2);
      context.stroke();
    }
    context.setLineDash([]);
    text('gravity well — drift bends here', sun.x, sun.y + 316, 12, 'rgba(127, 232, 255, 0.8)', 'center', 'bold');
    // Aether Gates + their tether, and Comet Vesper's orbit.
    if (state.gates && state.gates.length === 2) {
      context.strokeStyle = 'rgba(182, 120, 242, 0.45)';
      context.lineWidth = 1.8;
      context.setLineDash([4, 9]);
      context.beginPath();
      context.moveTo(state.gates[0].x, state.gates[0].y);
      context.lineTo(state.gates[1].x, state.gates[1].y);
      context.stroke();
      context.setLineDash([]);
      for (const gate of state.gates) {
        context.strokeStyle = gate.color;
        context.lineWidth = 2.6;
        context.beginPath();
        context.arc(gate.x, gate.y, 15, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.arc(gate.x, gate.y, 4, 0, Math.PI * 2);
        context.fill();
        text(`◎ ${gate.name}`, gate.x, gate.y - 24, 13, gate.color, 'center', 'bold');
      }
    }
    if (state.comet) {
      context.strokeStyle = 'rgba(174, 230, 255, 0.3)';
      context.lineWidth = 1.4;
      context.setLineDash([2, 7]);
      context.beginPath();
      context.ellipse(sun.x, sun.y, 335, 238, 0, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = '#cfeeff';
      context.beginPath();
      context.arc(state.comet.x, state.comet.y, 6, 0, Math.PI * 2);
      context.fill();
      text('☄ Comet Vesper — skim for O₂', state.comet.x, state.comet.y - 14, 12.5, '#aee6ff', 'center', 'bold');
    }
    // Asteroid belt and pickups, so the chart prices every detour.
    for (const a of state.asteroids || []) {
      context.fillStyle = 'rgba(200, 180, 150, 0.8)';
      context.beginPath(); context.arc(a.x, a.y, 2.4, 0, Math.PI * 2); context.fill();
    }
    for (const c of state.crystals) {
      if (!c.active) continue;
      context.fillStyle = PALETTE.crystal;
      context.save();
      context.translate(c.x, c.y);
      context.rotate(Math.PI / 4);
      context.fillRect(-3.4, -3.4, 6.8, 6.8);
      context.restore();
    }
    for (const c of state.canisters) {
      if (!c.active) continue;
      context.fillStyle = PALETTE.fuel;
      roundRect(c.x - 6, c.y - 5, 12, 10, 2); context.fill();
      text('F', c.x, c.y + 3.5, 8.5, '#201400', 'center', 'bold');
    }
    // Sun marker.
    const sg = context.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, 60);
    sg.addColorStop(0, 'rgba(255,214,130,0.8)'); sg.addColorStop(1, 'rgba(255,170,80,0)');
    context.fillStyle = sg;
    context.beginPath(); context.arc(sun.x, sun.y, 60, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#ffd67e';
    context.beginPath(); context.arc(sun.x, sun.y, 17, 0, Math.PI * 2); context.fill();
    text('Aether Prime', sun.x, sun.y + 36, 13, PALETTE.gold, 'center', 'bold');
    for (const b of state.bodies) {
      const mr = Math.max(11, b.radius * 0.5);
      if (b.kind === 'planet' && b.ring) {
        context.save();
        context.translate(b.x, b.y);
        context.rotate(-0.42);
        context.strokeStyle = b.light;
        context.globalAlpha = 0.7;
        context.lineWidth = 3;
        context.beginPath(); context.ellipse(0, 0, mr * 1.8, mr * 0.45, 0, 0, Math.PI * 2); context.stroke();
        context.restore();
        context.globalAlpha = 1;
      }
      if (b.kind === 'planet') {
        const mg = context.createRadialGradient(b.x - mr * 0.4, b.y - mr * 0.45, mr * 0.15, b.x, b.y, mr);
        mg.addColorStop(0, b.light);
        mg.addColorStop(0.55, b.base);
        mg.addColorStop(1, b.dark);
        context.fillStyle = mg;
      } else {
        const mg = context.createRadialGradient(b.x, b.y, 0, b.x, b.y, mr * 1.6);
        mg.addColorStop(0, b.color);
        mg.addColorStop(1, b.color + '00');
        context.fillStyle = mg;
        context.beginPath(); context.arc(b.x, b.y, mr * 1.6, 0, Math.PI * 2); context.fill();
        context.fillStyle = b.color;
      }
      context.beginPath(); context.arc(b.x, b.y, mr, 0, Math.PI * 2); context.fill();
      context.strokeStyle = b.charted ? PALETTE.gold : (b.kind === 'anomaly' ? '#c9a6ff' : PALETTE.accent);
      context.lineWidth = 2;
      context.setLineDash(b.charted ? [5, 4] : []);
      context.beginPath(); context.arc(b.x, b.y, mr + 6, 0, Math.PI * 2); context.stroke();
      context.setLineDash([]);
      text(`${b.charted ? '✓ ' : ''}${b.name}`, b.x, b.y - mr - 14, 14, b.charted ? PALETTE.gold : PALETTE.text, 'center', 'bold');
      text(b.charted ? `${b.type} · ${b.temp}` : `${b.type} · unscanned`, b.x, b.y + mr + 24, 11.5, PALETTE.muted, 'center');
    }
    if (state.navTarget) {
      const d = Math.hypot(state.navTarget.x - state.ship.x, state.navTarget.y - state.ship.y);
      context.strokeStyle = PALETTE.route;
      context.lineWidth = 2.4;
      context.setLineDash([9, 7]);
      context.beginPath();
      context.moveTo(state.ship.x, state.ship.y);
      context.lineTo(state.navTarget.x, state.navTarget.y);
      context.stroke();
      context.setLineDash([]);
      const mxp = (state.ship.x + state.navTarget.x) / 2;
      const myp = (state.ship.y + state.navTarget.y) / 2;
      text(`route ${Math.round(d)} km · ≈${Math.max(1, Math.round(d / 55))} fuel`, mxp, myp - 12, 14, PALETTE.route, 'center', 'bold');
    }
    drawShip(state.ship, state.elapsed);
    text(`⛽ ${Math.ceil(state.fuel)}   O₂ ${Math.ceil(state.oxygen)}   🛡 ${Math.ceil(state.hull)}   ◆ ${state.crystalsCollected}   charted ${state.charted}/${state.totalBodies}   score ${state.score}`, 36, FIELD.height - 56, 16, PALETTE.text, 'left', 'bold');
    text('Press Tab / C to return to the helm · click a body there to set a nav target', 36, FIELD.height - 30, 13.5, PALETTE.muted, 'left');
  }

  /** Win panel with the full survey catalogue, so the end frame proves completeness. */
  function drawWinCatalogue(state, best) {
    context.fillStyle = 'rgba(4, 6, 14, 0.78)';
    context.fillRect(0, HUD_H, LOG_PANEL.x, FIELD.height - HUD_H);
    const w = 700;
    const h = 520;
    const x = (LOG_PANEL.x - w) / 2;
    const y = 96;
    context.fillStyle = 'rgba(10, 16, 34, 0.96)';
    roundRect(x, y, w, h, 16); context.fill();
    context.strokeStyle = PALETTE.scan; context.lineWidth = 2;
    roundRect(x, y, w, h, 16); context.stroke();
    text('★ SURVEY COMPLETE ★', LOG_PANEL.x / 2, y + 52, 36, PALETTE.scan, 'center', 'bold');
    text(`All ${state.totalBodies} bodies charted · ◆ ${state.crystalsCollected} Aether · ⛽ ${Math.ceil(state.fuel)} left · score ${state.score}${best > 0 ? ` · best ${best}` : ''}`, LOG_PANEL.x / 2, y + 82, 15.5, PALETTE.text, 'center');
    state.bodies.forEach((b, i) => {
      const col = i < 5 ? 0 : 1;
      const row = i % 5;
      const bx = x + 36 + col * 340;
      const by = y + 122 + row * 62;
      context.fillStyle = b.kind === 'planet' ? b.base : b.color;
      context.beginPath(); context.arc(bx + 16, by + 8, 13, 0, Math.PI * 2); context.fill();
      text(`✓ ${b.name}`, bx + 40, by + 8, 16, PALETTE.gold, 'left', 'bold');
      text(`${b.type} · ${b.temp} · ${b.grav}`, bx + 40, by + 28, 12.5, PALETTE.muted, 'left');
      text(b.yield, bx + 40, by + 45, 12, PALETTE.crystal, 'left');
    });
    // Surveyor grade medallion: the run's verdict, S down to C.
    const grade = surveyorGrade(state.score, state.elapsed);
    const gx = x + w - 62;
    const gy = y + 56;
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2.6;
    context.beginPath(); context.arc(gx, gy, 33, 0, Math.PI * 2); context.stroke();
    context.strokeStyle = 'rgba(242, 201, 76, 0.4)';
    context.lineWidth = 1.2;
    context.beginPath(); context.arc(gx, gy, 27, 0, Math.PI * 2); context.stroke();
    text(grade.letter, gx, gy + 13, 36, PALETTE.gold, 'center', 'bold');
    text(grade.title, gx, gy + 52, 11, PALETTE.gold, 'center', 'bold');
    const done = (state.contracts || []).filter((c) => c.done).length;
    const parts = state.scoreParts || { bodies: 0, crystals: 0, contracts: 0, streak: 0, events: 0, gates: 0, resonance: 0, comet: 0, fuelBonus: 0 };
    text(`Score: bodies ${parts.bodies} · ◆ ${parts.crystals} · contracts ${parts.contracts} · streaks ${parts.streak} · signals ${parts.events}`, LOG_PANEL.x / 2, y + h - 92, 13.5, PALETTE.muted, 'center');
    text(`gates ${parts.gates || 0} · resonance ${parts.resonance || 0} · comet ${parts.comet || 0} · fuel bonus ${parts.fuelBonus}`, LOG_PANEL.x / 2, y + h - 70, 13.5, PALETTE.muted, 'center');
    text(`Contracts ${done}/${(state.contracts || []).length} · gate transits ${state.gateTransits || 0} · upgrades: ${state.upgrades.join(', ') || 'none'} · time ${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, '0')}`, LOG_PANEL.x / 2, y + h - 44, 14.5, PALETTE.contract, 'center');
    text('Press Space or click to survey again', LOG_PANEL.x / 2, y + h - 24, 17, PALETTE.gold, 'center', 'bold');
  }

  /** Paint one frame: the sector, then the HUD, the log, or a panel for the screen. */
  function draw(state, sun, screen, best, extras) {
    const scanReady = extras.scanReady || false;
    context.setTransform(1, 0, 0, 1, 0, 0);
    // The window around the field (letterbox bars on a wide-short screen) gets the same
    // deep-space treatment, so the frame is full-bleed instead of black bars.
    const bg = context.createLinearGradient(0, 0, 0, canvas.height);
    bg.addColorStop(0, '#0a1030');
    bg.addColorStop(1, '#04050c');
    context.fillStyle = bg;
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (const s of marginStars) {
      context.globalAlpha = s.b * (0.7 + 0.3 * Math.sin(state.elapsed * 1.5 + s.tw));
      context.fillStyle = '#ffffff';
      context.fillRect(s.x * canvas.width, s.y * canvas.height, s.r, s.r);
    }
    context.globalAlpha = 1;
    // Screen shake (gate transits, resonance strikes): a decaying deterministic
    // offset, so a staged frame is still the same frame every run.
    const shakeAmp = (state.shake || 0) * 14;
    const shakeX = shakeAmp * Math.sin(state.elapsed * 71);
    const shakeY = shakeAmp * Math.cos(state.elapsed * 83);
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawBackground(state);
    drawOrbits(sun);
    // Gate tether: the wormhole pair reads as one system across the sector.
    if (state.gates && state.gates.length === 2) {
      context.strokeStyle = 'rgba(182, 120, 242, 0.22)';
      context.lineWidth = 1.6;
      context.setLineDash([3, 10]);
      context.beginPath();
      context.moveTo(state.gates[0].x, state.gates[0].y);
      context.lineTo(state.gates[1].x, state.gates[1].y);
      context.stroke();
      context.setLineDash([]);
    }
    drawAsteroids(gfx, state);
    drawSun(gfx, sun, state.elapsed);
    for (const body of state.bodies) {
      if (body.kind === 'planet') drawPlanet(gfx, body, sun, state.elapsed);
      else drawAnomaly(gfx, body, state.elapsed);
    }
    // Gates and comet over the planets: the shortcuts must never hide behind one.
    if (state.comet) drawComet(gfx, state.comet, sun, state.elapsed);
    for (const gate of state.gates || []) drawGate(gfx, gate, state.elapsed, state.gateCooldown || 0);
    for (const c of state.crystals) drawCrystal(gfx, c, state.elapsed);
    for (const c of state.canisters) drawCanister(gfx, c, state.elapsed);
    // Nav target marker + dashed guidance line with a live fuel estimate.
    if (state.navTarget && (screen === SCREEN_PLAY || screen === SCREEN_MAP)) {
      const t = state.navTarget;
      context.strokeStyle = 'rgba(255, 214, 126, 0.75)';
      context.lineWidth = 2.2;
      context.setLineDash([8, 7]);
      context.beginPath();
      context.moveTo(state.ship.x, state.ship.y);
      context.lineTo(t.x, t.y);
      context.stroke();
      context.setLineDash([]);
      const d = Math.hypot(t.x - state.ship.x, t.y - state.ship.y);
      const label = d < 95 ? '' : `${Math.round(d)} km · ≈${Math.max(1, Math.round(d / 55))} fuel`;
      if (label) {
        context.font = font(13, 'bold');
        const lw = context.measureText(label).width + 16;
        const lx = (state.ship.x + t.x) / 2;
        const ly = (state.ship.y + t.y) / 2;
        context.fillStyle = 'rgba(5, 8, 18, 0.8)';
        roundRect(lx - lw / 2, ly - 24, lw, 22, 7);
        context.fill();
        text(label, lx, ly - 9, 13, PALETTE.route, 'center', 'bold');
      }
      const pulse = 12 + 3 * Math.sin(state.elapsed * 5);
      context.strokeStyle = PALETTE.route;
      context.lineWidth = 2.4;
      context.beginPath();
      context.arc(t.x, t.y, pulse, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.arc(t.x, t.y, 3, 0, Math.PI * 2);
      context.fillStyle = PALETTE.route;
      context.fill();
    }
    drawParticles(state);
    if (screen === SCREEN_PLAY) {
      drawTrajectory(state, extras.predicted);
      drawDriftVector(state);
    }
    drawShip(state.ship, state.elapsed, !!state.hazard);
    drawPopups(state);
    // Scanner range ring around the ship when a scan is armed.
    if (scanReady && screen === SCREEN_PLAY && !state.scanning) {
      context.strokeStyle = 'rgba(124, 252, 154, 0.5)';
      context.lineWidth = 2;
      context.setLineDash([6, 8]);
      context.beginPath();
      context.arc(state.ship.x, state.ship.y, 58 + 6 * Math.sin(state.elapsed * 4), 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      text('IN SCAN RANGE — E', state.ship.x, state.ship.y - 52, 13, PALETTE.scan, 'center', 'bold');
    }
    // Scan channel: a filling progress arc + beam from ship to target.
    if (state.scanning) {
      const t = state.scanning;
      context.strokeStyle = 'rgba(124, 252, 154, 0.55)';
      context.lineWidth = 2;
      context.setLineDash([4, 6]);
      context.beginPath();
      context.moveTo(state.ship.x, state.ship.y);
      context.lineTo(t.x, t.y);
      context.stroke();
      context.setLineDash([]);
      context.strokeStyle = PALETTE.scan;
      context.lineWidth = 5;
      context.beginPath();
      context.arc(t.x, t.y, t.radius + 20, -Math.PI / 2, -Math.PI / 2 + state.scanProgress * Math.PI * 2);
      context.stroke();
      const labelY = t.y - t.radius - 30 < 84 ? t.y + t.radius + 62 : t.y - t.radius - 30;
      text(`SCANNING ${t.name} ${Math.round(state.scanProgress * 100)}%`, t.x, labelY, 15, PALETTE.scan, 'center', 'bold');
      // Resonance tuner: sweep marker + green zone under the target. One press
      // of F (or E) in the green = perfect resonance, +50 and a channel surge.
      const res = extras.resonance;
      if (res) {
        const bw = 190;
        const bx = Math.min(LOG_PANEL.x - bw - 12, Math.max(12, t.x - bw / 2));
        const by = labelY + 12;
        context.fillStyle = 'rgba(5, 8, 18, 0.88)';
        roundRect(bx, by, bw, 30, 8);
        context.fill();
        context.strokeStyle = res.attempted ? (res.result === 'perfect' ? PALETTE.scan : PALETTE.panelBorder) : PALETTE.scan;
        context.lineWidth = 1.4;
        roundRect(bx, by, bw, 30, 8);
        context.stroke();
        const trackX = bx + 12;
        const trackW = bw - 24;
        context.fillStyle = '#1a2238';
        roundRect(trackX, by + 8, trackW, 8, 4);
        context.fill();
        context.fillStyle = PALETTE.scan;
        roundRect(trackX + (res.center - res.half) * trackW, by + 8, res.half * 2 * trackW, 8, 4);
        context.fill();
        if (!res.attempted) {
          const mx = trackX + res.marker * trackW;
          context.fillStyle = '#ffffff';
          context.fillRect(mx - 1.6, by + 4, 3.2, 16);
        }
        text(
          res.attempted
            ? (res.result === 'perfect' ? 'RESONANCE ✓ PERFECT +50' : 'resonance missed — channel holds')
            : 'RESONANCE — press F in the green!',
          bx + bw / 2, by + 27, 11, res.attempted && res.result !== 'perfect' ? PALETTE.muted : PALETTE.scan, 'center', 'bold',
        );
      }
    }
    // Scan flash: an expanding ring around the scanned body.
    if (state.scanFlash > 0 && state.scanTarget) {
      const t = state.scanTarget;
      const prog = 1 - state.scanFlash / 0.9;
      context.strokeStyle = `rgba(124, 252, 154, ${1 - prog})`;
      context.lineWidth = 3;
      context.beginPath();
      context.arc(t.x, t.y, t.radius + 14 + prog * 60, 0, Math.PI * 2);
      context.stroke();
    }
    if (screen === SCREEN_TITLE) {
      drawPanel(
        '✦ AETHER SURVEY ✦',
        [
          'Pilot a survey ship across Sector Aether-7.',
          'Scan 6 planets + 3 anomalies · gather ◆ Aether · fulfil contracts.',
          'Mind ⛽ fuel, O₂ oxygen and 🛡 hull — discoveries refill them.',
          'Answer signal events: every choice trades one gauge against another.',
          'Ride the ◎ Aether Gates · skim ☄ Comet Vesper · slingshot the sun.',
          '↑ thrust · Shift boost · E scan · F resonance · click nav · Tab chart',
          best > 0 ? `Best score: ${best}` : 'Your first survey awaits, Captain.',
        ],
        'Press Space or click to launch',
        PALETTE.accent,
      );
      drawLog(gfx, state);
      return;
    }
    if (screen === SCREEN_MAP) {
      drawStarChart(state, sun);
      drawLog(gfx, state);
      return;
    }
    drawHud(gfx, state, scanReady);
    drawLog(gfx, state);
    if (screen === SCREEN_PLAY) drawScanCard(gfx, state);
    drawMessage(gfx, state);
    if (screen === SCREEN_PLAY) drawSignalEvent(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The sector will wait for you.'], 'Press P to resume', PALETTE.accent);
    } else if (screen === SCREEN_WIN) {
      drawWinCatalogue(state, best);
    } else if (screen === SCREEN_OVER) {
      drawPanel(
        'OUT OF FUEL',
        [
          `Survey incomplete: ${state.charted} of ${state.totalBodies} bodies charted.`,
          `${state.crystalsCollected} Aether crystals · Score: ${state.score}`,
          best > 0 ? `Best score: ${best}` : '',
        ],
        'Press Space or click to try again',
        PALETTE.danger,
      );
    }
    // Gate-transit flash, then a pulsing red vignette when any gauge runs low:
    // danger you can feel at the edge of vision, not just read off a bar.
    if (state.flash > 0) {
      context.fillStyle = `rgba(190, 160, 255, ${Math.min(0.4, state.flash * 0.7)})`;
      context.fillRect(0, 0, LOG_PANEL.x, FIELD.height);
    }
    if (screen === SCREEN_PLAY && Math.min(state.fuel, state.oxygen, state.hull) <= 22) {
      const pulse = 0.16 + 0.1 * Math.sin(state.elapsed * 5);
      const vg = context.createRadialGradient(484, 360, 300, 484, 360, 640);
      vg.addColorStop(0, 'rgba(255, 60, 40, 0)');
      vg.addColorStop(1, `rgba(255, 60, 40, ${pulse})`);
      context.fillStyle = vg;
      context.fillRect(0, 0, LOG_PANEL.x, FIELD.height);
    }
  }

  resize();
  window.addEventListener('resize', resize);

  // Fixed margin stars (seeded, so every frame and every run shows the same sky).
  const marginStars = [];
  {
    const rnd = createRandom(7);
    for (let i = 0; i < 140; i += 1) {
      marginStars.push({ x: rnd(), y: rnd(), r: 0.6 + rnd() * 1.4, b: 0.3 + rnd() * 0.6, tw: rnd() * Math.PI * 2 });
    }
  }

  return {
    draw,
    /** Convert a point in the canvas's CSS pixels to field coordinates. */
    toField(cssX, cssY, cssW, cssH) {
      const ratio = window.devicePixelRatio || 1;
      const px = cssX * ratio;
      const py = cssY * ratio;
      // The canvas backing store is cssW*ratio by cssH*ratio; view was computed from it.
      void cssW;
      void cssH;
      return {
        x: (px - view.x) / view.scale,
        y: (py - view.y) / view.scale,
      };
    },
    scanButton: SCAN_BUTTON,
    eventOptionRects,
  };
}
