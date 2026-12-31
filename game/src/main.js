// Aurora Sheet — curling under the northern lights.
// Sweep to steer: your brush bends the stone's fate.
//
// A complete match: call your weight, set the curl, deliver from the hack,
// then sweep the stone home against a skip who simulates her options on the
// same ice physics you see predicted. Ends, hammer, changing ice, scoring —
// the whole sheet, one screen, no network.

import {
  SHEET, ICE, makeStone, stepStones, anyMoving, applyHogRule, countScore,
  simulateThrow, powerToSpeed, drawPower, distToTee, inHouse, speedOf,
} from './physics.js';
import { LEVELS, chooseShot, callFor } from './ai.js';
import { draw, toScreen, toWorld, VIEW, teamColour } from './render.js';
import * as audio from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = VIEW.w;
canvas.height = VIEW.h;

const params = new URLSearchParams(location.search);
let rngState = Number(params.get('seed') || 20261229) >>> 0;
function rng() {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return rngState / 4294967296;
}

const state = {
  mode: 'title',
  paused: false,
  stones: [],
  end: 1,
  endsTotal: 4,
  stonesPerEnd: 6,
  levelIndex: 1,
  score: { you: 0, cpu: 0 },
  endScores: [],
  hammer: 'you',
  ice: ICE[0],
  iceOrder: [0, 1, 2, 3],
  thrownCount: { you: 0, cpu: 0 },
  throwIndex: 0,
  turn: 'you',
  thrownId: null,
  aim: { angle: 0, power: 38, spin: 1, preview: null },
  chargeDir: 1,
  sweep: 0,
  sweepGain: 0,
  trail: [],
  brushMarks: [],
  particles: [],
  commentary: 'Welcome to Aurora Sheet. Four ends, six stones each, one very smug skip.',
  counting: { team: null, points: 0, counting: [] },
  weightZones: [],
  buttons: [],
  lastPower: 0,
  lastEndResult: null,
  timer: 0,
  returnMode: 'title',
  mouse: { x: VIEW.w / 2, y: 266, down: false, wiggle: 0, lastX: null },
  keys: new Set(),
  brushTimer: 0,
  shotScene: params.get('shot'),
};

function level() { return LEVELS[state.levelIndex]; }

function setCommentary(text) {
  state.commentary = text;
  if (statusEl) statusEl.textContent = text;
}

function refreshCounting() {
  state.counting = countScore(state.stones);
}

function refreshWeightZones() {
  const draw = drawPower(SHEET.teeX - SHEET.hackX, state.ice);
  state.weightZones = [
    { from: draw - 3.9, to: draw - 1.9, label: 'GUARD', colour: '#2dd4bf' },
    { from: draw - 1.6, to: draw + 2.6, label: 'DRAW', colour: '#38bdf8' },
    { from: draw + 15, to: draw + 35, label: 'TAKEOUT', colour: '#e23b3b' },
  ];
  return draw;
}

// ---------------------------------------------------------------- buttons
function refreshButtons() {
  const b = [];
  const add = (id, label, x, y, w, h, active = false, fontSize = 15) =>
    b.push({ id, label, x, y, w, h, active, fontSize });
  if (state.mode === 'title') {
    add('ends2', '2 ends', 340, 452, 92, 40, state.endsTotal === 2);
    add('ends4', '4 ends', 444, 452, 92, 40, state.endsTotal === 4);
    add('ends6', '6 ends', 548, 452, 92, 40, state.endsTotal === 6);
    add('stones4', '4 stones', 664, 452, 104, 40, state.stonesPerEnd === 4);
    add('stones6', '6 stones', 780, 452, 104, 40, state.stonesPerEnd === 6);
    add('stones8', '8 stones', 896, 452, 104, 40, state.stonesPerEnd === 8);
    LEVELS.forEach((lv, i) => {
      add(`level${i}`, lv.name, 340 + i * 170, 508, 158, 40, state.levelIndex === i);
    });
    add('start', '▶  Take the hack', 470, 576, 340, 56, true, 19);
    add('help', 'How to play', 830, 576, 170, 56);
  } else if (state.mode === 'help') {
    add('back', 'Back', 540, 636, 200, 48, true, 17);
  } else if (state.mode === 'endScore') {
    add('continue', state.end > state.endsTotal ? 'See the result' : `Start end ${state.end}`, 500, 486, 280, 54, true, 18);
  } else if (state.mode === 'matchEnd') {
    add('rematch', 'Rematch', 440, 500, 190, 52, true, 18);
    add('title', 'Title screen', 650, 500, 190, 52);
  } else {
    add('pause', state.paused ? 'Resume' : 'Pause', 1018, 76, 76, 32, false, 13);
    add('sound', audio.isMuted() ? 'Sound off' : 'Sound on', 1102, 76, 86, 32, false, 13);
    add('help', 'Help', 1196, 76, 60, 32, false, 13);
  }
  state.buttons = b;
}

