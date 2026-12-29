// Aurora Sheet — sheet geometry, stone physics and scoring.
//
// The sheet is measured in metres, thrown left to right: the hack sits at
// x = HACK_X, the house (tee) at x = TEE_X. The width is exaggerated a
// little against a real sheet so the whole sheet reads on one screen; the
// house, hog line and back line keep their real proportions to each other.

export const SHEET = {
  x0: -1.5,          // left edge of the ice
  x1: 47.5,          // right edge of the ice
  halfWidth: 6.0,    // ice extends y = -6 .. +6
  hackX: 3.0,
  nearHogX: 9.6,
  farHogX: 36.0,
  teeX: 42.4,
  backX: 44.23,
  houseR: 1.83,      // 12-foot ring
  stoneR: 0.34,
  sideOut: 5.75,     // a stone whose centre passes this is out of play
};

export const ICE = [
  { name: 'Keen ice', note: 'true and quick — draws run long', friction: 0.118, curl: 1.0 },
  { name: 'Heavy ice', note: 'slow and hungry — give it weight', friction: 0.148, curl: 0.85 },
  { name: 'Frosty ice', note: 'grabby frost — stones curl late and hard', friction: 0.132, curl: 1.35 },
  { name: 'Glass ice', note: 'polished fast — barely a whisper of curl', friction: 0.104, curl: 0.62 },
];

let nextId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextId++,
    team,            // 'you' | 'cpu'
    x, y,
    vx: 0, vy: 0,
    spin: 0,         // -1 curls toward -y, +1 toward +y, 0 straight
    moving: false,
    live: true,      // still in play
    thrown: false,
    hitStone: false, // has touched another stone (hog-line rule)
    angle: Math.random() * Math.PI * 2,
    trail: [],
  };
}

export function cloneStones(stones) {
  return stones.map((s) => ({ ...s, trail: [] }));
}

export function speedOf(s) {
  return Math.hypot(s.vx, s.vy);
}

// Advance every live stone by dt seconds. `sweep` is 0..1 brush effort on the
// thrown stone: sweeping melts a film of water, so the stone runs farther
// and holds its line instead of curling. Returns collision events for sound.
export function stepStones(stones, dt, ice, sweep, thrownId) {
  const events = [];
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    for (const s of stones) {
      if (!s.live || !s.moving) continue;
      const sp = speedOf(s);
      if (sp <= 0.001) { s.moving = false; s.vx = 0; s.vy = 0; continue; }
      const sweeping = s.id === thrownId ? sweep : 0;
      // Friction: steady deceleration, eased off by the brush.
      const decel = ice.friction * (1 - 0.22 * sweeping);
      const nsp = Math.max(0, sp - decel * h);
      // Curl: lateral pull that grows as the stone slows, tamed by sweeping.
      const curlAccel = s.spin * 0.0086 * ice.curl * (1 - 0.45 * sweeping)
        * Math.min(1.7, Math.max(0.25, 1.55 - sp / 2.6));
      const px = -s.vy / sp, py = s.vx / sp; // left-hand perpendicular
      s.vx = (s.vx / sp) * nsp + px * curlAccel * h;
      s.vy = (s.vy / sp) * nsp + py * curlAccel * h;
      s.x += s.vx * h;
      s.y += s.vy * h;
      s.angle += s.spin * h * 0.9;
      if (nsp <= 0.004) { s.moving = false; s.vx = 0; s.vy = 0; }
    }
    // Stone-on-stone: equal masses, lively granite.
    for (let a = 0; a < stones.length; a++) {
      const A = stones[a];
      if (!A.live) continue;
      for (let b = a + 1; b < stones.length; b++) {
        const B = stones[b];
        if (!B.live) continue;
        const dx = B.x - A.x, dy = B.y - A.y;
        const d2 = dx * dx + dy * dy;
        const min = SHEET.stoneR * 2;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d, ny = dy / d;
        const overlap = (min - d) / 2;
        A.x -= nx * overlap; A.y -= ny * overlap;
        B.x += nx * overlap; B.y += ny * overlap;
        const rvx = B.vx - A.vx, rvy = B.vy - A.vy;
        const rel = rvx * nx + rvy * ny;
        if (rel < 0) {
          const rest = 0.94;
          const impulse = (-(1 + rest) / 2) * rel;
          A.vx -= impulse * nx; A.vy -= impulse * ny;
          B.vx += impulse * nx; B.vy += impulse * ny;
          A.moving = speedOf(A) > 0.004;
          B.moving = speedOf(B) > 0.004;
          A.hitStone = true; B.hitStone = true;
          if (-rel > 0.12) events.push({ type: 'clack', strength: Math.min(1, -rel / 2.4), x: A.x, y: A.y });
        }
      }
    }
  }
  // Out of play: past the back line, off the side, or back over the near end.
  for (const s of stones) {
    if (!s.live) continue;
    if (s.x - SHEET.stoneR > SHEET.backX || Math.abs(s.y) > SHEET.sideOut || s.x < SHEET.x0) {
      s.live = false; s.moving = false;
    }
  }
  return events;
}

