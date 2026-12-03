import * as THREE from 'three';
import { FIXTURE_SPECS } from './specs';
import { block, mat, xRod } from './parts';
import type { FixtureMesh } from './rig';
import type { JunctionBoxProps, OutletProps, PanelProps, SwitchProps } from '../../inspection/props';

/** The cover plate, or (when it's missing) the open box with the device yoke and terminal screws showing. */
function plateOrOpenBox(g: THREE.Group, w: number, h: number, d: number, coverPlate: boolean): void {
  if (coverPlate) {
    g.add(block(w, h, d * 0.5, -w / 2, 0, 0, mat(0xf3f0e8, 0.4)));
    return;
  }
  g.add(block(w * 0.8, h * 0.95, d * 0.2, -w * 0.4, h * 0.025, 0, mat(0x3a3d40, 0.7, 0.3))); // box opening
  g.add(block(0.04, h, d * 0.45, -0.02, 0, 0, mat(0xb0b4b8, 0.4, 0.7))); // yoke
  const brass = mat(0xc8a23a, 0.35, 0.8);
  for (const x of [-0.026, 0.02]) g.add(block(0.006, 0.006, d * 0.6, x, h / 2 - 0.003, 0, brass));
}

/** Duplex receptacle: cover plate with two faces. */
export function outlet(props: OutletProps): THREE.Group {
  const { w, h, d } = FIXTURE_SPECS.outlet.size;
  const g = new THREE.Group();
  plateOrOpenBox(g, w, h, d, props.coverPlate);
  const face = mat(0xe9e4d6, 0.5);
  const slot = mat(0x222222, 0.8);
  for (const y of [h * 0.28, h * 0.72]) {
    g.add(block(0.034, 0.03, d * 0.5, -0.017, y - 0.015, d * 0.5, face));
    g.add(block(0.004, 0.012, 0.002, -0.009, y - 0.004, d, slot));
    g.add(block(0.004, 0.012, 0.002, 0.005, y - 0.004, d, slot));
  }
  return g;
}

/** The switch's lever pivot is named this; `setToggle` flips it. */
export const TOGGLE_NODE = 'toggle';
/** The lever's tilt, in radians: negative tips it up. */
const TOGGLE_TILT = 0.45;

/** Single-pole toggle switch. Its lever pivots at the plate's center (`setToggle`); it's built up (on). */
export function lightSwitch(props: SwitchProps): THREE.Group {
  const { w, h, d } = FIXTURE_SPECS.switch.size;
  const g = new THREE.Group();
  plateOrOpenBox(g, w, h, d, props.coverPlate);
  const pivot = new THREE.Group();
  pivot.name = TOGGLE_NODE;
  pivot.position.set(0, h / 2, d * 0.5);
  pivot.add(block(0.011, 0.008, 0.022, -0.0055, -0.004, 0, mat(0xe9e4d6, 0.5)));
  g.add(pivot);
  setToggle(g, true);
  return g;
}

/** Points a switch's lever up (on) or down. */
export function setToggle(fixture: THREE.Object3D, up: boolean): void {
  const pivot = fixture.getObjectByName(TOGGLE_NODE);
  if (pivot) pivot.rotation.x = up ? -TOGGLE_TILT : TOGGLE_TILT;
}

/** Square steel junction box. With its blank cover on it's a plain plate; without, the splices hang out. */
export function junctionBox(props: JunctionBoxProps): THREE.Group {
  const { w, h, d } = FIXTURE_SPECS['junction-box'].size;
  const g = new THREE.Group();
  const steel = mat(0x9aa0a6, 0.45, 0.6);
  // Four sides of the box.
  const t = 0.006;
  const sideD = d - 0.006;
  g.add(block(w, t, sideD, -w / 2, 0, 0, steel));
  g.add(block(w, t, sideD, -w / 2, h - t, 0, steel));
  g.add(block(t, h, sideD, -w / 2, 0, 0, steel));
  g.add(block(t, h, sideD, w / 2 - t, 0, 0, steel));
  g.add(block(w, h, 0.004, -w / 2, 0, 0, mat(0x55595e, 0.6, 0.4))); // back
  if (props.cover) {
    g.add(block(w, h, 0.006, -w / 2, 0, sideD, mat(0xa8aeb4, 0.4, 0.6)));
    const screw = mat(0x6c7076, 0.4, 0.8);
    for (const [x, y] of [[-w / 2 + 0.012, 0.012], [w / 2 - 0.02, h - 0.02]] as const) {
      g.add(block(0.008, 0.008, 0.003, x, y, d, screw));
    }
    return g;
  }
  // Open box: wire nuts (orange, yellow) on short conductors reaching the front edge.
  const nuts = [0xe07a1f, 0xe8c822, 0xe07a1f];
  nuts.forEach((c, i) => {
    const x = -0.03 + i * 0.03;
    const wire = block(0.005, 0.005, 0.03, x - 0.0025, h * 0.45, 0.006, mat(i === 1 ? 0xf2f2f2 : 0x1c1c1c, 0.6));
    g.add(wire);
    const nut = block(0.014, 0.014, 0.022, x - 0.007, h * 0.45 - 0.0045, 0.03, mat(c, 0.5));
    g.add(nut);
  });
  g.add(block(0.004, 0.004, 0.04, 0.03, h * 0.2, 0.012, mat(0xb87333, 0.35, 0.8))); // bare ground
  return g;
}

