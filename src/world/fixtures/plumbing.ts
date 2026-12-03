import * as THREE from 'three';
import { FIXTURE_SPECS } from './specs';
import { block, cylinder, mat, uBend, xRod, zRod } from './parts';
import type { FixtureMesh, Mover } from './rig';
import type { SinkProps, WaterHeaterProps } from '../../inspection/props';
import { M_PER_IN } from '../../inspection/tools/units';

const PVC = () => mat(0xe9e7df, 0.45);
const CHROME = () => mat(0xc9ced3, 0.2, 0.9);
const HOSE = () => mat(0x2e2f31, 0.8);

const DEG = Math.PI / 180;
/** How far each cabinet door swings out: square to the cabinet, so one beside a wall clears it. */
const DOOR_SWING = 90 * DEG;

/** Trap, tailpiece, and cleanout. The trap's wall-side end is at (0, ARM_Y, ARM_Z). */
const PIPE_R = 0.02;
const TAIL_Z = 0.33;
const BEND_R = 0.04;
const BEND_Y = 0.46;
const ARM_Y = 0.52;
const ARM_Z = TAIL_Z - 2 * BEND_R;

function trap(props: SinkProps, ceil: number, floor: number): THREE.Group {
  const g = new THREE.Group();
  g.name = `trap:${props.trap}`;
  const pvc = PVC();
  g.add(cylinder(PIPE_R, ceil - BEND_Y, 0, BEND_Y, TAIL_Z, pvc, 12)); // tailpiece
  g.add(uBend(BEND_R, PIPE_R, 0, BEND_Y, TAIL_Z - BEND_R, pvc));
  if (props.trap === 'p') {
    // Up to the arm, then level into the wall.
    g.add(cylinder(PIPE_R, ARM_Y - BEND_Y, 0, BEND_Y, ARM_Z, pvc, 12));
    g.add(zRod(PIPE_R, ARM_Z, 0, ARM_Y, 0, pvc));
    g.add(zRod(PIPE_R * 1.8, 0.012, 0, ARM_Y, 0.012, CHROME())); // escutcheon
  } else {
    // Up, over an inverted bend, and straight down through the cabinet floor.
    const top = ARM_Y + 0.04;
    g.add(cylinder(PIPE_R, top - BEND_Y, 0, BEND_Y, ARM_Z, pvc, 12));
    g.add(uBend(BEND_R, PIPE_R, 0, top, ARM_Z - BEND_R, pvc, true));
    g.add(cylinder(PIPE_R, top - floor, 0, floor, ARM_Z - 2 * BEND_R, pvc, 12));
  }
  if (props.cleanout) {
    const plug = cylinder(PIPE_R * 0.8, 0.02, 0, BEND_Y - BEND_R - PIPE_R - 0.018, TAIL_Z - BEND_R, mat(0xb08d3a, 0.4, 0.8), 6);
    plug.name = 'cleanout';
    g.add(plug);
  }
  return g;
}

function vent(props: SinkProps, ceil: number, back: number): THREE.Group {
  const g = new THREE.Group();
  g.name = `vent:${props.vent === 'aav-inaccessible' ? 'aav' : props.vent}`;
  const pvc = PVC();
  if (props.vent === 'ok') {
    // A vent stub rising from the trap arm into the wall cavity.
    g.add(cylinder(PIPE_R, ceil - ARM_Y, -0.1, ARM_Y, back + PIPE_R, pvc, 12));
    g.add(xRod(PIPE_R, 0.1, -0.1, ARM_Y, back + PIPE_R, pvc));
  } else if (props.vent === 'aav-inaccessible') {
    // An air admittance valve on a stub, sealed in behind a glued-on panel.
    g.add(cylinder(PIPE_R, 0.12, -0.2, ARM_Y, back + 0.04, pvc, 12));
    g.add(cylinder(0.035, 0.06, -0.2, ARM_Y + 0.12, back + 0.04, mat(0x6f7378, 0.6), 16));
    g.add(block(0.24, 0.34, 0.012, -0.32, ARM_Y - 0.08, back + 0.09, mat(0x6b4f35, 0.75)));
  }
  return g;
}

