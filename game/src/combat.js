// combat.js — the match itself: two fighters, projectiles, hit resolution,
// blocking and chip damage, meter and supers, combos with damage scaling,
// the 60-second timer, best-of-3 rounds, hitstop and K.O. slow motion.
// Pure simulation, no DOM: Node tests and bot playtests import this file.
import {
  ARENA_LEFT, ARENA_RIGHT, BLOCK_HITSTOP_FRAMES, BLOCK_METER_GAIN, CHIP_FRACTION,
  COMBO_SCALE_MIN, COMBO_SCALE_STEP, GROUND_Y, KO_SLOWMO_FRAMES,
  MATCH_END_FRAMES, METER_GAIN_ON_DEAL, METER_GAIN_ON_TAKE, METER_MAX,
  ROUND_END_FRAMES, ROUND_INTRO_FRAMES, ROUND_TIME_SECONDS, ROUNDS_TO_WIN,
  WAKEUP_FRAMES, hitstopFramesFor, shakeFor,
} from './config.js';
import { createFighterState, isAirborne, isBlocking, isVulnerable, stepFighter } from './fighter.js';
import { attackHitbox, boxesOverlap, hurtbox, isMoveArmored, movePhase } from './moves.js';

export function createMatch(defA, defB, options = {}) {
  const match = {
    a: createFighterState(defA, 400, 1),
    b: createFighterState(defB, 880, -1),
    projectiles: [],
    particles: [],
    floats: [],
    events: [],
    phase: 'intro',
    phaseT: 0,
    round: 1,
    timerFrames: ROUND_TIME_SECONDS * 60,
    hitstop: 0,
    slowmo: 0,
    shake: 0,
    roundWinner: null,
    matchWinner: null,
    frame: 0,
    mode: options.mode || 'versus',
    seed: options.seed || 1,
  };
  return match;
}

// Damage after combo scaling: each hit past the second loses 10%, floor 40%.
export function scaledDamage(baseDamage, comboHits) {
  const over = Math.max(0, comboHits - 2);
  const scale = Math.max(COMBO_SCALE_MIN, 1 - over * COMBO_SCALE_STEP);
  return Math.max(1, Math.round(baseDamage * scale));
}

function addFloat(match, x, y, text, color) {
  match.floats.push({ x, y, text, color, life: 45, maxLife: 45 });
}

function spawnSparks(match, x, y, color, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2 + match.frame * 0.01;
    match.particles.push({
      x, y,
      vx: Math.cos(angle) * speed * (0.5 + (i % 3) * 0.3),
      vy: Math.sin(angle) * speed * 0.5 - 2,
      life: 18 + (i % 5) * 3,
      maxLife: 30,
      color,
      size: 3 + (i % 3),
      kind: 'spark',
    });
  }
}

function spawnBlockSpark(match, x, y) {
  for (let i = 0; i < 8; i += 1) {
    match.particles.push({
      x, y: y - i * 6,
      vx: (i % 2 === 0 ? 1 : -1) * 2,
      vy: -1,
      life: 12, maxLife: 12,
      color: '#9fd8ff',
      size: 3,
      kind: 'block',
    });
  }
}

function gainMeter(f, amount) {
  f.meter = Math.min(METER_MAX, f.meter + amount);
}

function applyKnockback(defender, attacker, amount) {
  const dir = defender.x >= attacker.x ? 1 : -1;
  defender.x += dir * amount;
  const atWall = defender.x <= ARENA_LEFT + 2 || defender.x >= ARENA_RIGHT - 2;
  defender.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, defender.x));
  if (atWall) attacker.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, attacker.x - dir * amount * 0.5));
}

