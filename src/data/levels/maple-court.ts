import type { CandidateDefect, InspectableDef, LevelDef } from '../../world/levelTypes';

// 27 Maple Court: a new build at rough-in. Plan view (x → right, z → down), meters:
//
//   z=0 +-------------------+----[win]----------+----[win]------+
//       |                   |   (sink)          |               |
//       |  Garage (spawn)   |                   |    Bedroom    |
//       |                   |    Great Room     ]               |
//       |                   |                   +---------------+ z=4
//       |                   ]                   ]     Bath      |
//   z=7 +-------[win]-------+-------[hatch]-----+---------------+
//                           |    Crawlspace     |
//   z=9.5                   +-------------------+
//      x=0                 x=6                x=12             x=16
//
// The walls are open framing (`openWalls`): you see through the studs, but the colliders stay solid. The crawlspace
// is walled in concrete with a 1.45 m ceiling, so you crouch through the low hatch and stay crouched inside (the
// space above a low ceiling is solid; see `lowCeilingBoxes`).
//
// Walls are bare 2x4 framing (3-1/2", about 0.09 m), 8 ft tall, so a stud bay fills a wall top to bottom.
// Inspectable stud bays and headers sit on a wall face and the wall framing behind them isn't drawn.
// Layout rules the base layout keeps (tests check these): every wall with receptacles below 30" meets the spacing
// rule, and receptacles within 6 ft of a sink in the same room are GFCI protected.

const IN = 0.0254;
const FACE = 0.045; // half the wall thickness
const WALL_H = 2.44; // 8 ft
const DOOR = { width: 36 * IN, height: 80 * IN } as const;
/** Bottom of a general wall receptacle (≈ 12"). */
const LOW = 0.3;
/** Bottom of a counter-height receptacle (≈ 41"). */
const COUNTER = 1.05;
/** Crawlspace ceiling: the underside of the subfloor. */
const CRAWL_CEILING = 1.45;
const JOIST_DEPTH_IN = 9.25;

// Shared defect lists.
const WIRING: CandidateDefect[] = [
  { violation: 'E-POLARITY', apply: { wiring: 'reversed' } },
  { violation: 'E-OPEN-GROUND', apply: { wiring: 'open-ground' } },
];
const PLATE: CandidateDefect = { violation: 'E-COVER-PLATE', apply: { coverPlate: false } };
const NO_GFCI: CandidateDefect = { violation: 'E-GFCI', apply: { gfci: false } };
/** Bottom of a light switch (center ≈ 50"). */
const SWITCH = 1.2;
const wet = (moisturePct: number): CandidateDefect => ({ violation: 'F-WET-LUMBER', apply: { moisturePct } });

/** A 4 ft stud bay on a wall face; `pos` is the bay's back-center at the floor. */
const studBay = (
  id: string,
  name: string,
  x: number,
  z: number,
  rotY: number,
  candidateDefects: CandidateDefect[],
): InspectableDef => ({ id, name, fixture: 'stud-bay', transform: { pos: { x, y: 0, z }, rotY }, candidateDefects });

/** A header over an opening of `spanIn` inches whose top is `top` meters up. */
const header = (
  id: string,
  name: string,
  pos: { x: number; z: number },
  top: number,
  rotY: number,
  props: { spanIn: number; depthIn: number },
  candidateDefects: CandidateDefect[],
): InspectableDef => ({
  id,
  name,
  fixture: 'header',
  transform: { pos: { x: pos.x, y: top, z: pos.z }, rotY },
  props,
  candidateDefects,
});

/** A floor joist under the great room, seen from the crawlspace. Spans x, centered at x = 9. */
const joist = (id: string, name: string, z: number, candidateDefects: CandidateDefect[]): InspectableDef => ({
  id,
  name,
  fixture: 'joist',
  transform: { pos: { x: 9, y: CRAWL_CEILING - JOIST_DEPTH_IN * IN, z } },
  candidateDefects,
});

const wallOutlet = (id: string, name: string, x: number, z: number, rotY: number): InspectableDef => ({
  id,
  name,
  fixture: 'outlet',
  transform: { pos: { x, y: LOW, z }, rotY },
  candidateDefects: [...WIRING, PLATE],
});