function pressButton(id) {
  audio.initAudio();
  audio.uiClick();
  if (id.startsWith('ends')) state.endsTotal = Number(id.slice(4));
  else if (id.startsWith('stones')) state.stonesPerEnd = Number(id.slice(6));
  else if (id.startsWith('level')) state.levelIndex = Number(id.slice(5));
  else if (id === 'start' || id === 'rematch') startMatch();
  else if (id === 'help') { state.returnMode = state.mode; state.mode = 'help'; }
  else if (id === 'back') state.mode = state.returnMode === 'help' ? 'title' : state.returnMode;
  else if (id === 'continue') {
    if (state.end > state.endsTotal) { state.mode = 'matchEnd'; }
    else startEnd(state.end);
  } else if (id === 'title') { state.mode = 'title'; setupTitleScene(); }
  else if (id === 'pause') state.paused = !state.paused;
  else if (id === 'sound') audio.setMuted(!audio.isMuted());
  refreshButtons();
}

// ---------------------------------------------------------------- match flow
function startMatch() {
  state.score = { you: 0, cpu: 0 };
  state.endScores = [];
  state.hammer = 'you';
  state.iceOrder = [0, 1, 2, 3].sort(() => rng() - 0.5);
  startEnd(1);
  setCommentary(`Match on: ${state.endsTotal} ends, ${state.stonesPerEnd} stones each, against the ${level().name} skip (${level().note}). You hold the hammer.`);
}

function startEnd(end) {
  state.end = end;
  state.stones = [];
  state.brushMarks = [];
  state.particles = [];
  state.thrownCount = { you: 0, cpu: 0 };
  state.throwIndex = 0;
  state.thrownId = null;
  state.ice = ICE[state.iceOrder[(end - 1) % ICE.length]];
  refreshWeightZones();
  refreshCounting();
  const first = state.hammer === 'you' ? 'cpu' : 'you';
  setCommentary(`End ${end} of ${state.endsTotal}. ${state.ice.name}: ${state.ice.note}. ${first === 'you' ? 'You throw first.' : 'CPU throws first.'}`);
  nextTurn();
}

function throwSequenceTeam(index) {
  const first = state.hammer === 'you' ? 'cpu' : 'you';
  return index % 2 === 0 ? first : (first === 'you' ? 'cpu' : 'you');
}

function nextTurn() {
  refreshCounting();
  const total = state.stonesPerEnd * 2;
  if (state.throwIndex >= total) { finishEnd(); return; }
  state.turn = throwSequenceTeam(state.throwIndex);
  if (state.turn === 'you') {
    state.mode = 'aim';
    const draw = refreshWeightZones();
    state.aim.power = draw;
    state.aim.angle = -state.aim.spin * 0.023;
    updatePreview();
    const left = state.stonesPerEnd - state.thrownCount.you;
    setCommentary(left === 1
      ? 'Your last stone of the end. Make it count.'
      : `Your stone — ${left} left this end. ${state.counting.team === 'you' ? `Counting ${state.counting.points}; protect it.` : state.counting.team === 'cpu' ? `CPU counting ${state.counting.points}; change that.` : 'House is open.'}`);
  } else {
    state.mode = 'aiThink';
    state.timer = 1.0;
    setCommentary('The CPU skip studies the house, simulating her options…');
  }
  refreshButtons();
}