// One clean hit landing on the defender: damage, stun, meter, combo, effects.
function landHit(match, attacker, defender, move, damage, isProjectile) {
  const comboCount = attacker.comboDealt + 1;
  const finalDamage = scaledDamage(damage, comboCount);
  defender.hp = Math.max(0, defender.hp - finalDamage);
  // A super spends the whole meter, so it must not refund itself by dealing
  // damage; every other hit fills the attacker's meter as it lands.
  if (move.kind !== 'super') gainMeter(attacker, finalDamage * METER_GAIN_ON_DEAL);
  gainMeter(defender, finalDamage * METER_GAIN_ON_TAKE);
  attacker.comboDealt = comboCount;
  attacker.hitConfirmed = true;
  defender.comboDealt = 0;

  const contactX = defender.x - defender.facing * 20;
  const contactY = GROUND_Y - defender.y - 110;
  spawnSparks(match, contactX, contactY, attacker.def.colors.accent, 10 + Math.min(10, finalDamage), 5);
  addFloat(match, contactX, contactY - 30, String(finalDamage), attacker.def.colors.accent);
  match.hitstop = Math.max(match.hitstop, hitstopFramesFor(finalDamage));
  match.shake = Math.max(match.shake, shakeFor(finalDamage));
  match.events.push({ type: 'hit', damage: finalDamage, attacker, defender });

  if (defender.hp <= 0) {
    defender.state = 'down';
    defender.wakeupT = WAKEUP_FRAMES;
    defender.move = null;
    return;
  }
  if (move.knockdown) {
    defender.state = 'down';
    defender.wakeupT = WAKEUP_FRAMES;
    defender.move = null;
    defender.vy = 7;
    defender.y = 0.1;
    return;
  }
  if (move.launches || (move.antiAir && isAirborne(defender))) {
    defender.vy = 9;
    defender.y = Math.max(defender.y, 0.1);
    defender.state = 'jump';
  }
  defender.state = 'hit';
  defender.stateT = 0;
  defender.stunT = move.hitstun;
  defender.move = null;
  applyKnockback(defender, attacker, move.knockback || 3);
  if (isProjectile) defender.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, defender.x));
}

// A hit that meets a guard: chip damage, blockstun, a blue guard spark.
function landBlock(match, attacker, defender, move, damage) {
  const chip = move.chip || 0;
  if (chip > 0) {
    defender.hp = Math.max(0, defender.hp - chip);
    addFloat(match, defender.x, GROUND_Y - 170, String(chip), '#9fd8ff');
  }
  gainMeter(attacker, 2);
  gainMeter(defender, BLOCK_METER_GAIN);
  attacker.comboDealt = 0;
  defender.state = 'blockstun';
  defender.stateT = 0;
  defender.stunT = move.blockstun;
  defender.move = null;
  const contactX = defender.x - defender.facing * 30;
  spawnBlockSpark(match, contactX, GROUND_Y - defender.y - 110);
  match.hitstop = Math.max(match.hitstop, BLOCK_HITSTOP_FRAMES);
  match.events.push({ type: 'block', attacker, defender });
  applyKnockback(defender, attacker, Math.max(1, (move.knockback || 3) * 0.5));
  if (defender.hp <= 0) {
    defender.state = 'down';
    defender.wakeupT = WAKEUP_FRAMES;
  }
}

// Resolve one attacker's active melee hitbox against the defender.
function resolveMeleeHit(match, attacker, defender) {
  if (!attacker.move || !isVulnerable(defender)) return;
  if (movePhase(attacker.move, attacker.moveT) !== 'active') return;
  const maxHits = attacker.move.hits || 1;
  if (attacker.moveHits >= maxHits) return;
  if (attacker.moveHits > 0 && match.frame - attacker.moveLastHitFrame < 10) return;
  const box = attackHitbox(attacker, attacker.move);
  if (!boxesOverlap(box, hurtbox(defender))) return;

  // Armoured through: Bram's heavy eats one hit at half damage, no stun.
  if (defender.move && isMoveArmored(defender.move, defender.moveT)) {
    const halved = Math.max(1, Math.ceil(attacker.move.damage / 2));
    defender.hp = Math.max(0, defender.hp - halved);
    attacker.moveHits += 1;
    attacker.moveLastHitFrame = match.frame;
    addFloat(match, defender.x, GROUND_Y - 180, `${halved} ARMOR`, '#e8b04b');
    spawnSparks(match, defender.x, GROUND_Y - 120, '#e8b04b', 8, 4);
    match.events.push({ type: 'armor', defender });
    return;
  }
  attacker.moveHits += 1;
  attacker.moveLastHitFrame = match.frame;
  if (isBlocking(defender)) landBlock(match, attacker, defender, attacker.move, attacker.move.damage);
  else landHit(match, attacker, defender, attacker.move, attacker.move.damage, false);
}

