// Runs every scripts/derive-*.mjs (core first).
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { ROOT } from './lib.mjs';

const dir = path.join(ROOT, 'scripts');
const files = fs.readdirSync(dir).filter(f => /^derive-.*\.mjs$/.test(f) && f !== 'derive-all.mjs')
  .sort((a, b) => (a === 'derive-core.mjs' ? -1 : b === 'derive-core.mjs' ? 1 : a.localeCompare(b)));
for (const f of files) execFileSync(process.execPath, [path.join(dir, f)], { stdio: 'inherit' });
