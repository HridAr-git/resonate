import { sampleSchema } from '@resonate/shared';
import { expect, it } from 'vitest';
import { SampleMusicProvider } from './demo';
import { buildTaste, emptySnapshot, mergeTracks } from './taste';

it('merges ISRCs and falls back to normalized title and artist without collapsing different recordings', () => {
  const track = { title: 'Écho', artist: 'Rose-Water', weight: 0.8 };
  const lowercase = { title: 'echo', artist: 'rose water', weight: 0.4 };
  expect(mergeTracks([track, lowercase])).toHaveLength(1);
  expect(mergeTracks([{ ...track, isrc: 'USAAA2600001' }, lowercase])).toHaveLength(1);
  expect(
    mergeTracks([
      { ...track, isrc: 'USAAA2600001' },
      { ...lowercase, isrc: 'USAAA2600002' },
    ]),
  ).toHaveLength(2);
});

it('produces a weighted, eligible taste profile for every fictional sample', async () => {
  const provider = new SampleMusicProvider('DEMO');
  for (const source of sampleSchema.options) {
    const credential = { source };
    const taste = buildTaste([
      {
        source: 'DEMO',
        snapshot: {
          ...emptySnapshot,
          artists: await provider.fetchTopArtists(credential),
          topTracks: await provider.fetchTopTracks(credential),
        },
      },
    ]);
    expect(taste.artists.length + taste.tracks.length).toBe(24);
    expect(taste.genres.length).toBe(3);
    expect(taste.genres.reduce((sum, { weight }) => sum + weight, 0)).toBeCloseTo(1);
    expect(taste.mainstreamness).toBeGreaterThan(0);
  }
});
