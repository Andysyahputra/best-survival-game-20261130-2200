// BRINEWICK hand-in (Node 22, standard library only).
// Copies this repository's game/ and screenshots/ beside this file into
// /output (or $MAKEFUN_OUTPUT_DIR when set) and writes /output/dossier.json
// with the vendored make.fun library. Run it locally as:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps (gate.json): only text_max_bytes shapes the bytes;
// the rest refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- refusal reporting (my own check, run before buildDossier's own words) ----

/** One line per problem found, or an empty list when the tree looks fine. */
function checkTree(dir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const fmt = (n: number): string => n.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  let entries = 0;
  let totalBytes = 0;
  const walk = (rel: string): void => {
    let listing;
    try {
      listing = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true });
    } catch {
      problems.push(`dossier: game/${rel === '' ? '' : rel + '/'} cannot be read`);
      return;
    }
    for (const e of listing) {
      const path = rel === '' ? e.name : `${rel}/${e.name}`;
      if (Buffer.byteLength(path) > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        problems.push(`dossier cap: game/${path} is a path of ${fmt(Buffer.byteLength(path))} bytes (max ${fmt(caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)})`);
      }
      entries++;
      const st = lstatSync(join(gameDir, path));
      if (st.isDirectory()) walk(path);
      else if (st.isFile()) totalBytes += st.size;
      else problems.push(`dossier: game/${path} is a symbolic link or special file`);
    }
  };
  if (!existsSync(gameDir)) {
    problems.push('dossier: game/ is missing');
  } else {
    walk('');
    if (entries > (caps.game_max_files ?? Infinity)) {
      problems.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(caps.game_max_files!)})`);
    }
    if (totalBytes > (caps.game_max_bytes ?? Infinity)) {
      problems.push(`dossier cap: game/'s files come to ${fmt(totalBytes)} bytes (max ${fmt(caps.game_max_bytes!)})`);
    }
    const index = join(gameDir, 'index.html');
    if (!existsSync(index)) problems.push('dossier: game/index.html is missing');
    else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) {
      problems.push(`dossier cap: game/index.html is ${fmt(lstatSync(index).size)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    } else {
      problems.push(...checkReferences(gameDir));
    }
  }
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsDir)) {
    problems.push('dossier: screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) problems.push('dossier: screenshots/ holds no image');
    if (shots.length > maxShots) {
      problems.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(', ')}`);
    }
    const pngHead = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) {
        problems.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(path, 'r');
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      const isPng = head.equals(pngHead);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      if (!isPng && !isJpeg) {
        problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }
  return problems;
}

/** Every src/href in game/index.html that would load from outside game/:
 *  an absolute URL, a protocol-relative URL, or a path climbing out. A
 *  data: URI and a plain relative path to a file inside game/ pass. */
function checkReferences(gameDir: string): string[] {
  const problems: string[] = [];
  const html = readFileSync(join(gameDir, 'index.html'), 'utf8');
  const attrRe = /(?:src|href)\s*=\s*["']([^"']+)["']/gi;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(html)) !== null) {
    const ref = m[1]!;
    if (ref.startsWith('data:')) continue;
    if (/^[A-Za-z][A-Za-z0-9+.-]*:/.test(ref) || ref.startsWith('//')) {
      problems.push(`dossier: game/index.html references ${ref} (a game loads nothing over the network)`);
      continue;
    }
    if (ref.startsWith('/')) continue; /* root-relative: read from game/'s root */
    const parts = ref.split('?')[0]!.split('#')[0]!.split('/');
    let depth = 0;
    let climbsOut = false;
    for (const seg of parts) {
      if (seg === '..') { depth--; if (depth < 0) { climbsOut = true; break; } }
      else if (seg !== '' && seg !== '.') depth++;
    }
    if (climbsOut) problems.push(`dossier: game/index.html references ${ref} (a path climbing out of game/)`);
    else if (!existsSync(join(gameDir, ref.split('?')[0]!.split('#')[0]!))) {
      problems.push(`dossier: game/index.html references ${ref} (no such file under game/)`);
    }
  }
  return problems;
}

/** What main.ts prints on stderr when buildDossier refuses: every problem
 *  my own check finds, then buildDossier's own words. */
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = checkTree(dir, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still speak.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
