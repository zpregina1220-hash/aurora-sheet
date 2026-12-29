// Aurora Sheet rendering: one top-down sheet under northern lights, drawn
// entirely with canvas paths — no images, no fonts to load, no network.

import { SHEET, distToTee } from './physics.js';

export const VIEW = { w: 1280, h: 720 };
const SCALE = 24.65;
const ORIGIN_X = 36 + 1.5 * SCALE;
const CENTRE_Y = 266;

export function toScreen(x, y) {
  return [ORIGIN_X + x * SCALE, CENTRE_Y - y * SCALE];
}
export function toWorld(px, py) {
  return [(px - ORIGIN_X) / SCALE, (CENTRE_Y - py) / SCALE];
}

const COL = {
  ink: '#eaf6ff',
  dim: '#9fc3d9',
  faint: '#5f87a0',
  panel: 'rgba(10, 28, 44, 0.88)',
  panelEdge: 'rgba(125, 211, 252, 0.35)',
  you: '#e23b3b',
  youDark: '#8f1d1d',
  cpu: '#f2b705',
  cpuDark: '#9a7203',
  teal: '#2dd4bf',
  violet: '#a78bfa',
};

export function teamColour(team) { return team === 'you' ? COL.you : COL.cpu; }

export function draw(ctx, s, time) {
  ctx.clearRect(0, 0, VIEW.w, VIEW.h);
  drawArena(ctx, time);
  drawSheet(ctx, s);
  drawBrushMarks(ctx, s);
  if (s.aim && (s.mode === 'aim' || s.mode === 'charge')) drawAim(ctx, s, time);
  drawStones(ctx, s, time);
  drawParticles(ctx, s);
  drawHud(ctx, s);
  drawBottomPanel(ctx, s, time);
  if (s.mode === 'title') drawTitle(ctx, s, time);
  if (s.mode === 'help') drawHelp(ctx, s);
  if (s.mode === 'endScore') drawEndScore(ctx, s);
  if (s.mode === 'matchEnd') drawMatchEnd(ctx, s, time);
  if (s.paused) drawPaused(ctx);
  drawButtons(ctx, s);
}

function drawArena(ctx, time) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#04101e');
  g.addColorStop(0.45, '#0a2138');
  g.addColorStop(1, '#050d17');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Aurora ribbons drifting over the far boards.
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    for (let x = -40; x <= VIEW.w + 40; x += 32) {
      const y = 34 + band * 26 + Math.sin(x / 210 + time * 0.00022 + band * 1.7) * 17
        + Math.sin(x / 83 - time * 0.00013) * 6;
      if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.lineTo(VIEW.w + 40, -30);
    ctx.lineTo(-40, -30);
    ctx.closePath();
    const ag = ctx.createLinearGradient(0, 0, 0, 130);
    const hue = band === 1 ? '167,139,250' : '45,212,191';
    ag.addColorStop(0, `rgba(${hue},0.20)`);
    ag.addColorStop(1, `rgba(${hue},0)`);
    ctx.fillStyle = ag;
    ctx.fill();
  }
  // Stars through the arena glass.
  ctx.fillStyle = 'rgba(234,246,255,0.7)';
  for (let i = 0; i < 70; i++) {
    const x = (i * 173.3) % VIEW.w;
    const y = (i * 67.7) % 108;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.001 + i));
    ctx.globalAlpha = tw * 0.8;
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;
}

function sheetRect() {
  const [x0, yTop] = toScreen(SHEET.x0, SHEET.halfWidth);
  const [x1, yBot] = toScreen(SHEET.x1, -SHEET.halfWidth);
  return { x0, yTop, x1, yBot };
}

