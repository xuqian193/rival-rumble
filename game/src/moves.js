// moves.js — frame data helpers: what phase a move is in, and where its
// hitbox and a fighter's hurtbox sit on screen. Pure geometry, no DOM.
// Coordinates: x is the fighter's centre on the floor, y is height above the
// floor (0 = standing on it). All boxes are {x, y, w, h} in screen space
// with y measured downward from the top of the canvas; the caller converts
// with GROUND_Y. Hurtbox heights: standing 150, crouching 100, airborne 140.
import { GROUND_Y } from './config.js';

export function getMove(fighterDef, moveId) {
  const move = fighterDef.moves[moveId];
  if (!move) throw new Error(`unknown move ${moveId} for ${fighterDef.id}`);
  return move;
}

// Which phase of a move a frame counter is in: 'startup' | 'active' | 'recovery' | 'done'.
export function movePhase(move, frame) {
  if (frame < move.startup) return 'startup';
  if (frame < move.startup + move.active) return 'active';
  if (frame < move.startup + move.active + move.recovery) return 'recovery';
  return 'done';
}

export function moveTotalFrames(move) {
  return move.startup + move.active + move.recovery;
}

export function isMoveArmored(move, frame) {
  if (move.armorFrom === undefined) return false;
  return frame >= move.armorFrom && frame <= move.armorTo;
}

// The attacking hitbox, in canvas coordinates, for a fighter at (x, yHeight)
// facing `facing` (1 = right, -1 = left) while `move` is active.
// Standing attacks strike the torso band; crouch attacks strike low;
// jump attacks strike from the air.
export function attackHitbox(fighter, move) {
  const facing = fighter.facing;
  const front = fighter.x + facing * 26;
  const reach = move.reach;
  const left = facing === 1 ? front : front - reach;
  let top;
  let height;
  if (move.kind === 'crouch') {
    top = GROUND_Y - 62;
    height = 62;
  } else if (move.kind === 'jump') {
    top = GROUND_Y - fighter.y - 118;
    height = 96;
  } else if (move.kind === 'super') {
    top = GROUND_Y - fighter.y - 170;
    height = 170;
  } else {
    top = GROUND_Y - fighter.y - 148;
    height = 108;
  }
  return { x: left, y: top, w: reach, h: height };
}

// The body a fighter can be hit in, in canvas coordinates.
export function hurtbox(fighter) {
  const crouching = fighter.crouching && fighter.y === 0;
  const height = fighter.y > 0 ? 140 : crouching ? 100 : 150;
  const width = fighter.def.id === 'bram' ? 66 : 54;
  return {
    x: fighter.x - width / 2,
    y: GROUND_Y - fighter.y - height,
    w: width,
    h: height,
  };
}

// Axis-aligned box overlap test.
export function boxesOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

// Distance between the fighters' centres, in pixels.
export function fighterGap(a, b) {
  return Math.abs(a.x - b.x);
}
