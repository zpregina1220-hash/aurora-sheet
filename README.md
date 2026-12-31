# Aurora Sheet — Curling Under the Northern Lights

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/zpregina1220-hash/aurora-sheet/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/zpregina1220-hash/aurora-sheet/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

Built for the [make.fun bounty](https://make.fun/bounty/best-curling-game-20261228-2125).

**Sweep to steer: your brush bends the stone's fate.**

A complete curling match on one top-down sheet under the aurora — call the
weight, set the curl, deliver from the hack, then sweep the stone home
against a CPU skip who simulates her options on the same ice physics you see
predicted. Static files, desktop Chrome, no network requests, no assets:
every pixel is canvas code and every sound is synthesised.

## The match

- **Full rules, one screen** — ends, hammer, alternating stones, guards,
  draws, hit-and-rolls and takeouts, hog-line and back-line rules, proper
  house scoring (only stones in the house count, closest team scores).
- **Your choices** — 2, 4 or 6 ends; 4, 6 or 8 stones each; three opposing
  skips (Rookie, Club, Skip) who search deeper and wobble less as they rise.
- **Changing ice** — keen, heavy, frosty and glass ice rotate between ends,
  each with its own friction and curl, called out on the HUD.
- **The sheet** — house, hog lines, hack, both teams' stones, counting
  stones ringed in gold, end/hammer/score always on screen, plus a live
  house magnifier so the button fight is never a squint.

## How a stone is thrown

1. **Aim** with the mouse (or ← →). The dotted line is the stone's predicted
   curl on this ice; the dashed ring is where it would rest, unswept.
2. **Set the curl** with A / D. Stones bend sideways as they slow — aim wide
   of the target and let the turn bring it in.
3. **Charge the weight**: hold mouse or SPACE, release to deliver. The meter
   marks guard, draw and takeout weight for the ice you're on.
4. **Sweep!** Wiggle the mouse side to side, or hold S. The broadcast
   camera pushes in and rides with the stone while the brushes work:
   meltwater glows violet-to-cyan under the heads, a comet trail streams
   behind the granite, and the on-ice banner calls your effort, the metres
   the brush has bought, and the distance left to the tee. Brushing carries
   the stone farther and holds its line instead of curling away; stop
   sweeping and the curl takes it again.

## The opposing skip

She doesn't throw at random. Every turn she simulates candidate deliveries —
draws, guards, hits, takeouts at several weights and both turns — on the
identical physics, scores the house each one leaves (count, shot stone,
buried stones, guards, hammer pressure), and plays the best she finds, with
a human wobble set by her level. Beat her by leaving her worse ice than she
leaves you.

## Sound

Synthesised in WebAudio: the rumble of granite on pebbled ice that follows
the stone's speed, brush hiss while you sweep, the clack of a takeout, score
chimes, and a low aurora pad under the arena. M mutes, P pauses, H explains.

## Run it

Serve the folder statically and open `game/index.html`, or:

```sh
node serve.ts        # then open http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

MIT licensed. Original name, art, sounds and code throughout.
