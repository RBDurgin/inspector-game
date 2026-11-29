import type { LevelDef } from '../../world/levelTypes';

// 1432 Elm Street: a single-story blockout. Plan view (x → right, z → down), meters:
//
//   z=0 +---------------+---------+---------+
//       |               |         |         |
//       |    Kitchen    |  Bath   | Utility |
//       |               |         |         |
//   z=5 +------ ---------+--- ----+---- ----+
//       |           Hall (spawn)            |
//   z=7 +-----------------------------------+
//      x=0             x=5      x=7.5      x=10
//
// Inspectables: `pos` is the back-center of each fixture at its base, sitting on a wall's inner face
// (walls are 0.15 m thick, so faces are 0.075 m off the wall line). M6 fills in the full set (~25).
//
// Base props are code-compliant (tests check this); each run's seed activates some `candidateDefects`. The kitchen's
// west wall has two receptacles so it meets the 6 ft spacing rule.

const DOOR = { width: 0.9, height: 2.05 } as const;
const FACE = 0.075; // half the wall thickness

export const elmStreet: LevelDef = {
  id: 'elm-street',
  name: '1432 Elm Street',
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
  inspectables: [
    // Kitchen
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
      name: 'Counter receptacle',
      fixture: 'outlet',
      transform: { pos: { x: 1.5, y: 1.05, z: FACE } },
      props: { gfci: true },
      candidateDefects: [
        { violation: 'E-GFCI', apply: { gfci: false } },
        { violation: 'E-OPEN-GROUND', apply: { wiring: 'open-ground' } },
      ],
    },
    {
      id: 'kitchen-wall-outlet-north',
      name: 'Wall receptacle (north)',
      fixture: 'outlet',
      transform: { pos: { x: FACE, y: 0.3, z: 1.2 }, rotY: 90 },
      candidateDefects: [
        { violation: 'E-POLARITY', apply: { wiring: 'reversed' } },
        { violation: 'E-COVER-PLATE', apply: { coverPlate: false } },
      ],
    },
    {
      id: 'kitchen-wall-outlet-south',
      name: 'Wall receptacle (south)',
      fixture: 'outlet',
      transform: { pos: { x: FACE, y: 0.3, z: 3.6 }, rotY: 90 },
      candidateDefects: [
        { violation: 'E-OPEN-GROUND', apply: { wiring: 'open-ground' } },
        { violation: 'E-POLARITY', apply: { wiring: 'reversed' } },
      ],
    },
    {
      id: 'kitchen-switch',
      name: 'Kitchen light switch',
      fixture: 'switch',
      transform: { pos: { x: 1.8, y: 1.2, z: 5 - FACE }, rotY: 180 },
      candidateDefects: [{ violation: 'E-COVER-PLATE', apply: { coverPlate: false } }],
    },
    // Bathroom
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
      ],
    },
    { id: 'bath-toilet', name: 'Toilet', fixture: 'toilet', transform: { pos: { x: 6.9, y: 0, z: FACE } } },
    {
      id: 'bath-outlet',
      name: 'Bathroom receptacle',
      fixture: 'outlet',
      transform: { pos: { x: 5 + FACE, y: 1.05, z: 0.9 }, rotY: 90 },
      props: { gfci: true },
      candidateDefects: [
        { violation: 'E-POLARITY', apply: { wiring: 'reversed' } },
        { violation: 'E-GFCI', apply: { gfci: false } },
      ],
    },
    // Utility
    {
      id: 'utility-panel',
      name: 'Main panel',
      fixture: 'panel',
      transform: { pos: { x: 10 - FACE, y: 1.2, z: 2 }, rotY: -90 },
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
  ],
};
