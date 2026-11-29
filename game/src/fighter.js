// fighter.js — one fighter's state machine: idle, walk, jump, dash, block,
// attack (startup / active / recovery), hitstun, blockstun, knockdown, K.O.
// It owns movement, jumping, dashing, the 6-frame input buffer, cancels and
// attack timing. Hit resolution lives in combat.js. No DOM access here.
import {
  ARENA_LEFT, ARENA_RIGHT, DASH_FRAMES, DASH_WINDOW_FRAMES, GRAVITY,
  INPUT_BUFFER_FRAMES, SUPER_INPUT_WINDOW_FRAMES, WAKEUP_FRAMES,
} from './config.js';
import { getMove, movePhase, moveTotalFrames } from './moves.js';

const LAND_RECOVERY_FRAMES = 6;

export function createFighterState(def, x, facing) {
  return {
    def,
    x,
    y: 0, // height above the floor
    vx: 0,
    vy: 0,
    facing, // 1 = faces right, -1 = faces left
    hp: def.hp,
    maxHp: def.hp,
    meter: 0,
    state: 'idle', // idle | walk | jump | dash | block | attack | hit | blockstun | down | land | ko | win
    stateT: 0,
    move: null, // current attack's move table entry
    moveT: 0,
    attackId: 0,
    moveHits: 0, // how many times the current attack has connected
    moveLastHitFrame: -999,
    hitConfirmed: false, // current attack landed at least once (enables cancels)
    stunT: 0,
    wakeupT: 0,
    crouching: false,
    blocking: false,
    buffer: null, // { moveId, framesLeft } — a press remembered for 6 frames
    lastLightFrame: -999, // frame of the last light edge, for the super window
    lastHeavyFrame: -999, // frame of the last heavy edge, for the super window
    lastTapDir: 0,
    lastTapFrame: -999,
    dashT: 0,
    roundsWon: 0,
    comboDealt: 0, // hits in the combo this fighter is dealing
    walkCycle: 0,
  };
}

export function canAct(f) {
  return f.state === 'idle' || f.state === 'walk' || f.state === 'block';
}

export function isAirborne(f) {
  return f.y > 0 || f.state === 'jump';
}

export function isBlocking(f) {
  return f.state === 'block' && f.y === 0 && f.stunT === 0;
}

export function isVulnerable(f) {
  return f.state !== 'ko' && f.state !== 'down' && f.state !== 'win';
}

// Remember a pressed attack so it still comes out a few frames later.
export function bufferMove(f, moveId) {
  f.buffer = { moveId, framesLeft: INPUT_BUFFER_FRAMES };
}

function startAttack(f, moveId, ctx) {
  const move = getMove(f.def, moveId);
  if (move.kind === 'super' && f.meter < (move.meterCost || 100)) return false;
  if (move.kind === 'super') {
    f.meter -= move.meterCost || 100;
    ctx.events.push({ type: 'super', fighter: f });
    if (move.teleportBehind && ctx.foe) {
      // Nyx's Duskfall Veil: vanish and reappear behind the opponent.
      const behind = ctx.foe.x - ctx.foe.facing * 76;
      f.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, behind));
      f.facing = ctx.foe.x >= f.x ? 1 : -1;
      ctx.events.push({ type: 'teleport', fighter: f });
    }
  }
  f.move = move;
  f.moveT = 0;
  f.attackId += 1;
  f.moveHits = 0;
  f.moveLastHitFrame = -999;
  f.hitConfirmed = false;
  f.state = isAirborne(f) ? 'jump' : 'attack';
  f.stateT = 0;
  f.vx = 0;
  return true;
}

