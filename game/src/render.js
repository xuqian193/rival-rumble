// render.js — everything the player sees: the procedurally drawn fighters
// (every pose is built from body parts, no images), the stage, the HUD
// (health, timer, round pips, meter, combos), particles, damage numbers and
// the title / select / banner screens. No DOM access beyond the canvas
// context the caller passes in.
import { GAME_HEIGHT, GAME_WIDTH, GROUND_Y, METER_MAX } from './config.js';
import { drawStage } from './stage.js';
import { movePhase } from './moves.js';

function limb(ctx, x1, y1, x2, y2, w, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function bar(ctx, x, y, w, h, fraction, fill, back) {
  ctx.fillStyle = back;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, Math.max(0, w * Math.min(1, Math.max(0, fraction))), h);
}

// One fighter, drawn from body parts in local space facing right.
// `f` is the fighter state; `time` is the global frame count.
export function drawFighter(ctx, f, time) {
  const c = f.def.colors;
  const feetY = GROUND_Y - f.y;
  ctx.save();
  ctx.translate(f.x, feetY);
  ctx.scale(f.facing, 1);

  // Knockdown / K.O.: lying flat on the dock.
  if (f.state === 'down' || f.state === 'ko') {
    ctx.translate(0, -14);
    ctx.rotate(f.facing === 1 ? 0.12 : -0.12);
    limb(ctx, -52, 0, -10, 0, 15, c.clothDark);
    limb(ctx, -8, 0, 30, -4, 15, c.clothDark);
    ctx.fillStyle = c.cloth;
    ctx.fillRect(-34, -30, 62, 32);
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(38, -14, 13, 0, Math.PI * 2);
    ctx.fill();
    // Dizzied eyes: two small crosses.
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(32, -18); ctx.lineTo(38, -12);
    ctx.moveTo(38, -18); ctx.lineTo(32, -12);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const bob = f.state === 'idle' ? Math.sin(time * 0.08 + f.x) * 2 : 0;
  const walkSwing = f.state === 'walk' ? Math.sin(f.walkCycle * 0.4) * 16 : 0;
  const hipY = -78 + bob;
  const shoulderY = -118 + bob;

  // Attack pose: how far the striking limb extends, 0 at windup, 1 at the hit.
  let strike = 0;
  let lean = 0;
  if (f.move) {
    const phase = movePhase(f.move, f.moveT);
    const total = f.move.startup + f.move.active + f.move.recovery;
    const p = Math.min(1, f.moveT / total);
    if (phase === 'startup') {
      strike = (f.moveT / Math.max(1, f.move.startup)) * 0.25;
      lean = -6;
    } else if (phase === 'active') {
      strike = 1;
      lean = 8;
    } else {
      strike = Math.max(0, 1 - ((f.moveT - f.move.startup - f.move.active) / Math.max(1, f.move.recovery)) * 1.4);
      lean = 3;
    }
    void p;
  }
  if (f.state === 'hit') lean = -14;
  if (f.state === 'block' || f.state === 'blockstun') lean = -8;

  const wide = f.def.id === 'bram' ? 1.35 : 1;
  const tall = f.def.id === 'bram' ? 0.94 : 1;

  ctx.translate(lean * 0.4, 0);
  ctx.scale(wide, tall);

  // Legs.
  if (f.state === 'jump') {
    limb(ctx, 0, hipY, -14, -34, 12, c.clothDark);
    limb(ctx, 0, hipY, 18, -26, 12, c.clothDark);
  } else if (f.state === 'block' || f.crouching) {
    limb(ctx, 0, -56, -22, 0, 13, c.clothDark);
    limb(ctx, 0, -56, 20, 0, 13, c.clothDark);
  } else {
    limb(ctx, 0, hipY, -10 + walkSwing, 0, 12, c.clothDark);
    limb(ctx, 0, hipY, 12 - walkSwing, 0, 12, c.clothDark);
  }
  // Feet.
  ctx.fillStyle = c.clothDark;
  ctx.fillRect(-16 + walkSwing, -6, 14, 7);
  ctx.fillRect(6 - walkSwing, -6, 14, 7);

  // Torso.
  const torsoH = f.state === 'block' || f.crouching ? 44 : 52;
  const torsoTop = f.state === 'block' || f.crouching ? -100 : shoulderY;
  ctx.fillStyle = c.cloth;
  ctx.beginPath();
  ctx.roundRect(-17, torsoTop, 34, torsoH, 8);
  ctx.fill();
  ctx.fillStyle = c.trim;
  ctx.fillRect(-17, torsoTop + torsoH - 8, 34, 4);

  // Belt / sash.
  ctx.fillStyle = c.clothDark;
  ctx.fillRect(-17, torsoTop + torsoH - 16, 34, 6);

  // Head.
  const headY = torsoTop - 16;
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.arc(2, headY, 13, 0, Math.PI * 2);
  ctx.fill();
  // Hair / hood per fighter.
  if (f.def.id === 'nyx') {
    ctx.fillStyle = c.clothDark;
    ctx.beginPath();
    ctx.arc(0, headY - 3, 15, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
    ctx.fillRect(-14, headY - 4, 8, 18);
  } else if (f.def.id === 'bram') {
    ctx.fillStyle = c.hair;
    ctx.fillRect(-10, headY - 14, 24, 7);
    ctx.fillStyle = c.hair;
    ctx.fillRect(-8, headY + 2, 20, 8); // beard
  } else {
    ctx.fillStyle = c.hair;
    ctx.beginPath();
    ctx.arc(0, headY - 4, 13, Math.PI, Math.PI * 2);
    ctx.fill();
  }
  // Eye: a determined slit facing the opponent.
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(6, headY - 3, 5, 3);
  if (f.state === 'hit') {
    ctx.fillRect(6, headY - 5, 5, 7);
  }

  // Scarf for Kess, trailing in the wind.
  if (f.def.id === 'kess') {
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6, torsoTop + 6);
    const wave = Math.sin(time * 0.15) * 6;
    ctx.quadraticCurveTo(-30, torsoTop + 2 + wave, -52 - strike * 8, torsoTop - 4 + wave);
    ctx.stroke();
  }

  // Arms and weapon. The striking arm extends with `strike`.
  const armY = torsoTop + 12;
  if (f.state === 'win') {
    // Victory: one fist in the air.
    limb(ctx, 0, armY, 22, armY - 46, 11, c.skin);
    limb(ctx, 0, armY, -16, armY + 16, 11, c.skin);
  } else if (f.state === 'block' || f.state === 'blockstun') {
    limb(ctx, 0, armY, 20, armY + 6, 11, c.skin);
    limb(ctx, 0, armY + 10, 18, armY - 4, 11, c.skin);
    ctx.fillStyle = 'rgba(159, 216, 255, 0.5)';
    ctx.beginPath();
    ctx.arc(26, armY, 16, 0, Math.PI * 2);
    ctx.fill();
  } else if (f.move) {
    const reach = 20 + strike * 44;
    const kind = f.move.kind;
    if (kind === 'heavy' && f.def.id === 'bram') {
      // Boulder Slam: both arms overhead, then down.
      const up = f.move && movePhase(f.move, f.moveT) === 'active' ? 0 : 1;
      limb(ctx, 0, armY, 18, armY - 34 * up - 6, 13, c.skin);
      limb(ctx, 0, armY, -4, armY - 30 * up - 6, 13, c.skin);
      ctx.fillStyle = c.weapon;
      ctx.beginPath();
      ctx.arc(20, armY - 40 * up - 4, 12, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'special' || kind === 'super') {
      limb(ctx, 0, armY, reach, armY + 2, 11, c.skin);
      limb(ctx, 0, armY + 10, -14, armY + 20, 11, c.skin);
      // Gathering energy at the palm while a projectile charges.
      if (movePhase(f.move, f.moveT) === 'startup') {
        ctx.fillStyle = c.accent;
        ctx.globalAlpha = 0.5 + 0.4 * Math.sin(time * 0.4);
        ctx.beginPath();
        ctx.arc(reach + 6, armY + 2, 10 + strike * 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    } else if (kind === 'jump') {
      limb(ctx, 0, armY, reach, armY + 18, 11, c.skin);
      limb(ctx, 0, armY + 8, -12, armY - 14, 11, c.skin);
    } else {
      // Light / crouch: a straight punch or a low sweep kick.
      if (kind === 'crouch') {
        limb(ctx, 0, hipY, reach + 6, -8, 12, c.clothDark);
        limb(ctx, 0, armY, 16, armY + 14, 11, c.skin);
      } else {
        limb(ctx, 0, armY, reach, armY, 11, c.skin);
        limb(ctx, 0, armY + 10, -14, armY + 20, 11, c.skin);
      }
    }
    // Ilya's and Nyx's blades ride the striking arm.
    if (f.def.id === 'ilya' && kind !== 'crouch') {
      ctx.strokeStyle = c.weapon;
      ctx.lineWidth = 5;
      ctx.beginPath();
      const bx = 20 + strike * 44;
      ctx.moveTo(bx - 8, armY - 6);
      ctx.lineTo(bx + 34, armY - 26 - strike * 10);
      ctx.stroke();
    }
    if (f.def.id === 'nyx' && kind !== 'crouch') {
      ctx.strokeStyle = c.weapon;
      ctx.lineWidth = 4;
      ctx.beginPath();
      const bx = 20 + strike * 44;
      ctx.moveTo(bx, armY - 4);
      ctx.lineTo(bx + 20, armY - 14);
      ctx.stroke();
    }
  } else {
    // Guard: fists up in front of the chest.
    limb(ctx, 0, armY, 18, armY - 8, 11, c.skin);
    limb(ctx, 0, armY + 10, 14, armY + 2, 11, c.skin);
    if (f.def.id === 'ilya') {
      ctx.strokeStyle = c.weapon;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(16, armY - 8);
      ctx.lineTo(34, armY - 34);
      ctx.stroke();
    }
  }

  // Bram's shoulder pads sell his bulk even at a glance.
  if (f.def.id === 'bram') {
    ctx.fillStyle = c.clothDark;
    ctx.beginPath();
    ctx.arc(-6, torsoTop + 4, 12, 0, Math.PI * 2);
    ctx.arc(12, torsoTop + 4, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // A soft shadow grounds the fighter.
  ctx.restore();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(f.x, GROUND_Y + 6, 42 - Math.min(20, f.y * 0.2), 7, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawProjectiles(ctx, match) {
  for (const p of match.projectiles) {
    const y = GROUND_Y - p.y;
    ctx.save();
    ctx.translate(p.x, y);
    if (p.kind === 'bram') {
      ctx.fillStyle = '#9c8a76';
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6e5f4d';
      ctx.beginPath();
      ctx.arc(-4, -4, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'ilya') {
      ctx.fillStyle = '#ff9d45';
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath();
      ctx.ellipse(6, 0, 12, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'nyx') {
      ctx.fillStyle = '#c77dff';
      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(20, -7);
      ctx.lineTo(20, 7);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#bff3ec';
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(8, 0, 12, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawParticles(ctx, match) {
  for (const pt of match.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
}

export function drawFloats(ctx, match) {
  ctx.textAlign = 'center';
  for (const fl of match.floats) {
    ctx.globalAlpha = Math.max(0, fl.life / fl.maxLife);
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, fl.x, fl.y);
  }
  ctx.globalAlpha = 1;
}

// ---- HUD ----

function healthBar(ctx, x, y, w, fighter, flip) {
  const fraction = fighter.hp / fighter.maxHp;
  ctx.fillStyle = '#1a1024';
  ctx.fillRect(x - 3, y - 3, w + 6, 26);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  if (fraction > 0.5) {
    grad.addColorStop(0, '#ffd166');
    grad.addColorStop(1, '#7dff6a');
  } else if (fraction > 0.25) {
    grad.addColorStop(0, '#ff9d45');
    grad.addColorStop(1, '#ffd166');
  } else {
    grad.addColorStop(0, '#ff4d4d');
    grad.addColorStop(1, '#ff9d45');
  }
  ctx.fillStyle = '#3d1420';
  ctx.fillRect(x, y, w, 20);
  ctx.fillStyle = grad;
  const filled = Math.max(0, w * fraction);
  if (flip) ctx.fillRect(x + w - filled, y, filled, 20);
  else ctx.fillRect(x, y, filled, 20);
  // Low health flashes the bar's edge.
  if (fraction <= 0.25 && fraction > 0 && Math.floor(Date.now() / 300) % 2 === 0) {
    ctx.strokeStyle = '#ff4d4d';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 3, y - 3, w + 6, 26);
  }
}

export function drawHUD(ctx, match) {
  const { a, b } = match;
  ctx.textAlign = 'left';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(a.def.name, 40, 34);
  ctx.textAlign = 'right';
  ctx.fillText(b.def.name, 1240, 34);
  healthBar(ctx, 40, 44, 460, a, false);
  healthBar(ctx, 780, 44, 460, b, true);

  // Round pips.
  for (let i = 0; i < 2; i += 1) {
    ctx.fillStyle = i < a.roundsWon ? '#ffd166' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(56 + i * 26, 86, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i < b.roundsWon ? '#ffd166' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(1224 - i * 26, 86, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Timer in the middle.
  const seconds = Math.max(0, Math.ceil(match.timerFrames / 60));
  ctx.fillStyle = '#1a1024';
  ctx.beginPath();
  ctx.arc(640, 56, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = seconds <= 10 ? '#ff4d4d' : '#ffd166';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = seconds <= 10 ? '#ff4d4d' : '#ffffff';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(seconds), 640, 68);

  // Round label under the timer.
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`ROUND ${match.round}`, 640, 112);

  // Meter bars, bottom corners. Full meter glows and reads READY.
  for (const [fighter, x, align] of [[a, 40, 'left'], [b, 1240, 'right']]) {
    const w = 300;
    const bx = align === 'left' ? x : x - w;
    ctx.fillStyle = '#1a1024';
    ctx.fillRect(bx - 3, 672, w + 6, 18);
    const grad = ctx.createLinearGradient(bx, 0, bx + w, 0);
    grad.addColorStop(0, '#7a5cff');
    grad.addColorStop(1, '#c77dff');
    ctx.fillStyle = '#241a3d';
    ctx.fillRect(bx, 675, w, 12);
    ctx.fillStyle = grad;
    const filled = Math.max(0, w * (fighter.meter / METER_MAX));
    if (align === 'left') ctx.fillRect(bx, 675, filled, 12);
    else ctx.fillRect(bx + w - filled, 675, filled, 12);
    ctx.textAlign = align;
    ctx.font = 'bold 13px sans-serif';
    if (fighter.meter >= METER_MAX) {
      ctx.fillStyle = '#ffd166';
      ctx.fillText('SUPER READY — LIGHT + HEAVY', align === 'left' ? bx : bx + w, 664);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillText('METER', align === 'left' ? bx : bx + w, 664);
    }
  }

  // Combo counter, on the side of the fighter dealing it.
  for (const [fighter, x, align] of [[a, 40, 'left'], [b, 1240, 'right']]) {
    if (fighter.comboDealt >= 2) {
      ctx.textAlign = align;
      ctx.font = 'bold 34px sans-serif';
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`${fighter.comboDealt} HITS`, x, 170);
      ctx.font = 'bold 14px sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText('COMBO', x, 192);
    }
  }

  // The move just thrown, named on screen so the game teaches itself.
  for (const fighter of [a, b]) {
    if (fighter.move && (fighter.move.kind === 'special' || fighter.move.kind === 'super')) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillStyle = fighter.def.colors.accent;
      ctx.fillText(fighter.move.name.toUpperCase(), fighter.x, GROUND_Y - 210);
    }
  }
}

// ---- Banners ----

export function drawBanner(ctx, text, subtext, scale, color) {
  ctx.save();
  ctx.translate(640, 300);
  ctx.scale(scale, scale);
  ctx.textAlign = 'center';
  ctx.font = 'bold 92px sans-serif';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = color || '#ffd166';
  ctx.fillText(text, 0, 0);
  if (subtext) {
    ctx.font = 'bold 26px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.strokeText(subtext, 0, 48);
    ctx.fillText(subtext, 0, 48);
  }
  ctx.restore();
}

// ---- Screens ----

function screenTitle(ctx, text, y, size, color) {
  ctx.textAlign = 'center';
  ctx.font = `bold ${size}px sans-serif`;
  ctx.fillStyle = color;
  ctx.fillText(text, 640, y);
}

export function drawTitleScreen(ctx, time, buttons) {
  ctx.fillStyle = '#1a1024';
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  drawStage(ctx, time, 0);
  ctx.fillStyle = 'rgba(10, 6, 24, 0.45)';
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  screenTitle(ctx, 'RIVAL RUMBLE', 190, 84, '#ffd166');
  screenTitle(ctx, 'A two-player fighting game — one keyboard, one dock, one winner.', 240, 22, '#ffffff');
  ctx.font = 'bold 18px sans-serif';
  ctx.fillStyle = '#bff3ec';
  ctx.textAlign = 'center';
  ctx.fillText('Best of 3 rounds · 60 seconds a round · First to 2 takes the match', 640, 280);
  for (const b of buttons) {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    ctx.fillStyle = '#1a1024';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 34);
  }
  ctx.font = '16px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('P1: A/D move · W jump · S block · F light · G heavy · H special', 640, 560);
  ctx.fillText('P2: ←/→ move · ↑ jump · ↓ block · , light · . heavy · / special', 640, 586);
  ctx.fillText('Light + Heavy together fires the SUPER when the meter is full · M mutes', 640, 612);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '14px sans-serif';
  ctx.fillText('An original game: original fighters, stage, art and sound. No borrowed characters.', 640, 660);
}

export function drawModeScreen(ctx, buttons) {
  ctx.fillStyle = '#1a1024';
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  screenTitle(ctx, 'CHOOSE YOUR FIGHT', 130, 52, '#ffd166');
  for (const b of buttons) {
    ctx.fillStyle = '#2e2140';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 42);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(b.sub || '', b.x + b.w / 2, b.y + 72);
  }
  ctx.font = '16px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText('Esc returns to the title screen', 640, 620);
}

export function drawSelectScreen(ctx, match, p1Choice, p2Choice, buttons, hint) {
  ctx.fillStyle = '#1a1024';
  ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
  screenTitle(ctx, 'CHOOSE YOUR FIGHTER', 90, 46, '#ffd166');
  const cardW = 270;
  const gap = 20;
  const total = cardW * 4 + gap * 3;
  const startX = (GAME_WIDTH - total) / 2;
  const ids = ['kess', 'bram', 'ilya', 'nyx'];
  for (let i = 0; i < ids.length; i += 1) {
    const id = ids[i];
    const x = startX + i * (cardW + gap);
    const y = 130;
    const h = 400;
    ctx.fillStyle = '#2e2140';
    ctx.beginPath();
    ctx.roundRect(x, y, cardW, h, 14);
    ctx.fill();
    if (p1Choice === i) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    if (p2Choice === i) {
      ctx.strokeStyle = '#9fd8ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x + 8, y + 8, cardW - 16, h - 16, 10);
      ctx.stroke();
    }
    // A posed portrait: reuse the fighter drawing at a bigger scale.
    ctx.save();
    ctx.translate(x + cardW / 2, y + 300);
    ctx.scale(1.6, 1.6);
    ctx.translate(-0, 0);
    const fake = { def: { id, colors: null }, x: 0, y: 0, facing: 1, state: 'idle', stateT: 0, move: null, moveT: 0, walkCycle: 0, crouching: false };
    const def = fighterDefForCard(id);
    fake.def = def;
    drawFighterCard(ctx, fake);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(def.name, x + cardW / 2, y + 330);
    ctx.fillStyle = def.colors.accent;
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(def.title.toUpperCase(), x + cardW / 2, y + 356);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '14px sans-serif';
    wrapText(ctx, def.blurb, x + cardW / 2, y + 376, cardW - 36, 17);
    ctx.font = 'bold 15px sans-serif';
    if (p1Choice === i) {
      ctx.fillStyle = '#ffd166';
      ctx.fillText('◀ P1 ▶', x + cardW / 2, y + 36);
    }
    if (p2Choice === i) {
      ctx.fillStyle = '#9fd8ff';
      ctx.fillText('P2', x + cardW / 2, y + 58);
    }
  }
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = '17px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(hint, 640, 580);
  for (const b of buttons) {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    ctx.fillStyle = '#1a1024';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 32);
  }
}

function wrapText(ctx, text, cx, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, cx, yy);
      line = word;
      yy += lineH;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, cx, yy);
}

// The select card portrait draws the fighter without the floor shadow pass.
function drawFighterCard(ctx, f) {
  const c = f.def.colors;
  ctx.fillStyle = c.cloth;
  ctx.beginPath();
  ctx.roundRect(-17, -118, 34, 52, 8);
  ctx.fill();
  ctx.fillStyle = c.skin;
  ctx.beginPath();
  ctx.arc(2, -134, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = c.hair;
  ctx.beginPath();
  ctx.arc(0, -138, 13, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = c.clothDark;
  ctx.lineWidth = 12;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, -78);
  ctx.lineTo(-10, 0);
  ctx.moveTo(0, -78);
  ctx.lineTo(12, 0);
  ctx.stroke();
  ctx.strokeStyle = c.skin;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(0, -106);
  ctx.lineTo(18, -114);
  ctx.moveTo(0, -96);
  ctx.lineTo(14, -94);
  ctx.stroke();
  if (f.def.id === 'ilya') {
    ctx.strokeStyle = c.weapon;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(16, -114);
    ctx.lineTo(34, -140);
    ctx.stroke();
  }
  if (f.def.id === 'bram') {
    ctx.fillStyle = c.clothDark;
    ctx.beginPath();
    ctx.arc(-6, -114, 12, 0, Math.PI * 2);
    ctx.arc(12, -114, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  if (f.def.id === 'kess') {
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-6, -112);
    ctx.quadraticCurveTo(-30, -116, -48, -110);
    ctx.stroke();
  }
  if (f.def.id === 'nyx') {
    ctx.fillStyle = c.clothDark;
    ctx.beginPath();
    ctx.arc(0, -137, 15, Math.PI * 0.95, Math.PI * 2.05);
    ctx.fill();
  }
}

export function fighterDefForCard(id) {
  return FIGHTER_DEFS[id];
}

// Set by main.js (avoids a circular import: render.js stays the leaf).
let FIGHTER_DEFS = {};
export function setFighterDefs(defs) {
  FIGHTER_DEFS = defs;
}
