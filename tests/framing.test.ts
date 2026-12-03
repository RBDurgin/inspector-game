import { describe, expect, it } from 'vitest';
import { Box3 } from 'three';
import { TEST_SITE } from './helpers';
import { CODEBOOK, FIXTURE_TRADE, getViolation, violationsForTrade } from '../src/data/codebook';
import { SITES } from '../src/data/levels';
import {
  PROP_DEFAULTS,
  SIZE_PROPS,
  resolveFixture,
  type JoistProps,
  type PropOverrides,
  type StudBayProps,
} from '../src/inspection/props';
import { observe } from '../src/inspection/observe';
import {
  HEADER_TABLE,
  MAX_MOISTURE_PCT,
  inMiddleThird,
  joistHoleEdgeIn,
  minHeaderDepthIn,
  studHoleEdgeIn,
  violationsOf,
} from '../src/inspection/truth';
import { useTool } from '../src/inspection/tools';
import type { ToolId } from '../src/inspection/tools/types';
import { lumberDepth } from '../src/inspection/tools/lumber';
import { M_PER_IN } from '../src/inspection/tools/units';
import { createFixture } from '../src/world/fixtures';
import { studCenters } from '../src/world/fixtures/framing';
import { fixtureBox, fixtureSize, stateSize } from '../src/world/fixtures/specs';
import type { CandidateDefect, FixtureKind, InspectableDef, LevelDef } from '../src/world/levelTypes';

const FACE = 0.075;
const def = (id: string, fixture: FixtureKind, props?: InspectableDef['props'], x = 3): InspectableDef => ({
  id,
  name: id,
  fixture,
  transform: { pos: { x, y: fixture === 'header' ? 2.03 : 0, z: FACE } },
  ...(props ? { props } : {}),
});

// A bare 8 m × 4 m room holding one of each framing member.
const studs = def('studs', 'stud-bay', undefined, 1.5);
const hdr = def('hdr', 'header', { spanIn: 48, depthIn: 7.25 }, 4);
const jst: InspectableDef = { ...def('jst', 'joist', undefined, 4), transform: { pos: { x: 4, y: 0.5, z: 2 } } };
const level: LevelDef = {
  id: 't',
  name: 'T',
  spawn: { pos: { x: 1, z: 1 }, yawDeg: 0 },
  wallHeight: 2.7,
  wallThickness: 0.15,
  wallColor: 0,
  rooms: [{ id: 'r', name: 'R', min: { x: 0, z: 0 }, max: { x: 8, z: 4 }, floorColor: 0 }],
  walls: [],
  ...TEST_SITE,
  trades: ['framing'],
  inspectables: [studs, hdr, jst],
};

const truth = (d: InspectableDef, o: PropOverrides = {}) => violationsOf(level, d, resolveFixture(d, o));

function lines(tool: ToolId, d: InspectableDef, o: PropOverrides = {}): string[] {
  const r = useTool(tool, { def: d, state: resolveFixture(d, o), level, open: true });
  if (!r.ok) throw new Error(`expected a reading, got: ${r.message}`);
  return r.reading.lines;
}
const refuses = (tool: ToolId, d: InspectableDef, o: PropOverrides = {}) =>
  !useTool(tool, { def: d, state: resolveFixture(d, o), level, open: true }).ok;

/**
 * Example candidate defects for every framing violation, written the way a site will carry them (M10's Maple Court
 * reuses these shapes). Each must cause exactly its violation on the compliant base member.
 */
const CATALOG: { def: InspectableDef; candidates: CandidateDefect[] }[] = [
  {
    def: studs,
    candidates: [
      { violation: 'F-STUD-SPACING', apply: { spacingIn: 24 } },
      { violation: 'F-BORE-NOTCH', apply: { holeDiaIn: 2.5, nailPlate: true } },
      { violation: 'F-BORE-NOTCH', apply: { notchDepthIn: 1.25 } },
      { violation: 'F-NAIL-PLATE', apply: { holeOffsetIn: 1 } },
      { violation: 'F-FIRE-BLOCK', apply: { fireBlock: false } },
      { violation: 'F-WET-LUMBER', apply: { moisturePct: 26 } },
    ],
  },
  {
    def: hdr,
    candidates: [
      { violation: 'F-HEADER', apply: { depthIn: 5.5 } },
      { violation: 'F-WET-LUMBER', apply: { moisturePct: 23 } },
    ],
  },
  {
    def: jst,
    candidates: [
      { violation: 'F-JOIST-CUT', apply: { notchDepthIn: 1.25, notchAtIn: 72 } },
      { violation: 'F-JOIST-CUT', apply: { notchDepthIn: 2, notchAtIn: 12 } },
      { violation: 'F-JOIST-CUT', apply: { holeDiaIn: 4, holeAtIn: 30 } },
      { violation: 'F-JOIST-CUT', apply: { holeDiaIn: 1.5, holeOffsetIn: 3, holeAtIn: 30 } },
      { violation: 'F-WET-LUMBER', apply: { moisturePct: 30 } },
    ],
  },
];