// What a pressed button means right now: air attacks in the air, low attacks
// while crouching, the super on light+heavy, otherwise the plain move.
// Holding down alone is a block, not an attack: no button, no move.
// The super also fires when light and heavy land a few frames apart, in
// either order — two fingers rarely hit the same 16.7 ms frame, so the
// partner press counts while it is inside SUPER_INPUT_WINDOW_FRAMES. A lone
// light or heavy is still just that normal: the window only pairs the two.
function resolvePress(f, pressed, frame) {
  if (!pressed.light && !pressed.heavy && !pressed.special && !pressed.super) return null;
  if (pressed.super) {
    f.lastLightFrame = -999;
    f.lastHeavyFrame = -999;
    return 'super';
  }
  if (pressed.light && frame - f.lastHeavyFrame <= SUPER_INPUT_WINDOW_FRAMES) {
    f.lastLightFrame = -999;
    f.lastHeavyFrame = -999;
    return 'super';
  }
  if (pressed.heavy && frame - f.lastLightFrame <= SUPER_INPUT_WINDOW_FRAMES) {
    f.lastLightFrame = -999;
    f.lastHeavyFrame = -999;
    return 'super';
  }
  if (isAirborne(f)) return 'jump';
  if (f.crouching || pressed.down) return 'crouch';
  if (pressed.light) return 'light';
  if (pressed.heavy) return 'heavy';
  if (pressed.special) return 'special';
  return null;
}