export function anyMoving(stones) {
  return stones.some((s) => s.live && s.moving);
}

// Hog-line rule, applied once everything stops: the thrown stone must have
// fully crossed the far hog line, unless it touched another stone.
export function applyHogRule(stones, thrown) {
  if (!thrown || !thrown.live) return false;
  if (!thrown.hitStone && thrown.x + SHEET.stoneR < SHEET.farHogX) {
    thrown.live = false;
    return true;
  }
  return false;
}

export function distToTee(s) {
  return Math.hypot(s.x - SHEET.teeX, s.y);
}

export function inHouse(s) {
  return distToTee(s) <= SHEET.houseR + SHEET.stoneR;
}

// Who is counting right now, and for how many. Only stones in the house
// count; the scoring team counts every stone closer than the opponent's best.
export function countScore(stones) {
  const inPlay = stones.filter((s) => s.live && inHouse(s))
    .sort((a, b) => distToTee(a) - distToTee(b));
  if (!inPlay.length) return { team: null, points: 0, counting: [] };
  const team = inPlay[0].team;
  const counting = [];
  for (const s of inPlay) {
    if (s.team !== team) break;
    counting.push(s);
  }
  return { team, points: counting.length, counting };
}

// Simulate one delivery to rest on a clone. Used for the aim preview and by
// the AI skip, so what the player sees predicted is what the ice will do.
export function simulateThrow(stones, team, angle, power, spin, ice, sweep = 0) {
  const sim = cloneStones(stones);
  const thrown = makeStone(team, SHEET.hackX, 0);
  thrown.thrown = true;
  thrown.spin = spin;
  const v = powerToSpeed(power);
  thrown.vx = Math.cos(angle) * v;
  thrown.vy = Math.sin(angle) * v;
  thrown.moving = true;
  sim.push(thrown);
  const path = [{ x: thrown.x, y: thrown.y }];
  let contact = null;
  let t = 0;
  while (anyMoving(sim) && t < 40) {
    const before = new Set(sim.filter((s) => s.hitStone).map((s) => s.id));
    stepStones(sim, 1 / 60, ice, sweep, thrown.id);
    t += 1 / 60;
    if (!contact && thrown.hitStone && !before.has(thrown.id)) {
      contact = { x: thrown.x, y: thrown.y };
    }
    if (path.length === 0 || Math.hypot(thrown.x - path[path.length - 1].x, thrown.y - path[path.length - 1].y) > 0.55) {
      path.push({ x: thrown.x, y: thrown.y });
    }
  }
  applyHogRule(sim, thrown);
  return { stones: sim, thrown, path, contact };
}

// Power is the player's 0..100 charge. Draw weight to the tee sits near 38,
// a guard near 33, a firm takeout above 68.
export function powerToSpeed(power) {
  return 1.15 + (power / 100) * 5.55;
}

export function speedToPower(v) {
  return ((v - 1.15) / 5.55) * 100;
}

// The weight that stops a stone at distance d on this ice, unswept.
export function drawPower(distance, ice) {
  return speedToPower(Math.sqrt(2 * ice.friction * distance));
}
