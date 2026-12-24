# Building Inspector — 3D First-Person Game Plan

## Context
A new side project (an empty repo at `/workspace/gc-game`) for practicing AI-assisted development. The player is a
building inspector. They walk a jobsite in first person, inspect the tradeswork, use tools to find hidden
defects, cite code violations, and submit a pass/fail report. The game scores what they caught.

Decisions so far:
- **Engine:** Three.js + TypeScript (Vite), running in the browser.
- **Tone:** code rules loosely based on IRC/NEC, with humor in the inspector's citations and the contractors' excuses.
- **v1 trades:** Electrical and Plumbing. Framing comes in v2.
- **Mechanics:** look → use tools → cite → report. No contractor dialogue in v1.

**First implementation step:** copy this plan to `docs/PLAN.md` and add a short `CLAUDE.md` that points to it.
A new session can then pick up the work from the repo alone.

---

## Tech stack
- `vite`, `typescript` (strict), and `three` + `@types/three`
- `three/examples/jsm/controls/PointerLockControls` for mouse-look
- Collision: custom capsule-vs-AABB against the level's box colliders. The levels are built from primitives, so
  this is enough and avoids a physics dependency. If levels get complex, upgrade to `three-mesh-bvh` or Rapier.
- UI: an HTML/CSS overlay on top of the canvas for the HUD, clipboard, and screens. No 3D GUI library.
- `vitest` for the pure-logic tests.
- No art assets in v1. Fixtures (outlets, sinks, pipes, panel) are procedural primitives with simple materials.
  GLTF can be added later.

## Project structure
```
docs/PLAN.md                  # this plan
CLAUDE.md                     # pointer to the plan + conventions
index.html
src/
  main.ts                     # bootstrap
  core/Game.ts                # renderer, loop, state machine (Title → Briefing → Inspecting → Report)
  core/Input.ts               # key/mouse state, pointer lock
  player/FirstPersonController.ts  # WASD + crouch, capsule collision, eye height
  world/LevelBuilder.ts       # turns level data into meshes + colliders + inspectables
  world/fixtures/*.ts         # factories: wall, floor, outlet, switch, panel, sink, toilet, pipe, water heater
  inspection/Inspectable.ts   # runtime object: mesh(es), props, seeded defects
  inspection/Interaction.ts   # center-screen raycast, hover highlight, "E to inspect"
  inspection/tools/           # Tool interface + TapeMeasure, OutletTester, Level, Flashlight
  inspection/Clipboard.ts     # tagging state: inspectable → chosen violation | "OK"
  data/codebook.ts            # violation catalog (id, trade, section, title, description, quip)
  data/levels/elm-street.ts   # first level: kitchen, bathroom, utility room
  scoring/scoring.ts          # pure: tags + truth → score, misses, false flags
  scoring/seed.ts             # pure: seeded RNG picks which defects are active this run
  ui/hud.ts, ui/clipboardPanel.ts, ui/screens.ts, ui/styles.css
tests/                        # vitest: scoring, seeding, tool readings
```

## Core data model
```ts
type Trade = 'electrical' | 'plumbing';

interface Violation {          // data/codebook.ts
  id: string;                  // 'E-GFCI-KITCHEN'
  trade: Trade;
  section: string;             // in-game "UIC 210.8" (notes the real NEC/IRC ref it's based on)
  title: string;
  description: string;
  detection: 'visual' | ToolId; // what reveals it
  quip: string;                // inspector's snarky line on the report
}

interface InspectableDef {     // in level data
  id: string;
  fixture: FixtureKind;        // 'outlet' | 'panel' | 'drain' | ...
  transform: { pos: Vec3; rotY?: number };
  props: Record<string, number | string | boolean>; // heightIn, slopeInPerFt, wiring:'ok'|'reversed'|'openGround', gfci:bool...
  candidateDefects: { violation: string; apply: Partial<props> }[]; // possible defects, applied by the seed
}
```
Each run, `seed.ts` activates a subset of the candidate defects (difficulty sets how many), and the matching
`apply` overrides change the props. Fixture factories render from the props: a reversed-slope pipe really
tilts, and a missing cover plate leaves out the plate mesh. Tools read the props. Replays differ but stay deterministic for
a given seed.

## Tools (number keys 1–4, use with left-click)
| Tool | Reveals |
|---|---|
| Tape measure | distances: outlet spacing along wall, distance from sink to outlet, TPR pipe end height above floor |
| Outlet tester | wiring: open ground, reversed polarity, GFCI not tripping |
| Level | slope reading on drain pipes (in/ft), including reversed slope |
| Flashlight | lights dark spaces (under sink, panel interior, crawlspace), so visual defects can be seen |

Inspecting with **E** opens the clipboard for the aimed item. It shows the item's tool readings and a violation
list filtered by trade. The player picks one, or marks the item "Looks OK". Tags can be edited until the report
is submitted.

## v1 violation catalog (≈16 items; based on real code, simplified)
**Electrical:** no GFCI near the kitchen/bath sink (NEC 210.8) · reversed polarity · open ground ·
receptacle spacing > 12 ft along a wall (210.52) · missing cover plate · junction box without a cover (314.25) ·
unlabeled panel breakers (408.4) · double-tapped breaker (110.3(B)) · 14 AWG wire on a 20 A breaker (240.4(D)).
**Plumbing:** S-trap (IRC P3201.6) · drain slope < ¼"/ft or reversed (P3005.3) · no vent / inaccessible AAV ·
TPR discharge ending > 6" above the floor or threaded (P2804.6.1) · missing cleanout · dishwasher drain with no
high loop or air gap · hot and cold supplies reversed.

## Scoring
- +100 for a correct citation; +50 for flagging a real defect but citing the wrong violation
- −75 for a false flag on a compliant item (being harsh on good work costs you)
- −50 for each defect missed
- Final verdict: the player chooses PASS or FAIL. FAIL is correct when any defect exists. A wrong verdict is a big penalty.
- The report screen lists every item with the player's tag, the truth, and the quip. It also shows a grade (A–F).
- All of this lives in the pure `scoring.ts` and is unit-tested.

## Milestones
1. **M0 Scaffold** ✅: Vite + TS + Three + Vitest, `npm run dev/build/test`, `docs/PLAN.md`, `CLAUDE.md`, first commit.
   Done with vite 8, typescript 7, three 0.187, vitest 5. `tsconfig` is strict and also sets `noUncheckedIndexedAccess`
   and `exactOptionalPropertyTypes`. `npm run build` runs `tsc --noEmit` before `vite build`. `src/main.ts` is a placeholder
   spinning-cube scene that M1 replaces with `core/Game.ts`.
