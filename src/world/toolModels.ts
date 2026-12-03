// Primitive models of the inspector's tools, held in first person. Each is built in its own frame: the camera looks
// down -z, so a tool's working end points to -z.
import * as THREE from 'three';
import { block, cylinder, mat } from './fixtures/parts';
import type { ToolId } from '../inspection/tools/types';

/** A tool's model and the parts its animations move. */
export interface ToolModel {
  root: THREE.Group;
  /** The tape's blade; its scale.z is the blade's length in meters. */
  blade?: THREE.Object3D;
  /** The hook on the blade's end, moved to its tip (`userData.z0` is where it sits with the blade in). */
  hook?: THREE.Object3D;
  /** The tester's lights, left to right. */
  leds?: THREE.MeshStandardMaterial[];
  /** The meter's screen. */
  screen?: THREE.MeshStandardMaterial;
  /** The level's bubble; it slides along x against the roll. */
  bubble?: THREE.Object3D;
  /** The flashlight's lens. */
  lens?: THREE.MeshStandardMaterial;
}

/** A cylinder lying along z (pointing at the target), from z0 back to z0 + length. */
function barrel(radius: number, length: number, z0: number, material: THREE.Material): THREE.Mesh {
  const m = cylinder(radius, length, 0, 0, 0, material, 20);
  m.rotation.x = Math.PI / 2;
  m.position.set(0, 0, z0 + length / 2);
  return m;
}

function tape(): ToolModel {
  const root = new THREE.Group();
  const yellow = mat(0xf2c200, 0.5);
  root.add(block(0.035, 0.075, 0.075, -0.0175, -0.0375, -0.0375, yellow));
  root.add(block(0.037, 0.03, 0.03, -0.0185, -0.035, -0.01, mat(0x222222, 0.6))); // grip
  root.add(block(0.01, 0.012, 0.012, 0.012, 0.03, -0.035, mat(0x222222, 0.6))); // lock button
  // The blade leaves the case's front-bottom edge; a unit-long strip scaled along z to its drawn length.
  const blade = new THREE.Group();
  blade.position.set(0, -0.032, -0.0375);
  blade.add(block(0.025, 0.0015, 1, -0.0125, 0, -1, mat(0xe8d36a, 0.4, 0.3)));
  blade.scale.z = 0.0001;
  root.add(blade);
  const hook = block(0.027, 0.012, 0.002, -0.0135, -0.04, -0.0395, mat(0x9aa0a6, 0.4, 0.7));
  hook.userData.z0 = hook.position.z;
  root.add(hook);
  return { root, blade, hook };
}

function tester(): ToolModel {
  const root = new THREE.Group();
  root.add(block(0.05, 0.035, 0.065, -0.025, -0.0175, -0.03, mat(0xf0c419, 0.5)));
  root.add(block(0.052, 0.037, 0.012, -0.026, -0.0185, -0.035, mat(0x1d1d1d, 0.6))); // face
  const brass = mat(0xc8a23a, 0.35, 0.8);
  for (const x of [-0.012, 0.008]) root.add(block(0.004, 0.012, 0.018, x, -0.002, -0.053, brass));
  root.add(block(0.006, 0.006, 0.016, -0.003, -0.014, -0.051, brass)); // ground pin
  // The lights sit along the top's back edge, where the inspector looks down at them.
  const leds = [0xff3020, 0xffa010, 0xffa010].map((c, i) => {
    const m = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, emissive: c, emissiveIntensity: 0, roughness: 0.3 });
    root.add(block(0.011, 0.004, 0.011, -0.0205 + i * 0.015, 0.0175, 0.012, m));
    return m;
  });
  // Bigger than life, so the lights read at arm's length.
  root.scale.setScalar(1.5);
  return { root, leds };
}

function level(): ToolModel {
  const root = new THREE.Group();
  root.add(block(0.32, 0.03, 0.022, -0.16, -0.015, -0.011, mat(0xd9b21f, 0.5, 0.2)));
  root.add(block(0.32, 0.004, 0.024, -0.16, 0.015, -0.012, mat(0xb8bcc0, 0.3, 0.8))); // milled edge
  // Vial in a window on top, with the bubble inside it.
  root.add(block(0.06, 0.008, 0.014, -0.03, 0.019, -0.007, mat(0x9fe06a, 0.2)));
  const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.004, 10, 8), mat(0xffffff, 0.1));
  bubble.position.set(0, 0.027, 0);
  root.add(bubble);
  return { root, bubble };
}

function flashlight(): ToolModel {
  const root = new THREE.Group();
  const body = mat(0x1e1e22, 0.5, 0.4);
  root.add(barrel(0.017, 0.13, -0.02, body));
  root.add(barrel(0.025, 0.04, -0.06, body)); // head
  const lens = new THREE.MeshStandardMaterial({ color: 0xdde4ea, emissive: 0xfff6e0, emissiveIntensity: 1.5 });
  root.add(barrel(0.022, 0.003, -0.0625, lens));
  root.add(block(0.008, 0.006, 0.014, -0.004, 0.016, 0.02, mat(0x555555, 0.5))); // switch
  return { root, lens };
}

function moisture(): ToolModel {
  const root = new THREE.Group();
  root.add(block(0.055, 0.025, 0.11, -0.0275, -0.0125, -0.04, mat(0xe0661a, 0.55)));
  const screen = new THREE.MeshStandardMaterial({ color: 0x1c2a1e, emissive: 0x7dff9a, emissiveIntensity: 0 });
  root.add(block(0.038, 0.002, 0.03, -0.019, 0.0125, -0.025, screen));
  for (const x of [-0.012, 0.012]) {
    const pin = barrel(0.0015, 0.028, -0.068, mat(0xc9ced3, 0.2, 0.9));
    pin.position.x = x;
    root.add(pin);
  }
  return { root, screen };
}

const BUILDERS: Record<ToolId, () => ToolModel> = { tape, tester, level, flashlight, moisture };

export function buildToolModel(id: ToolId): ToolModel {
  return BUILDERS[id]();
}
