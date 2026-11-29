// stage.js — the Dusk Harbor stage: an original sunset dock drawn fresh
// every frame in three parallax layers. The palette is kept dark and muted
// on purpose: the fighters, in bright colours, must own the screen.
// No DOM access here; the caller passes the canvas context.
import { GAME_HEIGHT, GAME_WIDTH, GROUND_Y } from './config.js';

function skyGradient(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
  g.addColorStop(0, '#2b1e4e');
  g.addColorStop(0.45, '#7a3b5e');
  g.addColorStop(0.75, '#e0784a');
  g.addColorStop(1, '#f7b267');
  return g;
}

// Far layer: sun, clouds and the city skyline across the water.
function drawFarLayer(ctx, time) {
  ctx.fillStyle = skyGradient(ctx);
  ctx.fillRect(0, 0, GAME_WIDTH, GROUND_Y);
  // Low sun, half-sunk behind the harbour.
  const sunX = 960;
  const sunY = 430;
  const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 190);
  glow.addColorStop(0, 'rgba(255, 214, 130, 0.95)');
  glow.addColorStop(0.5, 'rgba(255, 150, 80, 0.45)');
  glow.addColorStop(1, 'rgba(255, 150, 80, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
  ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(70, 40, 80, 0.55)';
  for (let i = 0; i < 5; i += 1) {
    const cx = ((i * 340 + time * 6) % (GAME_WIDTH + 320)) - 160;
    const cy = 70 + i * 42;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 110, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 70, cy + 8, 80, 12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Skyline silhouettes.
  ctx.fillStyle = '#3a2350';
  const towers = [60, 130, 90, 170, 110, 150, 80, 140, 100, 160, 90, 120];
  let x = 0;
  for (const h of towers) {
    ctx.fillRect(x, GROUND_Y - 260 - h, 96, 260 + h);
    x += 108;
  }
  // Blinking harbour lights.
  ctx.fillStyle = '#ffd166';
  for (let i = 0; i < 12; i += 1) {
    if (Math.floor(time / 30 + i) % 2 === 0) {
      ctx.fillRect(40 + i * 104, GROUND_Y - 300 - ((i * 37) % 120), 5, 5);
    }
  }
}

// Mid layer: cranes, stacked containers and the water line.
function drawMidLayer(ctx, time, cameraX) {
  const shift = -cameraX * 0.12;
  // Water: a dark band with a shimmering sun path.
  ctx.fillStyle = '#241a3d';
  ctx.fillRect(0, GROUND_Y - 96, GAME_WIDTH, 96);
  ctx.fillStyle = 'rgba(255, 180, 100, 0.25)';
  for (let i = 0; i < 24; i += 1) {
    const wx = 880 + Math.sin(time * 0.05 + i) * 90 + (i % 2 === 0 ? 40 : -40) * (i % 5);
    ctx.fillRect(wx, GROUND_Y - 92 + i * 4, 60 - i, 2);
  }
  // Container stacks.
  const stacks = [
    { x: 60, colors: ['#7a4a3a', '#4a6a7a', '#8a6a3a'] },
    { x: 980, colors: ['#4a6a7a', '#7a4a3a', '#5a4a6a'] },
  ];
  for (const stack of stacks) {
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = stack.colors[i];
      ctx.fillRect(stack.x + shift * 0.4, GROUND_Y - 96 - (i + 1) * 34, 150, 32);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(stack.x + shift * 0.4, GROUND_Y - 96 - (i + 1) * 34 + 28, 150, 4);
    }
  }
  // A dock crane, drawn as simple beams.
  ctx.strokeStyle = '#2e2140';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(330 + shift, GROUND_Y - 96);
  ctx.lineTo(330 + shift, GROUND_Y - 330);
  ctx.lineTo(560 + shift, GROUND_Y - 330);
  ctx.moveTo(330 + shift, GROUND_Y - 330);
  ctx.lineTo(470 + shift, GROUND_Y - 210);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#2e2140';
  ctx.beginPath();
  ctx.moveTo(560 + shift, GROUND_Y - 330);
  ctx.lineTo(560 + shift, GROUND_Y - 270);
  ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(548 + shift, GROUND_Y - 268, 24, 16);
}

// Near layer: the wooden dock the fighters stand on.
function drawNearLayer(ctx, cameraX) {
  const shift = -cameraX * 0.3;
  ctx.fillStyle = '#4a3423';
  ctx.fillRect(0, GROUND_Y, GAME_WIDTH, GAME_HEIGHT - GROUND_Y);
  ctx.fillStyle = '#5d422c';
  for (let x = -40; x < GAME_WIDTH + 40; x += 86) {
    ctx.fillRect(x + (shift % 86), GROUND_Y + 4, 80, 12);
  }
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  for (let x = 0; x < GAME_WIDTH; x += 86) {
    ctx.fillRect(x + (shift % 86), GROUND_Y + 16, 3, GAME_HEIGHT - GROUND_Y - 16);
  }
  // Rope and bollards at the dock edge.
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y - 8);
  ctx.quadraticCurveTo(320, GROUND_Y + 6, 640, GROUND_Y - 8);
  ctx.quadraticCurveTo(960, GROUND_Y + 6, 1280, GROUND_Y - 8);
  ctx.stroke();
  ctx.fillStyle = '#2e2140';
  ctx.fillRect(120, GROUND_Y - 34, 26, 34);
  ctx.fillRect(1130, GROUND_Y - 34, 26, 34);
}

export function drawStage(ctx, time, cameraX) {
  drawFarLayer(ctx, time);
  drawMidLayer(ctx, time, cameraX);
  drawNearLayer(ctx, cameraX);
}
