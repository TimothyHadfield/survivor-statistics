# Cast page notes (for Claude)

Page `#/cast` (`js/pages/cast.js`, `css/cast.css`), data `data/cast.json` built by `scripts/derive-cast.mjs`, tests `tests/cast.test.mjs`. US seasons 1–50 only.

## Columns used and their coverage (printed 2026-12-01, 751 people, 917 cast spots)
| Table.column | Filled | Used for |
|---|---|---|
| castaways.age / city / state | 917 of 917 | age that season, home state and region, top cities |
| castaways.place / jury / finalist / winner | 917 of 917 | finish percentile, jury, final, win |
| castaway_details.gender | 751 of 751 | Female 376, Male 373, Non-binary 2 |
| castaway_details.african / asian / latin_american / native_american / bipoc | 751 of 751 | "Dataset flags". `bipoc` = any of the four (dataset docs) |
| castaway_details.lgbt | 751 of 751 | "LGBTQIA+ status as listed on the survivor wiki" (dataset docs) |
| castaway_details.occupation | 751 of 751 | job groups (keyword rule below) |
| castaway_details.collar | 751 of 751, 28 "Unknown" | dataset docs: "experimental… made using a model and results may be inconsistent" |
| castaway_details.date_of_birth | 751 of 751 | only to order age ties in Extremes |
| tribe_mapping.tribe_status | all seasons | made the merge = any row with status `Merged` |
| boot_order.order | all seasons | first out = `order 1`; first 3 out = `order ≤ 3` |

**Not used:** `race` (175 of 751) and `ethnicity` (114 of 751): too sparse. `personality_type` (733 of 751) is a fan-voted Myers-Briggs guess, not background: left for the Traits page. `three_words`, `hobbies`, `pet_peeves`: about 60% filled, free text.

## Definitions
- **People vs cast spots.** "Who" counts each person once, at their first season (751). Everything else counts cast spots (917): a returning player counts each time, with that season's age and home state.
- **Finish percentile** = (cast size − place) ÷ (cast size − 1) × 100. Winner 100, last place 0, every season averages 50.
- **Merge** = on the merged tribe at some point (`tribe_status == "Merged"`). Players who came back from Redemption Island / Edge of Extinction onto the merged tribe count. The dataset codes the new-era "earn the merge" boot inconsistently: counted as merged in 41–43, not in 44–50 (status `Mergatory`). Left as the dataset has it.
- **Jury** = jury member or finalist. Seasons 38 and 40 (Edge of Extinction) made jurors of early boots: 13 and 16 jurors. Jurors are not a subset of merge-makers (seasons 5, 13, 14, 17, 20, 39 seated pre-merge jurors).
- **Final** = `finalist` (faced the jury). **Win** = `winner`.
- **First out** = `boot_order.order == 1`: first to leave by any route (43 voted out, 4 medical, 1 quit, 1 "voted out (quit)", 1 eliminated in the Palau pick). Two of them returned to the same game later (Natalie Anderson, season 40; Laura Boneham, season 27).
- **Age bands** 18–24, 25–29, 30–39, 40–49, 50+ (age that season). **Blocks** of ten seasons: 1–10 … 41–50.
- **Home region** = Census region of the state that season (D.C. is South). "Outside the states" = Canadian provinces, Guanajuato, Puerto Rico. Dataset typos fixed: `Pensylvania`, `Tennasse`, `D.C.`.
- **Per capita** = people per 10 million residents, April 2020 Census base (Census Bureau file `NST-EST2024-ALLDATA.csv`). One population year for 26 years of casting: rough.
- **Returning** = has an earlier US season in the dataset. **Mixed casts** = seasons with both kinds: 11, 16, 22, 23, 25, 26, 27, 38, 45.

