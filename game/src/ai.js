// ai.js — the CPU opponent. Three difficulties share one brain; they differ
// in reaction time, aggression, how often they block, and how well they
// punish a whiffed move. The AI only reads the public match state (positions,
// states, meter) — the same information a human player sees. No DOM here.
import { makeSeededRandom } from './random.js';
import { isAirborne } from './fighter.js';
import { fighterGap } from './moves.js';

export const AI_DIFFICULTIES = {
  easy:   { label: 'EASY',   reaction: 26, aggression: 0.35, blockChance: 0.15, projectileUse: 0.15, jumpChance: 0.10, punishChance: 0.15, dashChance: 0.05 },
  normal: { label: 'NORMAL', reaction: 15, aggression: 0.55, blockChance: 0.35, projectileUse: 0.30, jumpChance: 0.18, punishChance: 0.45, dashChance: 0.12 },
  hard:   { label: 'HARD',   reaction: 8,  aggression: 0.78, blockChance: 0.55, projectileUse: 0.45, jumpChance: 0.25, punishChance: 0.80, dashChance: 0.20 },
};

export function createAIController(difficultyId, seed = 1) {
  const difficulty = AI_DIFFICULTIES[difficultyId] || AI_DIFFICULTIES.normal;
  return {
    difficulty,
    rng: makeSeededRandom(seed),
    plan: 'idle',
    planT: 0,
    decideT: 0,
    projectileCooldown: 0,
    lastFoeState: '',
  };
}

function blankInput() {
  return { left: false, right: false, up: false, down: false, upPressed: false, tapLeft: false, tapRight: false, light: false, heavy: false, special: false, super: false };
}

function toward(self, foe) {
  return foe.x >= self.x ? 'right' : 'left';
}

// Pick a new plan from the current spacing and what the opponent is doing.
function choosePlan(ai, self, foe, match) {
  const d = ai.difficulty;
  const rng = ai.rng;
  const gap = fighterGap(self, foe);
  const dir = toward(self, foe);

  // A projectile is coming: jump it or block it.
  const incoming = match.projectiles.some((p) => p.owner === foe && Math.abs(p.x - self.x) < 260 && Math.sign(p.vx) === Math.sign(self.x - p.x));
  if (incoming && self.y === 0) {
    if (rng() < 0.55) return { plan: 'jump_in', frames: 30 };
    return { plan: 'block', frames: 20 };
  }

  // The opponent whiffed a big move: walk in and punish, if this brain does.
  const foeWhiffed = foe.move && foe.move.recovery >= 16 && foe.state === 'attack';
  if (foeWhiffed && gap < 260 && rng() < d.punishChance) {
    return { plan: gap < 130 ? 'attack_heavy' : 'approach', frames: 24 };
  }

  // The opponent is attacking up close: block, then answer.
  if (foe.move && gap < 200 && rng() < d.blockChance) {
    return { plan: 'block', frames: 14 + Math.floor(rng() * 10) };
  }

  // Full meter and in range: fire the super.
  if (self.meter >= 100 && gap < 200 && rng() < d.aggression) {
    return { plan: 'super', frames: 6 };
  }

  // Zoning: throw a projectile from mid-range, on a cooldown.
  if (gap > 300 && ai.projectileCooldown <= 0 && rng() < d.projectileUse) {
    ai.projectileCooldown = 90 + Math.floor(rng() * 90);
    return { plan: 'attack_special', frames: 6 };
  }

  if (gap > 300) {
    if (rng() < d.dashChance) return { plan: 'dash_in', frames: 14 };
    return { plan: 'approach', frames: 30 };
  }
  if (gap > 150) {
    const roll = rng();
    if (roll < d.jumpChance) return { plan: 'jump_in', frames: 34 };
    if (roll < d.jumpChance + 0.15) return { plan: 'attack_special', frames: 6 };
    return { plan: 'approach', frames: 18 };
  }
  // In range: press buttons, mix a low in, sometimes back off.
  const roll = rng();
  if (roll < d.aggression * 0.55) return { plan: 'attack_light', frames: 6 };
  if (roll < d.aggression * 0.85) return { plan: 'attack_heavy', frames: 6 };
  if (roll < d.aggression) return { plan: 'attack_crouch', frames: 6 };
  if (roll < d.aggression + 0.12) return { plan: 'retreat', frames: 20 };
  return { plan: 'block', frames: 12 };
}

// Turn the current plan into this frame's input.
export function aiInput(ai, match, self, foe) {
  const input = blankInput();
  if (match.phase !== 'fight') return input;
  ai.projectileCooldown = Math.max(0, ai.projectileCooldown - 1);

  // While stunned, down or mid-attack the AI holds guard if it can.
  if (self.state === 'hit' || self.state === 'blockstun' || self.state === 'down' || self.state === 'ko') {
    return input;
  }
  if (self.state === 'attack' || self.state === 'dash') return input;

  ai.decideT -= 1;
  ai.planT -= 1;
  if (ai.decideT <= 0 || ai.planT <= 0) {
    const picked = choosePlan(ai, self, foe, match);
    ai.plan = picked.plan;
    ai.planT = picked.frames;
    ai.decideT = ai.difficulty.reaction;
  }

  const dir = toward(self, foe);
  const towardKey = dir === 'right' ? 'right' : 'left';
  const awayKey = dir === 'right' ? 'left' : 'right';

  switch (ai.plan) {
    case 'approach':
      input[towardKey] = true;
      break;
    case 'retreat':
      input[awayKey] = true;
      break;
    case 'dash_in':
      input[towardKey] = true;
      if (ai.planT === 13) input[dir === 'right' ? 'tapRight' : 'tapLeft'] = true;
      if (ai.planT === 11) input[dir === 'right' ? 'tapRight' : 'tapLeft'] = true;
      break;
    case 'jump_in':
      if (self.y === 0 && ai.planT > 28) {
        input.upPressed = true;
        input[towardKey] = true;
      } else if (isAirborne(self)) {
        input[towardKey] = true;
        if (ai.planT === 18) input.light = true;
      }
      break;
    case 'attack_light':
      if (ai.planT === 6) input.light = true;
      break;
    case 'attack_heavy':
      if (ai.planT === 6) input.heavy = true;
      break;
    case 'attack_crouch':
      input.down = true;
      if (ai.planT === 6) input.light = true;
      break;
    case 'attack_special':
      if (ai.planT === 6) input.special = true;
      break;
    case 'super':
      if (ai.planT === 6) {
        input.light = true;
        input.heavy = true;
        input.super = true;
      }
      break;
    case 'block':
      input.down = true;
      break;
    default:
      break;
  }
  return input;
}
