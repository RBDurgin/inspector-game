import type { CandidateDefect, InspectableDef, LevelDef } from '../../world/levelTypes';

// 1432 Elm Street: a single-story remodel. Plan view (x → right, z → down), meters:
//
//   z=0 +-------[win]---+---------+---------+
//       |               |         |         |
//       |    Kitchen    |  Bath   | Utility |
//       |               |         |         |
//   z=5 +------ ---------+--- ----+---- ----+
//       |           Hall (spawn)            |
//   z=7 +----[win]-------------[win]--------+
//      x=0             x=5      x=7.5      x=10
//
// Inspectables: `pos` is the back-center of each fixture at its base, sitting on a wall's inner face
// (walls are 0.15 m thick, so faces are 0.075 m off the wall line).
//
// Base props are code-compliant (tests check this); each run's seed activates some `candidateDefects`.
// Layout rules the base layout must keep (tests check these too):
// - Every wall with receptacles below 30" meets the spacing rule: ≤ 6 ft to each corner, ≤ 12 ft between them.
//   (A seeded `shiftIn` can break it; positions then come from `inspection/placement.ts`.)
// - Receptacles within 6 ft of a sink in the same room are GFCI protected in the base props.

const DOOR = { width: 0.9, height: 2.05 } as const;
const FACE = 0.075; // half the wall thickness
/** Bottom of a general wall receptacle (≈ 12"). */
const LOW = 0.3;
/** Bottom of a counter-height receptacle or a bath/laundry receptacle (≈ 41"). */
const COUNTER = 1.05;
/** Bottom of a light switch (center ≈ 50"). */
const SWITCH = 1.2;

// Shared defect lists.
const WIRING: CandidateDefect[] = [
  { violation: 'E-POLARITY', apply: { wiring: 'reversed' } },
  { violation: 'E-OPEN-GROUND', apply: { wiring: 'open-ground' } },
];
const PLATE: CandidateDefect = { violation: 'E-COVER-PLATE', apply: { coverPlate: false } };
const NO_GFCI: CandidateDefect = { violation: 'E-GFCI', apply: { gfci: false } };
const JBOX: CandidateDefect = { violation: 'E-JBOX-COVER', apply: { cover: false } };
const DEAD_SWITCH: CandidateDefect = { violation: 'E-SWITCH', apply: { connected: false } };

/** A general-purpose wall receptacle. */
const wallOutlet = (id: string, name: string, x: number, z: number, rotY: number): InspectableDef => ({
  id,
  name,
  fixture: 'outlet',
  transform: { pos: { x, y: LOW, z }, rotY },
  candidateDefects: [...WIRING, PLATE],
});

const lightSwitch = (id: string, name: string, x: number, z: number, rotY: number): InspectableDef => ({
  id,
  name,
  fixture: 'switch',
  transform: { pos: { x, y: SWITCH, z }, rotY },
  candidateDefects: [PLATE, DEAD_SWITCH],
});

const kitchen: InspectableDef[] = [
  {
    id: 'kitchen-sink',
    name: 'Kitchen sink',
    fixture: 'sink',
    transform: { pos: { x: 2.5, y: 0, z: FACE } },
    props: { dishwasher: 'high-loop' },
    candidateDefects: [
      { violation: 'P-DRAIN-SLOPE', apply: { drainSlopeInPerFt: -0.125 } },
      { violation: 'P-DRAIN-SLOPE', apply: { drainSlopeInPerFt: 0.0625 } },
      { violation: 'P-DW-AIRGAP', apply: { dishwasher: 'no-loop' } },
      { violation: 'P-S-TRAP', apply: { trap: 's' } },
      { violation: 'P-SUPPLY-REVERSED', apply: { supplies: 'reversed' } },
    ],
  },
  {
    id: 'kitchen-counter-outlet',
    name: 'Counter receptacle (left of sink)',
    fixture: 'outlet',
    transform: { pos: { x: 1.5, y: COUNTER, z: FACE } },
    props: { gfci: true },
    candidateDefects: [NO_GFCI, { violation: 'E-OPEN-GROUND', apply: { wiring: 'open-ground' } }],
  },
  {
    id: 'kitchen-counter-outlet-right',
    name: 'Counter receptacle (right of sink)',
    fixture: 'outlet',
    transform: { pos: { x: 3.7, y: COUNTER, z: FACE } },
    props: { gfci: true },
    candidateDefects: [NO_GFCI, { violation: 'E-POLARITY', apply: { wiring: 'reversed' } }, PLATE],
  },
  {
    id: 'kitchen-disposal-switch',
    name: 'Disposal switch',
    fixture: 'switch',
    transform: { pos: { x: 3.4, y: SWITCH, z: FACE } },
    props: { load: 'disposal' },
    candidateDefects: [PLATE],
  },
  {
    id: 'kitchen-hood-jbox',
    name: 'Range hood junction box',
    fixture: 'junction-box',
    transform: { pos: { x: 4.3, y: 2.1, z: FACE } },
    candidateDefects: [JBOX],
  },
  wallOutlet('kitchen-wall-outlet-north', 'Kitchen west receptacle (north)', FACE, 1.2, 90),
  wallOutlet('kitchen-wall-outlet-south', 'Kitchen west receptacle (south)', FACE, 3.6, 90),
  wallOutlet('kitchen-fridge-outlet', 'Refrigerator receptacle', 5 - FACE, 1.4, -90),
  wallOutlet('kitchen-east-outlet', 'Kitchen east receptacle', 5 - FACE, 3.6, -90),
  lightSwitch('kitchen-switch', 'Kitchen light switch', 1.8, 5 - FACE, 180),
];

