import * as THREE from 'three';
import { FIXTURE_SPECS } from './specs';
import { block, cylinder, mat } from './parts';
import type { WaterHeaterProps } from '../../inspection/props';
import { M_PER_IN } from '../../inspection/tools/units';

/** Base cabinet with a countertop, a basin, and a faucet. Used for the kitchen sink and the bath vanity. */
export function sink(): THREE.Group {
  const { w, h, d } = FIXTURE_SPECS.sink.size;
  const g = new THREE.Group();
  const top = 0.04;
  g.add(block(w, h - top, d - 0.02, -w / 2, 0, 0, mat(0x7a5b3e, 0.7)));
  g.add(block(0.01, h * 0.6, 0.005, -0.005, 0.12, d - 0.02, mat(0x5c432c, 0.7))); // door seam
  g.add(block(w, top, d, -w / 2, h - top, 0, mat(0xd8d4cc, 0.35)));
  g.add(block(w * 0.55, 0.005, d * 0.55, -w * 0.275, h, d * 0.3, mat(0xb8bcc0, 0.25, 0.7))); // basin
  const chrome = mat(0xc9ced3, 0.2, 0.9);
  g.add(cylinder(0.015, 0.22, 0, h, d * 0.17, chrome, 12));
  g.add(block(0.03, 0.025, 0.14, -0.015, h + 0.2, d * 0.17, chrome));
  return g;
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

/** Tank water heater with supply pipes, a TPR valve, and its discharge pipe running down the front-right. */
export function waterHeater(props: WaterHeaterProps): THREE.Group {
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
  return g;
}
