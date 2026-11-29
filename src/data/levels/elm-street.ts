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
// Props marked "M4 demo defect" are fixed defects so every tool has something to find. M5 moves them into
// seeded `candidateDefects` and leaves the base props compliant. Note the kitchen's west wall receptacle is
// more than 6 ft from both corners, so it breaks the spacing rule by layout alone; M6 re-lays the kitchen.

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
      props: { dishwasher: 'high-loop', drainSlopeInPerFt: -0.125 }, // M4 demo defect: reversed slope
    },
    {
      id: 'kitchen-counter-outlet',
      name: 'Counter receptacle',
      fixture: 'outlet',
      transform: { pos: { x: 1.5, y: 1.05, z: FACE } },
      props: { gfci: true },
    },
    {
      id: 'kitchen-wall-outlet',
      name: 'Wall receptacle',
      fixture: 'outlet',
      transform: { pos: { x: FACE, y: 0.3, z: 3 }, rotY: 90 },
    },
    {
      id: 'kitchen-switch',
      name: 'Kitchen light switch',
      fixture: 'switch',
      transform: { pos: { x: 1.8, y: 1.2, z: 5 - FACE }, rotY: 180 },
      props: { coverPlate: false }, // M4 demo defect
    },
    // Bathroom
    { id: 'bath-vanity', name: 'Bathroom vanity', fixture: 'sink', transform: { pos: { x: 5.6, y: 0, z: FACE } } },
    { id: 'bath-toilet', name: 'Toilet', fixture: 'toilet', transform: { pos: { x: 6.9, y: 0, z: FACE } } },
    {
      id: 'bath-outlet',
      name: 'Bathroom receptacle',
      fixture: 'outlet',
      transform: { pos: { x: 5 + FACE, y: 1.05, z: 0.9 }, rotY: 90 },
      props: { gfci: true, wiring: 'reversed' }, // M4 demo defect: reversed polarity
    },
    // Utility
    {
      id: 'utility-panel',
      name: 'Main panel',
      fixture: 'panel',
      transform: { pos: { x: 10 - FACE, y: 1.2, z: 2 }, rotY: -90 },
      props: { doubleTap: true }, // M4 demo defect
    },
    {
      id: 'utility-water-heater',
      name: 'Water heater',
      fixture: 'water-heater',
      transform: { pos: { x: 8.2, y: 0, z: FACE } },
      props: { tprEndHeightIn: 18 }, // M4 demo defect: ends too high
    },
  ],
};
