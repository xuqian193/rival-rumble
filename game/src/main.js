// main.js — Rival Rumble's front door: the game loop, the screens
// (title → mode → character select → fight → match end), the keyboard and
// mouse wiring, the CPU hookup, and the staged screenshot frames.
// The fight itself is simulated by combat.js; this file only drives it.
import { GAME_HEIGHT, GAME_WIDTH, GROUND_Y } from './config.js';
import { FIGHTER_ORDER, FIGHTERS } from './fighters.js';
import { createMatch, drainEvents, stepMatch } from './combat.js';
import { aiInput, createAIController } from './ai.js';
import { ClickButton, KeyboardInput, P1_KEYS, P2_KEYS, canvasPoint } from './input.js';
import { drawStage } from './stage.js';
import {
  drawBanner, drawFloats, drawFighter, drawHUD, drawModeScreen,
  drawParticles, drawProjectiles, drawSelectScreen, drawTitleScreen,
  setFighterDefs,
} from './render.js';
import { GameAudio } from './audio.js';
import { applyShotFrame } from './shots.js';

setFighterDefs(FIGHTERS);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = GAME_WIDTH;
canvas.height = GAME_HEIGHT;

const audio = new GameAudio();
const keyboard = new KeyboardInput();
keyboard.attach(window);

const app = {
  screen: 'title', // title | mode | select | fight
  mode: 'versus',
  difficulty: 'normal',
  match: null,
  ai: null,
  p1Choice: 0,
  p2Choice: 1,
  p1Locked: false,
  p2Locked: false,
  frozen: false, // a staged screenshot frame: render once, never step
  time: 0,
  flash: 0,
  showHelp: false,
};

function titleButtons() {
  return [
    new ClickButton(440, 330, 400, 56, 'START FIGHT', () => { app.screen = 'mode'; audio.playEvent({ type: 'ui' }); }),
    new ClickButton(440, 400, 400, 56, 'QUICK MATCH — VS CPU', () => { startSelect('cpu', 'normal'); }),
  ];
}

function modeButtons() {
  return [
    new ClickButton(190, 220, 400, 100, 'LOCAL VERSUS', () => startSelect('versus', 'normal')),
    new ClickButton(690, 220, 400, 100, 'VS CPU — EASY', () => startSelect('cpu', 'easy')),
    new ClickButton(190, 360, 400, 100, 'VS CPU — NORMAL', () => startSelect('cpu', 'normal')),
    new ClickButton(690, 360, 400, 100, 'VS CPU — HARD', () => startSelect('cpu', 'hard')),
  ];
}
modeButtons.subs = ['', 'Two players, one keyboard', 'A patient sparring partner', 'A sharp, punishing rival', 'Reads your habits. Good luck.'];

function selectButtons() {
  return [
    new ClickButton(490, 610, 300, 52, 'FIGHT!', () => beginMatch()),
  ];
}

function startSelect(mode, difficulty) {
  app.mode = mode;
  app.difficulty = difficulty;
  app.screen = 'select';
  app.p1Choice = 0;
  app.p2Choice = 1;
  app.p1Locked = false;
  app.p2Locked = false;
  audio.ensure();
  audio.playEvent({ type: 'ui' });
}

function beginMatch() {
  const p1 = FIGHTERS[FIGHTER_ORDER[app.p1Choice]];
  const p2 = app.mode === 'cpu'
    ? FIGHTERS[FIGHTER_ORDER[(app.p1Choice + 1 + Math.floor(Math.random() * 2)) % 4]]
    : FIGHTERS[FIGHTER_ORDER[app.p2Choice]];
  app.match = createMatch(p1, p2, { mode: app.mode });
  app.ai = app.mode === 'cpu' ? createAIController(app.difficulty, (Date.now() % 100000) + 7) : null;
  app.screen = 'fight';
  audio.ensure();
  audio.startMusic();
  audio.playEvent({ type: 'select' });
}

function endButtons() {
  return [
    new ClickButton(390, 480, 220, 56, 'REMATCH (R)', () => beginMatch()),
    new ClickButton(670, 480, 220, 56, 'MENU (Esc)', () => { app.screen = 'title'; audio.stopMusic(); }),
  ];
}

