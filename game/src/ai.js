// The opposing skip. She does not throw at random: she simulates candidate
// deliveries on the same physics the player sees, scores the house each one
// leaves behind, and picks the best — with a wobble set by the difficulty,
// because even skips miss.

import { SHEET, simulateThrow, countScore, distToTee, inHouse, drawPower } from './physics.js';

export const LEVELS = [
  { name: 'Rookie', note: 'learning the ice', wobble: 0.0038, powerWobble: 2.6, samples: 90 },
  { name: 'Club', note: 'a steady league skip', wobble: 0.0019, powerWobble: 1.4, samples: 170 },
  { name: 'Skip', note: 'reads the ice like print', wobble: 0.0008, powerWobble: 0.65, samples: 280 },
];

// How good is this house for `team`? Points counting now, stones sitting
// pretty, guards in front, opponent stones removed — all priced in.
export function evaluate(stones, team, stonesLeft, lastStone) {
  const foe = team === 'you' ? 'cpu' : 'you';
  const { team: counting, points } = countScore(stones);
  let score = 0;
  if (counting === team) score += points * 3.2;
  if (counting === foe) score -= points * 3.2;
  for (const s of stones) {
    if (!s.live) continue;
    const d = distToTee(s);
    const mine = s.team === team;
    if (inHouse(s)) {
      // Shot stone and friends are gold; buried behind a guard, better.
      score += (mine ? 1 : -1) * (2.4 - d * 0.85);
      const guarded = stones.some((g) => g.live && g.team === s.team
        && g.x < s.x - 0.4 && g.x > SHEET.farHogX && Math.abs(g.y - s.y) < 0.85);
      if (guarded) score += mine ? 0.55 : -0.55;
    } else if (s.x > SHEET.farHogX && s.x < SHEET.teeX - 0.6 && Math.abs(s.y) < 2.1) {
      // A guard on the centre line earns its keep while stones remain.
      const worth = stonesLeft > 1 ? 0.5 : 0.12;
      score += (mine ? worth : -worth) * (1 - Math.abs(s.y) / 2.4);
    }
  }
  // With the last stone of the end, only the count matters — swing big.
  if (lastStone && counting === team) score += points * 2.0;
  if (lastStone && counting === foe) score -= 2.5;
  return score;
}

function candidateShots(stones, team, ice) {
  const shots = [];
  const foeStones = stones.filter((s) => s.live && s.team !== team);
  const teeDist = SHEET.teeX - SHEET.hackX;
  const draw = drawPower(teeDist, ice);
  // Draws and guards: aim lines across the house, both turns.
  for (const spin of [-1, 1]) {
    for (const targetY of [-1.5, -1.0, -0.55, 0, 0.55, 1.0, 1.5]) {
      for (const dp of [-4.5, -2.2, 0, 2.2, 4.5]) {
        shots.push({ angle: Math.atan2(targetY, teeDist), power: draw + dp, spin, kind: 'draw' });
      }
    }
    for (const targetY of [-0.7, 0, 0.7]) {
      shots.push({ angle: Math.atan2(targetY, teeDist), power: draw - 3.6, spin, kind: 'guard' });
      shots.push({ angle: Math.atan2(targetY, teeDist), power: draw - 2.4, spin, kind: 'guard' });
    }
  }
  // Takeouts and hits: straight at each opposing stone that matters, plus
  // the peel and the runback weights.
  const targets = foeStones
    .filter((s) => s.x > SHEET.farHogX - 1)
    .sort((a, b) => distToTee(a) - distToTee(b))
    .slice(0, 5);
  for (const t of targets) {
    const baseAngle = Math.atan2(t.y, t.x - SHEET.hackX);
    for (const spin of [-1, 1]) {
      for (const da of [-0.004, 0, 0.004]) {
        for (const power of [draw + 14, draw + 24, draw + 36]) {
          shots.push({ angle: baseAngle + da, power, spin, kind: 'takeout' });
        }
      }
      // The soft hit-and-roll weight.
      shots.push({ angle: baseAngle, power: draw + 7, spin, kind: 'hit' });
    }
  }
  return shots;
}

export function chooseShot(stones, team, ice, level, stonesLeft, lastStone, rng) {
  const shots = candidateShots(stones, team, ice);
  // Shuffle so ties break differently every end, then cap the search.
  for (let i = shots.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shots[i], shots[j]] = [shots[j], shots[i]];
  }
  const pool = shots.slice(0, Math.max(level.samples, shots.length > 200 ? level.samples : shots.length));
  let best = null;
  for (const shot of pool) {
    const { stones: after, thrown } = simulateThrow(stones, team, shot.angle, shot.power, shot.spin, ice, 0.35);
    let value = evaluate(after, team, stonesLeft, lastStone);
    if (!thrown.live) value -= 1.1;                 // hogged or through: wasteful
    if (shot.kind === 'takeout') value += 0.06;     // she likes the highlight
    value += rng() * 0.05;
    if (!best || value > best.value) best = { ...shot, value };
  }
  // Execution wobble: the plan is the skip's, the delivery is human.
  const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
  best.angle += gauss() * level.wobble;
  best.power += gauss() * level.powerWobble;
  best.power = Math.max(8, Math.min(98, best.power));
  return best;
}

// A one-line call for the commentary strip, from what the shot was meant to do.
export function callFor(shot, teamName) {
  if (!shot) return '';
  if (shot.kind === 'takeout') return `${teamName} calls the takeout — hard weight, no mercy.`;
  if (shot.kind === 'hit') return `${teamName} plays the hit and roll.`;
  if (shot.kind === 'guard') return `${teamName} lays a guard out front.`;
  return `${teamName} draws toward the house.`;
}
