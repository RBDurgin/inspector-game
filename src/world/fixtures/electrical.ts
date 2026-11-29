import * as THREE from 'three';
import { FIXTURE_SPECS } from './specs';
import { block, mat } from './parts';
import type { JunctionBoxProps, OutletProps, SwitchProps } from '../../inspection/props';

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

/** Single-pole toggle switch. */
export function lightSwitch(props: SwitchProps): THREE.Group {
  const { w, h, d } = FIXTURE_SPECS.switch.size;
  const g = new THREE.Group();
  plateOrOpenBox(g, w, h, d, props.coverPlate);
  const toggle = block(0.012, 0.03, 0.014, -0.006, h / 2 - 0.005, d * 0.5, mat(0xe9e4d6, 0.5));
  toggle.rotation.x = -0.35;
  g.add(toggle);
  return g;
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

/** Load center: grey enclosure with a hinged door and a latch. */
export function panel(): THREE.Group {
  const { w, h, d } = FIXTURE_SPECS.panel.size;
  const g = new THREE.Group();
  const steel = mat(0x8d9399, 0.45, 0.6);
  g.add(block(w, h, d - 0.01, -w / 2, 0, 0, steel));
  g.add(block(w - 0.03, h - 0.03, 0.01, -w / 2 + 0.015, 0.015, d - 0.01, mat(0x9aa0a6, 0.4, 0.6)));
  g.add(block(0.02, 0.06, 0.012, w / 2 - 0.06, h / 2 - 0.03, d, mat(0x333333, 0.5, 0.4)));
  return g;
}
