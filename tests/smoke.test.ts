import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { GAME_TITLE } from '../src/core/meta';

describe('scaffold', () => {
  it('imports game modules', () => {
    expect(GAME_TITLE).toBe('Building Inspector');
  });

  it('imports three in the test environment', () => {
    expect(new Vector3(3, 4, 0).length()).toBe(5);
  });
});
