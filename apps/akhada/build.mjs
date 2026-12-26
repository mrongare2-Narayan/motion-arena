// Puts the finished app (pages + pose AI files) into one folder.
//   node apps/akhada/build.mjs <out>                → complete folder (used by the Android app)
//   node apps/akhada/build.mjs <out> --shared-lib   → without the AI files, for a site that already serves them at ../lib/
import { cpSync, rmSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), lib = resolve(here, '../../lib');
const out = resolve(process.argv[2] || join(here, 'dist')), shared = process.argv.includes('--shared-lib');
if (out === here || here.startsWith(out + '/')) throw new Error('refusing to overwrite the source folder');
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
cpSync(join(here, 'www'), out, { recursive: true });
if (shared) {
  const f = join(out, 'js/pose.js'), s = readFileSync(f, 'utf8'), t = s.replaceAll("'../lib/", "'../../lib/");
  if (s === t) throw new Error('pose.js: lib path not found');
  writeFileSync(f, t);
} else {
  mkdirSync(join(out, 'lib/wasm'), { recursive: true });
  for (const f of ['vision_bundle.mjs', 'pose_landmarker_lite.task', 'pose_landmarker_full.task', 'wasm/vision_wasm_internal.js', 'wasm/vision_wasm_internal.wasm']) cpSync(join(lib, f), join(out, 'lib', f));
}
console.log('built', out);
