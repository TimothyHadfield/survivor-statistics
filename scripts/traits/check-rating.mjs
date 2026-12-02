// Validates one reader's rating file against its packet.
// Run: node check-rating.mjs <ratings/US01-A.json>     prints OK or the list of problems (exit 1)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { TRAIT_KEYS, RUBRIC_VERSION } from './rubric.mjs';

function checkTraits(x, who, errs) {
  let nulls = 0;
  for (const k of TRAIT_KEYS) {
    const v = x[k];
    if (v === undefined) { errs.push(`${who}.${k}: missing (use [score, evidence] or null)`); continue; }
    if (v === null) { nulls++; continue; }
    if (!Array.isArray(v) || v.length !== 2 || !Number.isInteger(v[0]) || v[0] < 1 || v[0] > 5 || ![1, 2].includes(v[1]))
      errs.push(`${who}.${k}: ${JSON.stringify(v)} (need [score 1–5, evidence 1 or 2] or null)`);
  }
  return nulls;
}

export function checkRating(r, packet) {
  const errs = [];
  if (r.vs !== packet.vs) errs.push(`vs is ${r.vs}, expected ${packet.vs}`);
  if (r.reader !== packet.reader) errs.push(`reader is ${r.reader}, expected ${packet.reader}`);
  if (r.rubric !== RUBRIC_VERSION) errs.push(`rubric must be ${RUBRIC_VERSION}`);
  if (!Array.isArray(r.ratings)) return [...errs, 'ratings must be an array'];

  const wantA = new Set(packet.anchors.map(a => a.key)), seenA = new Set();
  for (const a of r.anchors || []) {
    if (!wantA.has(a.key)) errs.push(`anchor ${a.key}: not in the packet`);
    seenA.add(a.key);
    checkTraits(a, `anchor ${a.key}`, errs);
  }
  for (const k of wantA) if (!seenA.has(k)) errs.push(`anchor ${k}: missing`);

  const want = new Map(packet.castaways.map(c => [c.id, c])), seen = new Set();
  for (const x of r.ratings) {
    const who = x.id || '(no id)';
    if (!want.has(x.id)) { errs.push(`${who}: not in this packet`); continue; }
    if (seen.has(x.id)) errs.push(`${who}: rated twice`);
    seen.add(x.id);
    const nulls = checkTraits(x, who, errs);
    for (const k of Object.keys(x)) if (!TRAIT_KEYS.includes(k) && !['id', 'shift', 'note'].includes(k)) errs.push(`${who}: unknown field ${k}`);
    if (x.shift != null) {
      if (typeof x.shift !== 'object' || Array.isArray(x.shift)) errs.push(`${who}.shift: must be an object`);
      else for (const [k, v] of Object.entries(x.shift)) if (!TRAIT_KEYS.includes(k) || ![1, -1].includes(v)) errs.push(`${who}.shift.${k}: need a trait key with 1 or -1`);
    }
    if (typeof x.note !== 'string' || !x.note.trim()) errs.push(`${who}.note: missing`);
    else {
      if (x.note.trim().split(/\s+/).length > 25) errs.push(`${who}.note: over 25 words`);
      if (/\b51\b|fifty[- ]first/i.test(x.note)) errs.push(`${who}.note: must not mention season 51`);
    }
    if (want.get(x.id).thin && nulls < 6) errs.push(`${who}: account is thin (${want.get(x.id).chars} chars) but only ${nulls} traits are null; score only what the text shows`);
  }
  for (const id of want.keys()) if (!seen.has(id)) errs.push(`${id}: missing`);
  return errs;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const file = path.resolve(process.argv[2]);
  let r;
  try { r = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { console.log('PROBLEMS: not valid JSON: ' + e.message); process.exit(1); }
  const packetFile = path.join(path.dirname(file), '..', 'packets', path.basename(file));
  const errs = checkRating(r, JSON.parse(fs.readFileSync(packetFile, 'utf8')));
  if (errs.length) { console.log(`PROBLEMS (${errs.length}):\n` + errs.slice(0, 60).join('\n')); process.exit(1); }
  console.log(`OK ${path.basename(file)}: ${r.ratings.length} castaways, ${r.anchors.length} anchors`);
}