describe('framing props', () => {
  it('fill in compliant defaults and validate overrides', () => {
    expect(resolveFixture(studs)).toEqual({ kind: 'stud-bay', props: PROP_DEFAULTS['stud-bay'] });
    expect(resolveFixture(hdr).props).toMatchObject({ spanIn: 48, depthIn: 7.25 });
    expect(() => resolveFixture(studs, { spacing: 24 })).toThrow(/unknown prop/);
    expect(() => resolveFixture(jst, { notchAtIn: 'middle' })).toThrow(/number/);
    expect(() => resolveFixture(hdr, { fireBlock: false })).toThrow(/unknown prop/);
  });

  it('defaults to compliant work', () => {
    for (const d of level.inspectables) expect(truth(d), d.id).toEqual([]);
  });
});

describe('framing sizes', () => {
  it('size each member from its size props', () => {
    expect(fixtureSize(studs).d).toBeCloseTo(3.5 * M_PER_IN);
    expect(fixtureSize(def('s6', 'stud-bay', { studDepthIn: 5.5 })).d).toBeCloseTo(5.5 * M_PER_IN);
    expect(fixtureSize(hdr).w).toBeCloseTo(51 * M_PER_IN); // 48" opening + two jack studs
    expect(fixtureSize(jst)).toMatchObject({ w: expect.closeTo(144 * M_PER_IN), h: expect.closeTo(9.25 * M_PER_IN) });
    const box = fixtureBox(hdr);
    expect(box.maxX - box.minX).toBeCloseTo(51 * M_PER_IN);
  });

  it('builds meshes that fit their boxes, for compliant and defective states', () => {
    for (const { def: d, candidates } of CATALOG) {
      for (const o of [{}, ...candidates.map((c) => c.apply)]) {
        const state = resolveFixture(d, o);
        const { w, h, d: depth } = stateSize(state);
        const b = new Box3().setFromObject(createFixture(state).object);
        const eps = 0.005;
        expect(b.min.x, d.id).toBeGreaterThanOrEqual(-w / 2 - eps);
        expect(b.max.x, d.id).toBeLessThanOrEqual(w / 2 + eps);
        expect(b.min.y, d.id).toBeGreaterThanOrEqual(-eps);
        expect(b.max.y, d.id).toBeLessThanOrEqual(h + eps);
        expect(b.min.z, d.id).toBeGreaterThanOrEqual(-eps);
        expect(b.max.z, d.id).toBeLessThanOrEqual(depth + eps);
      }
    }
  });

  it('places studs at their spacing, with end studs at both ends', () => {
    const w = 48 * M_PER_IN;
    for (const spacing of [16, 19.2, 24]) {
      const xs = studCenters(w, spacing);
      const gaps = xs.slice(1).map((x, i) => (x - xs[i]!) / M_PER_IN);
      expect(gaps[0]).toBeCloseTo(spacing);
      for (const g of gaps) expect(g).toBeLessThanOrEqual(spacing + 1e-9);
      expect(xs[0]).toBeCloseTo(-w / 2 + 0.75 * M_PER_IN);
      expect(xs.at(-1)).toBeCloseTo(w / 2 - 0.75 * M_PER_IN);
    }
    expect(studCenters(w, 16)).toHaveLength(4);
    expect(studCenters(w, 24)).toHaveLength(3);
  });
});

