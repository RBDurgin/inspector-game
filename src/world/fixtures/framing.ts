import * as THREE from 'three';
import { block, mat } from './parts';
import { JACK_IN, stateSize } from './specs';
import type { HeaderProps, JoistProps, StudBayProps } from '../../inspection/props';
import { M_PER_IN } from '../../inspection/tools/units';

const IN = M_PER_IN;
/** Dimensional lumber is 1-1/2" thick. */
const T = 1.5 * IN;
/** Height of a stud bay's cable run above the floor. */
const CABLE_Y = 16 * IN;
const NOTCH_H = 3 * IN;

const lumber = () => mat(0xd9b98a, 0.85);
const dark = () => mat(0x1c1610, 0.95);

/** A horizontal cylinder along local x (a cable), centered at (y, z). */
function rod(radius: number, length: number, x0: number, y: number, z: number, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 10), material);
  m.rotation.z = Math.PI / 2;
  m.position.set(x0 + length / 2, y, z);
  return m;
}

/** A disc facing local ±z (a bored hole seen through a joist), centered at (x, y, z). */
function disc(radius: number, thickness: number, x: number, y: number, z: number, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, thickness, 20), material);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  return m;
}

/** Stud centers across a bay: one every `spacingIn` from the left end stud, plus a right end stud. */
export function studCenters(widthM: number, spacingIn: number): number[] {
  const first = -widthM / 2 + T / 2;
  const last = widthM / 2 - T / 2;
  const xs: number[] = [];
  for (let x = first; x < last - T; x += spacingIn * IN) xs.push(x);
  xs.push(last);
  return xs;
}

/**
 * Open wall framing: bottom plate, double top plate, studs at their real spacing, the cable run through bored holes
 * (dark squares on the stud sides), nail plates, an optional notch in the middle stud, and fire blocking up top.
 */
export function studBay(props: StudBayProps): THREE.Group {
  const { w, h, d } = stateSize({ kind: 'stud-bay', props });
  const g = new THREE.Group();
  const wood = lumber();
  g.add(block(w, T, d, -w / 2, 0, 0, wood)); // bottom plate
  g.add(block(w, 2 * T, d, -w / 2, h - 2 * T, 0, wood)); // double top plate
  const xs = studCenters(w, props.spacingIn);
  const studH = h - 3 * T;
  const notched = Math.floor(xs.length / 2);
  xs.forEach((cx, i) => {
    const x0 = cx - T / 2;
    if (i === notched && props.notchDepthIn > 0) {
      // The notch: a short stretch of the stud cut back from the room-side face.
      const n = Math.min(props.notchDepthIn * IN, d * 0.9);
      const y0 = CABLE_Y + 8 * IN;
      g.add(block(T, y0 - T, d, x0, T, 0, wood));
      g.add(block(T, NOTCH_H, d - n, x0, y0, 0, wood));
      g.add(block(T, h - 2 * T - (y0 + NOTCH_H), d, x0, y0 + NOTCH_H, 0, wood));
    } else {
      g.add(block(T, studH, d, x0, T, 0, wood));
    }
  });
  if (props.holeDiaIn > 0) {
    const dia = props.holeDiaIn * IN;
    const zc = d / 2 + props.holeOffsetIn * IN;
    const hole = dark();
    for (const cx of xs) {
      for (const side of [-1, 1]) {
        g.add(block(0.002, dia, dia, cx + side * (T / 2 + 0.001) - 0.001, CABLE_Y - dia / 2, zc - dia / 2, hole));
      }
    }
    g.add(rod(0.006, w, -w / 2, CABLE_Y, zc, mat(0xe8e2c8, 0.6))); // NM cable
    if (props.nailPlate) {
      const steel = mat(0xa9adb1, 0.35, 0.8);
      const z0 = props.holeOffsetIn < 0 ? -0.002 : d; // on the face the hole is near
      for (const cx of xs) g.add(block(T, 3 * IN, 0.002, cx - T / 2, CABLE_Y - 1.5 * IN, z0, steel));
    }
  }
  if (props.fireBlock) {
    for (let i = 0; i + 1 < xs.length; i++) {
      const a = xs[i]! + T / 2;
      const b = xs[i + 1]! - T / 2;
      g.add(block(b - a, T, d, a, h - 3 * T - 6 * IN, 0, wood));
    }
  }
  return g;
}

/** A header resting on its jack studs' tops, with cripple studs filling up to the top of its box. */
export function header(props: HeaderProps): THREE.Group {
  const { w, h, d } = stateSize({ kind: 'header', props });
  const g = new THREE.Group();
  const wood = lumber();
  const depth = Math.min(props.depthIn * IN, h);
  g.add(block(w, depth, d, -w / 2, 0, 0, wood));
  g.add(block(0.004, depth * 0.9, 0.002, -0.002, depth * 0.05, d, dark())); // nail line down the middle
  const cripple = h - depth;
  if (cripple > 0.01) {
    for (const cx of studCenters(w - 2 * JACK_IN * IN, 16)) g.add(block(T, cripple, d, cx - T / 2, depth, 0, wood));
  }
  return g;
}

/** A floor joist on edge, spanning local x, with any notch cut from its bottom edge and any hole bored through it. */
export function joist(props: JoistProps): THREE.Group {
  const { w, h, d } = stateSize({ kind: 'joist', props });
  const g = new THREE.Group();
  const wood = lumber();
  if (props.notchDepthIn > 0) {
    const n = Math.min(props.notchDepthIn * IN, h * 0.9);
    const nw = 3 * IN;
    const left = Math.max(0, Math.min(props.notchAtIn * IN - nw / 2, w - nw));
    g.add(block(left, h, d, -w / 2, 0, 0, wood));
    g.add(block(nw, h - n, d, -w / 2 + left, n, 0, wood));
    g.add(block(w - left - nw, h, d, -w / 2 + left + nw, 0, 0, wood));
  } else {
    g.add(block(w, h, d, -w / 2, 0, 0, wood));
  }
  if (props.holeDiaIn > 0) {
    const r = (props.holeDiaIn * IN) / 2;
    g.add(disc(r, d + 0.004, -w / 2 + props.holeAtIn * IN, h / 2 - props.holeOffsetIn * IN, d / 2, dark()));
  }
  return g;
}