keyboard.onPress((code) => {
  if (code === 'KeyM') {
    audio.ensure();
    audio.toggleMute();
    return;
  }
  if (app.screen === 'title') {
    if (code === 'Enter' || code === 'Space') app.screen = 'mode';
    return;
  }
  if (app.screen === 'mode') {
    if (code === 'Escape') app.screen = 'title';
    if (code === 'Digit1') startSelect('versus', 'normal');
    if (code === 'Digit2') startSelect('cpu', 'easy');
    if (code === 'Digit3') startSelect('cpu', 'normal');
    if (code === 'Digit4') startSelect('cpu', 'hard');
    return;
  }
  if (app.screen === 'select') {
    if (code === 'Escape') { app.screen = 'mode'; return; }
    if (code === 'Enter') { beginMatch(); return; }
    return;
  }
  if (app.screen === 'fight' && app.match) {
    if (code === 'Escape') {
      app.screen = 'title';
      app.match = null;
      audio.stopMusic();
      return;
    }
    if (code === 'KeyR' && app.match.phase === 'matchEnd') beginMatch();
  }
});

canvas.addEventListener('click', (event) => {
  audio.ensure();
  const point = canvasPoint(canvas, event);
  const buttons = app.screen === 'title' ? titleButtons()
    : app.screen === 'mode' ? modeButtonsWithSubs()
    : app.screen === 'select' ? selectButtons()
    : app.match && app.match.phase === 'matchEnd' ? endButtons()
    : [];
  for (const b of buttons) {
    if (b.contains(point.x, point.y)) {
      b.action();
      return;
    }
  }
});

function modeButtonsWithSubs() {
  const buttons = modeButtons();
  const subs = ['Two players, one keyboard', 'A patient sparring partner', 'A sharp, punishing rival', 'Reads your habits. Good luck.'];
  buttons.forEach((b, i) => { b.sub = subs[i]; });
  return buttons;
}

function updateSelect() {
  // P1 moves with A/D and locks in with F; P2 with arrows and Comma.
  if (!app.p1Locked) {
    if (keyboard.wasPressed('KeyA')) app.p1Choice = (app.p1Choice + 3) % 4;
    if (keyboard.wasPressed('KeyD')) app.p1Choice = (app.p1Choice + 1) % 4;
    if (keyboard.wasPressed('KeyF')) { app.p1Locked = true; audio.playEvent({ type: 'select' }); }
  }
  if (app.mode === 'versus' && !app.p2Locked) {
    if (keyboard.wasPressed('ArrowLeft')) app.p2Choice = (app.p2Choice + 3) % 4;
    if (keyboard.wasPressed('ArrowRight')) app.p2Choice = (app.p2Choice + 1) % 4;
    if (keyboard.wasPressed('Comma')) { app.p2Locked = true; audio.playEvent({ type: 'select' }); }
  }
  if (app.mode === 'cpu') app.p2Locked = true;
  if (app.p1Locked && app.p2Locked && keyboard.wasPressed('Enter')) beginMatch();
}

function updateFight() {
  const match = app.match;
  if (!match) return;
  const p1 = keyboard.playerInput(P1_KEYS);
  let p2;
  if (app.mode === 'cpu' && app.ai) {
    p2 = aiInput(app.ai, match, match.b, match.a);
  } else {
    p2 = keyboard.playerInput(P2_KEYS);
  }
  stepMatch(match, p1, p2);
  for (const event of drainEvents(match)) {
    audio.playEvent(event);
    if (event.type === 'super') app.flash = 14;
    if (event.type === 'ko') app.flash = 20;
  }
}