describe('framing truth', () => {
  it('stud spacing: 16" on center is the limit', () => {
    expect(truth(studs, { spacingIn: 16 })).toEqual([]);
    expect(truth(studs, { spacingIn: 16.5 })).toEqual(['F-STUD-SPACING']);
  });

  it('stud bores up to 60% and notches up to 25% of the depth', () => {
    // 60% of 3-1/2" is 2.1"; the nail plate keeps the near-face hole out of the picture.
    expect(truth(studs, { holeDiaIn: 2.1, nailPlate: true })).toEqual([]);
    expect(truth(studs, { holeDiaIn: 2.2, nailPlate: true })).toEqual(['F-BORE-NOTCH']);
    expect(truth(studs, { notchDepthIn: 0.875 })).toEqual([]);
    expect(truth(studs, { notchDepthIn: 0.9 })).toEqual(['F-BORE-NOTCH']);
    // A 2x6 wall allows deeper cuts.
    const s6 = def('s6', 'stud-bay', { studDepthIn: 5.5 });
    expect(truth(s6, { holeDiaIn: 3.25, nailPlate: true })).toEqual([]);
  });

  it('nail plates: needed when the hole edge is under 1-1/4" from the face', () => {
    expect(studHoleEdgeIn(resolveFixture(studs).props as StudBayProps)).toBeCloseTo(1.25);
    expect(truth(studs)).toEqual([]); // exactly 1-1/4"
    expect(truth(studs, { holeOffsetIn: 0.125 })).toEqual(['F-NAIL-PLATE']);
    expect(truth(studs, { holeOffsetIn: 0.125, nailPlate: true })).toEqual([]);
    expect(truth(studs, { holeDiaIn: 0, holeOffsetIn: 1.5 })).toEqual([]); // nothing runs through
    expect(truth(studs, { holeOffsetIn: -1 })).toEqual(['F-NAIL-PLATE']); // either face counts
  });

  it('fire blocking and moisture', () => {
    expect(truth(studs, { fireBlock: false })).toEqual(['F-FIRE-BLOCK']);
    for (const d of [studs, hdr, jst]) {
      expect(truth(d, { moisturePct: MAX_MOISTURE_PCT })).toEqual([]);
      expect(truth(d, { moisturePct: MAX_MOISTURE_PCT + 1 })).toEqual(['F-WET-LUMBER']);
    }
  });

  it('header depth follows the span table; wider than the table always fails', () => {
    expect(minHeaderDepthIn(36)).toBe(5.5);
    expect(minHeaderDepthIn(37)).toBe(7.25);
    expect(minHeaderDepthIn(108)).toBe(11.25);
    expect(minHeaderDepthIn(109)).toBeNull();
    for (const row of HEADER_TABLE) {
      const h = def('h', 'header', { spanIn: row.maxSpanIn });
      expect(truth(h, { depthIn: row.minDepthIn }), row.lumber).toEqual([]);
      expect(truth(h, { depthIn: row.minDepthIn - 1.75 }), row.lumber).toEqual(['F-HEADER']);
    }
    expect(truth(def('h', 'header', { spanIn: 120 }), { depthIn: 11.25 })).toEqual(['F-HEADER']);
    // The default 2x6 header is fine over a 36" door but not over a 48" opening.
    expect(truth(def('d', 'header'))).toEqual([]);
    expect(truth(hdr, { depthIn: 5.5 })).toEqual(['F-HEADER']);
  });

  it('joist notches: at most 1/6 of the depth, never in the middle third', () => {
    // 144" span: the middle third is 48"..96". 1/6 of 9-1/4" is about 1.54".
    expect(inMiddleThird(48, 144)).toBe(false);
    expect(inMiddleThird(49, 144)).toBe(true);
    expect(truth(jst, { notchDepthIn: 1.5, notchAtIn: 48 })).toEqual([]);
    expect(truth(jst, { notchDepthIn: 1.5, notchAtIn: 96 })).toEqual([]);
    expect(truth(jst, { notchDepthIn: 1.5, notchAtIn: 60 })).toEqual(['F-JOIST-CUT']);
    expect(truth(jst, { notchDepthIn: 1.6, notchAtIn: 12 })).toEqual(['F-JOIST-CUT']);
  });

  it('joist holes: at most 1/3 of the depth, 2" clear of both edges', () => {
    expect(truth(jst, { holeDiaIn: 3, holeAtIn: 72 })).toEqual([]); // 3" < 3.08"; anywhere along the span
    expect(truth(jst, { holeDiaIn: 3.25, holeAtIn: 72 })).toEqual(['F-JOIST-CUT']);
    const edge = (o: PropOverrides) => joistHoleEdgeIn(resolveFixture(jst, o).props as JoistProps);
    expect(edge({ holeDiaIn: 1.25, holeOffsetIn: 2 })).toBeCloseTo(2);
    expect(truth(jst, { holeDiaIn: 1.25, holeOffsetIn: 2 })).toEqual([]);
    expect(truth(jst, { holeDiaIn: 1.25, holeOffsetIn: -2.25 })).toEqual(['F-JOIST-CUT']); // above the centerline
  });

  it('every framing violation has an example candidate that causes exactly it', () => {
    const covered = new Set<string>();
    for (const { def: d, candidates } of CATALOG) {
      for (const c of candidates) {
        expect(getViolation(c.violation)?.trade).toBe(FIXTURE_TRADE[d.fixture]);
        expect(truth(d, c.apply), `${d.id} ${c.violation}`).toEqual([c.violation]);
        covered.add(c.violation);
      }
    }
    expect(violationsForTrade('framing').map((v) => v.id).filter((id) => !covered.has(id))).toEqual([]);
  });

  it('no candidate on any site or in the catalog overrides a size prop', () => {
    const all = [
      ...SITES.flatMap((s) => s.inspectables.map((d) => ({ def: d, candidates: d.candidateDefects ?? [] }))),
      ...CATALOG,
    ];
    for (const { def: d, candidates } of all) {
      const sizeProps: readonly string[] = SIZE_PROPS[d.fixture] ?? [];
      for (const c of candidates) {
        for (const k of Object.keys(c.apply)) expect(sizeProps, `${d.id} ${c.violation}`).not.toContain(k);
      }
    }
  });
});

