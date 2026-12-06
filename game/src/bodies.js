// The sector's bodies, drawn: the sun with its corona glow, six planets with
// terminator shadow, rings, moons and surface detail (polar caps, lava cracks,
// continents, dunes, storm bands), three pulsing anomalies, Aether crystals,
// supply canisters and the asteroid belt. Every function takes the renderer's
// gfx bundle (canvas context plus text helpers) and one piece of world state;
// nothing here reads input or changes the game.
import { PALETTE } from './config.js';

export function drawAsteroids(gfx, state) {
  const context = gfx.ctx;
  const { text, font, roundRect } = gfx;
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

export function drawSun(gfx, sun, elapsed) {
  const context = gfx.ctx;
  const { text, font, roundRect } = gfx;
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
  // Corona streamers: slow-rotating flare arcs licking off the limb, and a
  // granulated surface so the disc reads as boiling plasma, not a billiard ball.
  context.save();
  context.translate(sun.x, sun.y);
  for (let i = 0; i < 9; i += 1) {
    const a = elapsed * 0.07 + (i / 9) * Math.PI * 2;
    const len = sun.radius * (1.25 + 0.22 * Math.sin(elapsed * 0.9 + i * 2.4));
    context.strokeStyle = 'rgba(255, 170, 80, 0.5)';
    context.lineWidth = 3.2;
    context.beginPath();
    context.arc(0, 0, len, a, a + 0.5);
    context.stroke();
  }
  context.restore();
  context.save();
  context.beginPath();
  context.arc(sun.x, sun.y, sun.radius, 0, Math.PI * 2);
  context.clip();
  for (let i = 0; i < 14; i += 1) {
    const a = i * 2.39996; // golden-angle scatter, same every frame
    const rr = sun.radius * 0.82 * Math.sqrt((i + 0.5) / 14);
    const gx = sun.x + Math.cos(a) * rr;
    const gy = sun.y + Math.sin(a) * rr;
    context.fillStyle = i % 2 === 0 ? 'rgba(255, 246, 216, 0.35)' : 'rgba(255, 140, 50, 0.3)';
    context.beginPath();
    context.arc(gx, gy, 4 + (i % 4) * 1.6, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
  text('Aether Prime', sun.x, sun.y + sun.radius + 22, 12.5, 'rgba(255, 214, 130, 0.85)', 'center', 'bold');
}

/** An Aether Gate: a swirling wormhole ring with a bright throat and name plate.
 *  Its twin shares the sector; the dashed tether between them is drawn by render. */
export function drawGate(gfx, gate, elapsed, cooldown) {
  const context = gfx.ctx;
  const { text, font, roundRect } = gfx;
  const { x, y, radius: r } = gate;
  const ready = cooldown <= 0;
  const glow = context.createRadialGradient(x, y, 0, x, y, r * 2.6);
  glow.addColorStop(0, gate.color + '88');
  glow.addColorStop(0.5, gate.color + '33');
  glow.addColorStop(1, gate.color + '00');
  context.globalAlpha = ready ? 0.9 : 0.4;
  context.fillStyle = glow;
  context.beginPath();
  context.arc(x, y, r * 2.6, 0, Math.PI * 2);
  context.fill();
  // Swirl arms winding into the throat.
  for (let arm = 0; arm < 3; arm += 1) {
    context.strokeStyle = gate.color;
    context.globalAlpha = (ready ? 0.95 : 0.45) - arm * 0.22;
    context.lineWidth = 3.4 - arm * 0.7;
    context.beginPath();
    for (let i = 0; i <= 22; i += 1) {
      const t = i / 22;
      const a = elapsed * (ready ? 1.6 : 0.5) + arm * 2.09 + t * 3.4;
      const rr = r * (1.15 - t * 0.95);
      const px = x + Math.cos(a) * rr;
      const py = y + Math.sin(a) * rr * 0.92;
      if (i === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    }
    context.stroke();
  }
  context.globalAlpha = 1;
  // Throat + rim.
  const throat = context.createRadialGradient(x, y, 0, x, y, r * 0.55);
  throat.addColorStop(0, '#ffffff');
  throat.addColorStop(0.45, gate.color);
  throat.addColorStop(1, 'rgba(4, 6, 16, 0)');
  context.fillStyle = throat;
  context.beginPath();
  context.arc(x, y, r * 0.55, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = gate.color;
  context.globalAlpha = ready ? 0.9 : 0.4;
  context.lineWidth = 2.2;
  context.setLineDash([7, 6]);
  context.beginPath();
  context.arc(x, y, r + 7, elapsed * 0.8, elapsed * 0.8 + Math.PI * 2);
  context.stroke();
  context.setLineDash([]);
  context.globalAlpha = 1;
  // Name plate.
  context.font = font(13.5, 'bold');
  const label = `◎ ${gate.name}`;
  const w = Math.max(context.measureText(label).width, context.measureText('wormhole · fly through').width) + 18;
  context.fillStyle = 'rgba(5, 8, 18, 0.72)';
  roundRect(x - w / 2, y + r + 14, w, 36, 8);
  context.fill();
  context.strokeStyle = gate.color + '99';
  context.lineWidth = 1;
  roundRect(x - w / 2, y + r + 14, w, 36, 8);
  context.stroke();
  text(label, x, y + r + 30, 13.5, gate.color, 'center', 'bold');
  text(ready ? 'wormhole · fly through' : 'wormhole · recharging', x, y + r + 45, 11, PALETTE.muted, 'center');
}

/** Comet Vesper: an icy head with a long double tail streaming away from the sun.
 *  Skimming it harvests ice for oxygen (world.js owns the rule). */
export function drawComet(gfx, comet, sun, elapsed) {
  const context = gfx.ctx;
  const { text } = gfx;
  const away = Math.atan2(comet.y - sun.y, comet.x - sun.x);
  const tailLen = 190;
  // Ion tail: straight, blue, away from the sun. Dust tail: curved, pale gold.
  for (const [spread, color, width] of [[0, 'rgba(120, 200, 255, 0.65)', 6], [0.16, 'rgba(255, 230, 180, 0.45)', 11], [-0.13, 'rgba(160, 230, 255, 0.4)', 8]]) {
    const a = away + spread + 0.05 * Math.sin(elapsed * 2 + spread * 20);
    const grad = context.createLinearGradient(comet.x, comet.y, comet.x + Math.cos(a) * tailLen, comet.y + Math.sin(a) * tailLen);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(120, 200, 255, 0)');
    context.strokeStyle = grad;
    context.lineWidth = width;
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(comet.x, comet.y);
    context.quadraticCurveTo(
      comet.x + Math.cos(a) * tailLen * 0.55,
      comet.y + Math.sin(a) * tailLen * 0.55,
      comet.x + Math.cos(a + spread * 0.7) * tailLen,
      comet.y + Math.sin(a + spread * 0.7) * tailLen,
    );
    context.stroke();
  }
  context.lineCap = 'butt';
  const glow = context.createRadialGradient(comet.x, comet.y, 0, comet.x, comet.y, 30);
  glow.addColorStop(0, 'rgba(200, 240, 255, 0.85)');
  glow.addColorStop(1, 'rgba(160, 220, 255, 0)');
  context.fillStyle = glow;
  context.beginPath();
  context.arc(comet.x, comet.y, 30, 0, Math.PI * 2);
  context.fill();
  const head = context.createRadialGradient(comet.x - 3, comet.y - 3, 1, comet.x, comet.y, 10);
  head.addColorStop(0, '#ffffff');
  head.addColorStop(0.6, '#cfeeff');
  head.addColorStop(1, '#7fb2d8');
  context.fillStyle = head;
  context.beginPath();
  context.arc(comet.x, comet.y, 9, 0, Math.PI * 2);
  context.fill();
  text('☄ Comet Vesper', comet.x, comet.y - 20, 12.5, '#aee6ff', 'center', 'bold');
}

export function drawPlanet(gfx, body, sun, elapsed) {
  const context = gfx.ctx;
  const { text, font, roundRect } = gfx;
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
  // City lights on the jungle world's night side: someone down there is awake.
  if (body.name === 'Talmar') {
    for (let i = 0; i < 16; i += 1) {
      const a = body.band + i * 2.39996;
      const rr = r * (0.25 + 0.65 * ((i * 37) % 10) / 10);
      const lx = x + Math.cos(a) * rr;
      const ly = y + Math.sin(a) * rr;
      const facing = Math.cos(Math.atan2(ly - y, lx - x) - sunAngle);
      if (facing > 0.15) continue; // day side: lights washed out
      context.fillStyle = 'rgba(255, 214, 130, 0.9)';
      context.beginPath();
      context.arc(lx, ly, 1.3, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.restore();
  // Rim light: a bright limb arc on the sunward side.
  context.strokeStyle = body.light;
  context.globalAlpha = 0.75;
  context.lineWidth = 2.4;
  context.beginPath();
  context.arc(x, y, r - 1, sunAngle - 1.05, sunAngle + 1.05);
  context.stroke();
  context.globalAlpha = 1;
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
  drawLabel(gfx, body, x, y + r + 14);
}

/** Name plate under a body: name, kind, and charted/unscanned state on a dark pill. */
export function drawLabel(gfx, body, x, y) {
  const context = gfx.ctx;
  const { text, font, roundRect } = gfx;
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

export function drawAnomaly(gfx, body, elapsed) {
  const context = gfx.ctx;
  const { text, font, roundRect } = gfx;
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
  drawLabel(gfx, body, x, y + r + 16);
}

export function drawCrystal(gfx, c, elapsed) {
  const context = gfx.ctx;
  const { text, font, roundRect } = gfx;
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

export function drawCanister(gfx, c, elapsed) {
  const context = gfx.ctx;
  const { text, font, roundRect } = gfx;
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
