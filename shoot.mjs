// shoot.mjs — takes Rival Rumble's four screenshots through Chrome DevTools
// Protocol with Node's built-in WebSocket (no dependencies). It reads
// shots.json, opens each ?shot= frame at http://localhost:8080 (serve.ts must
// be running), waits 2.5 seconds, and captures a 1280x720 JPEG at quality 80.
//
//   node serve.ts &
//   node shoot.mjs
//
// Chrome is launched separately with the recipe in the task: headless=new,
// --remote-debugging-port=9336, --user-data-dir=/tmp/pwtest/profile-fighting,
// plus the two --hatch-webgl-allowed-domains switches.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const here = fileURLToPath(new URL('.', import.meta.url));
const CDP_HTTP = 'http://127.0.0.1:9336';
// file:// (Chrome launched with --allow-file-access-from-files): this build
// blocks about:blank -> localhost navigation with Local Network Access
// checks, so the screenshots are taken from the files directly.
const GAME_BASE = 'file:///home/hatch/workspace/makefun/two-player-fighting-20261129/game/index.html';
const SHOTS = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function httpJson(path, method = 'GET') {
  const res = await fetch(`${CDP_HTTP}${path}`, { method });
  if (!res.ok) throw new Error(`CDP ${method} ${path} -> HTTP ${res.status}`);
  return res.json();
}

// Minimal CDP client over Node's built-in WebSocket.
class CdpSession {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
    this.eventHandlers = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP: ${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const handler of this.eventHandlers) handler(msg);
      }
    });
  }

  async send(method, params = {}) {
    await this.ready;
    const id = this.nextId++;
    const payload = JSON.stringify({ id, method, params });
    const done = new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
    this.ws.send(payload);
    return done;
  }

  onEvent(handler) {
    this.eventHandlers.push(handler);
  }

  close() {
    this.ws.close();
  }
}

async function captureShot(shot) {
  const url = `${GAME_BASE}${shot.query}`;
  console.log(`shot ${shot.name}: opening ${url}`);
  // Attach to the startup tab (opened on the game URL, so navigating it to
  // another localhost page is same-origin and not blocked by Chrome's Local
  // Network Access checks the way about:blank -> localhost is).
  const targets = await httpJson('/json/list');
  const target = targets.find((t) => t.type === 'page');
  if (!target) throw new Error('no page target in Chrome');
  const session = new CdpSession(target.webSocketDebuggerUrl);
  const errors = [];
  session.onEvent((msg) => {
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description || ''));
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    }
  });
  try {
    await session.send('Page.enable');
    await session.send('Runtime.enable');
    await session.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await session.send('Page.navigate', { url });
    await sleep(2500);
    const state = await session.send('Runtime.evaluate', {
      expression: `(() => { const r = window.RIVAL; if (!r) return 'no RIVAL handle'; const m = r.match; return JSON.stringify({ screen: r.app.screen, phase: m && m.phase, round: m && m.round, hpA: m && m.a.hp, hpB: m && m.b.hp, projectiles: m && m.projectiles.length, particles: m && m.particles.length }); })()`,
      returnByValue: true,
    });
    console.log(`  state: ${state.result.value}`);
    const shot2 = await session.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 80,
      clip: { x: 0, y: 0, width: 1280, height: 720, scale: 1 },
    });
    const bytes = Buffer.from(shot2.data, 'base64');
    const outPath = join(here, 'screenshots', shot.name);
    writeFileSync(outPath, bytes);
    console.log(`  wrote ${shot.name}: ${bytes.length} bytes${bytes.length > 262144 ? ' — OVER THE 256 KiB CAP' : ''}`);
    if (errors.length > 0) console.log(`  page errors: ${errors.join(' | ')}`);
    return { name: shot.name, bytes: bytes.length, errors };
  } finally {
    session.close();
  }
}

async function main() {
  const version = await httpJson('/json/version');
  console.log(`Chrome: ${version.Browser}`);
  const results = [];
  for (const shot of SHOTS) results.push(await captureShot(shot));
  const over = results.filter((r) => r.bytes > 262144);
  const errored = results.filter((r) => r.errors.length > 0);
  console.log(`\ndone: ${results.length} screenshots, ${over.length} over the size cap, ${errored.length} with page errors`);
  if (over.length > 0 || errored.length > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
