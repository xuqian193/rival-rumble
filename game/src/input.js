// input.js — keyboard and mouse for Rival Rumble. Two players share one
// keyboard; the mouse clicks menu buttons. Each frame main.js asks for a
// fresh input object per player: held directions plus edge-pressed attacks
// (a press is true for exactly one frame), so the fighter state machine can
// buffer it. No game logic here, only keys. No DOM access at import time.
export const P1_KEYS = {
  left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS',
  light: 'KeyF', heavy: 'KeyG', special: 'KeyH',
};
export const P2_KEYS = {
  left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
  light: 'Comma', heavy: 'Period', special: 'Slash',
};

function blankPlayerInput() {
  return {
    left: false, right: false, up: false, down: false,
    upPressed: false, tapLeft: false, tapRight: false,
    light: false, heavy: false, special: false, super: false,
  };
}

export class KeyboardInput {
  constructor() {
    this.held = new Set();
    this.pressed = new Set();
    this.onKeyDown = (event) => {
      if (event.repeat) return;
      this.held.add(event.code);
      this.pressed.add(event.code);
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(event.code)) {
        event.preventDefault();
      }
    };
    this.onKeyUp = (event) => {
      this.held.delete(event.code);
    };
    this.onBlur = () => {
      this.held.clear();
      this.pressed.clear();
    };
    this.keyHandlers = [];
  }

  attach(target) {
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('blur', this.onBlur);
  }

  // Extra one-shot handlers (menu keys, mute, rematch) registered by main.js.
  onPress(handler) {
    this.keyHandlers.push(handler);
  }

  // Build one frame of input for a player from a key map.
  playerInput(keyMap) {
    const out = blankPlayerInput();
    out.left = this.held.has(keyMap.left);
    out.right = this.held.has(keyMap.right);
    out.up = this.held.has(keyMap.up);
    out.down = this.held.has(keyMap.down);
    out.upPressed = this.pressed.has(keyMap.up);
    out.tapLeft = this.pressed.has(keyMap.left);
    out.tapRight = this.pressed.has(keyMap.right);
    out.light = this.pressed.has(keyMap.light);
    out.heavy = this.pressed.has(keyMap.heavy);
    out.special = this.pressed.has(keyMap.special);
    // The super: light + heavy pressed on the same frame, with a full meter.
    // (fighter.js also accepts the two presses up to SUPER_INPUT_WINDOW_FRAMES
    // apart, so a two-finger press that straddles a frame still counts.)
    out.super = out.light && out.heavy;
    return out;
  }

  // True if this code was pressed since the last frame.
  wasPressed(code) {
    return this.pressed.has(code);
  }

  // Call once per frame, after the game has read the presses.
  endFrame() {
    for (const handler of this.keyHandlers) {
      for (const code of this.pressed) handler(code);
    }
    this.pressed.clear();
  }
}

// A clickable rectangle on the canvas, for menu buttons.
export class ClickButton {
  constructor(x, y, w, h, label, action) {
    this.x = x;
    this.y = y;
    this.w = w;
    this.h = h;
    this.label = label;
    this.action = action;
  }

  contains(px, py) {
    return px >= this.x && px <= this.x + this.w && py >= this.y && py <= this.y + this.h;
  }
}

// Convert a mouse event on the canvas to canvas coordinates (the canvas is
// scaled to the window, so the mapping is not 1:1).
export function canvasPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}
