# Rival Rumble

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/xuqian193/rival-rumble/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/xuqian193/rival-rumble/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

**Rival Rumble** is an original two-player fighting game that runs offline in a
desktop browser from static files. Two fighters share one screen on the Dusk
Harbor dock: health bars, a 60-second clock, round pips, a super meter, and a
best-of-3 match — first to two rounds takes it. Play against a friend on one
keyboard, or against the CPU on Easy, Normal or Hard.

## How to play

- **Move:** walk toward or away from your opponent. Double-tap a direction to dash.
- **Jump:** W (P1) / ↑ (P2). Attack in the air for a jump-in.
- **Block:** hold S (P1) / ↓ (P2) to crouch-block. Normals deal no chip damage
  through a guard; specials and supers leak a little through.
- **Light / Heavy:** F / G (P1), `,` / `.` (P2). Lights are fast and short;
  heavies are slow, long and punishable when they whiff — bait one, then punish.
- **Special:** H (P1), `/` (P2). Each fighter throws a projectile with real
  travel time and range: Kess's Wind Blade, Bram's Rock Toss, Ilya's Flame Wave,
  Nyx's Shade Bolt. Two opposing projectiles cancel each other out.
- **Super:** press Light + Heavy together with a full meter — the two presses
  may land up to 4 frames apart, in either order. Big damage, big
  flash, and the meter does not refund itself.
- **Rematch:** R after a match ends. **Menu:** Esc. **Mute:** M.

## The fighters

| Fighter | Style | Health | Signature |
|---|---|---|---|
| **Kess**, Wind Ranger | Fast zoner | 900 | Wind Blade projectile, long pokes, lowest health |
| **Bram**, Stone Bulwark | Slow brawler | 1200 | Armoured Boulder Slam, slow heavy Rock Toss |
| **Ilya**, Ember Swordsman | Mid-range blade | 1000 | Longest normals, Cinder Arc anti-air launcher |
| **Nyx**, Shadow Trickster | Rushdown | 850 | Fastest feet, lunging heavy, super teleports behind you |

Every fighter has a light, a heavy, a projectile special, a super, a jump
attack and a crouch attack, each with its own startup / active / recovery
frames, reach, hitstun and blockstun. Lights link into lights; a hit cancels
into a special or a super. Blocking is safe but concedes the turn; whiffing a
heavy is an invitation to be punished. That is the whole game: spacing,
reading, punishing.

## Feel

- **Hitstop** that scales with damage, hit sparks, screen shake, floating
  damage numbers and a combo counter.
- **K.O. slow motion** and a flash, then the winner's pose.
- **6-frame input buffer** so a press a beat early still comes out.
- **Synthesized sound only:** every hit, block, jump, projectile, K.O. and
  the music loop are built live with WebAudio. No audio, image or font files —
  all art is drawn in code on a canvas.

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Open http://localhost:8080 in desktop Chrome. No build step, no network
requests. Or open `game/index.html` directly from disk.

## Verify it

```sh
node --test tests/combat.test.mjs   # 18 unit tests: damage, blocking, chip,
                                    # projectiles, rounds, timer, meter, buffer
node playtest.mjs                   # 20 bot-vs-bot matches, all must finish
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

Run `main.ts` twice and compare the two `dossier.json` files: they are
byte-identical.

## Layout

```
game/
  index.html            the page
  src/
    config.js           every tuning number
    fighters.js         the four fighters: stats, colours, move tables
    moves.js            frame data, hitboxes and hurtboxes
    combat.js           hit resolution, meter, combos, rounds, timer
    fighter.js          one fighter's state machine
    ai.js               the CPU opponent (Easy / Normal / Hard)
    input.js            keyboard + mouse
    stage.js            the Dusk Harbor stage, three parallax layers
    render.js           fighters, HUD, particles, banners, screens
    audio.js            synthesized sound effects and music
    shots.js            deterministic staged frames (?shot=...&seed=N)
    random.js           seeded random numbers
main.ts                 the hand-in program (Node 22, standard library only)
serve.ts                the development static server
shots.json              the four screenshots and their ?shot= queries
tests/combat.test.mjs   the unit tests
playtest.mjs            the bot playtest
```

## Screenshots

The four screenshots in `screenshots/` are real renders of the game's own
code, staged deterministically with `?shot=fight|select|ko|super&seed=7`:
a mid-fight exchange with a projectile in the air, the character select, a
K.O., and a super in flight.

Entered on [make.fun](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards

Repository: https://github.com/xuqian193/rival-rumble
