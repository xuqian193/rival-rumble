// config.js — every tuning number for Rival Rumble lives here, so a balance
// change is one edit in one place. All times are frames at 60 frames a second.
// No DOM access in this file: it is safe to import from Node tests.
export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;
export const GROUND_Y = 620; // canvas y of the stage floor
export const ARENA_LEFT = 70;
export const ARENA_RIGHT = 1210;
export const FPS = 60;

export const ROUND_TIME_SECONDS = 60;
export const ROUNDS_TO_WIN = 2;
export const MAX_HP = 1000; // display scale; each fighter has its own hp in fighters.js
export const METER_MAX = 100;
export const INPUT_BUFFER_FRAMES = 6; // a press stays valid this many frames
export const SUPER_INPUT_WINDOW_FRAMES = 4; // light + heavy may land up to this
// many frames apart, in either order, and still count as the super: two
// fingers rarely land on the same 16.7 ms frame.
export const DASH_WINDOW_FRAMES = 14; // double-tap window for a dash
export const DASH_FRAMES = 13;
export const JUMP_VELOCITY = -13.5;
export const GRAVITY = 0.72;
export const AIR_CONTROL = 0.55;

// Blocking: hold down (S / Down arrow) to crouch-block. Blocked normals deal
// no chip; blocked specials and supers leak chip damage through the guard.
export const CHIP_FRACTION = 0.15;
export const BLOCK_METER_GAIN = 2;

// Meter: dealing damage is the fastest way to fill it; taking damage helps too.
export const METER_GAIN_ON_DEAL = 0.9;
export const METER_GAIN_ON_TAKE = 0.5;
export const SUPER_COST = 100;

// Combo damage scaling: the 3rd hit of a combo onward loses 10% per hit,
// never below 40% of the listed damage.
export const COMBO_SCALE_STEP = 0.1;
export const COMBO_SCALE_MIN = 0.4;

// Hitstop (the freeze on a clean hit) scales with the damage dealt.
export function hitstopFramesFor(damage) {
  if (damage >= 100) return 14;
  if (damage >= 50) return 9;
  if (damage >= 25) return 6;
  return 4;
}
export const BLOCK_HITSTOP_FRAMES = 3;
export const KO_SLOWMO_FRAMES = 70;
export const ROUND_INTRO_FRAMES = 100;
export const ROUND_END_FRAMES = 150;
export const MATCH_END_FRAMES = 240;
export const WAKEUP_FRAMES = 42; // frames spent down after a knockdown

// Screen shake scales with the hit; the renderer reads these.
export function shakeFor(damage) {
  if (damage >= 100) return 11;
  if (damage >= 50) return 7;
  if (damage >= 25) return 4;
  return 2;
}
