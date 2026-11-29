// playtest.mjs — bot-vs-bot playtest in plain Node: two seeded AI brains
// play full matches and every match must end with a winner inside the clock,
// with no exception and no deadlock. Run with: node playtest.mjs
import { createMatch, stepMatch } from './game/src/combat.js';
import { aiInput, createAIController } from './game/src/ai.js';
import { FIGHTERS, FIGHTER_ORDER } from './game/src/fighters.js';

const MATCHES = 20;
const MAX_FRAMES_PER_MATCH = 60000; // 1000 seconds of game time, far past any real match

function playOneMatch(aId, bId, seed) {
  const match = createMatch(FIGHTERS[aId], FIGHTERS[bId], { mode: 'versus', seed });
  const aiA = createAIController('normal', seed * 7 + 3);
  const aiB = createAIController('normal', seed * 13 + 5);
  let frames = 0;
  let rounds = 0;
  let lastRound = 1;
  let hits = 0;
  let blocks = 0;
  let projectiles = 0;
  while (match.phase !== 'matchEnd' && frames < MAX_FRAMES_PER_MATCH) {
    const eventsBefore = match.events.length;
    const inputA = aiInput(aiA, match, match.a, match.b);
    const inputB = aiInput(aiB, match, match.b, match.a);
    stepMatch(match, inputA, inputB);
    for (let i = eventsBefore; i < match.events.length; i += 1) {
      if (match.events[i].type === 'hit') hits += 1;
      if (match.events[i].type === 'block') blocks += 1;
      if (match.events[i].type === 'projectile') projectiles += 1;
    }
    if (match.round !== lastRound) {
      rounds += 1;
      lastRound = match.round;
    }
    frames += 1;
  }
  return {
    ok: match.phase === 'matchEnd' && !!match.matchWinner,
    winner: match.matchWinner ? match.matchWinner.def.id : null,
    frames,
    rounds: match.round,
    hits,
    blocks,
    projectiles,
    score: `${match.a.roundsWon}-${match.b.roundsWon}`,
  };
}

function main() {
  const results = [];
  let failures = 0;
  for (let i = 0; i < MATCHES; i += 1) {
    const aId = FIGHTER_ORDER[i % 4];
    const bId = FIGHTER_ORDER[(i + 1 + Math.floor(i / 4)) % 4];
    const result = playOneMatch(aId, bId, 1000 + i);
    results.push({ match: i + 1, aId, bId, ...result });
    if (!result.ok) failures += 1;
    console.log(
      `match ${String(i + 1).padStart(2)}: ${aId} vs ${bId} -> ${result.winner || 'NO WINNER'} ` +
      `${result.score} in ${result.frames} frames, ${result.hits} hits, ${result.blocks} blocks, ${result.projectiles} projectiles`,
    );
  }
  // A quick CPU-difficulty spot check: each tier must also finish matches.
  for (const difficulty of ['easy', 'normal', 'hard']) {
    const match = createMatch(FIGHTERS.nyx, FIGHTERS.bram, { mode: 'cpu' });
    const aiA = createAIController(difficulty, 42);
    const aiB = createAIController('normal', 43);
    let frames = 0;
    while (match.phase !== 'matchEnd' && frames < MAX_FRAMES_PER_MATCH) {
      stepMatch(match, aiInput(aiA, match, match.a, match.b), aiInput(aiB, match, match.b, match.a));
      frames += 1;
    }
    let cpuWins = 0;
    const ok = match.phase === 'matchEnd';
    if (ok && match.matchWinner === match.a) cpuWins = 1;
    console.log(`cpu ${difficulty}: ${ok ? 'finished' : 'DID NOT FINISH'} in ${frames} frames (cpu won: ${cpuWins})`);
    if (!ok) failures += 1;
  }
  console.log(`\nplaytest: ${MATCHES - failures}/${MATCHES} bot matches finished with a winner`);
  if (failures > 0) {
    console.error(`playtest FAILED: ${failures} match(es) did not finish`);
    process.exitCode = 1;
  }
}

main();