export function stepFighter(f, input, foe, ctx) {
  f.stateT += 1;

  // K.O., victory and knockdown are frozen states the match drives.
  if (f.state === 'ko' || f.state === 'win') return;
  if (f.state === 'down') {
    f.wakeupT -= 1;
    if (f.wakeupT <= 0) {
      f.state = 'idle';
      f.stateT = 0;
    }
    return;
  }

  // Stun: the fighter cannot act until the timer runs out. An airborne
  // fighter still falls while stunned, so a juggle lands on the floor.
  if (f.stunT > 0) {
    f.stunT -= 1;
    if (f.y > 0) {
      f.vy -= GRAVITY;
      f.y += f.vy;
      f.x += f.vx;
      if (f.y <= 0) {
        f.y = 0;
        f.vy = 0;
        f.vx = 0;
      }
    }
    if (f.stunT === 0 && (f.state === 'hit' || f.state === 'blockstun')) {
      f.state = 'idle';
      f.stateT = 0;
    }
    return;
  }

  // Landing recovery after an air attack.
  if (f.state === 'land') {
    if (f.stateT >= LAND_RECOVERY_FRAMES) {
      f.state = 'idle';
      f.stateT = 0;
    }
    return;
  }

  // Remember fresh presses even mid-move, so cancels and buffers work.
  // The super window reads these stamps: a light edge remembers its frame
  // until its heavy partner lands (or the window lapses).
  if (input.light) f.lastLightFrame = ctx.frame;
  if (input.heavy) f.lastHeavyFrame = ctx.frame;
  const pressedId = resolvePress(f, input, ctx.frame);
  if (pressedId) bufferMove(f, pressedId);
  if (f.buffer) {
    f.buffer.framesLeft -= 1;
    if (f.buffer.framesLeft < 0) f.buffer = null;
  }

  // Attack in progress: advance it, fire projectiles, allow hit cancels.
  if (f.move) {
    f.moveT += 1;
    const phase = movePhase(f.move, f.moveT);
    const move = f.move;
    // Lunge forward during a lunging heavy's startup.
    if (move.lunge && phase === 'startup') f.x += f.facing * move.lunge;
    // Super input window: the partner button landed a few frames after the
    // first, while the first normal was still winding up and had hit nothing
    // yet — swap the windup for the super instead of letting the half-started
    // normal eat the input. The meter gate lives here too: without a full
    // meter the windup simply keeps going. (A move that already landed keeps
    // the normal hit-cancel rules below.)
    if (f.buffer && f.buffer.moveId === 'super' && !f.hitConfirmed && f.moveHits === 0
        && f.moveT <= move.startup && f.meter >= (getMove(f.def, 'super').meterCost || 100)) {
      f.buffer = null;
      f.move = null;
      startAttack(f, 'super', ctx);
      return;
    }
    // Fire the projectile on the first active frame.
    if (move.projectile && f.moveT === move.startup) {
      ctx.projectiles.push({
        owner: f,
        x: f.x + f.facing * 44,
        y: 96,
        vx: f.facing * move.projectile.speed,
        travelled: 0,
        range: move.projectile.range,
        w: move.projectile.width,
        h: move.projectile.height,
        damage: move.projectile.damage,
        hitstun: move.hitstun,
        blockstun: move.blockstun,
        chip: move.chip,
        color: f.def.colors.accent,
        kind: f.def.id,
        alive: true,
      });
      ctx.events.push({ type: 'projectile', fighter: f });
    }
    // A confirmed hit cancels recovery into a special or super.
    if (f.hitConfirmed && f.buffer && move.cancelInto && move.cancelInto.includes(getMove(f.def, f.buffer.moveId).kind)) {
      const next = f.buffer.moveId;
      f.buffer = null;
      f.move = null;
      startAttack(f, next, ctx);
      return;
    }
    if (phase === 'done') {
      f.move = null;
      if (isAirborne(f)) {
        // Still in the air: keep falling, the attack is over.
        f.state = 'jump';
      } else {
        f.state = 'idle';
        f.stateT = 0;
        // A buffered press fires the moment the last move ends.
        if (f.buffer) {
          const next = f.buffer.moveId;
          f.buffer = null;
          startAttack(f, next, ctx);
          return;
        }
      }
      f.stateT = 0;
    }
    if (isAirborne(f)) applyAirPhysics(f);
    f.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, f.x));
    return;
  }

  // Dashing: committed forward burst, cannot block mid-dash.
  if (f.state === 'dash') {
    f.dashT -= 1;
    f.x += f.vx;
    f.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, f.x));
    if (f.dashT <= 0) {
      f.state = 'idle';
      f.stateT = 0;
      f.vx = 0;
    }
    return;
  }

  // Airborne without an attack: steer a little, fall, land.
  if (isAirborne(f)) {
    if (input.left) f.vx = -f.def.walkSpeed * 0.55;
    else if (input.right) f.vx = f.def.walkSpeed * 0.55;
    applyAirPhysics(f);
    f.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, f.x));
    if (f.y === 0) {
      f.state = 'idle';
      f.stateT = 0;
    }
    return;
  }

  // Grounded and free: face the opponent, then act on the buffer or the sticks.
  f.facing = foe.x >= f.x ? 1 : -1;
  if (f.buffer) {
    const next = f.buffer.moveId;
    f.buffer = null;
    if (startAttack(f, next, ctx)) return;
  }

  // Double-tap a direction to dash.
  if (input.tapLeft || input.tapRight) {
    const dir = input.tapLeft ? -1 : 1;
    if (f.lastTapDir === dir && ctx.frame - f.lastTapFrame <= DASH_WINDOW_FRAMES) {
      f.state = 'dash';
      f.stateT = 0;
      f.dashT = DASH_FRAMES;
      f.vx = dir * f.def.dashSpeed;
      f.lastTapDir = 0;
      ctx.events.push({ type: 'dash', fighter: f });
      return;
    }
    f.lastTapDir = dir;
    f.lastTapFrame = ctx.frame;
  }

  // Jump.
  if (input.upPressed) {
    f.vy = Math.abs(f.def.jumpVelocity);
    f.y = 0.1;
    f.state = 'jump';
    f.stateT = 0;
    ctx.events.push({ type: 'jump', fighter: f });
    return;
  }

  // Hold down to crouch-block. Blocking only faces the opponent.
  if (input.down) {
    f.state = 'block';
    f.crouching = true;
    f.blocking = true;
    f.vx = 0;
    return;
  }

  // Walk toward / away from the opponent.
  f.crouching = false;
  f.blocking = false;
  if (input.left || input.right) {
    const dir = input.left ? -1 : 1;
    f.state = 'walk';
    f.vx = dir * f.def.walkSpeed;
    f.x += f.vx;
    f.walkCycle += 1;
  } else {
    f.state = 'idle';
    f.vx = 0;
  }
  f.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, f.x));
}

function applyAirPhysics(f) {
  f.vy -= GRAVITY;
  f.y += f.vy;
  f.x += f.vx;
  if (f.y <= 0) {
    f.y = 0;
    f.vy = 0;
    f.vx = 0;
    if (f.move) f.move = null;
    f.state = 'land';
    f.stateT = 0;
  }
}
