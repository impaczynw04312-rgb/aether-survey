// Drawing only: the sector's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Original art throughout: gradient suns and planets with terminator shadow and
// rings, pulsing anomalies, glowing Aether crystals, a vector survey ship with an engine
// flame, and a discovery-log panel on the right. Canvas text for the HUD and the panels.
import { FIELD, FONT, LOG_PANEL, PALETTE, SCAN_RANGE, SHIP } from './config.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

const HUD_H = 64;
/** The scan button, in field coordinates. */
const SCAN_BUTTON = { x: 24, y: 652, w: 176, h: 48 };

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(test).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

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

  function drawBackground(state) {
    const g = context.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = g;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const neb of state.nebulas) {
      const ng = context.createRadialGradient(neb.x, neb.y, 0, neb.x, neb.y, neb.r);
      ng.addColorStop(0, neb.color);
      ng.addColorStop(1, 'rgba(0,0,0,0)');
      context.globalAlpha = 0.35;
      context.fillStyle = ng;
      context.fillRect(neb.x - neb.r, neb.y - neb.r, neb.r * 2, neb.r * 2);
    }
    context.globalAlpha = 1;
    for (const s of state.stars) {
      const tw = 0.7 + 0.3 * Math.sin(state.elapsed * 1.5 + s.tw);
      context.globalAlpha = s.bright * tw;
      context.fillStyle = '#ffffff';
      context.fillRect(s.x, s.y, s.r, s.r);
    }
    context.globalAlpha = 1;
  }

  function drawSun(sun, elapsed) {
    const pulse = 1 + 0.03 * Math.sin(elapsed * 0.8);
    const glow = context.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sun.radius * 3.2 * pulse);
    glow.addColorStop(0, 'rgba(255, 214, 130, 0.55)');
    glow.addColorStop(0.4, 'rgba(255, 170, 80, 0.18)');
    glow.addColorStop(1, 'rgba(255, 170, 80, 0)');
    context.fillStyle = glow;
    context.fillRect(sun.x - sun.radius * 3.2, sun.y - sun.radius * 3.2, sun.radius * 6.4, sun.radius * 6.4);
    const core = context.createRadialGradient(sun.x - 10, sun.y - 10, 4, sun.x, sun.y, sun.radius);
    core.addColorStop(0, '#fff6d8');
    core.addColorStop(0.55, '#ffd67e');
    core.addColorStop(1, '#ff9a3c');
    context.fillStyle = core;
    context.beginPath();
    context.arc(sun.x, sun.y, sun.radius, 0, Math.PI * 2);
    context.fill();
  }

  function drawPlanet(body, sun, elapsed) {
    const { x, y, radius: r } = body;
    // Atmosphere halo.
    const halo = context.createRadialGradient(x, y, r * 0.9, x, y, r * 1.45);
    halo.addColorStop(0, body.light + '44');
    halo.addColorStop(1, body.light + '00');
    context.fillStyle = halo;
    context.beginPath();
    context.arc(x, y, r * 1.45, 0, Math.PI * 2);
    context.fill();
    // Rings behind the globe.
    if (body.ring) {
      context.save();
      context.translate(x, y);
      context.rotate(-0.42);
      context.strokeStyle = body.light;
      context.globalAlpha = 0.55;
      context.lineWidth = r * 0.14;
      context.beginPath();
      context.ellipse(0, 0, r * 1.75, r * 0.42, 0, Math.PI, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 0.3;
      context.lineWidth = r * 0.07;
      context.beginPath();
      context.ellipse(0, 0, r * 1.95, r * 0.5, 0, Math.PI, Math.PI * 2);
      context.stroke();
      context.restore();
      context.globalAlpha = 1;
    }
    // Globe with a vertical light gradient.
    const g = context.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r);
    g.addColorStop(0, body.light);
    g.addColorStop(0.55, body.base);
    g.addColorStop(1, body.dark);
    context.fillStyle = g;
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.fill();
    // Surface bands (gas giant) or patches (rocky worlds).
    context.save();
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    context.clip();
    if (body.name === 'Pyralis') {
      for (let i = -2; i <= 2; i += 1) {
        context.globalAlpha = i % 2 === 0 ? 0.22 : 0.12;
        context.fillStyle = i % 2 === 0 ? '#fff2c8' : '#8a5c26';
        context.fillRect(x - r, y + i * r * 0.42 - r * 0.16, r * 2, r * 0.32);
      }
      context.globalAlpha = 0.35;
      context.fillStyle = '#c65a3c';
      context.beginPath();
      context.ellipse(x + r * 0.3, y + r * 0.25, r * 0.34, r * 0.2, 0, 0, Math.PI * 2);
      context.fill();
    } else {
      context.globalAlpha = 0.18;
      context.fillStyle = body.dark;
      for (let i = 0; i < 3; i += 1) {
        const a = body.band + i * 2.1;
        context.beginPath();
        context.ellipse(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.45, r * 0.34, r * 0.22, a, 0, Math.PI * 2);
        context.fill();
      }
    }
    // Terminator: the side away from the sun is in shadow.
    const sunAngle = Math.atan2(sun.y - y, sun.x - x);
    const shade = context.createLinearGradient(
      x + Math.cos(sunAngle) * r, y + Math.sin(sunAngle) * r,
      x - Math.cos(sunAngle) * r, y - Math.sin(sunAngle) * r,
    );
    shade.addColorStop(0, 'rgba(0,0,10,0)');
    shade.addColorStop(1, 'rgba(0,0,10,0.55)');
    context.globalAlpha = 1;
    context.fillStyle = shade;
    context.fillRect(x - r, y - r, r * 2, r * 2);
    context.restore();
    // Rings in front of the globe.
    if (body.ring) {
      context.save();
      context.translate(x, y);
      context.rotate(-0.42);
      context.strokeStyle = body.light;
      context.globalAlpha = 0.75;
      context.lineWidth = r * 0.14;
      context.beginPath();
      context.ellipse(0, 0, r * 1.75, r * 0.42, 0, 0, Math.PI);
      context.stroke();
      context.globalAlpha = 0.4;
      context.lineWidth = r * 0.07;
      context.beginPath();
      context.ellipse(0, 0, r * 1.95, r * 0.5, 0, 0, Math.PI);
      context.stroke();
      context.restore();
      context.globalAlpha = 1;
    }
    // Charted marker: a small gold ring + tick.
    if (body.charted) {
      context.strokeStyle = PALETTE.gold;
      context.globalAlpha = 0.9;
      context.lineWidth = 2.5;
      context.setLineDash([6, 5]);
      context.beginPath();
      context.arc(x, y, r + 12, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      context.globalAlpha = 1;
    }
    // Name label under the body.
    text(body.name, x, y + r + 20, 15, body.charted ? PALETTE.gold : PALETTE.text, 'center');
    if (!body.charted) text('unscanned', x, y + r + 37, 12, PALETTE.muted, 'center');
  }

  function drawAnomaly(body, elapsed) {
    const { x, y, radius: r } = body;
    const pulse = 1 + 0.12 * Math.sin(elapsed * 2 + body.phase);
    const glow = context.createRadialGradient(x, y, 0, x, y, r * 3.2 * pulse);
    glow.addColorStop(0, body.color);
    glow.addColorStop(0.45, body.color + '55');
    glow.addColorStop(1, body.color + '00');
    context.globalAlpha = 0.75;
    context.fillStyle = glow;
    context.beginPath();
    context.arc(x, y, r * 3.2 * pulse, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    if (body.name === 'Derelict Ark') {
      // A tiny derelict ship: hull, broken mast, blinking beacon.
      context.save();
      context.translate(x, y);
      context.rotate(0.5);
      context.fillStyle = '#8a8f9e';
      roundRect(-16, -5, 32, 10, 4);
      context.fill();
      context.fillStyle = '#5a5f6e';
      context.fillRect(2, -14, 3, 9);
      context.fillStyle = Math.floor(elapsed * 2 + body.phase) % 2 === 0 ? '#ff5a4e' : '#571d10';
      context.beginPath();
      context.arc(-12, -8, 3, 0, Math.PI * 2);
      context.fill();
      context.restore();
    } else {
      // Swirling arcs for the nebula and the rift.
      for (let i = 0; i < 3; i += 1) {
        context.strokeStyle = body.color;
        context.globalAlpha = 0.85 - i * 0.22;
        context.lineWidth = 2.5;
        context.beginPath();
        context.arc(x, y, r * (0.55 + i * 0.35), elapsed * (0.6 + i * 0.2) + body.phase + i, elapsed * (0.6 + i * 0.2) + body.phase + i + 3.6);
        context.stroke();
      }
      context.globalAlpha = 1;
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(x, y, 3.5, 0, Math.PI * 2);
      context.fill();
    }
    if (body.charted) {
      context.strokeStyle = PALETTE.gold;
      context.globalAlpha = 0.9;
      context.lineWidth = 2.5;
      context.setLineDash([6, 5]);
      context.beginPath();
      context.arc(x, y, r + 14, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      context.globalAlpha = 1;
    }
    text(body.name, x, y + r + 22, 15, body.charted ? PALETTE.gold : PALETTE.text, 'center');
    if (!body.charted) text('anomaly — unscanned', x, y + r + 39, 12, PALETTE.muted, 'center');
  }

  function drawCrystal(c, elapsed) {
    if (!c.active) return;
    const pulse = 1 + 0.18 * Math.sin(elapsed * 3 + c.phase);
    const s = 9 * pulse;
    const glow = context.createRadialGradient(c.x, c.y, 0, c.x, c.y, s * 2.6);
    glow.addColorStop(0, 'rgba(77, 232, 210, 0.6)');
    glow.addColorStop(1, 'rgba(77, 232, 210, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(c.x, c.y, s * 2.6, 0, Math.PI * 2);
    context.fill();
    context.save();
    context.translate(c.x, c.y);
    context.rotate(Math.sin(elapsed * 1.2 + c.phase) * 0.25);
    context.fillStyle = '#4de8d2';
    context.beginPath();
    context.moveTo(0, -s);
    context.lineTo(s * 0.7, 0);
    context.lineTo(0, s);
    context.lineTo(-s * 0.7, 0);
    context.closePath();
    context.fill();
    context.fillStyle = '#d8fff8';
    context.beginPath();
    context.moveTo(0, -s * 0.55);
    context.lineTo(s * 0.35, 0);
    context.lineTo(0, s * 0.55);
    context.lineTo(-s * 0.35, 0);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawCanister(c, elapsed) {
    if (!c.active) return;
    const pulse = 1 + 0.1 * Math.sin(elapsed * 2 + c.phase);
    context.save();
    context.translate(c.x, c.y);
    context.scale(pulse, pulse);
    context.fillStyle = '#ffb347';
    roundRect(-11, -9, 22, 18, 4);
    context.fill();
    context.fillStyle = '#7a4e12';
    context.fillRect(-3, -9, 6, 18);
    text('F', 0, 5, 13, '#201400', 'center', 'bold');
    context.restore();
  }

  function drawShip(ship, elapsed) {
    const { x, y, angle } = ship;
    // Nav line to the target.
    // (Drawn by the caller when a target exists.)
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    if (ship.thrusting) {
      const flame = 16 + 8 * Math.sin(elapsed * 40);
      const fg = context.createLinearGradient(-12, 0, -12 - flame, 0);
      fg.addColorStop(0, '#ffd67e');
      fg.addColorStop(1, 'rgba(255, 90, 60, 0)');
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
    context.fillStyle = '#4de8d2';
    context.beginPath();
    context.arc(4, 0, 3.4, 0, Math.PI * 2);
    context.fill();
    context.restore();
    // Scan flash ring.
    // (Drawn by the caller when scanFlash > 0.)
  }

  function drawHud(state, scanReady) {
    context.fillStyle = 'rgba(5, 8, 18, 0.88)';
    context.fillRect(0, 0, LOG_PANEL.x, HUD_H);
    context.fillStyle = PALETTE.panelBorder;
    context.fillRect(0, HUD_H, LOG_PANEL.x, 1);
    text('AETHER SURVEY', 24, 28, 20, PALETTE.text, 'left', 'bold');
    text('SECTOR AETHER-7', 24, 50, 12, PALETTE.muted, 'left');
    // Fuel bar.
    text('FUEL', 200, 28, 13, PALETTE.muted, 'left', 'bold');
    const fuelW = 190;
    const fuelFrac = Math.max(0, state.fuel / 100);
    context.fillStyle = '#1a2238';
    roundRect(200, 36, fuelW, 14, 7);
    context.fill();
    context.fillStyle = state.fuel <= 20 ? PALETTE.fuelLow : PALETTE.fuel;
    if (fuelFrac > 0) {
      roundRect(200, 36, Math.max(14, fuelW * fuelFrac), 14, 7);
      context.fill();
    }
    text(`${Math.ceil(state.fuel)}`, 398, 49, 14, state.fuel <= 20 ? PALETTE.fuelLow : PALETTE.text, 'left', 'bold');
    // Crystals.
    context.fillStyle = PALETTE.crystal;
    context.save();
    context.translate(452, 43);
    context.rotate(Math.PI / 4);
    context.fillRect(-6, -6, 12, 12);
    context.restore();
    text(`${state.crystalsCollected}`, 468, 49, 18, PALETTE.text, 'left', 'bold');
    text('AETHER', 492, 49, 12, PALETTE.muted, 'left');
    // Charted count.
    text('CHARTED', 580, 28, 13, PALETTE.muted, 'left', 'bold');
    text(`${state.charted} / ${state.totalBodies}`, 580, 50, 18, state.charted === state.totalBodies ? PALETTE.gold : PALETTE.text, 'left', 'bold');
    // Score.
    text('SCORE', 730, 28, 13, PALETTE.muted, 'left', 'bold');
    text(`${state.score}`, 730, 50, 18, PALETTE.text, 'left', 'bold');
    // Time.
    const mins = Math.floor(state.elapsed / 60);
    const secs = Math.floor(state.elapsed % 60);
    text(`${mins}:${String(secs).padStart(2, '0')}`, 900, 50, 18, PALETTE.muted, 'left');
    // Scan button.
    const b = SCAN_BUTTON;
    context.fillStyle = scanReady ? '#1d5c33' : '#16203a';
    roundRect(b.x, b.y, b.w, b.h, 9);
    context.fill();
    context.strokeStyle = scanReady ? PALETTE.scan : PALETTE.panelBorder;
    context.lineWidth = 2;
    roundRect(b.x, b.y, b.w, b.h, 9);
    context.stroke();
    text('SCAN  [E]', b.x + b.w / 2, b.y + 30, 18, scanReady ? '#c8ffd8' : PALETTE.muted, 'center', 'bold');
    // Hint line under the button.
    text('Click a spot to set a nav target — the autopilot flies there.', b.x + b.w + 16, b.y + 30, 14, PALETTE.muted, 'left');
  }

  const LOG_COLORS = { info: PALETTE.text, planet: PALETTE.gold, anomaly: '#c9a6ff', crystal: PALETTE.crystal, warn: PALETTE.danger, win: PALETTE.scan };

  function drawLog(state) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(LOG_PANEL.x, 0, LOG_PANEL.width, FIELD.height);
    context.fillStyle = PALETTE.panelBorder;
    context.fillRect(LOG_PANEL.x, 0, 1, FIELD.height);
    text('DISCOVERY LOG', LOG_PANEL.x + 18, 30, 16, PALETTE.text, 'left', 'bold');
    text(`${state.charted}/${state.totalBodies} bodies charted`, LOG_PANEL.x + 18, 52, 13, PALETTE.muted, 'left');
    context.fillStyle = PALETTE.panelBorder;
    context.fillRect(LOG_PANEL.x + 18, 62, LOG_PANEL.width - 36, 1);
    // Progress dots: one per body, gold when charted.
    const dotY = 84;
    state.bodies.forEach((body, i) => {
      const dx = LOG_PANEL.x + 26 + i * 30;
      context.fillStyle = body.charted ? PALETTE.gold : '#2a3350';
      context.beginPath();
      context.arc(dx, dotY, 7, 0, Math.PI * 2);
      context.fill();
      if (body.charted) {
        context.strokeStyle = '#201400';
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(dx - 3.5, dotY);
        context.lineTo(dx - 1, dotY + 3);
        context.lineTo(dx + 4, dotY - 3.5);
        context.stroke();
      }
    });
    context.fillStyle = PALETTE.panelBorder;
    context.fillRect(LOG_PANEL.x + 18, 100, LOG_PANEL.width - 36, 1);
    // Entries, newest at the bottom.
    const entries = state.log.slice(-LOG_PANEL.maxEntries);
    let y = 128;
    context.font = font(14);
    for (const entry of entries) {
      const lines = wrapText(context, entry.text, LOG_PANEL.width - 44);
      context.fillStyle = LOG_COLORS[entry.kind] || PALETTE.text;
      context.beginPath();
      context.arc(LOG_PANEL.x + 22, y - 4, 3.5, 0, Math.PI * 2);
      context.fill();
      for (const line of lines) {
        context.fillText(line, LOG_PANEL.x + 34, y);
        y += 18;
      }
      y += 8;
    }
    if (entries.length === 0) {
      context.fillStyle = PALETTE.muted;
      context.fillText('Nothing found yet.', LOG_PANEL.x + 34, y);
    }
    // Footer: controls reminder.
    context.fillStyle = PALETTE.panelBorder;
    context.fillRect(LOG_PANEL.x + 18, FIELD.height - 96, LOG_PANEL.width - 36, 1);
    context.fillStyle = PALETTE.muted;
    context.font = font(13);
    const hints = ['↑ thrust · ← → steer · S brake', 'E scan · click: set nav target', 'P pause · M mute sound'];
    hints.forEach((h, i) => context.fillText(h, LOG_PANEL.x + 18, FIELD.height - 72 + i * 20));
  }

  function drawMessage(state) {
    if (state.messageTimer <= 0 || !state.message) return;
    context.font = font(15);
    const w = context.measureText(state.message).width + 32;
    const x = (LOG_PANEL.x - w) / 2;
    const y = FIELD.height - 24;
    context.fillStyle = 'rgba(5, 8, 18, 0.85)';
    roundRect(x, y - 26, w, 34, 8);
    context.fill();
    context.fillStyle = PALETTE.text;
    context.textAlign = 'center';
    context.fillText(state.message, x + w / 2, y - 4);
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
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackground(state);
    drawSun(sun, state.elapsed);
    for (const body of state.bodies) {
      if (body.kind === 'planet') drawPlanet(body, sun, state.elapsed);
      else drawAnomaly(body, state.elapsed);
    }
    for (const c of state.crystals) drawCrystal(c, state.elapsed);
    for (const c of state.canisters) drawCanister(c, state.elapsed);
    // Nav target marker + dashed guidance line.
    if (state.navTarget && screen === SCREEN_PLAY) {
      const t = state.navTarget;
      context.strokeStyle = 'rgba(127, 178, 255, 0.6)';
      context.lineWidth = 2;
      context.setLineDash([8, 7]);
      context.beginPath();
      context.moveTo(state.ship.x, state.ship.y);
      context.lineTo(t.x, t.y);
      context.stroke();
      context.setLineDash([]);
      const pulse = 10 + 3 * Math.sin(state.elapsed * 5);
      context.strokeStyle = PALETTE.accent;
      context.beginPath();
      context.arc(t.x, t.y, pulse, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.arc(t.x, t.y, 2.5, 0, Math.PI * 2);
      context.fillStyle = PALETTE.accent;
      context.fill();
    }
    drawShip(state.ship, state.elapsed);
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
        'AETHER SURVEY',
        [
          'Pilot a survey ship across Sector Aether-7.',
          'Scan 6 planets and 3 anomalies. Gather Aether crystals.',
          'Finish the catalogue before your fuel runs out.',
          best > 0 ? `Best score: ${best}` : 'Your first survey awaits, Captain.',
        ],
        'Press Space or click to launch',
        PALETTE.accent,
      );
      return;
    }
    drawHud(state, scanReady);
    drawLog(state);
    drawMessage(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The sector will wait for you.'], 'Press P to resume', PALETTE.accent);
    } else if (screen === SCREEN_WIN) {
      drawPanel(
        'SURVEY COMPLETE',
        [
          `All ${state.totalBodies} bodies charted · ${state.crystalsCollected} Aether crystals`,
          `Fuel left: ${Math.ceil(state.fuel)} · Score: ${state.score}`,
          best > 0 ? `Best score: ${best}` : '',
        ],
        'Press Space or click to survey again',
        PALETTE.scan,
      );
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
  };
}