const bathroom: InspectableDef[] = [
  {
    id: 'bath-vanity',
    name: 'Bathroom vanity',
    fixture: 'sink',
    transform: { pos: { x: 5.6, y: 0, z: FACE } },
    candidateDefects: [
      { violation: 'P-NO-VENT', apply: { vent: 'aav-inaccessible' } },
      { violation: 'P-NO-VENT', apply: { vent: 'none' } },
      { violation: 'P-S-TRAP', apply: { trap: 's' } },
      { violation: 'P-CLEANOUT', apply: { cleanout: false } },
      { violation: 'P-SUPPLY-REVERSED', apply: { supplies: 'reversed' } },
    ],
  },
  { id: 'bath-toilet', name: 'Toilet', fixture: 'toilet', transform: { pos: { x: 6.9, y: 0, z: FACE } } },
  {
    id: 'bath-outlet',
    name: 'Bathroom receptacle',
    fixture: 'outlet',
    transform: { pos: { x: 5 + FACE, y: COUNTER, z: 0.9 }, rotY: 90 },
    props: { gfci: true },
    candidateDefects: [{ violation: 'E-POLARITY', apply: { wiring: 'reversed' } }, NO_GFCI, PLATE],
  },
  lightSwitch('bath-switch', 'Bathroom light switch', 6.95, 5 - FACE, 180),
  {
    id: 'bath-fan-jbox',
    name: 'Exhaust fan junction box',
    fixture: 'junction-box',
    transform: { pos: { x: 7.5 - FACE, y: 2.2, z: 2.5 }, rotY: -90 },
    candidateDefects: [JBOX],
  },
];

const utility: InspectableDef[] = [
  {
    id: 'utility-panel',
    name: 'Main panel',
    fixture: 'panel',
    transform: { pos: { x: 10 - FACE, y: 1.2, z: 2.2 }, rotY: -90 },
    candidateDefects: [
      { violation: 'E-DOUBLE-TAP', apply: { doubleTap: true } },
      { violation: 'E-PANEL-LABEL', apply: { labeled: false } },
      { violation: 'E-WIRE-GAUGE', apply: { undersizedWire: true } },
    ],
  },
  {
    id: 'utility-water-heater',
    name: 'Water heater',
    fixture: 'water-heater',
    transform: { pos: { x: 8.2, y: 0, z: FACE } },
    candidateDefects: [
      { violation: 'P-TPR-DISCHARGE', apply: { tprEndHeightIn: 18 } },
      { violation: 'P-TPR-DISCHARGE', apply: { tprEndThreaded: true } },
    ],
  },
  {
    id: 'utility-laundry-sink',
    name: 'Laundry sink',
    fixture: 'sink',
    transform: { pos: { x: 9.35, y: 0, z: FACE } },
    candidateDefects: [
      { violation: 'P-DRAIN-SLOPE', apply: { drainSlopeInPerFt: 0.125 } },
      { violation: 'P-NO-VENT', apply: { vent: 'none' } },
      { violation: 'P-CLEANOUT', apply: { cleanout: false } },
      { violation: 'P-S-TRAP', apply: { trap: 's' } },
    ],
  },
  {
    id: 'utility-washer-outlet',
    name: 'Washer receptacle',
    fixture: 'outlet',
    transform: { pos: { x: 7.5 + FACE, y: COUNTER, z: 1.6 }, rotY: 90 },
    props: { gfci: true },
    candidateDefects: [NO_GFCI, ...WIRING],
  },
  {
    id: 'utility-jbox',
    name: 'Ceiling-line junction box',
    fixture: 'junction-box',
    transform: { pos: { x: 7.5 + FACE, y: 2.25, z: 3.5 }, rotY: 90 },
    candidateDefects: [JBOX],
  },
  lightSwitch('utility-switch', 'Utility light switch', 9.5, 5 - FACE, 180),
];