describe('framing tools', () => {
  it('the tape reads stud spacing, depth, holes, and notches', () => {
    expect(lines('tape', studs)).toEqual([
      'Studs: 16" on center',
      'Stud depth: 3 1/2" (2x4)',
      'Bored hole: 1" across, 1 1/4" from the stud face',
    ]);
    expect(lines('tape', studs, { spacingIn: 24, holeDiaIn: 0, notchDepthIn: 1.25 })).toEqual([
      'Studs: 24" on center',
      'Stud depth: 3 1/2" (2x4)',
      'Notch in the stud face: 1 1/4" deep',
    ]);
  });

  it('the tape reads header span and depth, and joist cuts with their positions', () => {
    expect(lines('tape', hdr)).toEqual(['Rough opening: 4 ft 0 in wide', 'Header depth: 7 1/4" (2x8)']);
    expect(lines('tape', jst, { notchDepthIn: 1.25, notchAtIn: 72, holeDiaIn: 2, holeAtIn: 30 })).toEqual([
      'Joist depth: 9 1/4" (2x10)',
      'Span: 12 ft 0 in',
      'Notch in the bottom edge: 1 1/4" deep, 6 ft 0 in from the left support',
      'Hole: 2" across, 3 5/8" from the nearest edge, 2 ft 6 in from the left support',
    ]);
  });

  it('the moisture meter reads lumber and refuses everything else', () => {
    expect(lines('moisture', studs)).toEqual(['Studs read 12% moisture content']);
    expect(lines('moisture', hdr, { moisturePct: 23.4 })).toEqual(['Header reads 23% moisture content']);
    expect(lines('moisture', jst)[0]).toMatch(/Joist reads 12%/);
    expect(refuses('moisture', def('o', 'outlet'))).toBe(true);
    expect(refuses('moisture', def('s', 'sink'))).toBe(true);
  });

  it('the flashlight finds missing fire blocking; the tester has nothing to plug into', () => {
    expect(lines('flashlight', studs)[0]).toMatch(/solid blocking/);
    expect(lines('flashlight', studs, { fireBlock: false })[0]).toMatch(/open straight up/);
    expect(refuses('flashlight', hdr)).toBe(true);
    for (const d of [studs, hdr, jst]) {
      expect(refuses('tester', d)).toBe(true);
      expect(lines('level', d)).toHaveLength(1);
    }
  });

  it('by eye: the cable run, nail plates, notches, and holes', () => {
    const eye = (d: InspectableDef, o: PropOverrides = {}) => observe(resolveFixture(d, o));
    expect(eye(studs)).toEqual(['Cable runs through holes bored near the middle of the studs, with no nail plates']);
    expect(eye(studs, { holeOffsetIn: 1 })[0]).toMatch(/right behind the stud faces/);
    expect(eye(studs, { holeOffsetIn: 1, nailPlate: true })[0]).toMatch(/steel nail plates/);
    expect(eye(studs, { holeDiaIn: 0, notchDepthIn: 1 })).toEqual([
      'Nothing runs through the studs',
      'A notch is cut into one stud face',
    ]);
    expect(eye(hdr)).toEqual([]);
    expect(eye(jst, { holeDiaIn: 1 })).toEqual(['A hole is bored through the joist']);
  });

  it('names lumber by its actual depth', () => {
    expect(lumberDepth(7.25)).toBe('7 1/4" (2x8)');
    expect(lumberDepth(6)).toBe('6"');
  });
});

describe('codebook', () => {
  it('every framing violation is detected by eye or by a tool that reads framing', () => {
    for (const v of CODEBOOK.filter((x) => x.trade === 'framing')) {
      expect(['visual', 'tape', 'flashlight', 'moisture']).toContain(v.detection);
    }
  });
});