const garage: InspectableDef[] = [
  {
    id: 'garage-water-heater',
    name: 'Water heater',
    fixture: 'water-heater',
    transform: { pos: { x: 1, y: 0, z: FACE } },
    candidateDefects: [
      { violation: 'P-TPR-DISCHARGE', apply: { tprEndHeightIn: 24 } },
      { violation: 'P-TPR-DISCHARGE', apply: { tprEndThreaded: true } },
    ],
  },
  {
    id: 'garage-laundry-sink',
    name: 'Laundry sink rough-in',
    fixture: 'sink',
    transform: { pos: { x: 2.4, y: 0, z: FACE } },
    candidateDefects: [
      { violation: 'P-NO-VENT', apply: { vent: 'none' } },
      { violation: 'P-CLEANOUT', apply: { cleanout: false } },
      { violation: 'P-DRAIN-SLOPE', apply: { drainSlopeInPerFt: 0.125 } },
    ],
  },
  {
    id: 'garage-panel',
    name: 'Main panel',
    fixture: 'panel',
    transform: { pos: { x: FACE, y: 1.2, z: 3 }, rotY: 90 },
    candidateDefects: [
      { violation: 'E-DOUBLE-TAP', apply: { doubleTap: true } },
      { violation: 'E-PANEL-LABEL', apply: { labeled: false } },
      { violation: 'E-WIRE-GAUGE', apply: { undersizedWire: true } },
    ],
  },
  studBay('garage-stud-bay', 'Garage wall framing', 6 - FACE, 2, -90, [
    { violation: 'F-STUD-SPACING', apply: { spacingIn: 24 } },
    { violation: 'F-BORE-NOTCH', apply: { holeDiaIn: 2.5, nailPlate: true } },
    wet(24),
  ]),
  header('garage-window-header', 'Garage window header', { x: 3, z: 7 - FACE }, 2.1, 180, { spanIn: 72, depthIn: 9.25 }, [
    { violation: 'F-HEADER', apply: { depthIn: 7.25 } },
    wet(22),
  ]),
  wallOutlet('garage-outlet-west', 'Garage receptacle (west)', 1.5, 7 - FACE, 180),
  {
    ...wallOutlet('garage-outlet-east', 'Garage receptacle (east)', 4.5, 7 - FACE, 180),
    // Slid 24" west, it ends up 6' 9" from the east corner (over 6 ft), while the gap to the west receptacle
    // shrinks to about 7' 10", so only this one breaks the rule.
    candidateDefects: [...WIRING, PLATE, { violation: 'E-SPACING', apply: { shiftIn: 24 } }],
  },
];

const greatRoom: InspectableDef[] = [
  {
    id: 'great-kitchen-sink',
    name: 'Kitchen sink rough-in',
    fixture: 'sink',
    transform: { pos: { x: 9, y: 0, z: FACE } },
    props: { dishwasher: 'high-loop' },
    candidateDefects: [
      { violation: 'P-DRAIN-SLOPE', apply: { drainSlopeInPerFt: -0.125 } },
      { violation: 'P-DW-AIRGAP', apply: { dishwasher: 'no-loop' } },
      { violation: 'P-S-TRAP', apply: { trap: 's' } },
      { violation: 'P-SUPPLY-REVERSED', apply: { supplies: 'reversed' } },
      { violation: 'P-NO-VENT', apply: { vent: 'aav-inaccessible' } },
    ],
  },
  {
    id: 'great-counter-outlet-left',
    name: 'Counter receptacle (left of sink)',
    fixture: 'outlet',
    transform: { pos: { x: 7.9, y: COUNTER, z: FACE } },
    props: { gfci: true },
    candidateDefects: [NO_GFCI, { violation: 'E-OPEN-GROUND', apply: { wiring: 'open-ground' } }],
  },
  {
    id: 'great-counter-outlet-right',
    name: 'Counter receptacle (right of sink)',
    fixture: 'outlet',
    transform: { pos: { x: 10.1, y: COUNTER, z: FACE } },
    props: { gfci: true },
    candidateDefects: [NO_GFCI, { violation: 'E-POLARITY', apply: { wiring: 'reversed' } }, PLATE],
  },
  header('great-window-header', 'Kitchen window header', { x: 9, z: FACE }, 2.0, 0, { spanIn: 60, depthIn: 7.25 }, [
    { violation: 'F-HEADER', apply: { depthIn: 5.5 } },
    wet(23),
  ]),
  header('great-door-header', 'Garage door header', { x: 6 + FACE, z: 5.5 }, DOOR.height, 90, { spanIn: 36, depthIn: 5.5 }, [
    { violation: 'F-HEADER', apply: { depthIn: 3.5 } },
    wet(21),
  ]),
  studBay('great-stud-bay', 'Great room wall framing', 12 - FACE, 3.75, -90, [
    { violation: 'F-NAIL-PLATE', apply: { holeOffsetIn: 1 } },
    { violation: 'F-BORE-NOTCH', apply: { notchDepthIn: 1.25 } },
    { violation: 'F-FIRE-BLOCK', apply: { fireBlock: false } },
  ]),
];

