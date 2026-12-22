// Writes v1/manifest.json: each script in v1/scripts, keyed by the host it's for (its file name),
// with the SHA-256 of its contents so the app can tell which ones changed.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', 'v1');
const scripts = {};
for (const file of readdirSync(join(root, 'scripts')).filter((name) => name.endsWith('.js')).sort()) {
  const path = `scripts/${file}`;
  const sha256 = createHash('sha256').update(readFileSync(join(root, path))).digest('hex');
  scripts[file.slice(0, -'.js'.length)] = { path, sha256 };
}
writeFileSync(join(root, 'manifest.json'), `${JSON.stringify({ scripts }, null, 2)}\n`);
