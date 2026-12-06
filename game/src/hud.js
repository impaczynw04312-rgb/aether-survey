// The instruments: the top HUD (fuel / oxygen / hull gauges, Aether, charted
// count, score, time, scan button), the last scan's readout card, the discovery
// log panel with progress dots, contracts and sector minimap, and transient
// message toasts. Drawing only — every function takes the renderer's gfx bundle
// (canvas context plus text helpers) and the world state it reports on.
import { FIELD, LOG_PANEL, PALETTE } from './config.js';

export const HUD_H = 64;
/** The scan button, in field coordinates. */
export const SCAN_BUTTON = { x: 24, y: 652, w: 176, h: 48 };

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


export function drawHud(gfx, state, scanReady) {
  const context = gfx.ctx;
  const { text, font, roundRect } = gfx;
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
  text('Click = nav · ↑ thrust · Shift boost · E scan · F resonance · ◎ gates · Tab chart', b.x + b.w + 16, b.y + 30, 13.5, PALETTE.muted, 'left');
}

/** Last scan readout card, bottom-right of the playfield: what the scan answered. */
export function drawScanCard(gfx, state) {
  const context = gfx.ctx;
  const { text, font, roundRect } = gfx;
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

export function drawLog(gfx, state) {
  const context = gfx.ctx;
  const { text, font, roundRect } = gfx;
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
  const cy = 436;
  context.fillStyle = PALETTE.panelBorder;
  context.fillRect(LOG_PANEL.x + 18, cy - 18, LOG_PANEL.width - 36, 1);
  text('CONTRACTS', LOG_PANEL.x + 18, cy + 2, 13, PALETTE.contract, 'left', 'bold');
  (state.contracts || []).forEach((c, i) => {
    const yy = cy + 22 + i * 29;
    text(c.done ? '✓' : '○', LOG_PANEL.x + 18, yy, 14, c.done ? PALETTE.scan : PALETTE.muted, 'left', 'bold');
    text(c.text, LOG_PANEL.x + 38, yy, 12.5, c.done ? PALETTE.muted : PALETTE.text, 'left');
    text(c.reward, LOG_PANEL.x + 38, yy + 14, 11.5, PALETTE.gold, 'left');
  });
  drawMinimap(gfx, state);
  // Footer: controls reminder.
  context.fillStyle = PALETTE.muted;
  context.font = font(12);
  context.fillText('↑ thrust · ←→ steer · Shift boost · E scan', LOG_PANEL.x + 18, FIELD.height - 28);
  context.fillText('F resonance · ◎ gates · Tab chart · P pause', LOG_PANEL.x + 18, FIELD.height - 10);
}

/** Sector minimap in the log panel: sun, bodies, ship and nav line at a glance. */
export function drawMinimap(gfx, state) {
  const context = gfx.ctx;
  const { text, font, roundRect } = gfx;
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
  // Gates + comet on the minimap, so the shortcuts are always in view.
  for (const gate of state.gates || []) {
    context.strokeStyle = gate.color;
    context.lineWidth = 1.8;
    context.beginPath(); context.arc(sx(gate.x), sy(gate.y), 4.6, 0, Math.PI * 2); context.stroke();
  }
  if (state.comet) {
    context.fillStyle = '#cfeeff';
    context.beginPath(); context.arc(sx(state.comet.x), sy(state.comet.y), 3, 0, Math.PI * 2); context.fill();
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

export function drawMessage(gfx, state) {
  const context = gfx.ctx;
  const { text, font, roundRect } = gfx;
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