const bedroom: InspectableDef[] = [
  wallOutlet('bedroom-outlet-north', 'Bedroom receptacle (north)', 16 - FACE, 1.2, -90),
  wallOutlet('bedroom-outlet-south', 'Bedroom receptacle (south)', 16 - FACE, 2.8, -90),
  {
    id: 'bedroom-switch',
    name: 'Bedroom light switch',
    fixture: 'switch',
    // Just inside the door, on the latch side.
    transform: { pos: { x: 12 + FACE, y: SWITCH, z: 2.8 }, rotY: 90 },
    candidateDefects: [PLATE, { violation: 'E-SWITCH', apply: { connected: false } }],
  },
  studBay('bedroom-stud-bay', 'Bedroom wall framing', 14, 4 - FACE, 180, [
    { violation: 'F-STUD-SPACING', apply: { spacingIn: 19.2 } },
    { violation: 'F-NAIL-PLATE', apply: { holeOffsetIn: -1 } },
    { violation: 'F-FIRE-BLOCK', apply: { fireBlock: false } },
  ]),
  header('bedroom-window-header', 'Bedroom window header', { x: 14, z: FACE }, 2.1, 0, { spanIn: 48, depthIn: 7.25 }, [
    { violation: 'F-HEADER', apply: { depthIn: 5.5 } },
  ]),
];

const bath: InspectableDef[] = [
  {
    id: 'bath-vanity',
    name: 'Vanity rough-in',
    fixture: 'sink',
    transform: { pos: { x: 13.2, y: 0, z: 4 + FACE } },
    candidateDefects: [
      { violation: 'P-NO-VENT', apply: { vent: 'none' } },
      { violation: 'P-S-TRAP', apply: { trap: 's' } },
      { violation: 'P-CLEANOUT', apply: { cleanout: false } },
      { violation: 'P-SUPPLY-REVERSED', apply: { supplies: 'reversed' } },
    ],
  },
  { id: 'bath-toilet', name: 'Toilet', fixture: 'toilet', transform: { pos: { x: 14.8, y: 0, z: 4 + FACE } } },
  {
    id: 'bath-outlet',
    name: 'Bathroom receptacle',
    fixture: 'outlet',
    transform: { pos: { x: 12 + FACE, y: COUNTER, z: 4.5 }, rotY: 90 },
    props: { gfci: true },
    candidateDefects: [NO_GFCI, { violation: 'E-POLARITY', apply: { wiring: 'reversed' } }],
  },
  {
    id: 'bath-fan-jbox',
    name: 'Exhaust fan junction box',
    fixture: 'junction-box',
    transform: { pos: { x: 16 - FACE, y: 2.1, z: 6.4 }, rotY: -90 },
    candidateDefects: [{ violation: 'E-JBOX-COVER', apply: { cover: false } }],
  },
  studBay('bath-stud-bay', 'Bathroom wall framing', 16 - FACE, 5.2, -90, [
    { violation: 'F-BORE-NOTCH', apply: { holeDiaIn: 2.5, nailPlate: true } },
    { violation: 'F-NAIL-PLATE', apply: { holeOffsetIn: 1 } },
    wet(27),
  ]),
];

const crawlspace: InspectableDef[] = [
  joist('crawl-joist-north', 'Floor joist (north)', 7.7, [
    { violation: 'F-JOIST-CUT', apply: { notchDepthIn: 1.25, notchAtIn: 72 } },
    wet(30),
  ]),
  joist('crawl-joist-middle', 'Floor joist (middle)', 8.25, [
    { violation: 'F-JOIST-CUT', apply: { holeDiaIn: 4, holeAtIn: 30 } },
    { violation: 'F-JOIST-CUT', apply: { notchDepthIn: 2, notchAtIn: 12 } },
  ]),
  joist('crawl-joist-south', 'Floor joist (south)', 8.8, [
    { violation: 'F-JOIST-CUT', apply: { holeDiaIn: 1.5, holeOffsetIn: 3, holeAtIn: 30 } },
    wet(26),
  ]),
];

const STEM = 0x9a968e; // concrete

