# Building Inspector v2 — Plan

## Context
v1 (M0–M7) is done: there is one site (Elm Street) with 25 inspectables and two trades (electrical and plumbing).
It also has four tools, seeded defects, scoring and a report, a title screen, and sound. v2 adds four items from the
"Later" list: **multiple job sites**, the **framing trade**, a **contractor NPC with dialogue (and bribes)**, and
**career mode**. The size is medium, about the same as v1: six milestones, M8–M13. The v1 rules still apply. Game logic
stays pure and unit-tested, rendering and UI stay thin, and the truth is derived from props and layout, never stored.

**First step of M8:** add a "v2" section to `docs/PLAN.md` with these milestones, and keep it updated as each one lands.
Each milestone gets one commit, `M<n>: <name>`, as in v1.

## Ordering
The sites come first, because framing needs a second site with open walls. The NPC comes before career mode, because
the career tracks reputation and bribes. Each step builds on the one before it.

---

## M8 — Site registry + site picker (and unlock `E-SPACING`)
- `src/data/levels/index.ts`: `SITES: readonly LevelDef[]`, `siteById(id)`. Each `LevelDef` gets a `trades: Trade[]`
  and a `blurb` for the picker.
- `core/runSetup.ts`: `RunSetup.site` (parsed from `?site=`, default `elm-street`). `runSearch` writes it. Add tests in
  `tests/runSetup.test.ts`.
- `main.ts`: pick the level from `setup.site` instead of the hard-coded `elmStreet`. The report's replay and next
  buttons keep the site.
- `ui/titleScreen.ts`: a row of site cards above the difficulty cards. For now it holds only Elm Street plus a locked
  "Maple Court (coming soon)" card.
- **Spacing becomes seedable:** add an outlet prop `shiftIn` (default 0) that slides the receptacle along its wall. A
  pure `effectiveTransform(def, state)` in `inspection/props.ts` (or a new `inspection/placement.ts`) is used by
  `tools/layout.ts`, `truth.ts`, `LevelBuilder`, and `targeting`, so the mesh, the tape, and the truth all agree. Add
  an `E-SPACING` candidate to an Elm Street hall or kitchen receptacle. Tests: the shifted receptacle produces
  `E-SPACING`, and existing fixture-placement tests still pass for shifted positions (still inside the room and on
  the wall).

## M9 — Framing trade (data, props, truth, tools)
- `codebook.ts`: add `Trade = … | 'framing'` (prefix `F-`) and about 7 violations, loosely based on the IRC:
  - stud spacing > 16" o.c. (R602.3) — tape
  - bored hole > 60% of stud depth, or notch > 25% (R602.6) — tape
  - joist notch in the middle third of the span, or a hole too close to an edge (R502.8) — tape
  - undersized header over an opening (R602.7 table, simplified to span → min depth) — tape
  - missing nail plate where a pipe or wire is < 1¼" from the stud face (R602.8 / NEC 300.4) — visual
  - missing fire blocking at the top plate / soffit (R302.11) — flashlight
  - wet lumber, moisture > 19% (R317-ish) — new **moisture meter** tool
- New fixture kinds in `levelTypes.ts`, `specs.ts`, and `props.ts`: `stud-bay` (a wall section of studs that holds
  spacing, holes, nail plates, fire block, and moisture), `header` (opening span and depth), and `joist` (notch
  position and size).
- Tools: `inspection/tools/moistureMeter.ts` (key 5; add it to `TOOL_IDS`). The tape and flashlight learn the new
  kinds. `observe.ts` adds "by eye" lines for nail plates.
- `truth.ts`: add a case per new kind, with thresholds as exported constants like the v1 ones.
- `world/fixtures/framing.ts`: mesh factories that build from props (studs at their real spacing, visible holes and
  notches, nail plates present or not). The pure tests come first; the meshes can be simple boxes.
- Tests: props validation, the truth for each rule (including boundary values), the tool readings, and a check that
  every new codebook entry is reachable from some candidate.

## M10 — Maple Court (a rough-in site)
- `data/levels/maple-court.ts`: a new build at the framing and rough-in stage. It has a garage, a great room, and a
  bedroom wing, built from open stud bays (walls you can see through between the studs; colliders stay solid). It holds
  about 25 inspectables across all three trades: stud bays, headers over door and window openings, floor joists over
  the crawlspace (crouch), rough-in boxes, and the drain/vent stack.
- `trades` is `['framing','electrical','plumbing']`. The briefing's per-trade counts already come from the level.
- Unlock the site card. Reuse the v1 level test pattern (`tests/elm-street.test.ts` → a shared
  `tests/levelChecks.ts` helper run against every site in `SITES`): reachability, fixtures inside rooms, every item
  aimable, candidates producing their violation, and briefing counts matching.

