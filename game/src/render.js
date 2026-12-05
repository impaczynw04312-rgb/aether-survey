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
export const SCREEN_MAP = 'map';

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

  function drawAsteroids(state) {
    for (const a of state.asteroids || []) {
      context.save();
      context.translate(a.x, a.y);
      context.rotate(a.rot);
      context.fillStyle = '#6e6257';
      context.beginPath();
      for (let i = 0; i < 7; i += 1) {
        const ang = (i / 7) * Math.PI * 2;
        const rr = a.r * (0.72 + 0.4 * Math.abs(Math.sin(a.seed * 9 + i * 2.3)));
        if (i === 0) context.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
        else context.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      }
      context.closePath();
      context.fill();
      context.fillStyle = 'rgba(255,235,200,0.35)';
      context.beginPath();
      context.arc(-a.r * 0.3, -a.r * 0.3, a.r * 0.32, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }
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
      context.globalAlpha = 0.22;
      context.fillStyle = body.dark;
      for (let i = 0; i < 4; i += 1) {
        const a = body.band + i * 1.7;
        context.beginPath();
        context.ellipse(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.45, r * 0.36, r * 0.22, a, 0, Math.PI * 2);
        context.fill();
      }
      context.globalAlpha = 1;
      if (body.name === 'Kessho') { // polar caps + ice cracks
        context.fillStyle = 'rgba(255,255,255,0.9)';
        context.beginPath(); context.ellipse(x, y - r * 0.86, r * 0.55, r * 0.24, 0, 0, Math.PI * 2); context.fill();
        context.beginPath(); context.ellipse(x, y + r * 0.88, r * 0.48, r * 0.2, 0, 0, Math.PI * 2); context.fill();
        context.strokeStyle = 'rgba(90,140,180,0.7)'; context.lineWidth = 1.6;
        context.beginPath(); context.moveTo(x - r * 0.6, y + r * 0.1); context.lineTo(x - r * 0.1, y - r * 0.25); context.lineTo(x + r * 0.5, y + r * 0.05); context.stroke();
      } else if (body.name === 'Ostryn') { // glowing lava cracks
        context.strokeStyle = '#ffb347'; context.lineWidth = 2.4;
        context.shadowColor = '#ff7a3c'; context.shadowBlur = 8;
        for (let i = 0; i < 3; i += 1) {
          const a = body.band + i * 2.2;
          context.beginPath();
          context.moveTo(x + Math.cos(a) * r * 0.15, y + Math.sin(a) * r * 0.15);
          context.lineTo(x + Math.cos(a + 0.5) * r * 0.55, y + Math.sin(a + 0.5) * r * 0.55);
          context.lineTo(x + Math.cos(a + 0.2) * r * 0.9, y + Math.sin(a + 0.2) * r * 0.9);
          context.stroke();
        }
        context.shadowBlur = 0;
      } else if (body.name === 'Nerev' || body.name === 'Talmar') { // continents + cloud swirls
        context.fillStyle = body.name === 'Nerev' ? 'rgba(120,200,140,0.75)' : 'rgba(240,230,160,0.5)';
        for (let i = 0; i < 3; i += 1) {
          const a = body.band + i * 2.4;
          context.beginPath();
          context.ellipse(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.4, r * 0.3, r * 0.18, a, 0, Math.PI * 2);
          context.fill();
        }
        context.strokeStyle = 'rgba(255,255,255,0.65)'; context.lineWidth = 3;
        for (let i = 0; i < 3; i += 1) {
          context.beginPath();
          context.arc(x, y, r * (0.45 + i * 0.22), body.band + i * 1.9, body.band + i * 1.9 + 1.7);
          context.stroke();
        }
      } else if (body.name === 'Virelia') { // dune stripes + dust storm
        context.strokeStyle = 'rgba(122,78,34,0.55)'; context.lineWidth = 2.2;
        for (let i = -2; i <= 2; i += 1) {
          context.beginPath();
          context.arc(x, y + i * r * 0.34, r * 0.82, 0.25, Math.PI - 0.25);
          context.stroke();
        }
        context.fillStyle = 'rgba(238,192,132,0.5)';
        context.beginPath(); context.ellipse(x + r * 0.3, y - r * 0.2, r * 0.34, r * 0.18, -0.4, 0, Math.PI * 2); context.fill();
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
    // Orbiting moon on the worlds that have one.
    if (body.moon) {
      const ma = elapsed * 0.35 + body.band;
      const mx = x + Math.cos(ma) * (r + 26);
      const my = y + Math.sin(ma) * (r + 26) * 0.55;
      context.strokeStyle = 'rgba(200,215,255,0.25)';
      context.lineWidth = 1;
      context.beginPath();
      context.ellipse(x, y, r + 26, (r + 26) * 0.55, 0, 0, Math.PI * 2);
      context.stroke();
      const mg = context.createRadialGradient(mx - 2, my - 2, 1, mx, my, 7);
      mg.addColorStop(0, '#f2f4f8'); mg.addColorStop(1, '#8a93a8');
      context.fillStyle = mg;
      context.beginPath(); context.arc(mx, my, 6.5, 0, Math.PI * 2); context.fill();
    }
    drawLabel(body, x, y + r + 14);
  }

  /** Name plate under a body: name, kind, and charted/unscanned state on a dark pill. */
  function drawLabel(body, x, y) {
    const title = body.charted ? `✓ ${body.name}` : body.name;
    const kind = body.type.replace(' world', '');
    const sub = body.charted ? `${kind} · ${body.temp}` : `${kind} · unscanned`;
    context.font = font(15, 'bold');
    const w = Math.max(context.measureText(title).width, context.measureText(sub).width) + 20;
    context.fillStyle = 'rgba(5, 8, 18, 0.72)';
    roundRect(x - w / 2, y, w, 38, 8);
    context.fill();
    context.strokeStyle = body.charted ? 'rgba(242,201,76,0.55)' : 'rgba(127,178,255,0.35)';
    context.lineWidth = 1;
    roundRect(x - w / 2, y, w, 38, 8);
    context.stroke();
    text(title, x, y + 16, 15, body.charted ? PALETTE.gold : PALETTE.text, 'center', 'bold');
    text(sub, x, y + 32, 11.5, PALETTE.muted, 'center');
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
    drawLabel(body, x, y + r + 16);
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
    // Soft glow so the ship reads at a glance, even shrunk on a contact sheet.
    const glow = context.createRadialGradient(x, y, 0, x, y, 44);
    glow.addColorStop(0, 'rgba(127, 220, 255, 0.35)');
    glow.addColorStop(1, 'rgba(127, 220, 255, 0)');
    context.fillStyle = glow;
    context.beginPath(); context.arc(x, y, 44, 0, Math.PI * 2); context.fill();
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.scale(1.5, 1.5);
    if (ship.thrusting) {
      const flame = 22 + 9 * Math.sin(elapsed * 40);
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
    // Scan flash ring.
    // (Drawn by the caller when scanFlash > 0.)
  }

  function drawHud(state, scanReady) {
    context.fillStyle = 'rgba(5, 8, 18, 0.88)';
    context.fillRect(0, 0, LOG_PANEL.x, HUD_H);
    context.fillStyle = PALETTE.panelBorder;
    context.fillRect(0, HUD_H, LOG_PANEL.x, 1);
    text('AETHER SURVEY', 20, 27, 19, PALETTE.text, 'left', 'bold');
    text('SECTOR AETHER-7 · TAB = STAR CHART', 20, 49, 11, PALETTE.muted, 'left');
    // Three resource bars: fuel, oxygen, hull — the route is a three-way decision.
    const bar = (x, label, value, color) => {
      text(label, x, 24, 11.5, PALETTE.muted, 'left', 'bold');
      text(`${Math.ceil(value)}`, x + 86, 24, 13, value <= 22 ? PALETTE.danger : PALETTE.text, 'right', 'bold');
      context.fillStyle = '#1a2238';
      roundRect(x, 30, 88, 13, 6);
      context.fill();
      context.fillStyle = value <= 22 ? PALETTE.danger : color;
      if (value > 0) { roundRect(x, 30, Math.max(12, 88 * Math.min(1, value / 100)), 13, 6); context.fill(); }
      context.strokeStyle = 'rgba(255,255,255,0.18)';
      context.lineWidth = 1;
      roundRect(x, 30, 88, 13, 6);
      context.stroke();
    };
    bar(196, 'FUEL', state.fuel, PALETTE.fuel);
    bar(300, 'O₂', state.oxygen, PALETTE.oxygen);
    bar(404, 'HULL', state.hull, PALETTE.hull);
    // Crystals.
    context.fillStyle = PALETTE.crystal;
    context.save();
    context.translate(522, 36);
    context.rotate(Math.PI / 4);
    context.fillRect(-7, -7, 14, 14);
    context.restore();
    text(`${state.crystalsCollected}`, 538, 40, 20, PALETTE.text, 'left', 'bold');
    text('AETHER ◆', 522, 58, 10.5, PALETTE.muted, 'left');
    // Charted count.
    text('CHARTED', 648, 24, 11.5, PALETTE.muted, 'left', 'bold');
    text(`${state.charted} / ${state.totalBodies}`, 648, 46, 19, state.charted === state.totalBodies ? PALETTE.gold : PALETTE.text, 'left', 'bold');
    // Score.
    text('SCORE', 742, 24, 11.5, PALETTE.muted, 'left', 'bold');
    text(`${state.score}`, 742, 46, 19, PALETTE.gold, 'left', 'bold');
    // Time + contracts done.
    const mins = Math.floor(state.elapsed / 60);
    const secs = Math.floor(state.elapsed % 60);
    text('TIME', 838, 24, 11.5, PALETTE.muted, 'left', 'bold');
    text(`${mins}:${String(secs).padStart(2, '0')}`, 838, 46, 19, PALETTE.muted, 'left');
    if (state.hazard) text(state.hazard, 484, 86, 14, PALETTE.danger, 'center', 'bold');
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
    text('Click = nav target · ↑ thrust · E scan · Tab star chart', b.x + b.w + 16, b.y + 30, 13.5, PALETTE.muted, 'left');
  }

  /** Last scan readout card, bottom-right of the playfield: what the scan answered. */
  function drawScanCard(state) {
    const body = state.lastScan;
    if (!body) return;
    const w = 292;
    const h = 80;
    const x = 16;
    const y = HUD_H + 12;
    context.fillStyle = 'rgba(8, 14, 30, 0.9)';
    roundRect(x, y, w, h, 10);
    context.fill();
    context.strokeStyle = PALETTE.scan;
    context.lineWidth = 1.6;
    roundRect(x, y, w, h, 10);
    context.stroke();
    text(`◉ SCAN: ${body.name.toUpperCase()}`, x + 14, y + 22, 15, PALETTE.scan, 'left', 'bold');
    text(`${body.type} · ${body.temp} · ${body.grav}`, x + 14, y + 42, 13.5, PALETTE.text, 'left');
    text(`Atmosphere: ${body.atmo} · Yield: ${body.yield}`, x + 14, y + 62, 12.5, PALETTE.gold, 'left');
  }

  const LOG_COLORS = { info: PALETTE.text, planet: PALETTE.gold, anomaly: '#c9a6ff', crystal: PALETTE.crystal, warn: PALETTE.danger, win: PALETTE.scan, contract: PALETTE.contract };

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
    // Contracts block: side goals that pay for detours.
    const cy = 452;
    context.fillStyle = PALETTE.panelBorder;
    context.fillRect(LOG_PANEL.x + 18, cy - 18, LOG_PANEL.width - 36, 1);
    text('CONTRACTS', LOG_PANEL.x + 18, cy + 2, 13, PALETTE.contract, 'left', 'bold');
    (state.contracts || []).forEach((c, i) => {
      const yy = cy + 24 + i * 34;
      text(c.done ? '✓' : '○', LOG_PANEL.x + 18, yy, 14, c.done ? PALETTE.scan : PALETTE.muted, 'left', 'bold');
      text(c.text, LOG_PANEL.x + 38, yy, 12.5, c.done ? PALETTE.muted : PALETTE.text, 'left');
      text(c.reward, LOG_PANEL.x + 38, yy + 15, 11.5, PALETTE.gold, 'left');
    });
    drawMinimap(state);
    // Footer: controls reminder.
    context.fillStyle = PALETTE.muted;
    context.font = font(12);
    context.fillText('↑ thrust · ← → steer · S brake · E scan', LOG_PANEL.x + 18, FIELD.height - 28);
    context.fillText('Click nav · Tab chart · P pause · M mute', LOG_PANEL.x + 18, FIELD.height - 10);
  }

  /** Sector minimap in the log panel: sun, bodies, ship and nav line at a glance. */
  function drawMinimap(state) {
    const mx = LOG_PANEL.x + 18;
    const my = 578;
    const mw = LOG_PANEL.width - 36;
    const mh = 92;
    text(`SECTOR MAP${state.upgrades.length ? ` · ⚙ ${state.upgrades.join(' + ')}` : ''}`, mx, my - 6, 12, PALETTE.accent, 'left', 'bold');
    context.fillStyle = 'rgba(6, 10, 24, 0.92)';
    roundRect(mx, my, mw, mh, 8);
    context.fill();
    context.strokeStyle = PALETTE.panelBorder;
    context.lineWidth = 1;
    roundRect(mx, my, mw, mh, 8);
    context.stroke();
    const sx = (v) => mx + (v / LOG_PANEL.x) * mw;
    const sy = (v) => my + (v / FIELD.height) * mh;
    context.fillStyle = '#ffd67e';
    context.beginPath(); context.arc(sx(560), sy(340), 5, 0, Math.PI * 2); context.fill();
    for (const b of state.bodies) {
      context.fillStyle = b.charted ? PALETTE.gold : (b.kind === 'anomaly' ? '#c9a6ff' : PALETTE.accent);
      context.beginPath(); context.arc(sx(b.x), sy(b.y), b.charted ? 3.4 : 2.8, 0, Math.PI * 2); context.fill();
    }
    if (state.navTarget) {
      context.strokeStyle = PALETTE.route;
      context.setLineDash([3, 3]);
      context.beginPath();
      context.moveTo(sx(state.ship.x), sy(state.ship.y));
      context.lineTo(sx(state.navTarget.x), sy(state.navTarget.y));
      context.stroke();
      context.setLineDash([]);
    }
    context.fillStyle = '#ffffff';
    context.save();
    context.translate(sx(state.ship.x), sy(state.ship.y));
    context.rotate(state.ship.angle);
    context.beginPath();
    context.moveTo(7, 0); context.lineTo(-5, -4); context.lineTo(-5, 4); context.closePath();
    context.fill();
    context.restore();
  }

  function drawMessage(state) {
    if (state.messageTimer <= 0 || !state.message) return;
    context.font = font(15);
    const w = context.measureText(state.message).width + 32;
    const x = (LOG_PANEL.x - w) / 2;
    const y = FIELD.height - 116;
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

  /** Full star-chart overlay (Tab/C): orbits, every body named, route + fuel estimate. */
  function drawStarChart(state, sun) {
    context.fillStyle = '#040610';
    context.fillRect(0, 0, LOG_PANEL.x, FIELD.height);
    text('STAR CHART — SECTOR AETHER-7', 36, 48, 26, PALETTE.text, 'left', 'bold');
    text('Gold = charted · blue = planet · violet = anomaly · dashed gold = your route', 36, 74, 14, PALETTE.muted, 'left');
    drawOrbits(sun);
    // Sun marker.
    const sg = context.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, 60);
    sg.addColorStop(0, 'rgba(255,214,130,0.8)'); sg.addColorStop(1, 'rgba(255,170,80,0)');
    context.fillStyle = sg;
    context.beginPath(); context.arc(sun.x, sun.y, 60, 0, Math.PI * 2); context.fill();
    context.fillStyle = '#ffd67e';
    context.beginPath(); context.arc(sun.x, sun.y, 17, 0, Math.PI * 2); context.fill();
    text('Aether Prime', sun.x, sun.y + 36, 13, PALETTE.gold, 'center', 'bold');
    for (const b of state.bodies) {
      context.strokeStyle = b.charted ? PALETTE.gold : (b.kind === 'anomaly' ? '#c9a6ff' : PALETTE.accent);
      context.lineWidth = 2;
      context.beginPath(); context.arc(b.x, b.y, Math.max(13, b.radius * 0.55), 0, Math.PI * 2); context.stroke();
      context.fillStyle = b.kind === 'planet' ? b.base : b.color;
      context.beginPath(); context.arc(b.x, b.y, Math.max(9, b.radius * 0.42), 0, Math.PI * 2); context.fill();
      text(`${b.charted ? '✓ ' : ''}${b.name}`, b.x, b.y - Math.max(13, b.radius * 0.55) - 8, 14, b.charted ? PALETTE.gold : PALETTE.text, 'center', 'bold');
      text(b.charted ? `${b.type} · ${b.temp}` : `${b.type} · unscanned`, b.x, b.y + Math.max(13, b.radius * 0.55) + 18, 11.5, PALETTE.muted, 'center');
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
    const done = (state.contracts || []).filter((c) => c.done).length;
    text(`Contracts ${done}/3 · upgrades: ${state.upgrades.join(', ') || 'none'} · time ${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, '0')}`, LOG_PANEL.x / 2, y + h - 52, 14.5, PALETTE.contract, 'center');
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
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawBackground(state);
    drawOrbits(sun);
    drawAsteroids(state);
    drawSun(sun, state.elapsed);
    for (const body of state.bodies) {
      if (body.kind === 'planet') drawPlanet(body, sun, state.elapsed);
      else drawAnomaly(body, state.elapsed);
    }
    for (const c of state.crystals) drawCrystal(c, state.elapsed);
    for (const c of state.canisters) drawCanister(c, state.elapsed);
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
    drawShip(state.ship, state.elapsed);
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
          '↑ thrust · ← → steer · E scan · click nav · Tab star chart',
          best > 0 ? `Best score: ${best}` : 'Your first survey awaits, Captain.',
        ],
        'Press Space or click to launch',
        PALETTE.accent,
      );
      drawLog(state);
      return;
    }
    if (screen === SCREEN_MAP) {
      drawLog(state);
      drawStarChart(state, sun);
      return;
    }
    drawHud(state, scanReady);
    drawLog(state);
    if (screen === SCREEN_PLAY) drawScanCard(state);
    drawMessage(state);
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