## Job groups (keyword rule)
Take the job title (first one when several are listed with ";"), lower-case it, test the patterns in this order; first match wins; no match = Other (14 of 751).
1. Home & family: homemaker, stay-at-home, wife, single mom
2. Student: student, ph.d, graduate
3. Sales & marketing: sales, marketing/marketer, advertising, ad executive, real estate, realtor, pr, brand, merchandiser, retail, media buyer, land broker, timeshare, pharmaceutical, social media, account manager/executive
4. Health: doctor, physician, surgeon, surgical, nurse, dentist, pharmacist, therapist, psychologist, veterinarian, dietitian, urologist, anesthesiologist, podiatrist, phlebotomist, healthcare, heart valve, medical assistant
5. Police, fire & military: police, firefighter, fireman, fire captain/lieutenant, sheriff, trooper, s.w.a.t, detective, lapd, nypd, fbi, federal agent, correction, probation, army, navy, marine (whole title), air force, military, veteran, drill sergeant, sgt, security officer/specialist, emt
6. Law: attorney, lawyer, law clerk, judge, public defender, legal
7. Business & finance (a): financ, bank, accountant, bookkeeper, insurance, loan, equity, investment, hedge fund, asset, corporate, career, mba
8. Tech & science: engineer, software, scientist, developer, programmer, it, data, computer, cyber, chemist, astronaut, ux, web producer, ai, tech product/investor, technology, aerospace, robotics, actuary, research, internet, quantitative, architect
9. Education: teacher, professor, principal, admissions, college administrator, guidance counselor, educational
10. Service & hospitality: bartender, waitress, waiter, barista, flight attendant, hair, salon, cosmetolog, barber, make-up, chef, nanny, bellhop, doorman, lunch lady, kitchen, restaurant owner, pizzeria, bar manager, scooper, fast food, airline, airport, customer service, clerk, caretaker, vendor
11. Arts & media: model, musician, singer, actor, actress, writer, artist, producer, host, reporter, anchor, designer, photograph, film, comedian, dancer, performer, pageant, miss, music, video, editor, creative, content, youtube, pop star, tv, television, radio, podcast, entertain, showgirl, magician, commentator, stylist, fashion, talent, celebrity, art
12. Sports & fitness: personal trainer, fitness, crossfit, yoga, yogi, pilates, coach (not "parent coach"), nfl, nba, mlb, nhl, olympi, paralympi, athlete, player (not "poker player"), wrestler, boxer, mma, bodybuilder, cyclist, racecar, barrel racer, roller girl, volleyball, cheerlead, instructor, gym
13. Community & faith: social worker, pastor, missionary, counselor, mentor, non-profit, charity, advocate, scout, ymca, youth, case manager, homeless, parent coach
14. Trades & outdoors: construction, contractor, builder, farmer, rancher, truck, driver, mechanic, fisherman, fishing, fishmonger, electrician, worker, repair, postal, mail carrier, post office, steel, oil, lumberjill, gravedigger, gardener, maintenance, warehouse, factory, assembler, technician, treatment, guide, animal, dog trainer, horse, dolphin, zookeeper, toymaker, jeweler, auto, pest control, highway, cremator, lifeguard, crewman, pilot, captain
15. Business & finance (b): consultant, manager, executive, entrepreneur, owner, director, analyst, ceo, president, coordinator, administrat, assistant, associate, business, recruit, strateg, v.p., planner, officer, secretary, buyer, lead, support

The exact regular expressions are `OCC_RULES` in the derive script and are copied into `cast.json` (`meta.occRules`). Known rough edges: a person with several jobs is grouped by the first listed; "Massage Therapist" lands in Health; company owners land in their industry (e.g. "Oil Company Owner" in Trades & outdoors).

## Intervals and "holds up"
- 4,000 resamples of the 50 seasons with replacement (fixed seed, so the file is identical on every run). Interval = middle 95% of the resampled value. For rates the interval is never narrower than the Wilson binomial interval (matters for 0-of-n groups, where resampling alone gives 0–0).
- A group is called **higher / lower** only if (a) the gap between the group and everyone else keeps its sign in 99% of resamples, (b) for rates, a two-sided Fisher exact test of group vs rest has p < 0.01, and (c) both sides have at least 10 cast spots (20 for the ten-season blocks). Otherwise "about the same", or "too few".
- About 300 comparisons are made, so a 1% bar still allows a few chance hits. With the data of 2026-12-01 exactly one holds up: ages 40–49 are 18 of the 50 first outs (36%) against 17% of cast spots. Nothing holds up for finish, merge, jury, final or win, and nothing in the block-by-block finish table.
- Winner share vs cast share uses the same verdict as win rate (algebraically the same sign).
- No causal reading: group, season type and era are tangled (e.g. all-returnee seasons).

