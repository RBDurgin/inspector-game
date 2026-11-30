// Elm Street specifics. The shared checks (reachability, placement, candidates, aiming, briefing) run for every
// site in `tests/levels.test.ts`.
import { describe, expect, it } from 'vitest';
import { elmStreet } from '../src/data/levels/elm-street';
import { pickTarget } from '../src/inspection/targeting';
import { roomOf } from '../src/inspection/tools/layout';
import { levelGeometry } from './levelChecks';

const level = elmStreet;
const { walls, targets } = levelGeometry(level);

describe('Elm Street level', () => {
  it('lets the player aim at a fixture from in front of it', () => {
    // Stand 1 m in front of the kitchen counter outlet at eye height and look straight at it.
    const def = level.inspectables.find((d) => d.id === 'kitchen-counter-outlet')!;
    const eye = { x: def.transform.pos.x, y: 1.6, z: def.transform.pos.z + 1 };
    const to = { x: 0, y: def.transform.pos.y + 0.06 - eye.y, z: -1 };
    const len = Math.hypot(to.x, to.y, to.z);
    const dir = { x: to.x / len, y: to.y / len, z: to.z / len };
    expect(pickTarget(eye, dir, targets, walls)?.id).toBe('kitchen-counter-outlet');
  });

  it('cannot aim at the bathroom outlet through the kitchen wall', () => {
    const def = level.inspectables.find((d) => d.id === 'bath-outlet')!;
    const eye = { x: 4.4, y: def.transform.pos.y + 0.06, z: def.transform.pos.z };
    expect(pickTarget(eye, { x: 1, y: 0, z: 0 }, targets, walls)).toBeNull();
  });

  it('has about 25 inspectables across all four rooms', () => {
    expect(level.inspectables.length).toBeGreaterThanOrEqual(24);
    const rooms = new Set(level.inspectables.map((d) => roomOf(level, d)?.id));
    expect([...rooms].sort()).toEqual(['bathroom', 'hall', 'kitchen', 'utility']);
    expect(level.inspectables.some((d) => d.fixture === 'junction-box')).toBe(true);
  });
});
