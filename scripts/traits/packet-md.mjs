// A reading packet as Markdown with short lines. The readers read this copy (file-reading tools cut very long
// lines); the .json twin is what check-rating.mjs validates against.
const wrap = t => t.split('\n').map(line => { const out = []; let cur = ''; for (const w of line.split(' ')) { if (cur.length + w.length > 300) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; } out.push(cur); return out.join('\n'); }).join('\n');

export function toMarkdown(p) {
  const L = [`# Reading packet ${p.vs}-${p.reader}: season "${p.name}"`, ''];
  if (p.note) L.push(`**${p.note}**`, '');
  L.push(`Castaways to rate (${p.castaways.length}), in this order: ${p.castaways.map(c => `${c.id} ${c.name}`).join(', ')}`, '');
  if (p.anchors.length) {
    L.push(`# PART 1: ANCHOR ACCOUNTS (${p.anchors.length}; other seasons; rate these first, under "anchors")`, '');
    for (const a of p.anchors) L.push(`## Anchor key ${a.key}: ${a.name}, season "${a.season}"`, '', wrap(a.text), '');
  }
  L.push(`# PART 2: THE SEASON, EPISODE BY EPISODE (${p.episodes.length} episodes with text)`, '');
  for (const e of p.episodes) {
    L.push(`## Episode ${e.ep}${e.title ? `: ${e.title}` : ''}`, '');
    if (e.summary) L.push('Summary: ' + wrap(e.summary), '');
    if (e.story) L.push('Story:', wrap(e.story), '');
  }
  L.push(`# PART 3: EACH CASTAWAY'S OWN ACCOUNT (${p.castaways.length})`, '');
  for (const c of p.castaways) {
    L.push(`## Castaway id ${c.id}: ${c.name} (${c.full}), age ${c.age ?? '?'}, ${c.returning ? 'returning player' : 'first time playing'}${c.thin ? ', THIN (very little text anywhere)' : ''}`, '');
    if (c.profile) L.push('Pre-season profile: ' + wrap(c.profile), '');
    L.push(c.text ? 'Account of this season:\n' + wrap(c.text) : '(No account of their own. Use the episode text only.)', '');
  }
  return L.join('\n');
}