2. **M1 Walkable room** ✅: renderer, lighting, `LevelBuilder` making walls and floors from data, pointer-lock FPS
   controller with collision.
   Done. Walls are axis-aligned segments with door/window `openings`. The pure `world/walls.ts` splits each wall
   into AABBs that serve as both meshes and colliders. The pure `world/collision.ts` treats the player as a vertical
   cylinder (r 0.3 m, height 1.8 m standing / 1.15 m crouched). It uses circle-vs-AABB push-out with substeps
   (no tunneling) and rejects a step that can't be resolved, so gaps narrower than the body block. Floors are flat
   at y=0 with no gravity yet. The pure `player/movement.ts` covers WASD, Shift sprint, and C (hold) to crouch;
   the player stands back up only when there is headroom. `data/levels/elm-street.ts` is a blockout (kitchen,
   bath, utility, hall) that M6 fills in. `?debug=1` draws the collider boxes. The game states are only
   `title | inspecting` so far, and losing pointer lock shows a pause overlay. Tests flood-fill the level to prove
   every room is reachable and the player can't leave the house.
3. **M2 Interaction** ✅: center reticle, raycast hover highlight, "E to inspect" prompt on inspectables.
   Done. `InspectableDef` also has a display `name`; `props` is optional and `candidateDefects` comes in M5.
   `transform.pos` is the fixture's back-center at its base (the back sits on the wall face and the front faces
   local +z), and `rotY` must be a multiple of 90°. The pure `world/fixtures/specs.ts` holds each fixture kind's
   size, its `solid` flag (floor fixtures block movement), and a `hitPad`. From these it computes world AABBs for
   colliders and padded hitboxes, so small outlets are easy to aim at. The mesh factories (`electrical.ts`,
   `plumbing.ts`) build to the same sizes. Picking is pure as well: `inspection/targeting.ts` casts a slab-method
   ray against the hitboxes, with wall boxes as occluders and a 2.2 m reach. It does not use a three.js
   Raycaster. Hovering tints the fixture's materials with emissive. For now, E only shows a toast; M3 swaps in the
   clipboard. `Input.consumePress` gives edge-triggered keys. `?debug=1` also draws the hitboxes in cyan and
   exposes `window.game`. The Elm Street blockout has 9 placeholder inspectables. Tests check that fixtures sit
   inside rooms without cutting into walls or each other, that rooms stay reachable with solid fixtures, and that
   aiming works without seeing through walls.
4. **M3 Codebook + Clipboard** ✅: violation catalog, clipboard panel, tagging state.
   Done. `data/codebook.ts` has 16 violations (9 electrical, 7 plumbing). Each one has an in-game `section` ("UIC …"),
   a `basedOn` real NEC/IRC reference, a `detection` (`'visual'` or a `ToolId` from `inspection/tools/types.ts`), and
   a quip. The junction box rule uses NEC 314.25 (covers) rather than 314.28. `FIXTURE_TRADE` maps each fixture kind to
   its trade, and the clipboard lists that trade's violations. The pure `inspection/Clipboard.ts` holds the tags
   (`ok` or a violation id). It rejects unknown items, unknown violations, and wrong-trade citations, and `lock()`
   freezes it for M5's submit. The pure `inspection/clipboardView.ts` builds the option list and handles keyboard
   selection. `ui/clipboardPanel.ts` is the HTML panel: click a row, or use ↑/↓ + Enter, 0–9 quick tags (0 = Looks
   OK), Backspace to clear, E/Esc to close. Choosing a tag closes the panel. Opening it releases pointer lock (game
   state `clipboard`, not a pause), and closing it re-locks. If the browser refuses the re-lock (e.g. after Esc), the
   game shows the pause screen. The HUD prompt shows the hovered item's tag, and a corner counter shows tagged/total.
   The Readings section is a placeholder until M4.
