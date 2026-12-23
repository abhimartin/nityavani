/**
 * Re-run every importer. Each reads through the .cache/import/ cache, so after the first
 * run this is offline and reproducible (IMPORT_OFFLINE=1 makes a cache miss an error).
 *
 *   npm run import
 */
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './fetch.ts';

for (const name of ['gita', 'hanuman-chalisa', 'thirukkural', 'upanishads', 'ramcharitmanas']) {
  execFileSync(process.execPath, [join(ROOT, 'scripts/import', `${name}.ts`)], { stdio: 'inherit' });
}