function render() {
  ctx.save();
  ctx.clearRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  if (app.screen === 'title') {
    drawTitleScreen(ctx, app.time, titleButtons());
  } else if (app.screen === 'mode') {
    drawModeScreen(ctx, modeButtonsWithSubs());
  } else if (app.screen === 'select') {
    const hint = app.mode === 'cpu'
      ? 'P1: A/D choose · F lock in · the CPU picks its own fighter · Enter to fight'
      : 'P1: A/D choose · F lock in — P2: ←/→ choose · , lock in · Enter to fight';
    drawSelectScreen(ctx, app.match, app.p1Choice, app.p2Choice, selectButtons(), hint);
  } else if (app.screen === 'fight' && app.match) {
    const match = app.match;
    // Screen shake: a random offset that decays with the match's shake timer.
    const shakeX = match.shake > 0 ? (Math.random() * 2 - 1) * match.shake : 0;
    const shakeY = match.shake > 0 ? (Math.random() * 2 - 1) * match.shake * 0.6 : 0;
    ctx.translate(shakeX, shakeY);
    drawStage(ctx, app.time, 0);
    drawProjectiles(ctx, match);
    drawFighter(ctx, match.a, app.time);
    drawFighter(ctx, match.b, app.time);
    drawParticles(ctx, match);
    drawFloats(ctx, match);
    drawHUD(ctx, match);
    // Super flash: a white sheet that fades over a few frames.
    if (app.flash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${app.flash / 20 * 0.5})`;
      ctx.fillRect(-20, -20, GAME_WIDTH + 40, GAME_HEIGHT + 40);
      app.flash -= 1;
    }
    if (match.phase === 'intro') {
      const scale = match.phaseT < 12 ? 0.7 + match.phaseT * 0.03 : 1;
      drawBanner(ctx, `ROUND ${match.round}`, match.phaseT < 55 ? '' : 'FIGHT!', scale, '#ffd166');
      if (match.phaseT >= 55) drawBanner(ctx, 'FIGHT!', '', 1 + Math.sin(match.phaseT * 0.2) * 0.03, '#ffffff');
    } else if (match.phase === 'roundEnd') {
      const winner = match.roundWinner;
      if (winner) drawBanner(ctx, 'K.O.!', `${winner.def.name} takes round ${match.round}`, 1, '#ff4d4d');
      else if (match.timerFrames <= 0) drawBanner(ctx, 'TIME UP', 'Nobody takes the round', 1, '#ffd166');
      else drawBanner(ctx, 'DRAW', 'Nobody takes the round', 1, '#ffffff');
    } else if (match.phase === 'matchEnd' && match.matchWinner) {
      const w = match.matchWinner;
      drawBanner(ctx, `${w.def.name} WINS!`, `${w.roundsWon} — ${w === match.a ? match.b.roundsWon : match.a.roundsWon} · Press R for a rematch`, 1, '#ffd166');
      for (const b of endButtons()) {
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, b.w, b.h, 12);
        ctx.fill();
        ctx.fillStyle = '#1a1024';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(b.label, b.x + b.w / 2, b.y + 34);
      }
    }
  }
  ctx.restore();
}

// Fixed 60 Hz logic steps, decoupled from the display refresh rate.
let lastTime = 0;
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (app.frozen) return;
  if (!lastTime) lastTime = now;
  accumulator += Math.min(100, now - lastTime);
  lastTime = now;
  const stepMs = 1000 / 60;
  let steps = 0;
  while (accumulator >= stepMs && steps < 5) {
    accumulator -= stepMs;
    steps += 1;
    app.time += 1;
    if (app.screen === 'select') updateSelect();
    else if (app.screen === 'fight') updateFight();
  }
  render();
  // A press made during hitstop must survive the freeze: the match does not
  // step while hitstop runs, so clearing the edge now would eat the input.
  if (!app.match || app.match.hitstop === 0) keyboard.endFrame();
}

// Staged screenshot frames (?shot=fight|select|ko|super&seed=N) render one
// frozen, deterministic frame instead of starting the game loop.
const params = new URLSearchParams(window.location.search);
if (params.has('shot')) {
  const staged = applyShotFrame(params.get('shot'), Number(params.get('seed') || 1));
  app.screen = staged.screen;
  app.mode = staged.mode;
  app.difficulty = staged.difficulty;
  app.p1Choice = staged.p1Choice;
  app.p2Choice = staged.p2Choice;
  app.match = staged.match;
  app.time = staged.time;
  app.flash = staged.flash || 0;
  app.frozen = true;
  render();
  window.RIVAL = { app, get match() { return app.match; } };
} else {
  window.RIVAL = { app, get match() { return app.match; } };
  requestAnimationFrame(frame);
}