function deliver(team, angle, power, spin, kind) {
  const stone = makeStone(team, SHEET.hackX, 0);
  stone.thrown = true;
  stone.spin = spin;
  const v = powerToSpeed(power);
  stone.vx = Math.cos(angle) * v;
  stone.vy = Math.sin(angle) * v;
  stone.moving = true;
  state.stones.push(stone);
  state.thrownId = stone.id;
  state.thrownCount[team]++;
  state.lastPower = power;
  state.sweep = 0;
  state.sweepGain = 0;
  state.trail = [];
  state.mode = team === 'you' ? 'sliding' : 'aiSliding';
  audio.initAudio();
  audio.releaseStone();
  if (team === 'you') {
    setCommentary(kind === 'takeout' ? 'Away she goes — sweep to hold the line!'
      : 'Stone away. Sweep to carry it farther and keep it straight.');
  }
  refreshButtons();
}

function settleThrow() {
  const thrown = state.stones.find((s) => s.id === state.thrownId);
  const hogged = applyHogRule(state.stones, thrown);
  refreshCounting();
  const team = thrown ? thrown.team : state.turn;
  const name = team === 'you' ? 'You' : 'CPU';
  if (hogged) {
    setCommentary(`${name} hogged it — short of the far hog line, stone removed. Weight matters.`);
    if (team === 'you') audio.sadHorn();
  } else if (thrown && !thrown.live) {
    setCommentary(`${name} put it through the house and out the back.`);
  } else if (thrown && inHouse(thrown)) {
    const d = distToTee(thrown);
    setCommentary(d < 0.45
      ? `${name} buried it on the button! ${d.toFixed(2)} m from the tee.`
      : `${name} sits in the house, ${d.toFixed(2)} m from the tee.${state.counting.team === team ? ` Counting ${state.counting.points}.` : ''}`);
    if (team === 'you' && d < 0.8) audio.scoreChime(1);
  } else if (thrown && thrown.hitStone) {
    setCommentary(`${name} made contact — the house has been rearranged.`);
  } else if (thrown && thrown.x > SHEET.farHogX && thrown.x < SHEET.teeX - 0.8) {
    setCommentary(`${name} laid a guard out front.`);
  } else {
    setCommentary(`${name}'s stone comes to rest.`);
  }
  state.throwIndex++;
  state.mode = 'settle';
  state.timer = 1.05;
  refreshButtons();
}

function finishEnd() {
  refreshCounting();
  const { team, points } = state.counting;
  const row = { you: team === 'you' ? points : 0, cpu: team === 'cpu' ? points : 0 };
  state.endScores.push(row);
  state.score.you += row.you;
  state.score.cpu += row.cpu;
  state.lastEndResult = { team, points };
  if (points > 0) state.hammer = team === 'you' ? 'cpu' : 'you';
  state.end += 1;
  state.mode = 'endScore';
  if (team === 'you') audio.scoreChime(points);
  else if (team === 'cpu') audio.sadHorn();
  setCommentary(points === 0 ? 'Blank end — hammer stays where it is.'
    : team === 'you' ? `You score ${points}.` : `CPU scores ${points}.`);
  refreshButtons();
}

// ---------------------------------------------------------------- aiming
function updatePreview() {
  if (state.mode !== 'aim' && state.mode !== 'charge') return;
  state.aim.preview = simulateThrow(
    state.stones, 'you', state.aim.angle, state.aim.power, state.aim.spin, state.ice, 0,
  );
}

function startCharge() {
  if (state.mode !== 'aim') return;
  audio.initAudio();
  state.mode = 'charge';
  state.aim.power = 0;
  state.chargeDir = 1;
  updatePreview();
  refreshButtons();
}

