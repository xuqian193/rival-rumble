// main.ts — Rival Rumble's hand-in program (Node 22, standard library only).
//
// It stages the entry in the output directory: copies game/ and screenshots/
// from beside this file, then asks the vendored make.fun library to write
// dossier.json from what it finds there. Run it locally with:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output. The program
// writes nothing that depends on the clock, so two runs produce byte-identical
// output; if the library refuses the entry, a refusal report listing every
// problem is printed and the process exits 1.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty: the dossier text cap, at most 4
// screenshots of 256 KiB each, and game/ held to 993 entries / 48 MiB /
// 1000-byte paths, leaving room for screenshots/ and dossier.json under the
// platform's own 1000-entry, 64 MiB output cap.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stageEntry(): void {
  mkdirSync(outputDir, { recursive: true });
  // Clear the staged trees first: a plain recursive copy would leave stale
  // files from an earlier run behind, and the two graded runs must agree.
  rmSync(join(outputDir, 'game'), { recursive: true, force: true });
  rmSync(join(outputDir, 'screenshots'), { recursive: true, force: true });
  cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  if (existsSync(join(repoRoot, 'screenshots'))) {
    cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
  }
}

function writeDossier(): void {
  try {
    writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(refusalReport(outputDir, err));
    process.exitCode = 1;
  }
}

stageEntry();
writeDossier();

// ---- refusal reporting: what buildDossier would refuse, all of it at once ----
// buildDossier stops at the first problem it meets, which is a poor way to
// fix an entry. This walk re-checks the staged output directory against the
// same caps and lists every violation, so one run names everything to fix.

type Found = string;

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function fmt(n: number): string {
  return n.toLocaleString('en-US');
}

function checkGameTree(dir: string, found: Found[]): void {
  const gameDir = join(dir, 'game');
  if (!isDir(gameDir)) {
    found.push('dossier: game/ is missing or not a directory');
    return;
  }
  let entries = 0;
  let totalBytes = 0;
  let indexBytes: number | null = null;
  const longPaths: string[] = [];
  const biggest: { path: string; bytes: number }[] = [];
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let listing;
    try {
      listing = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true });
    } catch {
      found.push(`dossier: game/${rel} cannot be read`);
      continue;
    }
    for (const entry of listing) {
      const relPath = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries += 1;
      if (Buffer.byteLength(relPath) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        longPaths.push(relPath);
      }
      const full = join(gameDir, relPath);
      const stat = lstatSync(full);
      if (stat.isDirectory()) stack.push(relPath);
      else if (stat.isFile()) {
        totalBytes += stat.size;
        biggest.push({ path: relPath, bytes: stat.size });
        if (relPath === 'index.html') indexBytes = stat.size;
      } else {
        found.push(`dossier: game/${relPath} is a symbolic link or special file, not a plain file`);
      }
    }
  }
  if (longPaths.length > 0) {
    for (const p of longPaths.slice(0, 5)) {
      found.push(`dossier cap: game/${p} path is ${fmt(Buffer.byteLength(p))} bytes (max ${fmt(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
    }
    if (longPaths.length > 5) found.push(`dossier cap: ... and ${fmt(longPaths.length - 5)} more over-long paths under game/`);
  }
  if (entries > (caps.game_max_files ?? Infinity)) {
    found.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(caps.game_max_files!)})`);
  }
  if (totalBytes > (caps.game_max_bytes ?? Infinity)) {
    const largest = biggest.sort((a, b) => b.bytes - a.bytes).slice(0, 3)
      .map((f) => `game/${f.path} (${fmt(f.bytes)} bytes)`).join(', ');
    found.push(`dossier cap: game/ files total ${fmt(totalBytes)} bytes (max ${fmt(caps.game_max_bytes!)}); largest: ${largest}`);
  }
  if (indexBytes === null) found.push('dossier: game/index.html is missing');
  else if (indexBytes > INDEX_HTML_MAX_BYTES) {
    found.push(`dossier cap: game/index.html is ${fmt(indexBytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
  }
}

function checkScreenshots(dir: string, found: Found[]): void {
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    found.push('dossier: screenshots/ is missing or not a directory');
    return;
  }
  let names: string[];
  try {
    names = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    found.push('dossier: screenshots/ cannot be read');
    return;
  }
  if (names.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (names.length > maxShots) {
    found.push(`dossier cap: screenshots/ has ${fmt(names.length)} files (max ${fmt(maxShots)}): ${names.join(', ')}`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of names) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name}: names are letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) {
      found.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (first bytes: ${head.toString('hex')})`);
    }
  }
}

function refusalReport(dir: string, err: Error): string {
  let found: Found[] = [];
  try {
    checkGameTree(dir, found);
    checkScreenshots(dir, found);
  } catch {
    // A file that vanished mid-walk: buildDossier's own words still follow.
  }
  const head = found.length === 0
    ? 'main.ts: no dossier.json written'
    : `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`;
  return [head, ...found.map((line) => `  ${line}`), `(buildDossier stopped at the first it met: ${err.message})`].join('\n');
}