function dishwasherHose(props: SinkProps, w: number, h: number, ceil: number, floor: number): THREE.Group {
  const g = new THREE.Group();
  g.name = `dw:${props.dishwasher}`;
  if (props.dishwasher === 'none') return g;
  const hose = HOSE();
  const r = 0.009;
  const sideX = w / 2 - 0.06;
  const z = 0.22;
  const inletY = ARM_Y + 0.12; // the hose joins the tailpiece's side inlet here
  const inletX = PIPE_R + 0.004;
  switch (props.dishwasher) {
    case 'high-loop': {
      const loopY = ceil - 0.04;
      g.add(cylinder(r, loopY - floor, sideX, floor, z, hose, 8));
      g.add(xRod(r, sideX - inletX, inletX, loopY, z, hose));
      g.add(cylinder(r, loopY - inletY, inletX, inletY, z, hose, 8));
      break;
    }
    case 'air-gap': {
      // Up through the counter to the chrome air gap, then back down to the inlet.
      g.add(cylinder(r, ceil - floor, sideX, floor, 0.12, hose, 8));
      g.add(cylinder(0.022, 0.06, sideX, h, 0.12, CHROME(), 16));
      g.add(xRod(r, sideX - inletX, inletX, ceil - 0.04, z, hose));
      g.add(cylinder(r, ceil - 0.04 - inletY, inletX, inletY, z, hose, 8));
      break;
    }
    case 'no-loop':
      // Along the cabinet floor and straight up into the inlet.
      g.add(xRod(r, sideX - inletX, inletX, floor + r, z, hose));
      g.add(cylinder(r, inletY - floor, inletX, floor, z, hose, 8));
      break;
  }
  return g;
}

/** Shutoff valves and risers; the red (hot) handle sits on the side that feeds the faucet's hot. */
function supplies(props: SinkProps, ceil: number, back: number): THREE.Group {
  const g = new THREE.Group();
  g.name = `supplies:${props.supplies}`;
  const chrome = CHROME();
  const hotX = props.supplies === 'ok' ? -0.14 : 0.14;
  for (const x of [-0.14, 0.14]) {
    g.add(zRod(0.009, 0.05, x, 0.3, back, chrome));
    g.add(cylinder(0.005, ceil - 0.3, x, 0.3, back + 0.05, chrome, 8));
    g.add(block(0.03, 0.012, 0.018, x - 0.015, 0.33, back + 0.03, mat(x === hotX ? 0xc0392b : 0x2e6fb5, 0.5)));
  }
  return g;
}

/**
 * Base cabinet with a countertop, a basin, and a faucet. Used for the kitchen sink and the bath vanity. The two
 * doors swing open (F) on the drain, vent, dishwasher hose, and supplies, all built to the item's state.
 */
export function sink(props: SinkProps): FixtureMesh {
  const { w, h, d } = FIXTURE_SPECS.sink.size;
  const g = new THREE.Group();
  const top = 0.04;
  const ch = h - top; // cabinet box height
  const cd = d - 0.02; // the doors close against this face
  const t = 0.018; // panel thickness
  const kick = 0.09;
  const rail = 0.06;
  const wood = mat(0x7a5b3e, 0.7);
  const inside = mat(0x4a3826, 0.85);
  g.add(block(t, ch, cd, -w / 2, 0, 0, wood)); // left side
  g.add(block(t, ch, cd, w / 2 - t, 0, 0, wood)); // right side
  g.add(block(w - 2 * t, ch, t, -w / 2 + t, 0, 0, inside)); // back
  g.add(block(w - 2 * t, kick, cd, -w / 2 + t, 0, 0, wood)); // toe kick and floor
  g.add(block(w - 2 * t, rail, t, -w / 2 + t, ch - rail, cd - t, wood)); // top rail
  g.add(block(w, top, d, -w / 2, ch, 0, mat(0xd8d4cc, 0.35)));
  g.add(block(w * 0.55, 0.005, d * 0.55, -w * 0.275, h, d * 0.3, mat(0xb8bcc0, 0.25, 0.7))); // basin
  const chrome = CHROME();
  g.add(cylinder(0.015, 0.22, 0, h, d * 0.17, chrome, 12));
  g.add(block(0.03, 0.025, 0.14, -0.015, h + 0.2, d * 0.17, chrome));

  g.add(trap(props, ch, kick), vent(props, ch, t), dishwasherHose(props, w, h, ch, kick), supplies(props, ch, t));

  // Two doors hinged at the outer edges, swinging out toward the room.
  const gap = 0.004;
  // The doors meet in the middle with a hairline seam, so the white tailpiece doesn't show between them.
  const doorW = (w - 2 * t) / 2 - 0.0008;
  const doorH = ch - rail - kick - 2 * gap;
  const movers: Mover[] = [];
  for (const side of [-1, 1] as const) {
    const pivot = new THREE.Group();
    pivot.name = side < 0 ? 'door:left' : 'door:right';
    pivot.position.set(side * (w / 2 - t), kick + gap, cd);
    // Each door runs inward from its hinge.
    const x0 = side < 0 ? 0 : -doorW;
    pivot.add(block(doorW, doorH, t, x0, 0, 0, wood));
    pivot.add(block(0.012, 0.1, 0.02, side < 0 ? doorW - 0.04 : -doorW + 0.028, doorH - 0.16, t, chrome)); // pull
    g.add(pivot);
    // A positive turn about +Y swings a door that runs toward -x out to +z, so the right door turns positive.
    movers.push({ node: pivot, dRotY: side * DOOR_SWING });
  }
  return { object: g, access: { movers } };
}