export const mapleCourt: LevelDef = {
  id: 'maple-court',
  name: '27 Maple Court',
  blurb: 'New build at rough-in: open stud walls, framing, and pipes. Bring knee pads.',
  trades: ['framing', 'electrical', 'plumbing'],
  spawn: { pos: { x: 3, z: 4.5 }, yawDeg: 0 },
  wallHeight: WALL_H,
  wallThickness: 2 * FACE,
  wallColor: 0xd9b98a,
  openWalls: true,
  rooms: [
    { id: 'garage', name: 'Garage', min: { x: 0, z: 0 }, max: { x: 6, z: 7 }, floorColor: 0x9a9893 },
    { id: 'great-room', name: 'Great Room', min: { x: 6, z: 0 }, max: { x: 12, z: 7 }, floorColor: 0xa48a64 },
    { id: 'bedroom', name: 'Bedroom', min: { x: 12, z: 0 }, max: { x: 16, z: 4 }, floorColor: 0xa48a64 },
    { id: 'bathroom', name: 'Bathroom', min: { x: 12, z: 4 }, max: { x: 16, z: 7 }, floorColor: 0xa48a64 },
    {
      id: 'crawlspace',
      name: 'Crawlspace',
      min: { x: 6, z: 7 },
      max: { x: 12, z: 9.5 },
      floorColor: 0x6b5a45,
      ceilingHeight: CRAWL_CEILING,
    },
  ],
  walls: [
    // Exterior
    {
      from: { x: 0, z: 0 },
      to: { x: 16, z: 0 },
      openings: [
        { offset: 9, width: 60 * IN, height: 1.0, sill: 1.0 }, // kitchen window
        { offset: 14, width: 48 * IN, height: 1.2, sill: 0.9 }, // bedroom window
      ],
    },
    { from: { x: 0, z: 0 }, to: { x: 0, z: 7 } },
    { from: { x: 16, z: 0 }, to: { x: 16, z: 7 } },
    { from: { x: 0, z: 7 }, to: { x: 6, z: 7 }, openings: [{ offset: 3, width: 72 * IN, height: 1.2, sill: 0.9 }] },
    { from: { x: 12, z: 7 }, to: { x: 16, z: 7 } },
    // Crawlspace stem walls, with the low access hatch from the great room.
    { from: { x: 6, z: 7 }, to: { x: 12, z: 7 }, solid: true, color: STEM, openings: [{ offset: 3, width: 0.9, height: 1.25 }] },
    { from: { x: 6, z: 7 }, to: { x: 6, z: 9.5 }, solid: true, color: STEM },
    { from: { x: 12, z: 7 }, to: { x: 12, z: 9.5 }, solid: true, color: STEM },
    { from: { x: 6, z: 9.5 }, to: { x: 12, z: 9.5 }, solid: true, color: STEM },
    // Interior
    { from: { x: 6, z: 0 }, to: { x: 6, z: 7 }, openings: [{ offset: 5.5, ...DOOR }] }, // garage
    {
      from: { x: 12, z: 0 },
      to: { x: 12, z: 7 },
      openings: [
        { offset: 2, ...DOOR }, // bedroom
        { offset: 5.5, ...DOOR }, // bathroom
      ],
    },
    { from: { x: 12, z: 4 }, to: { x: 16, z: 4 } },
  ],
  inspectables: [...garage, ...greatRoom, ...bedroom, ...bath, ...crawlspace],
  briefing: {
    permit: 'BP-2026-1187',
    contractor: 'Sawdust & Sons Homebuilders',
    scope:
      'Rough-in inspection of a new single-story home before the walls are closed: framing (studs, headers, and the ' +
      'floor joists over the crawlspace), electrical rough-in, and plumbing rough-in.',
    contractorNote:
      'Lumber got a little rained on last week but it dried out fine, mostly. Crawlspace hatch is off the great ' +
      "room, mind your head. Drywall crew shows up Monday, so let's keep this quick. Dale",
  },
  // Dale stands in the great room, facing the garage door.
  contractor: { pos: { x: 10.6, z: 4.2 }, rotY: -90 },
  // Most framing defects need the tape or the meter, so the plain presets made even easy mostly tool work (58%).
  // Damping the tool weight brings that to about 37% / 66% / 85%, still a step above Elm Street; hard tops out at
  // seven defects, because nearly all of them are hidden.
  tuning: {
    easy: { toolWeight: 0.15 },
    normal: { toolWeight: 0.5 },
    hard: { toolWeight: 1.5, max: 7 },
  },
};