function drawSheet(ctx, s) {
  const { x0, yTop, x1, yBot } = sheetRect();
  // Boards and shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, x0 - 12, yTop - 8, x1 - x0 + 24, yBot - yTop + 26, 14); ctx.fill();
  ctx.fillStyle = '#12334d';
  roundRect(ctx, x0 - 12, yTop - 12, x1 - x0 + 24, yBot - yTop + 24, 14); ctx.fill();
  // Ice with a centre sheen.
  const ice = ctx.createLinearGradient(0, yTop, 0, yBot);
  ice.addColorStop(0, '#cfe6f4');
  ice.addColorStop(0.5, '#eef8fd');
  ice.addColorStop(1, '#c3deed');
  ctx.fillStyle = ice;
  roundRect(ctx, x0, yTop, x1 - x0, yBot - yTop, 8); ctx.fill();
  // Pebble speckle, deterministic so it never shimmers.
  ctx.fillStyle = 'rgba(120,170,205,0.20)';
  for (let i = 0; i < 420; i++) {
    const px = x0 + ((i * 269.7) % (x1 - x0));
    const py = yTop + ((i * 151.3) % (yBot - yTop));
    ctx.fillRect(px, py, 2, 1.4);
  }
  // A polished centre lane and distance ticks, so the long ice reads as ice.
  const lane = ctx.createLinearGradient(0, CENTRE_Y - 46, 0, CENTRE_Y + 46);
  lane.addColorStop(0, 'rgba(255,255,255,0)');
  lane.addColorStop(0.5, 'rgba(255,255,255,0.38)');
  lane.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = lane;
  ctx.fillRect(x0, CENTRE_Y - 46, x1 - x0, 92);
  ctx.fillStyle = 'rgba(43,108,176,0.35)';
  for (let wx = 5; wx < SHEET.x1 - 2; wx += 5) {
    const [tx] = toScreen(wx, 0);
    ctx.fillRect(tx, yTop + 4, 2, 9);
    ctx.fillRect(tx, yBot - 13, 2, 9);
  }
  ctx.save();
  ctx.translate(430, CENTRE_Y + 96);
  ctx.fillStyle = 'rgba(43,108,176,0.13)';
  ctx.font = '900 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('A U R O R A   S H E E T', 0, 0);
  ctx.restore();
  // Centre line and side lines.
  line(ctx, x0, CENTRE_Y, x1, CENTRE_Y, 'rgba(43,108,176,0.35)', 2);
  line(ctx, x0, yTop + 7, x1, yTop + 7, 'rgba(43,108,176,0.30)', 2);
  line(ctx, x0, yBot - 7, x1, yBot - 7, 'rgba(43,108,176,0.30)', 2);
  // Hog lines, tee line, back line.
  for (const [wx, colour, width] of [
    [SHEET.nearHogX, '#c53030', 5], [SHEET.farHogX, '#c53030', 5],
    [SHEET.teeX, 'rgba(43,108,176,0.55)', 2], [SHEET.backX, '#2b6cb0', 4],
  ]) {
    const [px] = toScreen(wx, 0);
    line(ctx, px, yTop, px, yBot, colour, width);
  }
  // The house: 12, 8, 4 feet and the button.
  drawHouse(ctx, ...toScreen(SHEET.teeX, 0), SCALE);
  // Hack at the delivery end.
  const [hackX] = toScreen(SHEET.hackX, 0);
  ctx.fillStyle = '#33475c';
  roundRect(ctx, hackX - 16, CENTRE_Y - 20, 10, 40, 3); ctx.fill();
  ctx.fillStyle = 'rgba(51,71,92,0.75)';
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const [hogPx] = toScreen(SHEET.farHogX, 0);
  ctx.fillText('HOG LINE', hogPx, yBot - 12);
  const [teePx] = toScreen(SHEET.teeX, 0);
  ctx.fillText('TEE', teePx, yTop + 18);
  // Sponsor boards along the near side — original names for an original rink.
  ctx.font = '700 13px system-ui, sans-serif';
  const boards = ['AURORA SHEET', 'NORTHLIGHT', 'PEBBLE & CO', 'SKIP’S CHOICE', 'AURORA SHEET'];
  boards.forEach((word, i) => {
    const bx = 130 + i * 255;
    ctx.fillStyle = i % 2 ? 'rgba(167,139,250,0.85)' : 'rgba(45,212,191,0.9)';
    ctx.fillText(word, bx, yBot + 30);
  });
}

export function drawHouse(ctx, cx, cy, scale) {
  const rings = [
    [SHEET.houseR, '#2b6cb0'],
    [SHEET.houseR * 0.67, '#f4fafd'],
    [SHEET.houseR * 0.34, '#c53030'],
    [0.16, '#f4fafd'],
  ];
  for (const [r, colour] of rings) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 0.07 * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#2b6cb0';
  ctx.fill();
}