// Resolve every live projectile against its target and against each other.
function resolveProjectiles(match) {
  for (const p of match.projectiles) {
    if (!p.alive) continue;
    p.x += p.vx;
    p.travelled += Math.abs(p.vx);
    if (p.travelled >= p.range || p.x < 20 || p.x > 1260) {
      p.alive = false;
      continue;
    }
    const foe = p.owner === match.a ? match.b : match.a;
    if (!isVulnerable(foe)) continue;
    const box = { x: p.x - p.w / 2, y: GROUND_Y - p.y - p.h / 2, w: p.w, h: p.h };
    if (!boxesOverlap(box, hurtbox(foe))) continue;
    p.alive = false;
    if (isBlocking(foe)) {
      landBlock(match, p.owner, foe, { damage: p.damage, hitstun: p.hitstun, blockstun: p.blockstun, chip: p.chip, knockback: 4 }, p.damage);
    } else {
      landHit(match, p.owner, foe, { damage: p.damage, hitstun: p.hitstun, blockstun: p.blockstun, knockback: 4 }, p.damage, true);
    }
  }
  // Projectile clash: two opposing bolts cancel each other out.
  const live = match.projectiles.filter((p) => p.alive);
  for (let i = 0; i < live.length; i += 1) {
    for (let j = i + 1; j < live.length; j += 1) {
      if (live[i].owner === live[j].owner) continue;
      if (Math.abs(live[i].x - live[j].x) < 30) {
        live[i].alive = false;
        live[j].alive = false;
        spawnSparks(match, (live[i].x + live[j].x) / 2, GROUND_Y - 100, '#ffffff', 10, 4);
        match.events.push({ type: 'clash' });
      }
    }
  }
  match.projectiles = match.projectiles.filter((p) => p.alive);
}

function updateFx(match) {
  for (const pt of match.particles) {
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.vy += 0.25;
    pt.life -= 1;
  }
  match.particles = match.particles.filter((pt) => pt.life > 0);
  for (const fl of match.floats) {
    fl.y -= 1.2;
    fl.life -= 1;
  }
  match.floats = match.floats.filter((fl) => fl.life > 0);
  if (match.shake > 0) match.shake = Math.max(0, match.shake - 1);
}

function endRound(match, winner) {
  match.phase = 'roundEnd';
  match.phaseT = 0;
  match.roundWinner = winner;
  match.slowmo = KO_SLOWMO_FRAMES;
  if (winner) {
    winner.roundsWon += 1;
    winner.state = 'win';
    winner.stateT = 0;
    winner.move = null;
    match.events.push({ type: 'ko', winner });
  } else {
    match.events.push({ type: 'draw' });
  }
  const loser = winner === match.a ? match.b : match.a;
  if (loser && loser.hp <= 0) {
    loser.state = 'ko';
    loser.stateT = 0;
  }
}