## Ground truth checked (sources opened 2026-12-01; all in `tests/cast.test.mjs`)
| Fact | Source | Dataset |
|---|---|---|
| Oldest castaway: Rudy Boesch, 75 (All-Stars), 72 in Borneo | en.wikipedia.org/wiki/Rudy_Boesch | agrees |
| Youngest: Will Wahl 18 (Long Valley NJ), Michael Yerger 18 | Wikipedia season pages (Millennials vs. Gen X, Ghost Island) | agrees |
| Youngest winner: Jud "Fabio" Birza, 21 | en.wikipedia.org/wiki/Survivor:_Nicaragua | agrees (Jenna Morasca is also listed at 21; ordered by birth date against the premiere) |
| Oldest winner: Bob Crowley, 57, Portland, Maine | en.wikipedia.org/wiki/Survivor:_Gabon | age and state agree; city differs (see below) |
| Women won 22 of 50 seasons (21 women; Sandra Diaz-Twine twice) | winners table, en.wikipedia.org/wiki/Survivor_(American_TV_series) | agrees |
| Richard Hatch: 39, Newport, Rhode Island, corporate trainer | Wikipedia Borneo table + his article | agrees (job group Business & finance) |
| Sonja Christopher 63 California; B.B. Andersen 64 Kansas; Tina Wesson 40 Knoxville TN; Jimmy Johnson 67 Florida | Wikipedia season tables | agrees |
| Tony Vlachos: police officer | en.wikipedia.org/wiki/Tony_Vlachos | agrees |
| Sue Smey: 58, season 47, 2nd runner-up | en.wikipedia.org/wiki/Survivor_47 | agrees; "oldest to reach a final" is the dataset's own maximum |
| CBS 50% BIPOC casting target: announced 2020-11-09, from the 2021–22 broadcast season; season 41 first | tvline.com and cnbc.com articles of 2020-11-09; Wikipedia series article | season 41 premiered 2021-09-22, season 40 in February 2020 |

**Disagreements found (two):**
- Erika Casupanan (season 41) is 31 on Wikipedia's season table and 32 in the dataset. Ages are "during the season they played" in the dataset docs; sources differ on filming vs air date. The page uses the dataset's ages everywhere; a test pins the 32 so a later correction is noticed.
- Bob Crowley (season 17) is from Portland, Maine on Wikipedia and "South Portland" in the dataset (a separate city next door). The page shows the dataset's value; the test pins it with a DISAGREEMENT comment. It does not change any state or region number.

**Also noted, not shown on the page:** Wikipedia's series article says the casting initiative was formally discontinued in 2025; the page only shows before and after season 41.

## Mutation check
Run once on 2026-12-01, all 18 tests seen failing:
- A scratch copy of the test file with every value in the `E` object altered, plus two swapped literals (a job-group expectation and a verdict): 16 tests failed.
- The "per season" test does not read `E`; it failed when its expectation was changed by hand.
- The freshness and no-spoilers tests failed when `data/cast.json` was altered (then regenerated; git showed it unchanged).
- Unaltered: 18 of 18 pass.

## Page choices worth knowing
- Results charts share one scale per measure, set by groups with 40+ cast spots (`SCALE_MIN_N`); a small group's wide range is cut off at the panel edge. Finish is centred on 50.
- The "Every first out" list shows the dataset's `result` with the leading "1st" dropped ("Voted out"). On a phone the gender column is hidden.
- Help bubbles are pinned to their panel instead of the "?" so they cannot run off a phone screen.
- The section and sub-choice live in the address (`#/cast/<section>/<sub>`) through `history.replaceState`, so Back from a player page returns to the same view.

## Open questions / not built
- Ages come from one whole-year column; no check of every castaway's age against a second source.
- Collar is model-made; a hand review would be better than trusting it.
- Per-capita uses one population year.
- Ideas not built: personality type; hometown size (city population); age gap to the cast's median; outcomes by gender within each era of the edit; a clickable list of the people behind each group.