function drawBrushMarks(ctx, s) {
  // The melted trail the brush leaves: a glowing wake that fades slowly.
  for (const m of s.brushMarks) {
    const [px, py] = toScreen(m.x, m.y);
    ctx.beginPath();
    ctx.ellipse(px, py, 15, 8, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(125,211,252,${0.20 * m.life})`;
    ctx.fill();
  }
}

function drawAim(ctx, s, time) {
  const preview = s.aim.preview;
  if (!preview) return;
  // Predicted line: dots that shrink as the stone would slow.
  preview.path.forEach((p, i) => {
    if (i === 0) return;
    const [px, py] = toScreen(p.x, p.y);
    const fade = Math.max(0.12, 0.75 - i * 0.016);
    ctx.beginPath();
    ctx.arc(px, py, Math.max(1.6, 4.2 - i * 0.07), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(14,116,144,${fade})`;
    ctx.fill();
  });
  if (preview.contact) {
    const [px, py] = toScreen(preview.contact.x, preview.contact.y);
    ctx.strokeStyle = 'rgba(194,65,12,0.9)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(px - 8, py - 8); ctx.lineTo(px + 8, py + 8);
    ctx.moveTo(px + 8, py - 8); ctx.lineTo(px - 8, py + 8);
    ctx.stroke();
  }
  // Ghost of where the thrown stone would rest.
  const rest = preview.thrown;
  if (rest && rest.live) {
    const [px, py] = toScreen(rest.x, rest.y);
    ctx.beginPath();
    ctx.arc(px, py, SHEET.stoneR * SCALE, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(14,116,144,0.85)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // The stone in hand, breathing at the hack.
  const bob = Math.sin(time * 0.004) * 1.5;
  const [hx, hy] = toScreen(SHEET.hackX, 0);
  drawStone(ctx, hx + 14 + bob, hy, SCALE, 'you', 0.4, false);
}

function drawStones(ctx, s, time) {
  const countingIds = new Set((s.counting?.counting || []).map((st) => st.id));
  const sorted = [...s.stones].filter((st) => st.live).sort((a, b) => a.y - b.y);
  for (const st of sorted) {
    const [px, py] = toScreen(st.x, st.y);
    if (countingIds.has(st.id)) {
      ctx.beginPath();
      ctx.arc(px, py, SHEET.stoneR * SCALE + 5 + Math.sin(time * 0.006) * 1.6, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(250,204,21,0.95)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    drawStone(ctx, px, py, SCALE, st.team, st.angle, st.moving);
  }
  // Sweepers ride in front of a moving stone, brush working side to side.
  const thrown = s.stones.find((st) => st.id === s.thrownId && st.live && st.moving);
  if (thrown && (s.mode === 'sliding' || s.mode === 'aiSliding')) {
    const [px, py] = toScreen(thrown.x, thrown.y);
    const effort = s.mode === 'sliding' ? s.sweep : 0.55;
    drawBrush(ctx, px + 26, py, time, effort, thrown.team);
  }
}

export function drawStone(ctx, px, py, scale, team, angle, moving) {
  const r = SHEET.stoneR * scale;
  ctx.beginPath();
  ctx.ellipse(px + 2, py + r * 0.55, r * 0.95, r * 0.42, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,60,90,0.28)';
  ctx.fill();
  const granite = ctx.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.15, px, py, r);
  granite.addColorStop(0, '#9fb4c4');
  granite.addColorStop(0.55, '#5d7285');
  granite.addColorStop(1, '#35485a');
  ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fillStyle = granite; ctx.fill();
  ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(20,40,60,0.65)'; ctx.stroke();
  // Running band.
  ctx.beginPath(); ctx.arc(px, py, r * 0.78, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(226,240,250,0.35)'; ctx.lineWidth = r * 0.16; ctx.stroke();
  // Handle in team colours, turned with the stone.
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(angle);
  ctx.fillStyle = teamColour(team);
  roundRect(ctx, -r * 0.62, -r * 0.20, r * 1.24, r * 0.40, r * 0.2); ctx.fill();
  ctx.fillStyle = team === 'you' ? COL.youDark : COL.cpuDark;
  roundRect(ctx, -r * 0.16, -r * 0.30, r * 0.32, r * 0.60, r * 0.14); ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.arc(px - r * 0.34, py - r * 0.42, r * 0.20, 0, Math.PI * 2);
  ctx.fillStyle = moving ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.38)';
  ctx.fill();
}

function drawBrush(ctx, px, py, time, effort, team) {
  const swing = Math.sin(time * (0.012 + effort * 0.02)) * (4 + effort * 13);
  // Two brush heads, working the ice ahead of the stone.
  for (const side of [-1, 1]) {
    const bx = px + 6;
    const by = py + side * 17 + swing * side;
    ctx.strokeStyle = 'rgba(51,71,92,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx + 26, by + side * 20);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(0.5 * side);
    ctx.fillStyle = teamColour(team);
    roundRect(ctx, -11, -4, 22, 8, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,60,0.7)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = -9; i <= 9; i += 3.6) ctx.fillRect(i, 3, 1.8, 4.5);
    ctx.restore();
  }
}

function drawParticles(ctx, s) {
  for (const p of s.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawHud(ctx, s) {
  ctx.fillStyle = COL.panel;
  roundRect(ctx, 24, 14, VIEW.w - 48, 56, 12); ctx.fill();
  ctx.strokeStyle = COL.panelEdge; ctx.lineWidth = 1; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = COL.ink;
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText('AURORA SHEET', 44, 40);
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = COL.dim;
  ctx.fillText(s.ice ? `${s.ice.name} — ${s.ice.note}` : '', 44, 60);
  // End, score, hammer in the middle where the eye lands.
  ctx.textAlign = 'center';
  ctx.fillStyle = COL.ink;
  ctx.font = '800 24px system-ui, sans-serif';
  const hammerMark = (team) => (s.hammer === team ? ' 🔨' : '');
  ctx.fillText(`YOU ${s.score.you}${hammerMark('you')}   ·   END ${Math.min(s.end, s.endsTotal)}/${s.endsTotal}   ·   ${s.score.cpu}${hammerMark('cpu')} CPU`, VIEW.w / 2, 42);
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.fillStyle = COL.dim;
  const counting = s.counting;
  const countText = counting && counting.team
    ? `${counting.team === 'you' ? 'You are' : 'CPU is'} counting ${counting.points}`
    : 'House is empty — first stone sets the count';
  ctx.fillText(countText, VIEW.w / 2, 62);
  // Stones remaining as pips, both teams.
  drawPips(ctx, 1010, 34, 'you', s);
  drawPips(ctx, 1010, 56, 'cpu', s);
  ctx.textAlign = 'left';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillStyle = COL.you; ctx.fillText('YOU', 966, 38);
  ctx.fillStyle = COL.cpu; ctx.fillText('CPU', 966, 60);
}

function drawPips(ctx, x, y, team, s) {
  const thrown = s.thrownCount[team];
  for (let i = 0; i < s.stonesPerEnd; i++) {
    ctx.beginPath();
    ctx.arc(x + i * 22, y - 4, 7, 0, Math.PI * 2);
    if (i < thrown) {
      ctx.fillStyle = 'rgba(95,135,160,0.35)';
    } else {
      ctx.fillStyle = teamColour(team);
    }
    ctx.fill();
    ctx.strokeStyle = 'rgba(234,246,255,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawBottomPanel(ctx, s, time) {
  ctx.fillStyle = COL.panel;
  roundRect(ctx, 24, 452, VIEW.w - 48, 252, 14); ctx.fill();
  ctx.strokeStyle = COL.panelEdge; ctx.lineWidth = 1; ctx.stroke();
  const overlayMode = ['title', 'help', 'endScore', 'matchEnd'].includes(s.mode);
  // Commentary and the call.
  ctx.textAlign = 'left';
  ctx.fillStyle = COL.teal;
  ctx.font = '800 13px system-ui, sans-serif';
  if (!overlayMode) ctx.fillText(turnLabel(s), 48, 486);
  ctx.fillStyle = COL.ink;
  ctx.font = '600 19px system-ui, sans-serif';
  if (!overlayMode) wrapText(ctx, s.commentary || '', 48, 516, 560, 25, 2);
  ctx.fillStyle = COL.dim;
  ctx.font = '500 13.5px system-ui, sans-serif';
  if (!overlayMode) {
    wrapText(ctx, hintFor(s), 48, 576, 560, 20, 3);
    drawPowerMeter(ctx, s);
    drawSpin(ctx, s, time);
  }
  drawHouseInset(ctx, s);
}

function turnLabel(s) {
  if (s.mode === 'title') return 'WELCOME TO THE SHEET';
  if (s.mode === 'aim' || s.mode === 'charge') return 'YOUR STONE — CALL IT, THEN THROW IT';
  if (s.mode === 'sliding') return 'SWEEP! SWEEP! SWEEP!';
  if (s.mode === 'aiThink') return 'CPU SKIP IS READING THE ICE…';
  if (s.mode === 'aiSliding') return 'CPU STONE AWAY';
  if (s.mode === 'endScore') return 'END COMPLETE';
  if (s.mode === 'matchEnd') return 'MATCH COMPLETE';
  return 'AURORA SHEET';
}

function hintFor(s) {
  if (s.mode === 'aim') return 'Move the mouse (or ← →) to aim. A / D sets the curl. Hold mouse or SPACE to charge weight, release to deliver.';
  if (s.mode === 'charge') return 'Release at the weight you called: guard short, draw to the tee, takeout hard.';
  if (s.mode === 'sliding') return 'Wiggle the mouse side to side — or hold S — to sweep. Brushing carries the stone farther and holds its line.';
  if (s.mode === 'aiThink' || s.mode === 'aiSliding') return 'Watch her line: the ice you leave is the ice you inherit.';
  return 'P pause · M sound · H how to play';
}

function drawPowerMeter(ctx, s) {
  const x = 48, y = 648, w = 560, h = 24;
  ctx.fillStyle = COL.dim;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WEIGHT', x, y - 8);
  ctx.fillStyle = 'rgba(95,135,160,0.35)';
  roundRect(ctx, x, y, w, h, 7); ctx.fill();
  // Called-weight zones for this ice.
  for (const zone of s.weightZones || []) {
    const zx = x + (zone.from / 100) * w;
    const zw = ((zone.to - zone.from) / 100) * w;
    ctx.fillStyle = zone.colour;
    ctx.globalAlpha = 0.55;
    roundRect(ctx, zx, y, zw, h, 5); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = COL.ink;
    ctx.font = '700 10.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const labelShift = zone.label === 'GUARD' ? -20 : zone.label === 'DRAW' ? 20 : 0;
    ctx.fillText(zone.label, zx + zw / 2 + labelShift, y + h + 15);
  }
  const power = s.mode === 'charge' ? s.aim.power : (s.lastPower || 0);
  if (power > 0) {
    const grad = ctx.createLinearGradient(x, 0, x + w, 0);
    grad.addColorStop(0, COL.teal);
    grad.addColorStop(0.55, '#facc15');
    grad.addColorStop(1, COL.you);
    ctx.fillStyle = grad;
    roundRect(ctx, x, y, (power / 100) * w, h, 7); ctx.fill();
    ctx.fillStyle = COL.ink;
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.round(power)}`, x + (power / 100) * w + 8, y + 17);
  }
  ctx.textAlign = 'left';
}

function drawSpin(ctx, s, time) {
  const cx = 690, cy = 600;
  ctx.fillStyle = COL.dim;
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CURL', cx, cy - 52);
  const spin = s.aim ? s.aim.spin : 1;
  // A curling arrow: the way the stone will bend.
  ctx.strokeStyle = COL.teal;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 34, spin > 0 ? Math.PI * 0.85 : Math.PI * 0.15, spin > 0 ? -Math.PI * 0.35 : Math.PI * 1.35, spin < 0);
  ctx.stroke();
  const tipAngle = spin > 0 ? -Math.PI * 0.35 : Math.PI * 1.35;
  const tx = cx + Math.cos(tipAngle) * 34, ty = cy + Math.sin(tipAngle) * 34;
  ctx.fillStyle = COL.teal;
  ctx.beginPath();
  ctx.moveTo(tx, ty - 9 * spin);
  ctx.lineTo(tx - 8, ty + 6 * spin);
  ctx.lineTo(tx + 8, ty + 6 * spin);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = COL.ink;
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText(spin > 0 ? 'curls up ↑' : 'curls down ↓', cx, cy + 62);
  ctx.fillStyle = COL.faint;
  ctx.font = '500 11.5px system-ui, sans-serif';
  ctx.fillText('A / D to flip', cx, cy + 80);
  // Sweep effort while your stone travels.
  if (s.mode === 'sliding') {
    ctx.fillStyle = COL.dim;
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText('BRUSH', cx + 130, cy - 52);
    ctx.fillStyle = 'rgba(95,135,160,0.35)';
    roundRect(ctx, cx + 82, cy - 40, 96, 16, 6); ctx.fill();
    ctx.fillStyle = COL.violet;
    roundRect(ctx, cx + 82, cy - 40, 96 * Math.min(1, s.sweep), 16, 6); ctx.fill();
  }
}

function drawHouseInset(ctx, s) {
  const cx = 1116, cy = 578, r = 104;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  const ice = ctx.createRadialGradient(cx, cy, 10, cx, cy, r);
  ice.addColorStop(0, '#f2fafd');
  ice.addColorStop(1, '#bfdcee');
  ctx.fillStyle = ice;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  const insetScale = 46;
  drawHouse(ctx, cx, cy, insetScale);
  for (const st of s.stones) {
    if (!st.live) continue;
    const dx = (st.x - SHEET.teeX) * insetScale;
    const dy = -st.y * insetScale;
    if (Math.hypot(dx, dy) > r + 20) continue;
    drawStone(ctx, cx + dx, cy + dy, insetScale, st.team, st.angle, st.moving);
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = COL.panelEdge; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = COL.dim;
  ctx.font = '700 11.5px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE HOUSE', cx, cy + r + 18);
  const best = s.stones.filter((st) => st.live).sort((a, b) => distToTee(a) - distToTee(b))[0];
  if (best) {
    ctx.fillStyle = teamColour(best.team);
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText(`shot stone: ${best.team === 'you' ? 'yours' : 'CPU'} · ${distToTee(best).toFixed(2)} m`, cx, cy - r - 10);
  }
}

function overlay(ctx, alpha = 0.72) {
  ctx.fillStyle = `rgba(4,16,30,${alpha})`;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

function drawTitle(ctx, s, time) {
  overlay(ctx, 0.68);
  ctx.textAlign = 'center';
  ctx.fillStyle = COL.teal;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('C U R L I N G   U N D E R   T H E   N O R T H E R N   L I G H T S', VIEW.w / 2, 150);
  ctx.fillStyle = COL.ink;
  ctx.font = '900 84px Georgia, serif';
  ctx.fillText('Aurora Sheet', VIEW.w / 2, 232);
  ctx.font = 'italic 600 21px Georgia, serif';
  ctx.fillStyle = COL.dim;
  ctx.fillText('Sweep to steer: your brush bends the stone’s fate.', VIEW.w / 2, 272);
  ctx.font = '500 16.5px system-ui, sans-serif';
  ctx.fillStyle = COL.ink;
  ctx.fillText('Out-draw, out-guard and out-takeout the CPU skip over a full match —', VIEW.w / 2, 322);
  ctx.fillText('hammer, ends, changing ice and all.', VIEW.w / 2, 348);
  const pulse = 0.75 + Math.sin(time * 0.005) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = COL.teal;
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText('Choose your match below, then take the hack.', VIEW.w / 2, 392);
  ctx.globalAlpha = 1;
}

function drawHelp(ctx, s) {
  overlay(ctx, 0.82);
  ctx.textAlign = 'left';
  ctx.fillStyle = COL.ink;
  ctx.font = '900 40px Georgia, serif';
  ctx.fillText('How to play', 180, 130);
  const rows = [
    ['Aim', 'Mouse or ← → sets the line. The dotted path is the stone’s predicted curl; the dashed ring is where it would rest, unswept.'],
    ['Curl', 'A / D flips the turn. A stone bends sideways as it slows — aim wide of the target and let it curl in.'],
    ['Weight', 'Hold mouse or SPACE to charge, release to deliver. Guard weight stops out front, draw weight reaches the tee, takeout weight hits hard.'],
    ['Sweep', 'While your stone slides, wiggle the mouse or hold S. Brushing melts the ice: the stone runs farther and holds its line. The glowing trail is your work.'],
    ['Scoring', 'Only stones in the house count. The team with the closest stone scores one for each stone nearer than the opponent’s best.'],
    ['Hammer', 'The team that did not score throws last next end — the hammer. Blank the end and the hammer stays put.'],
    ['Rules', 'A stone that stops short of the far hog line without touching another stone is removed. Stones past the back line or off the side are out.'],
  ];
  let y = 182;
  for (const [head, body] of rows) {
    ctx.fillStyle = COL.teal;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillText(head, 180, y);
    ctx.fillStyle = COL.ink;
    ctx.font = '500 15.5px system-ui, sans-serif';
    y += wrapText(ctx, body, 300, y, 800, 21, 3) * 21 + 14;
  }
}

function drawEndScore(ctx, s) {
  overlay(ctx, 0.62);
  ctx.textAlign = 'center';
  ctx.fillStyle = COL.ink;
  ctx.font = '900 46px Georgia, serif';
  const r = s.lastEndResult;
  const headline = !r || r.points === 0
    ? `End ${s.end - 1} blanked`
    : r.team === 'you' ? `You take ${r.points}` : `CPU takes ${r.points}`;
  ctx.fillText(headline, VIEW.w / 2, 240);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = COL.dim;
  ctx.fillText(`Score — You ${s.score.you} · ${s.score.cpu} CPU`, VIEW.w / 2, 282);
  ctx.fillText(s.hammer === 'you' ? 'The hammer is yours next end.' : 'CPU holds the hammer next end.', VIEW.w / 2, 312);
  drawScoreTable(ctx, s, 356);
}

function drawMatchEnd(ctx, s, time) {
  overlay(ctx, 0.66);
  ctx.textAlign = 'center';
  const won = s.score.you > s.score.cpu;
  const tied = s.score.you === s.score.cpu;
  ctx.fillStyle = won ? COL.teal : COL.ink;
  ctx.font = '900 58px Georgia, serif';
  ctx.fillText(tied ? 'Honours even' : won ? 'You win the sheet!' : 'The skip takes it', VIEW.w / 2, 226);
  ctx.fillStyle = COL.ink;
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillText(`You ${s.score.you} — ${s.score.cpu} CPU`, VIEW.w / 2, 282);
  ctx.font = 'italic 600 18px Georgia, serif';
  ctx.fillStyle = COL.dim;
  ctx.fillText(tied ? 'A blank sheet, and the aurora approves of both of you.'
    : won ? 'Clean ice, clean conscience. The aurora salutes you.'
    : 'She read the ice better tonight. Run it back.', VIEW.w / 2, 322);
  drawScoreTable(ctx, s, 362);
  if (won) {
    for (let i = 0; i < 40; i++) {
      const x = (i * 211.7 + time * 0.03) % VIEW.w;
      const y = (i * 97.3 + time * 0.05) % 420;
      ctx.fillStyle = i % 3 ? 'rgba(45,212,191,0.8)' : 'rgba(250,204,21,0.9)';
      ctx.fillRect(x, y, 4, 7);
    }
  }
}

function drawScoreTable(ctx, s, y) {
  const rows = s.endScores;
  if (!rows.length) return;
  const cellW = 54;
  const totalW = cellW * (rows.length + 1);
  const x0 = VIEW.w / 2 - totalW / 2;
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const labels = ['END', ...rows.map((_, i) => String(i + 1))];
  labels.forEach((label, i) => {
    ctx.fillStyle = COL.faint;
    ctx.fillText(label, x0 + cellW * i + cellW / 2, y);
  });
  for (const [row, team, colour] of [[1, 'you', COL.you], [2, 'cpu', COL.cpu]]) {
    ctx.fillStyle = colour;
    ctx.fillText(team === 'you' ? 'YOU' : 'CPU', x0 + cellW / 2, y + row * 28);
    rows.forEach((r, i) => {
      ctx.fillStyle = COL.ink;
      ctx.fillText(String(r[team]), x0 + cellW * (i + 1) + cellW / 2, y + row * 28);
    });
  }
}

function drawPaused(ctx) {
  overlay(ctx, 0.6);
  ctx.textAlign = 'center';
  ctx.fillStyle = COL.ink;
  ctx.font = '900 44px Georgia, serif';
  ctx.fillText('Paused', VIEW.w / 2, 340);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = COL.dim;
  ctx.fillText('Press P to return to the ice.', VIEW.w / 2, 376);
}

function drawButtons(ctx, s) {
  for (const b of s.buttons || []) {
    const active = b.active;
    ctx.fillStyle = active ? 'rgba(45,212,191,0.92)' : 'rgba(16,46,72,0.92)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
    ctx.strokeStyle = active ? COL.teal : COL.panelEdge;
    ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = active ? '#04231f' : COL.ink;
    ctx.font = `700 ${b.fontSize || 15}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 5.5);
  }
  ctx.textAlign = 'left';
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function line(ctx, x0, y0, x1, y1, colour, width) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

// Returns the number of lines drawn.
export function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = String(text).split(/\s+/);
  let lineText = '';
  let lines = 0;
  for (const word of words) {
    const test = lineText ? `${lineText} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && lineText) {
      ctx.fillText(lineText, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return lines;
      lineText = word;
    } else {
      lineText = test;
    }
  }
  if (lineText && lines < maxLines) {
    ctx.fillText(lineText, x, y + lines * lineHeight);
    lines++;
  }
  return lines;
}
