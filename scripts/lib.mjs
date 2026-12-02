// Shared helpers for the derive-*.mjs scripts. Read-only: each page builder writes its own derive script.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const RAW = path.join(ROOT, 'data', 'raw');
export const OUT = path.join(ROOT, 'data');

// First pass covers the US show only (AU/NZ/SA/UK rows exist in raw and can be added later).
export const VERSION = 'US';

const cache = new Map();
/** Raw survivoR table, filtered to the US version when the table has a version column. */
export function raw(name, { allVersions = false } = {}) {
  const key = name + allVersions;
  if (!cache.has(key)) {
    const rows = JSON.parse(fs.readFileSync(path.join(RAW, name + '.json'), 'utf8'));
    cache.set(key, allVersions ? rows : rows.filter(r => r.version === undefined || r.version === VERSION));
  }
  return cache.get(key);
}

/** Write a compact JSON file into data/ and print its size. */
export function write(name, obj) {
  const file = path.join(OUT, name);
  fs.writeFileSync(file, JSON.stringify(obj));
  console.log(`${name}: ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
}

export const round = (x, d = 3) => (x == null || Number.isNaN(x) ? null : Math.round(x * 10 ** d) / 10 ** d);
export const groupBy = (rows, f) => rows.reduce((m, r) => { const k = f(r); (m[k] ||= []).push(r); return m; }, {});
