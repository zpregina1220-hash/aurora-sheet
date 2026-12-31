// Aurora Sheet rendering: one top-down sheet under northern lights, drawn
// entirely with canvas paths — no images, no fonts to load, no network.

import { SHEET, distToTee } from './physics.js';

export const VIEW = { w: 1280, h: 720 };
const SCALE = 24.65;
const CENTRE_Y = 266;

// Broadcast camera: the whole sheet while you aim, then it pushes in and
// rides with the stone so the sweep, the brushes and the house fill the
// frame exactly when the shot is decided.
const CAM = { zoom: 1, cx: 23 };
function curScale() { return SCALE * CAM.zoom; }
function updateCamera(s) {
  let zoom = 1;
  let cx = 23;
  const thrown = s.stones.find((st) => st.id === s.thrownId && st.live);
  if ((s.mode === 'sliding' || s.mode === 'aiSliding') && thrown) {
    const t = Math.max(0, Math.min(1, (thrown.x - 8) / 26));
    zoom = 1 + 1.25 * t * t * (3 - 2 * t);
    const halfView = VIEW.w / (2 * SCALE * zoom);
    cx = Math.max(halfView - 2, Math.min(SHEET.x1 - halfView + 1.5, thrown.x + 4.5));
  } else if (s.mode === 'aiThink' || s.mode === 'settle' || s.mode === 'endScore') {
    zoom = 1.55;
    cx = Math.min(SHEET.teeX - 7.5, SHEET.x1 - VIEW.w / (2 * SCALE * zoom) + 1);
  }
  if (s.shotScene) { CAM.zoom = zoom; CAM.cx = cx; return; }
  CAM.zoom += (zoom - CAM.zoom) * 0.055;
  CAM.cx += (cx - CAM.cx) * 0.075;
}