## M11 — Contractor NPC, dialogue, bribes
- Pure `src/dialogue/`: `types.ts` (nodes, choices, conditions, effects), `engine.ts` (`start(tree, ctx)`,
  `choose(state, i)`). Conditions can read the run (seeded defects, items tagged so far, verdict chosen), so the
  contractor can deflect away from a real defect ("don't bother with the panel, it's brand new"). Effects can set
  flags, such as `bribeOffered` and `bribeAccepted`, or reveal a hint.
- `data/contractors.ts`: one contractor per site (name, personality, dialogue tree, excuse lines per violation for
  the report).
- An NPC target: a primitive figure placed from `LevelDef.contractor: { pos, rotY }`, aimed with the existing
  `targeting.ts` (add a non-inspectable target type), and talked to with **T**. Talking releases pointer lock. Add a
  new game state `dialogue` and `ui/dialoguePanel.ts` (number keys choose).
- **Bribe:** late in the run the contractor may offer an envelope. It is seeded and more likely the more defects the
  house has. Accepting it requires a PASS verdict. In quick play, the report shows the bribe and its points penalty.
  Its career effects come in M12. The report also shows the contractor's excuse next to each defect you caught.
- Tests: the dialogue engine (conditions, effects, no dead ends: every tree reaches an end node), the bribe roll is
  deterministic per seed, and the bribe's effect on scoring.

## M12 — Career mode
- Pure `src/career/`:
  - `profile.ts`: `CareerProfile { version, name, rank, reputation, cash, jobsDone, history[], openBribes[] }`, plus
    `parseProfile` (validates and migrates the version, returning a fresh profile on garbage) and `serialize`.
  - `jobs.ts`: `nextJobs(profile, seed) → JobOffer[]` (site + difficulty + pay), seeded, with difficulty and sites
    unlocked by rank.
  - `progress.ts`: `applyResult(profile, job, score, bribe) → profile`. Reputation follows the grade. A taken bribe pays
    cash, but each later job rolls a seeded **audit** that, on discovery, costs a lot of reputation and can demote you.
    Rank thresholds: Trainee → Inspector → Senior → Chief.
- Storage: `career/storage.ts` wraps localStorage in try/catch (the same pattern as the mute toggle) and is the only
  impure piece.
- UI: the title screen gets a **Quick play / Career** choice. `ui/careerScreen.ts` is a desk view: rank, reputation
  bar, cash, 2–3 job offers, and the history. After the report, "Back to the office" applies the result. A career run
  still encodes `seed/site/difficulty` in the URL so it can be replayed. Add `?career=1` to `runSetup`.
- Tests: profile round-trip and migration and garbage rejection, job offers deterministic per seed and gated by rank,
  progress math (grades → reputation, promotion and demotion, audit odds and outcome per seed).

## M13 — Polish + balance
- Sound for the moisture meter, NPC voice blips (synth "mumbles" in `audio/Sfx.ts`), and a cash register on bribes.
- Tune the presets for Maple Court: the framing tool share and the defect counts. Extend the `tests/seed.test.ts`
  mean and tool-share checks to every site.
- Clipboard: filter by the trades of the site and fixture (already per-fixture). Add a trade icon or color.
- Update `docs/PLAN.md` with the final state, and add a "v3 later" list (GLTF art, more sites, stairs and levels with
  gravity).

---

## Critical files touched
`src/world/levelTypes.ts`, `src/inspection/props.ts`, `src/inspection/truth.ts`, `src/inspection/tools/*`,
`src/world/fixtures/specs.ts` (+ new `framing.ts`), `src/data/codebook.ts`, `src/data/levels/*` (+ `index.ts`,
`maple-court.ts`), `src/scoring/seed.ts`, `src/scoring/scoring.ts` (bribe), `src/core/runSetup.ts`,
`src/core/Game.ts` (states `dialogue`, NPC), `src/main.ts`, `src/ui/titleScreen.ts`, `src/ui/reportScreen.ts`, and the
new `src/dialogue/`, `src/career/`, `ui/dialoguePanel.ts`, `ui/careerScreen.ts`.

Reuse: `resolveFixture` (props), `violationsOf` (truth), `rollDefects`/`mulberry32`/`weightedIndex` (seed, also for
the bribe and audit rolls), `targeting.ts` (NPC aim), `briefing.ts` counts, and the localStorage try/catch pattern
from the M7 mute toggle.

## Verification (each milestone)
- `npm test` is green, with new pure tests per milestone as listed above. `npm run build` type-checks under strict mode.
- Manual: `npm run dev`, then `?site=<id>&seed=1&debug=1`. Walk the site, use each tool (including the moisture meter)
  on debug-shown defects, talk to the contractor, take or refuse a bribe, submit, and check that the report matches
  the truth overlay. For career mode: play two jobs, reload the page, and confirm the profile persisted and the
  reputation and rank changed as expected.