export function toilet(): THREE.Group {
  const { w, h } = FIXTURE_SPECS.toilet.size;
  const g = new THREE.Group();
  const china = mat(0xf7f7f4, 0.25);
  g.add(block(w, 0.38, 0.2, -w / 2, h - 0.38, 0, china)); // tank
  g.add(block(w * 0.9, 0.03, 0.22, -w * 0.45, h, -0.01, china)); // tank lid
  g.add(cylinder(0.12, 0.25, 0, 0, 0.42, china)); // pedestal
  const bowl = cylinder(0.19, 0.17, 0, 0.25, 0.45, china);
  bowl.scale.set(1, 1, 1.3);
  g.add(bowl);
  const seat = cylinder(0.2, 0.02, 0, 0.42, 0.45, mat(0xffffff, 0.3));
  seat.scale.set(1, 1, 1.3);
  g.add(seat);
  return g;
}

/**
 * Tank water heater with supply pipes, a TPR valve, and its discharge pipe running down the front-right. A cover
 * plate at the base comes off (F) to show the burner's flame.
 */
export function waterHeater(props: WaterHeaterProps): FixtureMesh {
  const { w, h, d } = FIXTURE_SPECS['water-heater'].size;
  const g = new THREE.Group();
  const r = w / 2 - 0.01;
  g.add(cylinder(r, h - 0.1, 0, 0, d / 2, mat(0xe3e1da, 0.5, 0.1), 32));
  const copper = mat(0xb87333, 0.35, 0.8);
  g.add(cylinder(0.012, 0.1, -0.1, h - 0.1, d / 2, copper, 10));
  g.add(cylinder(0.012, 0.1, 0.1, h - 0.1, d / 2, copper, 10));
  // TPR valve on the tank's front-right shoulder (45°), with the discharge pipe dropping just outside the tank.
  const valveY = h - 0.35;
  const off = r * Math.SQRT1_2;
  g.add(block(0.04, 0.04, 0.04, off - 0.02, valveY, d / 2 + off - 0.02, mat(0xb5a642, 0.4, 0.8)));
  const px = off + 0.015;
  const pz = d / 2 + off + 0.015;
  const endY = Math.max(0.01, props.tprEndHeightIn * M_PER_IN);
  if (endY < valveY) g.add(cylinder(0.011, valveY - endY, px, endY, pz, copper, 10));
  if (props.tprEndThreaded) g.add(cylinder(0.014, 0.025, px, endY, pz, mat(0x8a6a2a, 0.5, 0.8), 10));

  // Burner port on the front of the tank, its flame, and the cover over both.
  const front = d / 2 + r;
  g.add(block(0.12, 0.1, 0.012, -0.06, 0.05, front - 0.005, mat(0x111111, 0.9)));
  // Unlit, so it glows in the dark port, and so hover highlighting (which tints lit materials) leaves it alone.
  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.022, 0.055, 12),
    new THREE.MeshBasicMaterial({ color: 0x4f8dff, transparent: true, opacity: 0.85 }),
  );
  flame.name = 'flame';
  flame.scale.z = 0.15;
  flame.position.set(0, 0.085, front + 0.007);
  g.add(flame);
  const cover = block(0.14, 0.12, 0.006, -0.07, 0.04, front + 0.0105, mat(0xb9b7b0, 0.45, 0.4));
  cover.name = 'burner-cover';
  g.add(cover);
  // The cover comes off and leans against the floor beside the tank.
  return { object: g, access: { movers: [{ node: cover, dPos: { x: 0.2, y: -0.04, z: 0.12 } }], glow: flame } };
}
