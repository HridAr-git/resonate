import { describe, expect, it } from 'vitest';
import { animations } from './catalog';
import { pixelManifest } from './manifest';
import { effectiveMode, frameAt, outfit, reactions, seasonalTheme, seededRandom } from './motion';
import { manifestSchema, readAseprite } from './types';
import { checkCredits } from '../../../../tools/sprites/check-assets.mjs';

describe('pixel world', () => {
  it('ships eight independent twelve-animation sheets and rejects bad geometry or remote art', () => {
    expect(pixelManifest?.characters).toHaveLength(8);
    for (const character of pixelManifest?.characters ?? [])
      expect(character.animations).toHaveLength(12);
    expect(
      manifestSchema.safeParse({ characters: [], propImage: 'https://example.com/props.png' })
        .success,
    ).toBe(false);
    const first = pixelManifest!.characters[0]!;
    expect(
      manifestSchema.safeParse({
        ...pixelManifest,
        characters: [{ ...first, anchor: [33, 20] }, ...pixelManifest!.characters.slice(1)],
      }).success,
    ).toBe(false);
  });

  it('reads both ordered Aseprite exports and rejects renamed or missing tags', () => {
    const frames: { frame: { x: number; y: number; w: number; h: number }; duration: number }[] =
      [];
    const frameTags = Object.entries(animations).map(([name, [count]]) => {
      const from = frames.length;
      for (let frame = 0; frame < count; frame++)
        frames.push({ frame: { x: frame * 32, y: from, w: 32, h: 32 }, duration: 125 });
      return { name, from, to: frames.length - 1, direction: 'forward' };
    });
    expect(readAseprite({ frames, meta: { frameTags } })[2]).toMatchObject({
      name: 'dance',
      fps: 8,
    });
    expect(
      readAseprite({
        frames: Object.fromEntries(frames.map((frame, index) => [`frame-${index}`, frame])),
        meta: { frameTags },
      }),
    ).toHaveLength(12);
    expect(() => readAseprite({ frames, meta: { frameTags: frameTags.slice(1) } })).toThrow();
  });

  it('steps loops and one-shot reactions and uses seeded randomness', () => {
    expect(frameAt(1, 6, 4, true)).toBe(2);
    expect(frameAt(1, 6, 4, false)).toBe(3);
    expect(frameAt(-0.5, 6, 4, true)).toBe(0);
    expect(reactions.skip).toBe('wave');
    expect(reactions.match).toBe('heart-eyes');
    const a = seededRandom(20);
    const b = seededRandom(20);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('respects both motion preferences and local genre and seasonal choices', () => {
    expect(effectiveMode('off', true, true)).toBe('off');
    expect(effectiveMode('full', true, false)).toBe('reduced');
    expect(effectiveMode('full', false, true)).toBe('reduced');
    expect(effectiveMode('full', false, false)).toBe('full');
    expect(
      ['rock', 'hip-hop', 'classical', 'K-pop', 'Bollywood', 'electronic'].map(outfit),
    ).toEqual(['rin', 'sol', 'noa', 'emi', 'zai', 'navi']);
    expect(seasonalTheme(new Date(2026, 11, 12))).toBe('winter');
    expect(seasonalTheme(new Date(2026, 3, 12))).toBe('spring');
  });

  it('fails an incomplete, duplicate, or unlicensed credit entry', () => {
    const entry = {
      file: 'test.png',
      author: 'Resonate',
      source: 'tools/sprites',
      license: 'Original project artwork',
    };
    expect(() => checkCredits(['test.png'], [entry])).not.toThrow();
    expect(() => checkCredits(['test.png'], [])).toThrow('Missing');
    expect(() => checkCredits(['test.png'], [entry, entry])).toThrow('Duplicate');
    expect(() => checkCredits(['test.png'], [{ ...entry, license: 'Unverified' }])).toThrow(
      'HTTPS',
    );
  });
});