const DOOR_SWING = (110 * Math.PI) / 180;
/** Breakers per column; odd numbers run down the left, even down the right. */
const ROWS = 10;
/** The breaker whose terminal gets a second conductor (`doubleTap`). */
export const DOUBLE_TAP_BREAKER = 7;
/** The 20 A breaker whose cable is checked for gauge (`undersizedWire`). */
export const GAUGE_BREAKER = 12;

/**
 * Load center: grey enclosure with a hinged door. Behind the door (F) are two columns of breakers with their
 * conductors, built to the panel's state, and the circuit directory card is on the inside of the door.
 */
export function panel(props: PanelProps): FixtureMesh {
  const { w, h, d } = FIXTURE_SPECS.panel.size;
  const g = new THREE.Group();
  const steel = mat(0x8d9399, 0.45, 0.6);
  const t = 0.008;
  const tub = d - 0.012;
  // The tub: back and four sides, open at the front.
  g.add(block(w, h, t, -w / 2, 0, 0, mat(0x5e646a, 0.6, 0.4)));
  g.add(block(t, h, tub, -w / 2, 0, 0, steel));
  g.add(block(t, h, tub, w / 2 - t, 0, 0, steel));
  g.add(block(w - 2 * t, t, tub, -w / 2 + t, 0, 0, steel));
  g.add(block(w - 2 * t, t, tub, -w / 2 + t, h - t, 0, steel));

  // Bus bar, main breaker, then the branch breakers and their conductors.
  const face = 0.07; // breaker faces sit this far out from the back
  g.add(block(0.03, h - 0.2, 0.02, -0.015, 0.06, t, mat(0xc0a060, 0.35, 0.8)));
  g.add(block(0.15, 0.07, face - t, -0.075, h - 0.11, t, mat(0x2b2b2b, 0.5)));
  const black = mat(0x151515, 0.6);
  const wireR = 0.0035;
  for (let n = 1; n <= ROWS * 2; n++) {
    const left = n % 2 === 1;
    const row = Math.floor((n - 1) / 2);
    const y = h - 0.17 - row * 0.05;
    const x0 = left ? -0.075 : 0.015;
    const b = block(0.06, 0.04, face - t, x0, y - 0.02, t, mat(0x262626, 0.5));
    b.name = `breaker${n}`;
    g.add(b);
    // The breaker's conductor leaves its outer terminal toward the side of the tub.
    const termX = left ? x0 : x0 + 0.06;
    const len = w / 2 - t - 0.02 - Math.abs(termX);
    const startX = left ? termX - len : termX;
    const wire = new THREE.Group();
    if (n === GAUGE_BREAKER) {
      wire.name = `breaker${n}:${props.undersizedWire ? 'white' : 'yellow'}`;
      wire.add(xRod(wireR, len, startX, y, face - 0.02, black));
      // The cable's jacket where it comes into the tub.
      const jacket = mat(props.undersizedWire ? 0xf2f0ea : 0xe6c229, 0.6);
      wire.add(xRod(wireR * 2.2, 0.05, left ? startX : startX + len - 0.05, y, face - 0.02, jacket));
    } else if (n === DOUBLE_TAP_BREAKER && props.doubleTap) {
      wire.name = `breaker${n}:double`;
      for (const dy of [-0.006, 0.006]) wire.add(xRod(wireR, len, startX, y + dy, face - 0.02, black));
    } else {
      wire.name = `breaker${n}:single`;
      wire.add(xRod(wireR, len, startX, y, face - 0.02, black));
    }
    g.add(wire);
  }

  // The door, hinged on the left edge.
  const door = new THREE.Group();
  door.name = 'door:panel';
  door.position.set(-w / 2, 0, d);
  door.add(block(w - 0.004, h - 0.02, 0.01, 0.002, 0.01, -0.012, mat(0x9aa0a6, 0.4, 0.6)));
  door.add(block(0.02, 0.06, 0.012, w - 0.06, h / 2 - 0.03, -0.002, mat(0x333333, 0.5, 0.4))); // latch
  // Directory card on the inside face, filled in or blank.
  door.add(block(0.22, 0.3, 0.002, (w - 0.22) / 2, h / 2 - 0.15, -0.014, mat(0xf4f1e6, 0.8)));
  if (props.labeled) {
    const ink = mat(0x2a3a6a, 0.8);
    for (let i = 0; i < 9; i++) {
      door.add(block(0.08 + ((i * 37) % 5) * 0.012, 0.004, 0.001, (w - 0.2) / 2, h / 2 + 0.12 - i * 0.03, -0.015, ink));
    }
  }
  g.add(door);
  return { object: g, access: { movers: [{ node: door, dRotY: -DOOR_SWING }] } };
}
