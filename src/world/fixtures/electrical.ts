import * as THREE from 'three';
import { FIXTURE_SPECS } from './specs';
import { block, mat } from './parts';

/** Duplex receptacle: cover plate with two faces. */
export function outlet(): THREE.Group {
  const { w, h, d } = FIXTURE_SPECS.outlet.size;
  const g = new THREE.Group();
  g.add(block(w, h, d * 0.5, -w / 2, 0, 0, mat(0xf3f0e8, 0.4)));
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
export function lightSwitch(): THREE.Group {
  const { w, h, d } = FIXTURE_SPECS.switch.size;
  const g = new THREE.Group();
  g.add(block(w, h, d * 0.5, -w / 2, 0, 0, mat(0xf3f0e8, 0.4)));
  const toggle = block(0.012, 0.03, 0.014, -0.006, h / 2 - 0.005, d * 0.5, mat(0xe9e4d6, 0.5));
  toggle.rotation.x = -0.35;
  g.add(toggle);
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