function startNextRound(match) {
  match.round += 1;
  match.a.hp = match.a.maxHp;
  match.b.hp = match.b.maxHp;
  match.a.x = 400;
  match.b.x = 880;
  match.a.y = 0;
  match.b.y = 0;
  match.a.vx = 0;
  match.b.vx = 0;
  match.a.facing = 1;
  match.b.facing = -1;
  for (const f of [match.a, match.b]) {
    f.state = 'idle';
    f.stateT = 0;
    f.move = null;
    f.stunT = 0;
    f.buffer = null;
    f.comboDealt = 0;
    f.crouching = false;
    f.blocking = false;
  }
  match.projectiles = [];
  match.timerFrames = ROUND_TIME_SECONDS * 60;
  match.phase = 'intro';
  match.phaseT = 0;
  match.roundWinner = null;
}

// One 60 Hz tick of the whole match. Inputs are per-fighter objects with
// held directions (left/right/up/down) and edge-pressed attacks
// (light/heavy/special/super/tapLeft/tapRight/upPressed).
export function stepMatch(match, inputA, inputB) {
  match.frame += 1;
  match.phaseT += 1;
  updateFx(match);

  // Hitstop freezes the fighters (and the clock) but not the sparks.
  if (match.hitstop > 0) {
    match.hitstop -= 1;
    return;
  }

  if (match.phase === 'intro') {
    if (match.phaseT >= ROUND_INTRO_FRAMES) {
      match.phase = 'fight';
      match.phaseT = 0;
      match.events.push({ type: 'fight' });
    }
    return;
  }

  if (match.phase === 'roundEnd') {
    // Slow motion on the K.O. frame, then the next round or the match end.
    if (match.slowmo > 0) {
      match.slowmo -= 1;
      if (match.frame % 3 !== 0) return;
    }
    stepFighter(match.a, inputA, match.b, fighterContext(match, match.a));
    stepFighter(match.b, inputB, match.a, fighterContext(match, match.b));
    if (match.phaseT >= ROUND_END_FRAMES) {
      if (match.matchWinner) {
        match.phase = 'matchEnd';
        match.phaseT = 0;
      } else {
        startNextRound(match);
      }
    }
    return;
  }

  if (match.phase === 'matchEnd') return;

  // Fighting: the clock runs, both fighters step, hits resolve.
  match.timerFrames -= 1;
  const ctxA = fighterContext(match, match.a);
  const ctxB = fighterContext(match, match.b);
  stepFighter(match.a, inputA, match.b, ctxA);
  stepFighter(match.b, inputB, match.a, ctxB);
  resolveMeleeHit(match, match.a, match.b);
  resolveMeleeHit(match, match.b, match.a);
  resolveProjectiles(match);

  // A fighter whose combo target recovered loses the combo count.
  for (const [attacker, defender] of [[match.a, match.b], [match.b, match.a]]) {
    if (attacker.comboDealt > 0 && defender.state !== 'hit' && defender.state !== 'down' && defender.state !== 'ko') {
      attacker.comboDealt = 0;
    }
  }

  // K.O. or time up decides the round.
  const aDead = match.a.hp <= 0;
  const bDead = match.b.hp <= 0;
  if (aDead || bDead) {
    let winner = null;
    if (aDead && !bDead) winner = match.b;
    else if (bDead && !aDead) winner = match.a;
    if (winner && winner.roundsWon + 1 >= ROUNDS_TO_WIN) match.matchWinner = winner;
    endRound(match, winner);
    return;
  }
  if (match.timerFrames <= 0) {
    const aShare = match.a.hp / match.a.maxHp;
    const bShare = match.b.hp / match.b.maxHp;
    let winner = null;
    if (aShare > bShare) winner = match.a;
    else if (bShare > aShare) winner = match.b;
    if (winner && winner.roundsWon + 1 >= ROUNDS_TO_WIN) match.matchWinner = winner;
    match.events.push({ type: 'timeup' });
    endRound(match, winner);
  }
}

function fighterContext(match, fighter) {
  return {
    frame: match.frame,
    foe: fighter === match.a ? match.b : match.a,
    projectiles: match.projectiles,
    events: match.events,
  };
}

// Drain the match's sound/visual events (main.js calls this once a frame).
export function drainEvents(match) {
  const out = match.events;
  match.events = [];
  return out;
}
