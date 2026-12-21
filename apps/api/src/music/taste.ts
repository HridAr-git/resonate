import { createHash } from 'node:crypto';
import {
  musicSnapshotSchema,
  type ArtistSignal,
  type MusicSnapshot,
  type TrackSignal,
} from '@resonate/shared';
import { z } from 'zod';

export const emptySnapshot: MusicSnapshot = {
  artists: [],
  topTracks: [],
  likedTracks: [],
  playlists: [],
};

const weightedName = z.object({ key: z.string(), name: z.string(), weight: z.number() });
export const tasteData = z.object({
  artists: z.array(weightedName),
  genres: z.array(weightedName),
  tracks: z.array(weightedName.extend({ title: z.string(), artist: z.string() })),
  playlists: z.array(weightedName),
  adventurousness: z.number(),
  mainstreamness: z.number(),
});
export type TasteData = z.infer<typeof tasteData>;

const key = (value: string) => createHash('sha256').update(value).digest('base64url');
const normalize = (value: string) =>
  value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const trackName = (track: TrackSignal) => normalize(track.title) + '|' + normalize(track.artist);
const byWeight = <T extends { key: string; weight: number }>(values: T[]) =>
  values.sort((left, right) => right.weight - left.weight || left.key.localeCompare(right.key));

export function mergeTracks(tracks: TrackSignal[]) {
  const aliases = new Map<string, Set<string>>();
  for (const track of tracks) {
    if (!track.isrc) continue;
    const name = trackName(track);
    const codes = aliases.get(name) ?? new Set<string>();
    codes.add(track.isrc);
    aliases.set(name, codes);
  }
  const merged = new Map<string, TrackSignal>();
  for (const track of tracks) {
    const name = trackName(track);
    const codes = aliases.get(name);
    const isrc = track.isrc ?? (codes?.size === 1 ? codes.values().next().value : undefined);
    const id = key(isrc ? 'isrc:' + isrc : 'track:' + name);
    const previous = merged.get(id);
    if (!previous || track.weight > previous.weight) merged.set(id, track);
  }
  return byWeight(
    [...merged.entries()].map(([id, track]) => ({
      key: id,
      name: track.title,
      title: track.title,
      artist: track.artist,
      weight: track.weight,
    })),
  );
}

export function buildTaste(accounts: { source: string; snapshot: unknown }[]): TasteData {
  const artists = new Map<string, ArtistSignal>();
  const tracks: TrackSignal[] = [];
  const playlists: TasteData['playlists'] = [];
  for (const { source, snapshot } of accounts) {
    const parsed = musicSnapshotSchema.safeParse(snapshot);
    if (!parsed.success) continue;
    for (const artist of parsed.data.artists) {
      const id = key('artist:' + normalize(artist.name));
      const previous = artists.get(id);
      if (!previous) artists.set(id, artist);
      else
        artists.set(id, {
          ...(artist.weight >= previous.weight ? artist : previous),
          genres: [...new Set([...previous.genres, ...artist.genres])],
          popularity: artist.popularity ?? previous.popularity,
        });
    }
    tracks.push(...parsed.data.topTracks, ...parsed.data.likedTracks);
    for (const playlist of parsed.data.playlists) {
      playlists.push({
        key: key(`playlist:${source}:${playlist.id}`),
        name: playlist.title,
        weight: 0.5,
      });
      tracks.push(...playlist.tracks);
    }
  }
  const genres = new Map<string, { key: string; name: string; weight: number }>();
  let mainstreamTotal = 0;
  let mainstreamWeight = 0;
  for (const artist of artists.values()) {
    if (artist.popularity !== undefined) {
      mainstreamTotal += (artist.popularity / 100) * artist.weight;
      mainstreamWeight += artist.weight;
    }
    const tags = new Map(artist.genres.map((name) => [normalize(name), name]));
    for (const [normalized, name] of tags) {
      const id = key('genre:' + normalized);
      const weight = artist.weight / tags.size;
      const previous = genres.get(id);
      genres.set(id, {
        key: id,
        name: previous?.name ?? name,
        weight: (previous?.weight ?? 0) + weight,
      });
    }
  }
  const combined = [...genres.values()];
  const genreWeight = combined.reduce((total, genre) => total + genre.weight, 0);
  const entropy = combined.reduce((result, genre) => {
    const probability = genre.weight / genreWeight;
    return result - probability * Math.log2(probability);
  }, 0);

  return {
    artists: byWeight(
      [...artists.entries()].map(([id, artist]) => ({
        key: id,
        name: artist.name,
        weight: artist.weight,
      })),
    ),
    genres: byWeight(combined.map((genre) => ({ ...genre, weight: genre.weight / genreWeight }))),
    tracks: mergeTracks(tracks),
    playlists: byWeight(playlists),
    adventurousness: Math.min(1, entropy / Math.log2(12)),
    mainstreamness: mainstreamWeight ? mainstreamTotal / mainstreamWeight : 0.5,
  };
}
