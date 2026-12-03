import { describe, expect, it } from 'vitest';
import { MAX_MUMBLE_SEC, moistureHz, mumble, syllables, type Voice } from '../src/audio/voice';
import { CONTRACTORS } from '../src/data/contractors';
import { MAX_MOISTURE_PCT } from '../src/inspection/truth';

const VOICE: Voice = { baseHz: 150, wave: 'square', spread: 3, rate: 10 };

describe('syllables', () => {
  it('counts vowel groups, dropping a silent final e', () => {
    expect(syllables('drywall')).toBe(2);
    expect(syllables('the')).toBe(1);
    expect(syllables('there')).toBe(1);
    expect(syllables('inspector')).toBe(3);
    expect(syllables('Monday,')).toBe(2);
    expect(syllables('14')).toBe(1);
    expect(syllables('—')).toBe(0);
  });
});

describe('mumble', () => {
  const line = "Drywall's Monday, so let's not dawdle. You ready?";

  it('is deterministic per line', () => {
    expect(mumble(line, VOICE)).toEqual(mumble(line, VOICE));
    expect(mumble(line, VOICE)).not.toEqual(mumble('Something else entirely, friend.', VOICE));
  });

  it('gives one blip per syllable, in order, without overlap', () => {
    const blips = mumble('one two three four', VOICE);
    expect(blips).toHaveLength(4);
    for (let i = 1; i < blips.length; i++) {
      expect(blips[i]!.at).toBeGreaterThanOrEqual(blips[i - 1]!.at + blips[i - 1]!.dur);
    }
  });

  it('pauses longer after punctuation than between words', () => {
    const plain = mumble('ah ah', VOICE);
    const stop = mumble('ah. ah', VOICE);
    expect(stop[1]!.at - stop[0]!.at).toBeGreaterThan(plain[1]!.at - plain[0]!.at);
  });

  it('stays near the voice pitch, drifts down, and rises on a question', () => {
    const v = { ...VOICE, spread: 0 };
    const flat = mumble('one two three four five six', v);
    for (const b of flat) {
      expect(b.hz).toBeGreaterThan(v.baseHz * 2 ** (-3 / 12));
      expect(b.hz).toBeLessThan(v.baseHz * 2 ** (1 / 12));
    }
    expect(flat.at(-1)!.hz).toBeLessThan(flat[0]!.hz);
    const ask = mumble('one two three four five six?', v);
    expect(ask.at(-1)!.hz).toBeGreaterThan(ask.at(-3)!.hz);
    expect(ask.at(-1)!.hz).toBeGreaterThan(v.baseHz);
  });

  it('is cut off at the limit and silent for an empty line', () => {
    const long = mumble('blah '.repeat(200), VOICE);
    const last = long.at(-1)!;
    expect(last.at + last.dur).toBeLessThanOrEqual(MAX_MUMBLE_SEC);
    expect(long.length).toBeLessThan(200);
    expect(mumble('', VOICE)).toEqual([]);
    expect(mumble('   …  ', VOICE)).toEqual([]);
  });

  it('every contractor has a sane, distinct voice', () => {
    for (const c of CONTRACTORS) {
      expect(c.voice.baseHz).toBeGreaterThan(60);
      expect(c.voice.baseHz).toBeLessThan(400);
      expect(c.voice.rate).toBeGreaterThan(4);
      expect(mumble(c.tree.nodes.greet!.text, c.voice).length).toBeGreaterThan(5);
    }
    expect(new Set(CONTRACTORS.map((c) => c.voice.baseHz)).size).toBe(CONTRACTORS.length);
  });
});

describe('moistureHz', () => {
  it('climbs steadily with the reading, with no jump at the code limit', () => {
    let prev = 0;
    for (let p = 5; p <= 40; p++) {
      const hz = moistureHz(p);
      expect(hz).toBeGreaterThan(prev);
      prev = hz;
    }
    const step = (p: number) => moistureHz(p + 1) / moistureHz(p);
    expect(step(MAX_MOISTURE_PCT)).toBeCloseTo(step(10), 10);
  });

  it('stays in an audible, comfortable range', () => {
    expect(moistureHz(-10)).toBe(moistureHz(5));
    expect(moistureHz(99)).toBe(moistureHz(40));
    expect(moistureHz(0)).toBeGreaterThan(400);
    expect(moistureHz(100)).toBeLessThan(4000);
  });
});
