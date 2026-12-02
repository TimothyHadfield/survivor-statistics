// The trait rubric every reader uses. Changing a definition means re-rating: bump RUBRIC_VERSION.
export const RUBRIC_VERSION = 1;

// key, label, definition, anchors for 1 / 3 / 5
export const TRAITS = [
  ['strength', 'Strength', 'Physical power and athletic ability shown in challenges and camp labour.',
    'visibly weak; a liability in physical challenges', 'holds their own physically; unremarkable', 'a dominant physical force; carries the tribe or is called the strongest'],
  ['cooperation', 'Cooperation', 'Works with the group day to day: shares, compromises, goes along with the tribe\'s plans.',
    'goes their own way; refuses or works against group decisions', 'goes along with the group without standing out', 'repeatedly puts the group first; mediates; called a team player'],
  ['gossip', 'Gossip', 'Spreads or leaks information about other people beyond their own alliance; talks about people behind their backs; carries stories between groups. Ordinary planning inside an alliance is NOT gossip.',
    'notably tight-lipped; keeps secrets even under pressure', 'sometimes passes on what they heard to outsiders', 'repeatedly leaks plans, spreads rumours or tells several sides'],
  ['strategy', 'Strategy', 'Strategic activity: plans ahead, proposes targets, builds alliances, organises votes. Score the activity, whether or not it worked.',
    'no plan; votes as told or on emotion', 'has allies and a plan but mostly follows others\' moves', 'constantly planning; originates plans and organises several votes'],
  ['loyalty', 'Loyalty', 'Sticks with allies and keeps their word, even when it costs them.',
    'flips repeatedly; breaks deals freely', 'mostly stays put; flips once when it suits them', 'never wavers; turns down offers to flip, even to their own cost'],
  ['deception', 'Deception', 'Lies, misleads, makes false promises, fakes (idols, stories), hides their real intentions.',
    'notably honest and open about their intentions', 'ordinary game lies (e.g. voting someone out without telling them)', 'elaborate or repeated lies; big betrayals; invented stories'],
  ['likability', 'Likability', 'How warmly other castaways regard them as a person, as stated by others or shown in how others treat them. Do NOT infer it from jury votes or from how far they got.',
    'widely disliked; annoys or alienates the tribe', 'gets on fine with most people', 'beloved; others say they enjoy them or hate to vote them out'],
  ['conflict', 'Conflict', 'Argues, confronts, gets into fights at camp or at Tribal Council.',
    'avoids confrontation entirely; smooths things over', 'one or two arguments', 'repeated fights; openly confrontational'],
  ['leadership', 'Leadership', 'Takes charge: directs camp, calls the shots in challenges or in an alliance, and others follow.',
    'purely a follower', 'leads in some moments', 'the clear leader of their tribe or alliance'],
  ['workEthic', 'Work ethic', 'Camp work: fire, food, water, shelter; providing for the tribe.',
    'called lazy; avoids camp work', 'does their share', 'the main provider or workhorse of the camp'],
  ['boldness', 'Boldness', 'Takes risks: big moves, flips, gambles with idols/advantages or rewards, rather than the safe option.',
    'always takes the safe option', 'one notable risk', 'repeatedly gambles or makes big risky moves'],
  ['composure', 'Composure', 'Emotional steadiness under hunger, stress and paranoia.',
    'repeated breakdowns, outbursts or paranoia', 'one wobble; otherwise steady', 'described as calm and unshakeable under pressure'],
];
export const TRAIT_KEYS = TRAITS.map(t => t[0]);

export const RUBRIC_MD = `# Survivor trait rubric (version ${RUBRIC_VERSION})

You are scoring how each castaway BEHAVED in ONE season, from the text in your packet. The packet has two kinds of text: \`castaways[].text\` (that person's own account of the season; \`profile\` is their pre-season bio; either may be empty) and \`episodes[]\` (a short \`summary\` of each episode and, for some, a longer \`story\`). Read the episodes first, then score each castaway from everything the packet says about them.

## Rules
1. **Packet text only.** Do not use anything you remember about the person, the season, or the show. If the text doesn't show a trait, the answer is \`null\`, however famous the person is.
2. **Score behaviour, not results.** Someone voted out first can score 5 on strategy; a winner can score 2. Never raise or lower a score because of where the person finished, jury votes, or challenge-win counts alone.
3. **Scale 1–5** (whole numbers). 3 is the ordinary middle. Use 1 and 5 only when the text matches the anchor. 2 and 4 are in between.
4. **Evidence flag** with every score: \`1\` = one incident or one statement; \`2\` = repeated, or clearly a theme of the account. No evidence → the trait is \`null\` (no score, no flag). Expect many nulls for people with short accounts: that is correct, do not fill in 3s.
5. Rate each person independently of the others in the packet: it is fine for a cast to have several 5s or none.
6. A castaway marked \`"thin": true\` has almost no text anywhere in the packet: score only what is literally there; most traits will be null.
7. \`shift\` (optional, only for people whose account clearly covers both before and after the merge): list traits whose behaviour clearly changed after the merge, \`1\` = more of it later, \`-1\` = less of it later. Leave it out when unsure.
8. \`note\`: 20 words or fewer, your own words, the main behaviour you scored. No quotes from the text, nothing about any season after this one.

## Traits and anchors
${TRAITS.map(([k, label, def, a1, a3, a5]) => `### ${label} (\`${k}\`)
${def}
- **1:** ${a1}
- **3:** ${a3}
- **5:** ${a5}`).join('\n\n')}

## Output file (JSON, exactly this shape)
\`\`\`json
{
  "vs": "US03", "reader": "A", "rubric": ${RUBRIC_VERSION},
  "anchors": [ { "key": "US0001@US01", ${TRAIT_KEYS.slice(0, 2).map(k => `"${k}": [4, 2]`).join(', ')}, "gossip": null, "…": "all 12 traits" } ],
  "ratings": [
    { "id": "US0040", ${TRAIT_KEYS.slice(0, 2).map(k => `"${k}": [3, 1]`).join(', ')}, "gossip": null, "…": "all 12 traits",
      "shift": { "deception": 1 }, "note": "Did most of the camp work and stayed out of arguments." }
  ]
}
\`\`\`
Every trait key must be present for every person: either \`[score, evidence]\` or \`null\`. Rate the **anchors first** (the same few accounts appear in every reader's packet so readers can be compared), then every castaway in \`castaways\`, in the order given.
`;
