// Floodline Cartographer hand-in program (Node 22+, standard library only).
// The game itself is the static game/ folder beside this file: a desktop browser loads
// game/index.html offline, with no network requests. This program copies game/ and
// screenshots/ into the output directory and writes dossier.json there with the vendored
// make.fun library, which is the summary the judge reads.
//
// Grader run: `node main.ts` with no arguments writes to /output.
// Local run:  MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:    node serve.ts   then open the printed localhost address.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Caps the scorer applies: at most 4 screenshots of 256 KiB, a bounded game/ tree,
// and a text budget that shapes how much source outline the judge sees.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const shotCount = existsSync(join(here, 'screenshots'))
    ? readdirSync(join(here, 'screenshots')).filter((name) => /\.(jpe?g|png)$/i.test(name)).length
    : 0;
  console.log(
    `Floodline Cartographer: dossier.json written (${dossier.length} bytes, `
    + `${shotCount} screenshots, game/ copied to ${join(out, 'game')})`,
  );
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`Floodline Cartographer: dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
