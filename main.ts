// Upfall's hand-in (Node 22, standard library only): game/ is the game, plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library and no network request), and
// screenshots/ holds the maker's four frames of it. This program cleans the output folder's contents
// (never the folder itself), copies both beside it, and writes dossier.json there with the vendored
// make.fun library, the summary the judge reads.
//
// Serve the game with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Empty `dir` without removing it, so a stale game/ or dossier.json never survives a run. */
function cleanContents(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) rmSync(join(dir, name), { recursive: true, force: true });
}

if (!existsSync(join(here, 'game', 'index.html'))) {
  throw new Error(`main.ts: no game/index.html beside ${here}: nothing to hand in`);
}

cleanContents(out);

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse
// an entry the scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in
// game/ or 48 MiB of game files, in all, or a path under game/ over 1000 bytes: game/ counts beside
// /output's own 1000-entry cap, its screenshots/ and dossier.json).
const dossier = join(out, 'dossier.json');
writeFileSync(
  dossier,
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);

// Say what landed, so a run in the grader's container reads the same as one here: each frame by name
// and size first (the judge picks a cover from these), then the one-line total.
const shots = readdirSync(join(out, 'screenshots'))
  .filter((name) => !name.startsWith('.'))
  .sort();
let shotBytes = 0;
for (const name of shots) {
  const size = statSync(join(out, 'screenshots', name)).size;
  shotBytes += size;
  console.log(`  screenshots/${name} (${size} bytes)`);
}
console.log(
  `Upfall: game/ (${readdirSync(join(out, 'game')).length} entries), screenshots/ (${shots.length}, ${shotBytes} bytes), ${dossier} (${statSync(dossier).size} bytes)`,
);