5. **M4 Tools** ✅: tool interface and the four tools, tool HUD, readings shown on the clipboard.
   Done. The pure `inspection/props.ts` defines typed props per fixture kind with compliant defaults (e.g. outlet
   `wiring`/`gfci`/`coverPlate`, sink `trap`/`drainSlopeInPerFt`/`vent`/`cleanout`/`dishwasher`/`supplies`, panel
   `labeled`/`doubleTap`/`undersizedWire`, water heater `tprEndHeightIn`/`tprEndThreaded`). `resolveFixture(def,
   overrides)` merges defaults → level `props` → overrides (M5's defects go there) and rejects unknown props, wrong
   types, and bad enum values; it returns a `FixtureState` union that tools and mesh factories switch on. Each tool
   in `inspection/tools/` implements `Tool.use(ctx) → ToolResult`: a `Reading` (plain facts, never the verdict) or
   a "doesn't apply here" message. Tape: receptacle height, nearest sink in the same room, distance along the wall
   to the next receptacle or corner on each side (`tools/layout.ts`; doorways don't break the run, and runs don't
   continue around corners), switch/panel heights, toilet centerline, TPR end height. Tester: CORRECT / HOT/NEU
   REVERSE / OPEN GROUND plus a GFCI test. Level: trap-arm slope to 1/16"/ft (negative = uphill). Flashlight: under
   sinks (trap, vent, dishwasher drain) and the panel interior (double tap, 14 AWG on 20 A); it is also a
   camera-mounted SpotLight while equipped. The codebook's `visual` defects come from `inspection/observe.ts` ("By
   eye" lines on the clipboard). `ReadingLog` keeps the latest reading per tool per item. Controls: 1–4 equip a
   tool (same key holsters), left-click uses it on the aimed item (`Input` records mouse buttons as `Mouse0`..),
   and the reading pops up as a toast and is listed on the clipboard. Fixture meshes now build from their state:
   a missing cover plate shows the open box, and the water heater's TPR pipe ends at its prop height (threaded
   ends get a collar). Elm Street carries five fixed "M4 demo defects" in its props (reversed bath receptacle,
   uphill kitchen trap arm, kitchen switch without a plate, double-tapped panel, TPR ending 18" up); M5 must move
   them into seeded `candidateDefects`. Receptacle spacing is decided by layout, not props: the kitchen's west
   wall receptacle is already more than 6 ft from both corners, so M5/M6 must treat it as a defect or re-lay it.
6. **M5 Seeding + Report** ✅: seeded defect activation, submit-report flow, scoring, report screen.
   Done. `InspectableDef.candidateDefects` lists `{ violation, apply }` pairs. Elm Street's base props are now
   compliant, and the M4 demo defects are candidates. The kitchen west wall has two receptacles, so it meets the spacing
   rule. The pure `scoring/seed.ts` (mulberry32) rolls the run from `?seed=` (random if absent) and `?difficulty=`
   (`easy` 1–2, `normal` 2–4, `hard` 4–6 defects, plus a 5–10% chance of a clean house so PASS can be right; M7
   tunes these). Each item gets at most one defect, and the same seed always gives the same run. The truth is
   **derived, not stored**: the pure `inspection/truth.ts` `violationsOf(level, def, state)` applies each rule to the
   resolved props and layout, using the same layout math as the tape measure. Scoring therefore always matches what
   the tools show, and a candidate that doesn't produce its violation fails a test. Rule choices: GFCI is required
   within 6 ft of a sink in the same room. Spacing (6 ft to a corner, 12 ft between receptacles) covers only wall
   receptacles below 30"; counter-height ones are exempt, since v1 has no countertop rule. `E-JBOX-COVER` has no fixture
   yet (M6). The pure `scoring/scoring.ts` follows the point table above, with +100 for a correct verdict and −300 for
   a wrong one. `max` is 100 per defective item plus 100 for the verdict, and the grade comes from total/max (A ≥ 90%,
   B ≥ 80%, C ≥ 70%, D ≥ 60%). An item with several violations accepts any of them as a correct citation. An untagged
   defective item counts as missed, and an untagged compliant item scores 0. In play, **R** opens the submit dialog
   (P = PASS, F = FAIL, Esc = back; it warns about untagged items). Submitting locks the clipboard and shows the
   report: a grade, points, a verdict line, and each item's tag, truth, outcome, points, and quip. It also offers
   "Same house again" and "Next inspection", which reload with the same or a new seed. `?debug=1` shows the
   seeded truth in a red corner box, and `window.game.submitReport('fail')` scores the report from the console.
7. **M6 Elm Street level** ✅: kitchen + bathroom + utility room (panel, water heater) with about 25 inspectables
   and a briefing screen.
   Done. Elm Street has 25 inspectables: kitchen 10 (sink, two GFCI counter receptacles, disposal switch, range hood
   junction box, four wall receptacles, light switch), bathroom 5 (vanity, toilet, GFCI receptacle, switch, exhaust
   fan junction box), utility 6 (panel, water heater, laundry sink, GFCI washer receptacle, junction box, switch),
   and hall 4 (three receptacles, switch). The toilet has no candidates, so it is always compliant. A new
   `junction-box` fixture kind (prop `cover`) carries `E-JBOX-COVER`: the open box shows wire nuts, the clipboard says
   so by eye, and the flashlight sees the splices. The laundry sink makes the washer receptacle need GFCI. Every
   codebook violation except `E-SPACING` can now be seeded; spacing is a layout rule, so it stays unseeded until a
   level variant (or a removable-receptacle prop) exists (done in M8: the `shiftIn` prop). `LevelDef.briefing` holds
   the work order's flavor (permit, contractor, scope, contractor's note). The pure `inspection/briefing.ts` adds the per-room, per-trade item counts
   (derived from the inspectables) and the scoring rules (from `POINTS`). The flow is now Title → Briefing →
   Inspecting: clicking the title opens the work order, and Enter or its button starts the inspection (pointer lock).
   **B** reopens it mid-run (game state `briefing`, not a pause). Tests check that every item can be aimed at from a
   reachable standing or crouching spot, and that the briefing counts match the level.
8. **M7 Polish** ✅: title screen, sound effects, tuned difficulty presets, seed shown/entered on the title screen.
   Done. `main.ts` now shows `ui/titleScreen.ts` *before* the `Game` is built, because the seed and difficulty decide
   the house. The title has three difficulty cards (click or 1–3), a seed field with a Random button and validation, a
   sound toggle, and the controls. Enter or Start builds the game and opens the work order (`Game.begin()`). The pure
   `core/runSetup.ts` parses `?seed=&difficulty=&debug=&go=` and builds the next query string. Starting a run writes
   `seed` and `difficulty` into the URL (`history.replaceState`), so a refresh or a shared link gives the same house.
   The report's "Same house again" / "Next inspection" reload with `go=1` to skip the title (the flag isn't left in the
   URL), and a new "Title screen" button goes back. The pause screen also shows the seed. **Difficulty presets** now
   have a label, a blurb, a count range, a clean-house chance, and a `toolWeight`: visual defects weigh 1 and tool-only
   ones weigh `toolWeight`, both when picking an item's candidate and when picking which items get defects (weighted
   sampling without replacement). Tuned values: easy 2–3 defects, 8% clean, toolWeight 0.35 (≈2.3 defects, ~27% need
   a tool); normal 3–5, 6%, 1 (≈3.7, ~50%); hard 5–8, 4%, 2.5 (≈6.2, ~70%). Tests check that the mean count and the
   tool share rise with difficulty. **Sound** is synthesized with WebAudio in `audio/Sfx.ts` (no asset files):
   footsteps, equip/holster, a sound per tool, "nope" when a tool doesn't apply, paper for the clipboard, work order,
   and submit dialog, pen scratches for tags, a stamp on submit, and a grade jingle on the report. The AudioContext
   starts on the title's click/key, and **M** toggles mute (saved in localStorage, guarded with try/catch). The pure
   parts are tested: `audio/footsteps.ts` (`StepCadence`, one step per stride by gait, independent of frame rate) and
   `audio/jingles.ts` (notes per grade). The controller exposes `lastMove` (distance after collision and gait) to drive
   the footsteps.