export function toScreen(x, y) {
  const sc = curScale();
  return [VIEW.w / 2 + (x - CAM.cx) * sc, CENTRE_Y - y * sc];
}
export function toWorld(px, py) {
  const sc = curScale();
  return [CAM.cx + (px - VIEW.w / 2) / sc, (CENTRE_Y - py) / sc];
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
  updateCamera(s);
  drawArena(ctx, time);
  // Clip the sheet to its broadcast band; the zoomed ice may overflow it,
  // and the HUD / bottom panel drawn later frame the shot.
  ctx.save();
  roundRect(ctx, 20, 82, VIEW.w - 40, 362, 16);
  ctx.clip();
  drawSheet(ctx, s, time);
  drawBrushMarks(ctx, s);
  drawStoneTrail(ctx, s);
  if (s.aim && (s.mode === 'aim' || s.mode === 'charge')) drawAim(ctx, s, time);
  drawStones(ctx, s, time);
  drawParticles(ctx, s);
  ctx.restore();
  if (s.mode === 'sliding') drawSweepBanner(ctx, s, time);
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

function drawSheet(ctx, s, time = 0) {
  const { x0, yTop, x1, yBot } = sheetRect();
  // Boards and shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  roundRect(ctx, x0 - 12, yTop - 8, x1 - x0 + 24, yBot - yTop + 26, 14); ctx.fill();
  ctx.fillStyle = '#12334d';
  roundRect(ctx, x0 - 12, yTop - 12, x1 - x0 + 24, yBot - yTop + 24, 14); ctx.fill();
  // Ice with a centre sheen.
  const ice = ctx.createLinearGradient(0, yTop, 0, yBot);
  ice.addColorStop(0, '#9fcbe8');
  ice.addColorStop(0.32, '#d9eef9');
  ice.addColorStop(0.5, '#f4fbff');
  ice.addColorStop(0.72, '#cfe9f6');
  ice.addColorStop(1, '#8fbcd9');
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
  // Aurora reflected in the polished ice: slow diagonal ribbons of colour,
  // so even the long empty middle of the sheet glows instead of glaring.
  ctx.save();
  roundRect(ctx, x0, yTop, x1 - x0, yBot - yTop, 8); ctx.clip();
  for (let band = 0; band < 4; band++) {
    const hue = band % 2 ? '167,139,250' : '45,212,191';
    ctx.beginPath();
    for (let px = x0 - 60; px <= x1 + 60; px += 40) {
      const py = CENTRE_Y - 105 + band * 62
        + Math.sin(px / 230 + time * 0.0003 + band * 1.9) * 26;
      if (px === x0 - 60) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.lineTo(x1 + 60, yBot + 40); ctx.lineTo(x0 - 60, yBot + 40);
    ctx.closePath();
    const rg = ctx.createLinearGradient(0, CENTRE_Y - 130, 0, yBot);
    rg.addColorStop(0, `rgba(${hue},0.16)`);
    rg.addColorStop(1, `rgba(${hue},0)`);
    ctx.fillStyle = rg; ctx.fill();
  }
  // Skate-scratch arcs near the house, where every end is fought over.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 14; i++) {
    const [ax, ay] = toScreen(SHEET.teeX - 4 + (i % 5) * 1.7, -2.4 + (i % 4) * 1.5);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(ax, ay, (0.7 + (i % 3) * 0.45) * curScale(), i, i + 1.5);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(43,108,176,0.35)';
  for (let wx = 5; wx < SHEET.x1 - 2; wx += 5) {
    const [tx] = toScreen(wx, 0);
    ctx.fillRect(tx, yTop + 4, 2, 9);
    ctx.fillRect(tx, yBot - 13, 2, 9);
  }
  ctx.save();
  ctx.translate(Math.max(300, VIEW.w / 2 - 210 * CAM.zoom), CENTRE_Y + 96 * Math.min(1.4, CAM.zoom));
  ctx.fillStyle = 'rgba(43,108,176,0.13)';
  ctx.font = `900 ${Math.round(44 * Math.min(1.5, CAM.zoom))}px Georgia, serif`;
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
  drawHouse(ctx, ...toScreen(SHEET.teeX, 0), curScale());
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
  if (CAM.zoom < 1.25) boards.forEach((word, i) => {
    const bx = 130 + i * 255;
    ctx.fillStyle = i % 2 ? 'rgba(167,139,250,0.85)' : 'rgba(45,212,191,0.9)';
    ctx.fillText(word, bx, yBot + 30);
  });
}

export function drawHouse(ctx, cx, cy, scale) {
  const rings = [
    [SHEET.houseR, '#1d6fd1'],
    [SHEET.houseR * 0.67, '#ffffff'],
    [SHEET.houseR * 0.34, '#e02323'],
    [0.16, '#ffffff'],
  ];
  for (const [r, colour] of rings) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 0.07 * scale, 0, Math.PI * 2);
  ctx.fillStyle = '#1d6fd1';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, SHEET.houseR * scale, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = Math.max(1.5, scale * 0.045);
  ctx.stroke();
}

function drawBrushMarks(ctx, s) {
  // The melted trail the brush leaves: three layered glows — violet halo,
  // cyan meltwater, white-hot core — so sweeping reads at a glance and the
  // cover shot shows the mechanic, not just two brush heads.
  const sc = curScale();
  for (const m of s.brushMarks) {
    const [px, py] = toScreen(m.x, m.y);
    const life = Math.max(0, Math.min(1, m.life));
    ctx.beginPath();
    ctx.ellipse(px, py, 0.72 * sc, 0.38 * sc, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(167,139,250,${0.20 * life})`;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(px, py, 0.48 * sc, 0.26 * sc, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(56,189,248,${0.34 * life})`;
    ctx.fill();
    if (life > 0.45) {
      ctx.beginPath();
      ctx.ellipse(px, py, 0.34 * sc, 0.18 * sc, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${0.5 * (life - 0.45)})`;
      ctx.fill();
    }
  }
}

function drawStoneTrail(ctx, s) {
  // A comet ribbon behind the travelling stone, widening with speed.
  const trail = s.trail || [];
  if (trail.length < 2) return;
  const sc = curScale();
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1], b = trail[i];
    const [ax, ay] = toScreen(a.x, a.y);
    const [bx, by] = toScreen(b.x, b.y);
    const f = i / trail.length;
    ctx.strokeStyle = `rgba(45,212,191,${0.05 + 0.30 * f})`;
    ctx.lineWidth = Math.max(1.5, SHEET.stoneR * sc * 1.15 * f);
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
}

function drawSweepBanner(ctx, s, time) {
  // The call, shouted across the ice while your stone runs: effort, metres
  // carried by the brush, and distance left to the tee — the whole mechanic
  // in one glanceable strip.
  const thrown = s.stones.find((st) => st.id === s.thrownId && st.live);
  if (!thrown) return;
  const effort = Math.max(0, Math.min(1, s.sweep));
  const pulse = 1 + Math.sin(time * 0.014) * 0.03 * (0.4 + effort);
  ctx.save();
  ctx.translate(38, 104);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(4,24,40,0.78)';
  roundRect(ctx, 0, 0, 452, 74, 12); ctx.fill();
  ctx.strokeStyle = effort > 0.45 ? 'rgba(45,212,191,0.95)' : 'rgba(125,211,252,0.45)';
  ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = effort > 0.45 ? COL.teal : COL.ink;
  ctx.font = '900 27px system-ui, sans-serif';
  ctx.fillText(effort > 0.45 ? 'SWEEP! HOLD THE LINE' : 'SWEEP TO STEER', 16, 33);
  ctx.fillStyle = 'rgba(95,135,160,0.5)';
  roundRect(ctx, 16, 46, 220, 13, 6); ctx.fill();
  const grad = ctx.createLinearGradient(16, 0, 236, 0);
  grad.addColorStop(0, COL.violet); grad.addColorStop(1, COL.teal);
  ctx.fillStyle = grad;
  roundRect(ctx, 16, 46, 220 * effort, 13, 6); ctx.fill();
  ctx.fillStyle = COL.dim;
  ctx.font = '700 13px system-ui, sans-serif';
  const gain = (s.sweepGain || 0).toFixed(1);
  const left = Math.max(0, distToTee(thrown)).toFixed(1);
  ctx.fillText(`brush +${gain} m · ${left} m to tee`, 246, 58);
  ctx.restore();
}

function drawAim(ctx, s, time) {
  const preview = s.aim.preview;
  if (!preview) return;
  // Predicted line: a glowing ribbon with bold dots on top, bending with
  // the curl so the choice — aim wide, bend in — is visible from the hack.
  ctx.lineCap = 'round';
  for (let i = 1; i < preview.path.length; i++) {
    const [ax, ay] = toScreen(preview.path[i - 1].x, preview.path[i - 1].y);
    const [bx, by] = toScreen(preview.path[i].x, preview.path[i].y);
    const f = i / preview.path.length;
    ctx.strokeStyle = `rgba(13,148,136,${0.10 + 0.22 * f})`;
    ctx.lineWidth = 9 - 5 * f;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  preview.path.forEach((p, i) => {
    if (i === 0) return;
    const [px, py] = toScreen(p.x, p.y);
    const fade = Math.max(0.35, 0.95 - i * 0.014);
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2.6, 6.2 - i * 0.09), 0, Math.PI * 2);
    ctx.fillStyle = i % 6 === 0 ? `rgba(167,139,250,${fade})` : `rgba(8,145,178,${fade})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.2; ctx.stroke();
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
    ctx.arc(px, py, SHEET.stoneR * curScale() * (1 + Math.sin(time * 0.008) * 0.08), 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(14,116,144,0.85)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const labelY = py - SHEET.stoneR * curScale() - 26;
    ctx.fillStyle = 'rgba(4,24,40,0.82)';
    roundRect(ctx, px - 92, labelY - 14, 184, 20, 6); ctx.fill();
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('RESTS HERE UNSWEPT', px, labelY);
  }
  // The stone in hand, breathing at the hack.
  const bob = Math.sin(time * 0.004) * 1.5;
  const [hx, hy] = toScreen(SHEET.hackX, 0);
  drawStone(ctx, hx + 14 + bob, hy, curScale(), 'you', 0.4, false);
}

function drawStones(ctx, s, time) {
  const countingIds = new Set((s.counting?.counting || []).map((st) => st.id));
  const sorted = [...s.stones].filter((st) => st.live).sort((a, b) => a.y - b.y);
  for (const st of sorted) {
    const [px, py] = toScreen(st.x, st.y);
    if (countingIds.has(st.id)) {
      ctx.beginPath();
      ctx.arc(px, py, SHEET.stoneR * curScale() + 5 + Math.sin(time * 0.006) * 1.6, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(250,204,21,0.95)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    drawStone(ctx, px, py, curScale(), st.team, st.angle, st.moving);
  }
  // Sweepers ride in front of a moving stone, brush working side to side.
  const thrown = s.stones.find((st) => st.id === s.thrownId && st.live && st.moving);
  if (thrown && (s.mode === 'sliding' || s.mode === 'aiSliding')) {
    const [px, py] = toScreen(thrown.x, thrown.y);
    const effort = s.mode === 'sliding' ? s.sweep : 0.55;
    drawBrush(ctx, px + SHEET.stoneR * curScale() + 14 * CAM.zoom, py, time, effort, thrown.team);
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
  const z = CAM.zoom;
  const swing = Math.sin(time * (0.012 + effort * 0.022)) * (5 + effort * 16) * z;
  // Meltwater sheen under the heads while the brush is really working.
  if (effort > 0.25) {
    const sheen = ctx.createRadialGradient(px, py, 4, px, py, 62 * z);
    sheen.addColorStop(0, `rgba(125,211,252,${0.40 * effort})`);
    sheen.addColorStop(1, 'rgba(125,211,252,0)');
    ctx.fillStyle = sheen;
    ctx.beginPath(); ctx.ellipse(px, py, 62 * z, 40 * z, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const side of [-1, 1]) {
    const bx = px + 8 * z;
    const by = py + side * 21 * z + swing * side;
    // Motion arc showing the stroke.
    ctx.strokeStyle = `rgba(56,189,248,${0.25 + 0.45 * effort})`;
    ctx.lineWidth = 3 * z;
    ctx.beginPath();
    ctx.arc(bx, py + side * 21 * z, Math.abs(swing) + 10 * z, side > 0 ? 0.4 : -2.2, side > 0 ? 2.2 : -0.4);
    ctx.stroke();
    // Long handle angling back toward the sweeper, off-frame.
    ctx.strokeStyle = '#1e3a52';
    ctx.lineWidth = 5.5 * z;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx + 44 * z, by + side * 38 * z);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.6 * z;
    ctx.beginPath();
    ctx.moveTo(bx + 44 * z, by + side * 38 * z - 2 * z);
    ctx.lineTo(bx, by - 2 * z);
    ctx.stroke();
    // Head: team-colour block, white bristles biting the ice, ice spray.
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(0.45 * side);
    ctx.shadowColor = 'rgba(56,189,248,0.9)';
    ctx.shadowBlur = 14 * z * effort;
    ctx.fillStyle = teamColour(team);
    roundRect(ctx, -15 * z, -6 * z, 30 * z, 12 * z, 5 * z); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(10,30,50,0.8)'; ctx.lineWidth = 1.6 * z; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    for (let i = -13; i <= 13; i += 4) ctx.fillRect(i * z, 5 * z, 2.4 * z, 6 * z);
    ctx.restore();
    if (effort > 0.4) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 5; i++) {
        const sx = bx + ((i * 37 + Math.floor(time / 60) * 13) % 44 - 22) * z;
        const sy = by + ((i * 23 + Math.floor(time / 60) * 7) % 26 - 13) * z;
        ctx.fillRect(sx, sy, 2.2 * z, 2.2 * z);
      }
    }
  }
}

function drawParticles(ctx, s) {
  for (const p of s.particles) {
    const [px, py] = toScreen(p.x, p.y);
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(px, py, p.r * CAM.zoom, 0, Math.PI * 2);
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
  overlay(ctx, 0.62);
  // Two hero stones flanking the title, brushes down, trail glowing between
  // them — the mechanic is the cover art.
  const bob = Math.sin(time * 0.003) * 5;
  drawStone(ctx, 188, 282 + bob, 108, 'you', 0.7, true);
  drawStone(ctx, 1092, 282 - bob, 108, 'cpu', 2.4, true);
  ctx.strokeStyle = 'rgba(45,212,191,0.35)';
  ctx.lineWidth = 16; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(258, 330);
  ctx.quadraticCurveTo(640, 420 + Math.sin(time * 0.002) * 10, 1022, 330);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(167,139,250,0.28)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(258, 348);
  ctx.quadraticCurveTo(640, 438, 1022, 348);
  ctx.stroke();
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
  ctx.font = `900 ${Math.round(44 * Math.min(1.5, CAM.zoom))}px Georgia, serif`;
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