const hall: InspectableDef[] = [
  wallOutlet('hall-outlet-west', 'Hall receptacle (west)', 1.5, 7 - FACE, 180),
  wallOutlet('hall-outlet-middle', 'Hall receptacle (middle)', 5, 7 - FACE, 180),
  {
    ...wallOutlet('hall-outlet-east', 'Hall receptacle (east)', 8.5, 7 - FACE, 180),
    // Slid 24" west (to the viewer's right), it ends up 6' 8" from the east corner: over the 6 ft limit, while the
    // gap to the middle receptacle shrinks to about 9' 6", so only this receptacle breaks the rule.
    candidateDefects: [...WIRING, PLATE, { violation: 'E-SPACING', apply: { shiftIn: 24 } }],
  },
  lightSwitch('hall-switch', 'Hall light switch', FACE, 6.3, 90),
];

export const elmStreet: LevelDef = {
  id: 'elm-street',
  name: '1432 Elm Street',
  blurb: 'Finished remodel: kitchen, bath, and utility room. Final inspection.',
  trades: ['electrical', 'plumbing'],
  spawn: { pos: { x: 2.5, z: 6.2 }, yawDeg: 0 },
  wallHeight: 2.7,
  wallThickness: 0.15,
  wallColor: 0xe8e4da,
  rooms: [
    { id: 'kitchen', name: 'Kitchen', min: { x: 0, z: 0 }, max: { x: 5, z: 5 }, floorColor: 0xb9a98c },
    { id: 'bathroom', name: 'Bathroom', min: { x: 5, z: 0 }, max: { x: 7.5, z: 5 }, floorColor: 0xc9d3d6 },
    { id: 'utility', name: 'Utility Room', min: { x: 7.5, z: 0 }, max: { x: 10, z: 5 }, floorColor: 0x8a8a86 },
    { id: 'hall', name: 'Hall', min: { x: 0, z: 5 }, max: { x: 10, z: 7 }, floorColor: 0x8b6a4a },
  ],
  walls: [
    // Exterior
    {
      from: { x: 0, z: 0 },
      to: { x: 10, z: 0 },
      openings: [{ offset: 2.5, width: 1.4, height: 1.1, sill: 1.0 }], // kitchen window
    },
    {
      from: { x: 0, z: 7 },
      to: { x: 10, z: 7 },
      openings: [
        { offset: 3, width: 1.2, height: 1.2, sill: 0.9 },
        { offset: 7.5, width: 1.2, height: 1.2, sill: 0.9 },
      ],
    },
    { from: { x: 0, z: 0 }, to: { x: 0, z: 7 } },
    { from: { x: 10, z: 0 }, to: { x: 10, z: 7 } },
    // Interior
    {
      from: { x: 0, z: 5 },
      to: { x: 10, z: 5 },
      openings: [
        { offset: 2.5, ...DOOR }, // kitchen
        { offset: 6.25, width: 0.8, height: DOOR.height }, // bathroom
        { offset: 8.75, ...DOOR }, // utility
      ],
    },
    { from: { x: 5, z: 0 }, to: { x: 5, z: 5 } },
    { from: { x: 7.5, z: 0 }, to: { x: 7.5, z: 5 } },
  ],
  inspectables: [...kitchen, ...bathroom, ...utility, ...hall],
  briefing: {
    permit: 'BP-2026-0413',
    contractor: "Gary's Quality-ish Renovations",
    scope:
      'Final inspection of a kitchen, bathroom, and utility room remodel: new electrical (receptacles, switches, ' +
      'boxes, panel) and new plumbing (sinks, toilet, water heater). The hall got new receptacles too.',
    contractorNote:
      "Everything's to code, I promise. The guy who did the panel was my nephew, but he watched a lot of videos. " +
      'Gary',
  },
  // Gary waits in the kitchen, by the west wall, facing the doorway.
  contractor: { pos: { x: 1.0, z: 3.6 }, rotY: 45 },
};
