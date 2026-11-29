// shots.js — deterministic staged frames for the screenshots, driven by the
// real simulation (never by hand-drawn mock states): two seeded CPU brains
// play the game until the requested moment arrives, then the frame freezes.
// ?shot=fight|select|ko|super&seed=N
import { FIGHTERS } from './fighters.js';
import { createMatch, stepMatch } from './combat.js';
import { aiInput, createAIController } from './ai.js';
import { movePhase } from './moves.js';

function blankInput() {
  return { left: false, right: false, up: false, down: false, upPressed: false, tapLeft: false, tapRight: false, light: false, heavy: false, special: false, super: false };
}

// Step both fighters with their seeded AI brains for one frame.
function stepBots(match, aiA, aiB) {
  const inputA = aiInput(aiA, match, match.a, match.b);
  const inputB = aiInput(aiB, match, match.b, match.a);
  stepMatch(match, inputA, inputB);
}

function stageFight(seed) {
  const match = createMatch(FIGHTERS.kess, FIGHTERS.bram, { mode: 'versus', seed });
  // Scripted, not hoped for: walk Kess into range, land a Cyclone Kick
  // (sparks and a damage number), cancel the hit into a Wind Blade, and
  // freeze the frame the projectile leaves her hand while the sparks live.
  let guard = 0;
  // 1. Close the distance.
  while (Math.abs(match.a.x - match.b.x) > 100 && guard < 600) {
    const a = blankInput();
    const b = blankInput();
    a.right = match.a.x < match.b.x;
    b.left = match.b.x > match.a.x;
    stepMatch(match, a, b);
    guard += 1;
  }
  // 2. The heavy. Bram stands idle, so it lands clean.
  const hpBefore = match.b.hp;
  guard = 0;
  while (match.b.hp === hpBefore && guard < 60) {
    const a = blankInput();
    if (guard === 0) a.heavy = true;
    stepMatch(match, a, blankInput());
    guard += 1;
  }
  // 3. Cancel the confirmed hit into the special; the projectile spawns on
  // its first active frame, while the heavy's sparks are still in the air.
  // Press every frame until it starts: the hit's hitstop freezes several
  // frames, and a single-frame press made during the freeze would be lost.
  guard = 0;
  while (match.projectiles.length === 0 && guard < 90) {
    const a = blankInput();
    a.special = true;
    stepMatch(match, a, blankInput());
    guard += 1;
  }
  match.timerFrames = 47 * 60;
  return { screen: 'fight', mode: 'versus', difficulty: 'normal', p1Choice: 0, p2Choice: 1, match, time: 420, flash: 0 };
}

function stageSelect() {
  return { screen: 'select', mode: 'versus', difficulty: 'normal', p1Choice: 0, p2Choice: 1, match: null, time: 300, flash: 0 };
}

function stageKO(seed) {
  const match = createMatch(FIGHTERS.ilya, FIGHTERS.nyx, { mode: 'versus', seed });
  const aiA = createAIController('hard', seed + 31);
  const aiB = createAIController('hard', seed + 47);
  let guard = 0;
  while (match.phase !== 'roundEnd' && guard < 14000) {
    stepBots(match, aiA, aiB);
    guard += 1;
    // If neither brain finishes the job, soften the target up deterministically.
    if (guard === 12000) match.b.hp = 5;
  }
  // Let the K.O. banner and the winner's pose settle for a beat.
  for (let i = 0; i < 24; i += 1) stepMatch(match, blankInput(), blankInput());
  return { screen: 'fight', mode: 'versus', difficulty: 'normal', p1Choice: 2, p2Choice: 3, match, time: 900, flash: 0 };
}

function stageSuper(seed) {
  const match = createMatch(FIGHTERS.nyx, FIGHTERS.kess, { mode: 'versus', seed });
  match.a.meter = 100; // Nyx starts with a full meter for the staged super.
  let fired = false;
  let guard = 0;
  while (guard < 3000) {
    guard += 1;
    const gap = Math.abs(match.a.x - match.b.x);
    const nyx = blankInput();
    // Kess walks straight at Nyx and never blocks, so the super lands clean —
    // but only until it fires. The super teleports Nyx 76 px behind Kess, and
    // if Kess kept walking she would close that gap during the 8-frame startup
    // and end up knocked down underneath Nyx, hidden behind her. Standing
    // still once the super fires keeps the pair 76 px apart, so both fighters
    // stay fully visible in the frozen frame.
    const kess = blankInput();
    if (!fired) kess[match.b.x < match.a.x ? 'right' : 'left'] = true;
    if (!fired) {
      if (gap > 150) nyx[match.a.x < match.b.x ? 'right' : 'left'] = true;
      else {
        nyx.light = true;
        nyx.heavy = true;
        nyx.super = true;
        fired = true;
      }
    }
    stepMatch(match, nyx, kess);
    // Freeze mid-super: the big active window, meter spent, flash up.
    if (fired && match.a.move && match.a.move.kind === 'super' && movePhase(match.a.move, match.a.moveT) === 'active') {
      break;
    }
    if (match.phase === 'roundEnd') break;
  }
  return { screen: 'fight', mode: 'versus', difficulty: 'normal', p1Choice: 3, p2Choice: 0, match, time: 700, flash: 5 };
}

export function applyShotFrame(shot, seed) {
  switch (shot) {
    case 'fight':
      return stageFight(seed);
    case 'select':
      return stageSelect(seed);
    case 'ko':
      return stageKO(seed);
    case 'super':
      return stageSuper(seed);
    default:
      return stageFight(seed);
  }
}