function releaseCharge() {
  if (state.mode !== 'charge') return;
  const draw = drawPower(SHEET.teeX - SHEET.hackX, state.ice);
  const kind = state.aim.power > draw + 13 ? 'takeout' : state.aim.power < draw - 3 ? 'guard' : 'draw';
  deliver('you', state.aim.angle, state.aim.power, state.aim.spin, kind);
}

// ---------------------------------------------------------------- update
let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!state.paused && !state.shotScene) update(dt);
  draw(ctx, state, state.shotScene ? 4200 : now);
  requestAnimationFrame(frame);
}

function update(dt) {
  // Keyboard aim nudge.
  if (state.mode === 'aim' || state.mode === 'charge') {
    if (state.keys.has('arrowleft')) { state.aim.angle += dt * 0.02; updatePreview(); }
    if (state.keys.has('arrowright')) { state.aim.angle -= dt * 0.02; updatePreview(); }
    state.aim.angle = Math.max(-0.09, Math.min(0.09, state.aim.angle));
  }
  if (state.mode === 'charge') {
    // Weight builds a touch slower through the draw zone, where touch lives.
    const inDrawZone = state.aim.power > 26 && state.aim.power < 48;
    state.aim.power += state.chargeDir * dt * (inDrawZone ? 26 : 40);
    if (state.aim.power >= 100) { state.aim.power = 100; state.chargeDir = -1; }
    if (state.aim.power <= 0) { state.aim.power = 0; state.chargeDir = 1; }
    updatePreview();
  }
  if (state.mode === 'aiThink') {
    state.timer -= dt;
    if (state.timer <= 0) {
      const left = state.stonesPerEnd - state.thrownCount.cpu;
      const lastStone = state.throwIndex === state.stonesPerEnd * 2 - 1;
      const shot = chooseShot(state.stones, 'cpu', state.ice, level(), left, lastStone, rng);
      setCommentary(callFor(shot, 'CPU'));
      deliver('cpu', shot.angle, shot.power, shot.spin, shot.kind);
    }
  }
  if (state.mode === 'sliding' || state.mode === 'aiSliding') {
    // Sweep effort: mouse wiggle or holding S / SPACE on your own stone.
    let target = 0;
    if (state.mode === 'sliding') {
      state.mouse.wiggle = Math.max(0, state.mouse.wiggle - dt * 2600);
      target = Math.min(1, state.mouse.wiggle / 900);
      if (state.keys.has('s') || state.keys.has(' ')) target = Math.max(target, 0.82);
    } else {
      target = 0.35; // her sweepers work, just not perfectly
    }
    state.sweep += (target - state.sweep) * Math.min(1, dt * 7);
    const events = stepStones(state.stones, dt * 1.8, state.ice, state.sweep, state.thrownId); // ice time runs brisk
    for (const e of events) {
      audio.clack(e.strength);
      spray(e.x, e.y, '#ffffff', 10 + e.strength * 14);
    }
    const thrown = state.stones.find((s) => s.id === state.thrownId);
    if (thrown && thrown.live && thrown.moving) {
      state.trail.push({ x: thrown.x, y: thrown.y });
      if (state.trail.length > 46) state.trail.shift();
      // Metres the brush has bought: friction saved, integrated honestly.
      state.sweepGain += state.sweep * dt * 1.8 * 0.55;
    }
    if (thrown && thrown.live && thrown.moving && state.sweep > 0.22) {
      state.brushTimer -= dt;
      if (state.brushTimer <= 0) {
        state.brushTimer = 0.055;
        state.brushMarks.push({ x: thrown.x + 0.55, y: thrown.y, life: 1 });
        spray(thrown.x + 0.5, thrown.y, 'rgba(125,211,252,0.9)', 3);
      }
    }
    const fastest = Math.max(0, ...state.stones.filter((s) => s.live).map(speedOf));
    audio.updateSlide(fastest, state.sweep);
    refreshCounting();
    if (!anyMoving(state.stones)) {
      audio.updateSlide(0, 0);
      settleThrow();
    }
  }
  if (state.mode === 'settle') {
    state.timer -= dt;
    if (state.timer <= 0) nextTurn();
  }
  for (const m of state.brushMarks) m.life -= dt / 7;
  state.brushMarks = state.brushMarks.filter((m) => m.life > 0);
  for (const p of state.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 5.5 * dt; p.life -= dt * 1.5;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function spray(wx, wy, colour, count) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: wx, y: wy,
      vx: (rng() - 0.5) * 5.5, vy: (rng() - 0.2) * 4,
      r: 1 + rng() * 2.2, life: 0.55 + rng() * 0.5, colour,
    });
  }
}