Later (v2+): framing trade, contractor dialogue, bribes and reputation, multiple job sites, GLTF art, career mode.
(v2 did all but GLTF art; what's next is the "v3 later" list at the end of the v2 section.)

## v2 (M8–M13)
The detailed plan is in `docs/PLAN-v2.md`. Same rules as v1: pure, tested game logic; thin rendering and UI; truth
derived from props and layout. One commit per milestone.

9. **M8 Site registry + site picker (and seedable `E-SPACING`)** ✅. `data/levels/index.ts` holds `SITES`,
   `siteById`, `DEFAULT_SITE_ID`, and `UPCOMING_SITES` (locked teasers for the title). `LevelDef` gained `blurb` and
   `trades` (a test checks `trades` equals the trades of the site's fixtures, in codebook order). `runSetup` has a
   `Run { site, seed, difficulty }`; `?site=` is parsed by `parseSite` (unknown or locked ids fall back to Elm Street)
   and `runSearch` writes it, so the report's replay/next buttons keep the site. `main.ts` picks the level from the
   run. The title screen has a "Job site" row of cards above the difficulty cards: Elm Street, plus a disabled "Maple
   Court (coming soon)". **Placement:** outlets have a `shiftIn` prop (inches, toward the right of someone facing the
   receptacle; default 0). The pure `inspection/placement.ts` has `effectiveTransform(def, state)` and
   `placeLevel(level, overrides) → { level, states }`, which resolves every item and returns a copy of the level
   with each item at its effective transform. Decision: rather than each of `layout.ts`, `truth.ts`, and targeting
   calling `effectiveTransform` (neighbor gaps need the *other* items' positions too), `buildLevel` places the level
   once and returns it as `BuiltLevel.level`; the meshes, hitboxes (so targeting), colliders, truth, and tools all
   read that placed level. Never place a placed level again (shifts would stack). `hall-outlet-east` has an
   `E-SPACING` candidate (`shiftIn: 24`): it ends 6' 8" from the east corner while the gap to the middle receptacle
   shrinks to 9' 6", so only that item breaks the rule. Every codebook violation is now seedable. Tests: placement
   per rotation, `placeLevel` purity, the shifted hitbox and tape reading, every Elm Street candidate producing
   exactly its violation and nothing on other items (on the placed level), shifted fixtures staying in their room,
   on their wall, and clear of walls and fixtures, `?site=` parsing and round-trips, and the registry.
10. **M9 Framing trade** ✅: `F-` codebook entries, `stud-bay` / `header` / `joist` fixtures, moisture meter (key 5).
   Done. `Trade` adds `'framing'`; `TRADES` is in codebook order (framing, electrical, plumbing) and `TRADE_PREFIX`
   maps each trade to its id prefix. Seven violations: `F-STUD-SPACING` (tape, > 16" o.c.), `F-BORE-NOTCH` (tape, a
   bore > 60% or a notch > 25% of the stud depth), `F-JOIST-CUT` (tape: a notch > 1/6 of the depth or in the middle
   third of the span, a hole > 1/3 of the depth or < 2" from an edge), `F-HEADER` (tape, the simplified span table in
   `truth.ts` `HEADER_TABLE`: 2x6 ≤ 3 ft, 2x8 ≤ 5 ft, 2x10 ≤ 7 ft, 2x12 ≤ 9 ft, wider always fails), `F-NAIL-PLATE`
   (visual: a hole edge < 1-1/4" from either stud face with no plate), `F-FIRE-BLOCK` (flashlight), and
   `F-WET-LUMBER` (moisture > 19%, read by the new **moisture meter**, key 5). The nail plate rule uses NEC 300.4 /
   IRC P2603.2.1, and fire blocking uses R302.11 / R602.8 (the v2 plan's R602.8 for nail plates was a mix-up).
   **Props** (all with compliant defaults): `stud-bay` (a 4 ft × 8 ft run of studs) has `spacingIn`, `studDepthIn`,
   `holeDiaIn` / `holeOffsetIn` (the cable run; offset from the centerline toward a face), `notchDepthIn`, `nailPlate`,
   `fireBlock`, and `moisturePct`. `header` has `spanIn` (the rough opening), `depthIn`, and `moisturePct`. `joist` has
   `spanIn`, `depthIn`, a notch (`notchDepthIn`, `notchAtIn` from the left support), a hole (`holeDiaIn`,
   `holeOffsetIn`, `holeAtIn`), and `moisturePct`. **Sizing:** framing members size themselves from props.
   `specs.ts` `stateSize(state)` is used by the meshes and `fixtureSize(def)` (base props) by the hitboxes and
   colliders. These agree because `SIZE_PROPS` (`studDepthIn`, header `spanIn`, joist `spanIn`/`depthIn`) are never
   overridden by a candidate; a test checks this on every site. The header box is always 12" tall (a 2x12 plus
   cripples), so a seeded shallow header keeps its hitbox. The header's `pos` is the top of the opening, and its
   width adds a 1-1/2" jack stud on each side. **Tools:** the tape reads stud spacing, stud depth (with the nominal
   size, from `tools/lumber.ts`), the hole's size and distance to the face, notch depths, the header's opening and
   depth, and the joist's depth, span, and cut positions. The flashlight checks the fire blocking. The level reads
   plumb/level. The tester refuses framing, and the moisture meter refuses everything else. The by-eye lines show
   the cable run, whether it has nail plates, and whether the holes sit near the face. `world/fixtures/framing.ts`
   builds the meshes from props: studs at their real spacing (`studCenters`), dark bored holes and the cable, nail
   plates, a notched middle stud, fire blocking, cripples over the header, and a notched or bored joist. Wet lumber
   looks normal, so only the meter finds it. The briefing's room table now shows only the site's `trades` (Elm Street
   still has two columns). The moisture meter has a placeholder pin-and-beep sound, which M13 replaces. **No site
   uses framing yet:** `tests/framing.test.ts` holds a small test room and an example candidate catalog that covers
   every `F-` violation, each causing exactly its own violation. These candidates are the templates for Maple Court
   in M10. Elm Street's "seed every violation" test now covers only the site's own trades.
11. **M10 Maple Court** ✅: a rough-in site across all three trades; shared `tests/levelChecks.ts` run on every site.
   Done. `data/levels/maple-court.ts` (27 Maple Court) has a garage (spawn), a great room with the kitchen sink, a
   bedroom and a bathroom, and a crawlspace: 25 inspectables, 11 framing (4 stud bays, 4 headers over the door and
   window openings, 3 floor joists), 9 electrical, 5 plumbing. Every codebook violation is seedable there (`E-SPACING`
   by sliding the east garage receptacle 24"). Walls are bare 2x4s (0.09 m) and 8 ft tall, so a stud bay fills a wall
   top to bottom. **Open walls:** `LevelDef.openWalls` draws each wall as framing instead of a box; the pure
   `world/openWalls.ts` turns each solid wall box into members (bottom plate, double top plate, studs at 16" o.c.
   with a stud at each end of a run, so king studs at openings; a header above an opening; a rough sill under a
   window), adds 7/16" OSB on the outside of exterior walls (`outsideSide` checks which side has no room), and drops
   members behind inspectable stud bays and headers (`framingCovers`), which draw their own lumber. Colliders and aim
   occluders are still the solid wall boxes, so you see through the studs but can't walk or aim through them.
   `WallDef.solid` keeps a wall a box on an open site (the crawlspace's concrete stem walls). **Crawlspace:** a
   `RoomDef.ceilingHeight` below the wall height is now solid: `walls.ts` `lowCeilingBoxes` fills the space above it
   with a movement-only collider, so you crouch through the 1.25 m hatch and can't stand up inside (the controller
   already refuses to stand into a collider). Joists hang under the 1.45 m ceiling. **Decision:** the plan's
   "drain/vent stack" has no fixture kind of its own; the vent and cleanout rules ride on the sink rough-ins (laundry,
   kitchen, vanity) as on Elm Street. The title screen's locked teaser is gone (`UPCOMING_SITES` is empty) and
   `?site=maple-court` works. **Tests:** `tests/levelChecks.ts` registers the shared checks, and `tests/levels.test.ts`
   runs them on every site in `SITES`: spawn clear, every room reachable (crouched; low-ceiling rooms *only*
   crouched), no reachable cell outside the rooms, unique ids, fixtures inside a room and under its ceiling and clear
   of walls and each other, `trades` matching the fixtures with every violation of those trades seedable, a clean
   base, each candidate causing exactly its violation and nothing elsewhere, shifted fixtures staying put, every item
   aimable from a standing or crouching spot, and the briefing counts per room and trade. `tests/elm-street.test.ts`
   keeps only Elm Street specifics; `tests/maple-court.test.ts` checks the trade mix, the crouch-only crawlspace and
   hatch, and aiming at a joist from below; `tests/openWalls.test.ts` covers stud lines (never over 16"), members
   inside their wall boxes and clear of the covers, sheathing sides, and the low-ceiling boxes.
12. **M11 Contractor NPC, dialogue, bribes** ✅: pure `src/dialogue/`, a `dialogue` game state, seeded bribe offers.
   Done. **Engine** (`dialogue/types.ts`, `dialogue/engine.ts`): a `DialogueTree` has ordered `entry` rules (the first
   whose conditions hold opens the talk; the last must be unconditional) and nodes with a line (`{name}`, `{company}`,
   `{deflect}`, `{amount}` placeholders) and choices (`next: null` ends the talk). Conditions: `flag`,
   `house-defective`, `progress` (fraction tagged), `bribe-ready`, `not`. Effects set or clear flags, which the Game
   keeps across conversations (`FLAGS`: `met`, `bribe-offered`, `bribe-accepted`, `bribe-declined`,
   `bribe-returned`). `start` / `view` / `choose` are pure; `view` lists only the choices whose conditions hold, and
   `choose` takes that list's index. `validateTree` rejects dangling links, unreachable nodes, nodes with no
   unconditional choice, unknown placeholders, and any node that can't reach an ending through unconditional choices,
   so no conversation can strand the player. **Decision:** the "verdict chosen" condition was dropped; you can't talk
   after submitting. **Rolls** (`dialogue/rolls.ts`, each on its own `streamSeed(seed, salt)` stream so the defect
   roll is unchanged): `rollBribe(seed, defects, greed)`, with chance `bribeChance` = 0.15 + 0.1/defect (4% on a clean
   house, so an envelope isn't proof), capped at 0.8 and scaled by the contractor's `greed`. The amount is
   $200 + $100/defect × 0.8–1.4, rounded to $50, and it's offered once 40–70% of the items are tagged.
   `rollDeflection` picks the item behind "don't bother with the …": a real defect with chance `honesty`, otherwise
   a compliant item they're proud of. **Contractors** (`data/contractors.ts`): Gary (Elm Street; greed 1.2, honesty
   0.7) and Dale (Maple Court; 0.8, 0.55), each with a look, their own lines in the shared `contractorTree` (greet → ask
   / chat / leave; deflection; "again" and "late" re-greetings; the bribe; and, while you hold the envelope, an option
   to hand it back), and an excuse for every violation of their site's trades. **World:** `LevelDef.contractor: {
   pos, rotY }`; the pure `world/npc.ts` gives a 0.5 m square, 1.8 m tall box (a movement collider in `buildLevel`,
   and an aim target `@contractor` with a 5 cm pad). `world/npcMesh.ts` is a blocky figure in a hard hat and hi-vis
   vest that turns to face you when you talk. `Interaction.update` now returns a `Hover` (`item` | `npc` | null).
   **Play:** aiming at the contractor shows "T Talk to Gary". T (or E) opens `ui/dialoguePanel.ts` (game state
   `dialogue`; 1–9 reply, Esc or T walks away and keeps whatever the talk changed). Pointing a tool at the contractor
   gets a complaint. When tagging crosses the bribe threshold, a toast says the contractor "waves you over". Taking the
   envelope means the submit dialog disables FAIL (with a note) until you hand it back. **Scoring:**
   `scoreReport(..., bribe)` takes `{ amount, accepted } | null` (null if never offered); a kept envelope costs
   `POINTS.bribeTaken` (−250) on top of the verdict, `max` is unchanged, and a kept envelope with FAIL throws. The
   report shows the envelope (kept or turned down) and the contractor's excuse under each defect you caught (correct
   or wrong-cite). `?debug=1` adds the bribe roll and the deflection target to the truth box, and `window.game`
   exposes `bribe` and `dialogueFlags`. Career effects of bribes are M12; voice blips and a cash-register sound are
   M13. **Tests:** the engine (conditions, effects, filtering, ending, validation errors), both contractors' trees
   valid and their excuses complete, the shared conversation (deflection, late bribe, take / return / decline, never
   offered twice), the bribe roll (deterministic, likelier with more defects, sane amount and timing), the
   deflection roll, bribe scoring, and a new shared level check: the contractor stands in a room, clear of walls and
   fixtures, and can be aimed at from a reachable standing spot. Their collider is part of every reachability and
   aiming check.
13. **M12 Career mode** ✅: pure `src/career/` (profile, jobs, progress), localStorage, a desk screen.
   Done. **Profile** (`career/profile.ts`): `CareerProfile { version, name, seed, rank, reputation (0–100, start 10),
   cash, jobsDone, history (oldest first, capped at 25), openBribes }`. `parseProfile(text, freshSeed, migrations)`
   runs the `MIGRATIONS` chain (empty: v1 is the first format; tests inject one), then validates every field. Bad
   JSON, any bad field, or an unknown or future version gives a fresh profile. Ranks: Trainee 0 → Inspector 25 →
   Senior 55 → Chief 80 (`RANK_INFO`, with fee multipliers 1 / 1.25 / 1.6 / 2). **Jobs** (`career/jobs.ts`):
   `nextJobs(profile, siteIds, seed = offerSeed(profile))` gives 3 offers seeded by the profile's own `seed` and
   `jobsDone`. Decision: the plan's free `seed` argument defaults to this, so a reload shows the same desk and you
   can't reroll offers. Gating: Maple Court opens at Inspector (`SITE_RANK`), and each rank has its own
   difficulties (`RANK_DIFFICULTIES`: trainee easy/normal, inspector all three, senior and chief normal/hard). No two
   offers share a site and difficulty while another pair is free, and a newly unlocked site is always the first
   offer. Fee = `BASE_PAY` (300/450/650) × site factor (Maple Court 1.15) × rank multiplier × 0.9–1.1, rounded to
   $10. `findOffer` matches a run to a desk offer. **Progress** (`career/progress.ts`): `applyResult(profile, job,
   score, bribe)` returns a new profile with a `JobRecord` appended. Reputation: `GRADE_REP` A +8, B +5, C +2, D −4,
   F −10, with gains × 0.75 / 1 / 1.5 by difficulty, and +2 for a declined envelope (a small addition to the plan).
   The fee is paid × `GRADE_PAY` (A 100% … F 25%). A kept envelope pays its cash now and goes into `openBribes`.
   Each later job rolls a seeded audit per open envelope (`auditFinds`: 20%, on its own stream from the job seed,
   the job number, and the envelope's job). If found: a fine of 2× the envelope (cash floors at 0) and −30
   reputation. After 5 later jobs unfound, it's cleared. Rank follows reputation with hysteresis (`rankFor`): you're
   promoted as far as the reputation reaches and demoted only when more than 8 below your rank's threshold, so an
   audit usually costs a rank. `describeRecord` gives the plain-language lines. `streamSeed` moved to
   `scoring/seed.ts` (still re-exported from `dialogue/rolls.ts`). **Storage** (`career/storage.ts`, key
   `gc-game.career`) is the only impure piece, using try/catch like the mute toggle. **Flow:** the title has a Mode
   row (Quick play / Career, key K, with a one-line career summary). Career opens `ui/careerScreen.ts` at
   `?career=1`: an editable name plate, rank, cash, jobs done, a reputation bar with rank ticks, a warning while
   envelopes are on the books, the last job's record, three job cards (click or 1–3), the history, and Retire
   (confirm, then a fresh profile). Taking a job launches the run with `career=1&site&seed&difficulty` in the URL,
   so it can be replayed by hand; a refresh mid-run lands on the desk with the job still offered. **Decision:** the
   result is filed when the report is scored, not when you click "Back to the office", so leaving the report some
   other way can't dodge a bad grade. `GameOptions.career.file` re-reads the profile and files only if the run is
   still on the desk, which stops double filing (two tabs, say). The career report shows the filed lines and
   replaces the replay/next buttons with "Back to the office". **Tests** (`tests/career.test.ts`, plus
   `runSetup`): profile round-trip, rejection of garbage and of each bad field, future and unmigrated versions, an
   injected migration, and name cleaning; offers deterministic per seed and jobs done, gated by rank, distinct,
   newest site first, paying more by rank, and `findOffer` before and after filing; reputation by grade and
   difficulty, fee by grade, purity, clamping, promotion and demotion thresholds, kept and declined envelopes, audit
   determinism and rate, an audit's fine, reputation, and demotion, the cash floor, the audit window clearing, the
   history cap, and `career=1` URL parsing. **Known gap:** quitting a career run before submitting (back to the
   title, or closing the tab) leaves the job on offer, so you could look over a house and then retry it. A forfeit
   rule can come in M13 if it matters. (Closed in M14.)
14. **M13 Polish + balance** ✅: sounds, Maple Court tuning, per-site seed checks, trade colors, a "v3 later" list.
   Done. **Sounds:** the pure `audio/voice.ts` has `mumble(text, voice)`, which gives one synth blip per syllable
   (`syllables`: vowel groups, dropping a silent final e) with a longer gap between words and a pause after
   punctuation. The pitch wanders by the voice's `spread`, drifts about two semitones down over the line, and rises
   on a question. It is deterministic per line (seeded from a hash of the text) and cut off at `MAX_MUMBLE_SEC`
   (2.4 s). Each `Contractor` has a `voice` (Gary: a quick, bright square wave at 175 Hz; Dale: a slow, flat
   sawtooth at 98 Hz). `Sfx.speak` mumbles each line as the dialogue shows it, cutting off the one before;
   `Sfx.hush` runs when the talk ends. The contractor also mumbles their "Do NOT point that at me" and a "Psst.
   Hey." with the bribe nudge. The moisture meter's placeholder is replaced: `Sfx.moisture(pct)` plays the pins and
   two beeps at `moistureHz(pct)`, which climbs smoothly with the reading (600 Hz at 5% to 2.4 kHz at 35%, clamped)
   with no jump at the 19% limit, so the sound never does the inspector's job. A new `cash` effect (drawer thunk,
   bell, coins) plays the moment the envelope changes hands; handing it back is a paper rustle. **Balance:**
   `LevelDef.tuning` holds per-site, per-difficulty `PresetTuning` (`min`, `max`, `toolWeight`), and
   `presetFor(level, difficulty)` merges it over `DIFFICULTY_PRESETS`. `rollDefects` and the title's
   `difficultyDetail(d, siteId)` (it updates when you change site) use it. Maple Court's framing is mostly tape and
   meter work, so with the shared presets even easy was 58% tool-only defects (Elm Street 26%). It now damps
   `toolWeight` to 0.15 / 0.5 / 1.5, giving about 37% / 66% / 85% (Elm Street 26% / 50% / 70%), and hard tops out at
   7 defects instead of 8. Framing stays about a third to a half of the defects. Changing the tuning changes which
   defects a Maple Court seed rolls, so old Maple Court seeds give different houses. **Seed checks per site:**
   `tests/seed.test.ts` runs the count, mean, and tool-share checks on every site in `SITES` (easy under 45% tool
   work, hard over 60%), plus a check that every trade on the site gets over 10% of the defects at every
   difficulty, `presetFor` merging, and that Maple Court is more tool-heavy than Elm Street at every difficulty but
   by less than 20 points. **Trade colors:** `ui/tradeChip.ts` is a small colored square with the trade's letter
   (F / E / P), in the clipboard badge's colors. It shows before the item's name in the aim prompt (`Hud.setTarget`
   now takes an options object) and on each report row (`ReportRequest.trades`). The clipboard already lists only
   the aimed fixture's trade. **Tests:** `tests/voice.test.ts` (syllables, deterministic mumbles, ordering, pauses,
   pitch drift and question rise, the cut-off, contractor voices, and the meter pitch), the per-site seed checks,
   and the site-aware `difficultyDetail`.

15. **M14 Career forfeits** ✅ (the first v3 item): a taken job is written into the profile, and walking off it is
   a no-show F. Done. **Profile v2:** `CareerProfile.activeJob` (`ActiveJob`: site, seed, difficulty, pay, or
   null) and `JobRecord.noShow`. `MIGRATIONS[1]` upgrades a v1 save (no job in progress, `noShow: false` on every
   record), the first real migration. **Progress:** `startJob(profile, offer)` sets the job in progress (unchanged
   if one is already set); `applyResult` clears it; `forfeitJob(profile)` files it as a no-show: grade F, `GRADE_REP.F`
   reputation, no fee, no envelope, and the job number used up, so the desk moves on and audits on earlier
   envelopes still roll. `isActiveJob(profile, run)` matches site, seed, and difficulty. **Flow:** taking a job
   saves `startJob` before launching. Filing now checks `isActiveJob` instead of `findOffer` (still exported), so a
   job filed or forfeited in another tab isn't filed twice. With a job in progress, the desk shows only "Resume" (key
   1: the same seeded house, tags start over) and "Walk away" (confirm, then a no-show). A refresh mid-run still lands
   on the desk, which now offers the resume. The title's career summary adds "job in progress". No-shows show as
   "no-show" in place of points on the last-job box and in the history. **Decision:** a resume is free (the house
   is the same one you signed for, so there's nothing to gain), and a no-show costs the same reputation as an F
   rather than more. **Known gap:** the desk shows each offer's seed, so you could scout one in quick play before
   taking it. Hiding the seed (or salting career houses) would close that if it matters. **Tests**
   (`tests/career.test.ts`): v1 → v2 migration, round-trip and rejection of a bad job in progress or a missing
   `noShow`, `startJob` only once, `isActiveJob`, filing clears the job, a forfeit's grade, fee, reputation, and
   cash, a new desk after a forfeit, and audits rolling on forfeits.

16. **M15 Access doors** ✅: the sink cabinets, the panel, and the water heater's burner open with **F**, and the
   flashlight can't see behind them while they're shut. Done. **Pure:** `inspection/access.ts` has `ACCESS` (sink:
   "cabinet", panel: "panel door", water heater: "burner cover", with their verbs), `accessPrompt(kind, open)` for the
   HUD ("F Open cabinet" / "F Close cabinet"), `closedMessage`, and `AccessLog` (the open ids, like `ReadingLog`).
   `ToolContext.open` is new, and the flashlight refuses on a closed access fixture ("Open the cabinet first (F).").
   `observe(state, open)` adds a "Cabinet open" line. `core/anim.ts` has `approach`, `lerp`, `clamp01`, `pulse`,
   and two easings. **Meshes:** `createFixture` returns `{ object, access }`, where `access` is an `AccessRig`
   (`world/fixtures/rig.ts`: movers that turn by `dRotY` or slide by `dPos` from their built pose, plus an optional
   `glow`). The sink is now a hollow cabinet with two doors that swing 90° (100° hit the wall beside the Elm Street
   vanity). Inside, built to the state: a P-trap into the wall or an S-trap through the floor, the vent stub, an AAV
   behind a glued panel, or no vent, the cleanout plug, the dishwasher hose (high loop, air gap on the counter, or
   along the cabinet floor), and the supply stops, with the red handle on the side that feeds hot. The panel's door
   swings 110° on its left hinge onto 20 breakers with their conductors: breaker 7 gets two under one terminal when
   double-tapped, and breaker 12's cable jacket is white (14 AWG) or yellow. The directory card is inside the door.
   The water heater's cover slides off to the floor beside it, showing a blue flame (unlit material, so hover
   tinting leaves it alone) that flickers while it's off. Sizes, hitboxes, and colliders are unchanged.
   **Runtime:** `world/accessAnimator.ts` eases each rig over 0.4 s. `Game` owns the log and the animator, toggles
   on F (with a "Nothing to open" toast elsewhere), and passes `open` to the tools and `observe`. New sounds:
   `door-open`, `door-close`, `cover`. **Tests:** `tests/access.test.ts` (kinds, prompts, the log, observe lines,
   rigs only on access kinds, sink, panel, and water heater interiors named by state), `tests/anim.test.ts`, the
   flashlight refusing when shut, and a shared level check that every open door and cover clears walls and other
   fixtures.

17. **M16 Held tools** ✅: the equipped tool is a model in the lower right that animates. Done. **Pure:**
   `player/viewAnim.ts` has `ViewPose` (an offset from rest plus the tape's `extend` and a `lit` flag),
   `useAnim(tool, t)` over `USE_DURATION`, `nopeAnim`, `equipPose(k)`, `bob`/`bobPhase` (one sway every two strides,
   scaled by `BOB_AMP` per gait), `bladeLength(distance)` (clamped to `MAX_BLADE`), `plateau`, `addPoses`, and
   `testerLights(wiring)`, which reads like a real tester's chart (correct: the two ambers; open ground: the middle;
   hot/neutral reversed: red and the middle). Each curve starts and ends at rest, so they stack without snapping.
   The tape runs its blade out toward the aimed item and zips back. The tester and the moisture meter jab in, light
   up while they read, and pull back. The level is set down, rocks, and settles while its bubble slides. The
   flashlight nods with the click. A refused use shakes. **Thin:** `world/toolModels.ts` builds each tool from
   boxes and cylinders (the tester is drawn 1.5× so its lights read at arm's length). `player/ViewModel.ts` keeps
   them in a scene of their own with its own lights, follows the camera, and draws after the world over a cleared
   depth buffer (`renderer.autoClear` is off), so a tool never clips into a wall. Switching tools lowers the old one
   before raising the new one. `Hover` now carries the item's `distance` for the tape. The tool stays in hand
   behind the clipboard and the dialogue, and hides when paused, on the briefing, and on the report.
   **Tests:** `tests/viewAnim.test.ts` (every curve at rest at both ends and nearly so just inside them, poses kept
   within reach, the tape fully out once, lit only mid-read, the nope shake, equip, sway only while moving, blade
   clamping, `plateau`, `addPoses`, and the tester chart).

18. **M17 Working light switches** ✅: F flips a light switch, and the room's ceiling light goes off and on with it,
   unless the switch isn't connected. Done. **Data:** `SwitchProps` gains `load` (`'light'`, the default, or
   `'disposal'` for Elm Street's disposal switch) and `connected`. A new violation, `E-SWITCH` (UIC 210.70, after
   NEC 210.70(A)(1), visual), is seeded with `connected: false` on every room light switch, and Maple Court gets a
   bedroom light switch so it can seed it too (each contractor has an excuse). **Pure:** `inspection/switches.ts`
   has `switchedRoom` (the room the switch faces into, via `roomOf`; null for a disposal), `switchPrompt`, and
   `SwitchBoard`, which tracks toggles, lit rooms, and which switches were tried. Everything starts on; a
   disconnected switch's light is fed some other way, so it stays lit whatever the toggle says. `observe` takes a
   `flipped` flag: before a try the clipboard says "Not tried yet", after it says whether the light followed.
   **Thin:** each room's light gets a flush-mount lamp whose lens glows while it's on (not on open-framed sites);
   `setRoomLight` hides the point light and dims the lens. The lever pivots at the plate's center (`setToggle`).
   `Game` routes F on a switch to the board before the access doors, plays a new `switch` snap (and `disposal`
   grind), and toasts when nothing changes. **Tests:** `tests/switches.test.ts` (rooms per switch, one switch per
   room, the board's flips, prompts, observe lines, the lever) and `E-SWITCH` in the truth tests.

19. **M18 Re-inspections** ✅: a career house you correctly fail comes back for a follow-up visit, where the
   contractor claims to have fixed everything you cited. Done. **Pure** (`career/reinspect.ts`): a `Revisit
   { fromJob, claims }` holds the item ids claimed fixed after each earlier visit (`visitOf` = claims + 1, up to
   `MAX_VISITS` = 3). `claimsAfter(result, revisit)` books a follow-up only after a FAIL on a defective house, before
   the last visit, and claims only the items scored **correct**: a wrong-cite means the contractor "fixed" the wrong
   thing, and missed defects were never on the list, so both stay. `houseFor(level, run, revisit, honesty)` rebuilds
   the house: `rollDefects`, then each round of claims on its own stream (`streamSeed(seed, FIX_SALT + k)`). A claimed
   fix is real with `fixChance` = 0.35 + 0.5 × honesty (Gary 0.70, Dale 0.63); otherwise it's **botched** into
   another of the item's own candidate defects (chance 0.35, when it has one) or left **untouched**. Unclaimed items
   don't change, and no item gets two defects, so truth stays exact (a test checks the placed truth on every site).
   Nothing but the claim lists is saved. The follow-up pays `REINSPECT_PAY` (60%) of the visit before it, and
   `rollSeedFor` gives each visit its own envelope and deflection rolls. **Profile v3:** `ActiveJob.revisit`
   (null on a first visit), `CareerProfile.followUp` (an `ActiveJob` with `revisit` set), and `JobRecord.visit` /
   `followUp`. `MIGRATIONS[2]` gives v2 saves none. Filing books the follow-up, and `startFollowUp` takes it.
   **Decision:** it's on the next desk only. Taking another job (`startJob`) passes it up, and so does a no-show.
   `isActiveJob` also matches the visit. **Dialogue:** a `reinspection` condition and a `{claims}` placeholder; on
   a follow-up the first talk opens on `claim` ("All {claims} things on your list? Fixed."), with a `claimPush`
   answer. The bribe still comes first when it's ready. **UI:** the desk shows the follow-up as card 1 ("Re-inspection
   · visit N · k to re-check"; dashed), and Resume and the history show the visit too. The work order lists the
   items to re-check. The clipboard notes "Cited last visit. Gary says it's fixed." Each claimed item on the report
   says whether it was really fixed, never touched, or botched (and into what). `?debug=1` lists the claim
   outcomes. **Tests:** `tests/reinspect.test.ts` (claims gating and the visit cap, fees, roll seeds, `houseFor`
   determinism, outcomes matching the defects, botches only into the item's candidates, the fix rate against
   `fixChance`, a third visit built on the second, and placed truth on every site); career tests for the v2 → v3
   migration, booking, passing up, `startFollowUp`, chaining to the cap with its fees, and rejecting a bad revisit;
   the `reinspection` condition and every contractor's claim opener; and the briefing's re-check list.

20. **M19 Rendering performance** ✅: cheaper pixels, fewer draw calls, and no shader switches mid-run. Done.
   **Readout:** `?debug=1` shows fps, frame time, draw calls, triangles, shader count, pixel ratio, and the GPU name
   (top left; averaging is the pure `core/frameStats.ts`). **Resolution:** the pure `core/quality.ts` caps the pixel
   ratio at 1.5 (was 2) and steps down 1.25 → 1 → 0.75 while the average frame is over 22 ms, never climbing back.
   **Decision:** if frames are still slow at the bottom and less than 10% quicker than at the start, pixels aren't
   the limit (slow CPU, or a capped frame rate), so it restores the starting ratio; the gain is judged over the whole
   ladder because vsync can hide one step's saving. **Lights:** room lights and the flashlight are dimmed to
   intensity 0 instead of hidden, since changing the visible light count makes three.js switch every material's
   shader. World and tool shaders compile at startup. **Draw calls:** `world/mergeMeshes.ts` merges sibling meshes
   that share a material (named meshes, movers, and glows are left alone); at the spawn view Elm Street went from
   240 to 150 and Maple Court from 131 to 53. **Possible next step:** `MeshLambertMaterial` for weak GPUs, if the
   readout still shows a GPU limit.

### v3 later
- **Art:** GLTF models for fixtures, the contractor, and props (the meshes still build from boxes).
- **More sites:** a commercial tenant fit-out, a multi-unit building, a renovation with mixed old and new work, and
  more trades (HVAC, roofing, insulation and energy code).
- **Stairs and levels with gravity:** multi-story houses, stair rules (rise, run, headroom, guards), and a real
  vertical controller instead of a flat floor with low ceilings.
- **More dialogue:** contractors who react to what you've tagged, and voices with per-emotion pitch.
- **Balance tooling:** a debug page that shows each site's tool share, trade mix, and bribe odds per difficulty,
  instead of reading them from tests.

## Verification
- `npm test`: Vitest covers `scoring.ts` (correct, wrong-cite, false-flag, miss, and verdict cases), `seed.ts`
  (the same seed gives the same defects; the difficulty count is respected), and the tool reading functions.
- `npm run build` must type-check cleanly.
- Manual check with `npm run dev` at each milestone: walk around without passing through walls, hover and
  inspect an item, use each tool on a known-defective item, tag the items, submit, and confirm the report matches
  the seeded truth. Use a fixed debug seed (for example `?seed=1&debug=1` showing the truth overlay) to check
  this quickly.
