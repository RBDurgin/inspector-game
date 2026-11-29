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
// Fixtures and inspectables arrive in M2+ and the full level in M6.

const DOOR = { width: 0.9, height: 2.05 } as const;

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
};