// ---------------------------------------------------------------- input
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return [
    (event.clientX - rect.left) * (VIEW.w / rect.width),
    (event.clientY - rect.top) * (VIEW.h / rect.height),
  ];
}

canvas.addEventListener('pointermove', (event) => {
  const [px, py] = canvasPos(event);
  if (state.mouse.lastX !== null && state.mode === 'sliding') {
    state.mouse.wiggle += Math.abs(px - state.mouse.lastX) * 2.4;
  }
  state.mouse.lastX = px;
  state.mouse.x = px; state.mouse.y = py;
  if ((state.mode === 'aim') && px > 140) {
    const [wx, wy] = toWorld(px, py);
    const angle = Math.atan2(wy, Math.max(4, wx - SHEET.hackX));
    state.aim.angle = Math.max(-0.09, Math.min(0.09, angle));
    updatePreview();
  }
});

canvas.addEventListener('pointerdown', (event) => {
  const [px, py] = canvasPos(event);
  audio.initAudio();
  const button = state.buttons.find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
  if (button) { pressButton(button.id); return; }
  if (state.mode === 'aim' && !state.paused) startCharge();
});

window.addEventListener('pointerup', () => {
  if (state.mode === 'charge') releaseCharge();
});

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ') event.preventDefault();
  if (event.repeat) { state.keys.add(key); return; }
  state.keys.add(key);
  audio.initAudio();
  if (key === 'p') { state.paused = !state.paused; refreshButtons(); }
  if (key === 'm') { audio.setMuted(!audio.isMuted()); refreshButtons(); }
  if (key === 'h' && state.mode !== 'help') pressButton('help');
  if (key === 'escape' && state.mode === 'help') pressButton('back');
  if ((key === 'a' || key === 'd') && (state.mode === 'aim' || state.mode === 'charge')) {
    state.aim.spin *= -1;
    updatePreview();
  }
  if (key === ' ' && state.mode === 'aim' && !state.paused) startCharge();
  if (key === 'enter') {
    if (state.mode === 'title') pressButton('start');
    else if (state.mode === 'endScore') pressButton('continue');
    else if (state.mode === 'matchEnd') pressButton('rematch');
  }
});
window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  state.keys.delete(key);
  if (key === ' ' && state.mode === 'charge') releaseCharge();
});

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.w, window.innerHeight / VIEW.h);
  canvas.style.width = `${Math.floor(VIEW.w * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.h * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// ---------------------------------------------------------------- scenes
function placeStone(team, x, y, angle = 0.6) {
  const s = makeStone(team, x, y);
  s.thrown = true;
  s.angle = angle;
  state.stones.push(s);
  return s;
}

function setupTitleScene() {
  state.stones = [];
  state.end = 1;
  state.score = { you: 0, cpu: 0 };
  state.thrownCount = { you: 0, cpu: 0 };
  state.ice = ICE[0];
  refreshWeightZones();
  placeStone('you', SHEET.teeX - 0.4, 0.55, 0.4);
  placeStone('cpu', SHEET.teeX + 0.75, -0.7, 2.2);
  placeStone('you', SHEET.teeX - 3.4, 0.25, 1.1);   // guard
  placeStone('cpu', SHEET.teeX - 1.5, -1.25, 2.8);
  placeStone('you', SHEET.teeX + 0.2, 1.55, 0.9);
  state.brushMarks = [];
  for (let i = 0; i < 26; i++) {
    state.brushMarks.push({ x: 30 + i * 0.42, y: Math.sin(i / 4.2) * 0.35, life: 0.35 + i / 40 });
  }
  refreshCounting();
}

// Deterministic scenes for the entry screenshots: real renders of the game,
// frozen mid-story. ?shot=cover | aim | sweep | score
function setupShotScene(name) {
  state.end = 3;
  state.endsTotal = 4;
  state.stonesPerEnd = 6;
  state.score = { you: 4, cpu: 3 };
  state.hammer = 'you';
  state.ice = ICE[0];
  state.stones = [];
  state.brushMarks = [];
  refreshWeightZones();
  placeStone('cpu', SHEET.teeX + 0.55, -0.62, 2.1);
  placeStone('you', SHEET.teeX - 0.35, 0.72, 0.5);
  placeStone('cpu', SHEET.teeX - 1.35, 1.15, 2.9);
  placeStone('you', SHEET.teeX - 3.6, 0.18, 1.2);   // centre guard
  placeStone('cpu', SHEET.teeX - 2.7, -1.5, 0.2);
  placeStone('you', SHEET.teeX + 1.05, 0.95, 1.7);
  state.thrownCount = { you: 4, cpu: 4 };
  if (name === 'cover' || name === 'sweep') {
    const thrown = placeStone('you', SHEET.teeX - 4.6, -0.28, 0.9);
    thrown.moving = true;
    thrown.vx = 1.6;
    state.thrownId = thrown.id;
    state.mode = 'sliding';
    state.sweep = 0.92;
    state.sweepGain = 1.8;
    state.trail = [];
    for (let i = 0; i < 40; i++) {
      state.trail.push({ x: thrown.x - (40 - i) * 0.34, y: thrown.y + Math.sin(i / 4.5) * 0.22 - (40 - i) * 0.008 });
    }
    state.particles = [];
    for (let i = 0; i < 26; i++) {
      state.particles.push({ x: thrown.x + 0.6 + (i % 6) * 0.22, y: thrown.y + ((i * 7) % 9 - 4) * 0.16,
        vx: 0, vy: 0, r: 1.4 + (i % 3), life: 0.95, colour: 'rgba(255,255,255,0.95)' });
    }
    state.thrownCount.you = 5;
    for (let i = 0; i < 34; i++) {
      state.brushMarks.push({
        x: thrown.x - i * 0.44,
        y: thrown.y + Math.sin(i / 3.4) * 0.30 + i * 0.012,
        life: Math.max(0.15, 1 - i / 38),
      });
    }
    setCommentary('Last stones of the end — sweep it home, hold the line!');
    state.lastPower = 41;
  } else if (name === 'aim') {
    state.mode = 'aim';
    state.aim.spin = 1;
    state.aim.angle = -0.036;
    state.aim.power = drawPower(SHEET.teeX - SHEET.hackX, state.ice) + 1.5;
    updatePreview();
    setCommentary('Your stone. The dotted line is the curl — aim wide, let it bend in.');
  } else if (name === 'score') {
    state.mode = 'endScore';
    state.end = 4;
    state.endScores = [{ you: 2, cpu: 0 }, { you: 0, cpu: 2 }, { you: 2, cpu: 1 }];
    state.lastEndResult = { team: 'you', points: 2 };
    state.hammer = 'cpu'; // scoring hands the hammer over
    setCommentary('You score 2.');
  }
  refreshCounting();
  refreshButtons();
}

if (state.shotScene) setupShotScene(state.shotScene);
else { setupTitleScene(); refreshButtons(); }

// A small handle for automated playtests; harmless in the browser.
window.AuroraSheet = { state, startMatch, deliver, pressButton, update, SHEET };
requestAnimationFrame(frame);
