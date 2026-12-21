import { z } from 'zod';
import { OAuthMusicProvider } from './oauth';
import { label, ProviderError, rankWeight, type Credential, type Revocation } from './provider';

const list = z.object({ items: z.array(z.unknown()) });
const named = z.object({ name: z.string() });
const artist = named.extend({
  genres: z.array(z.string()).optional(),
  popularity: z.number().min(0).max(100).optional(),
});
const track = named.extend({
  artists: z.array(named).min(1),
  album: named.optional(),
  external_ids: z
    .object({
      isrc: z
        .string()
        .regex(/^[A-Z0-9]{12}$/)
        .optional(),
    })
    .optional(),
  type: z.literal('track').optional(),
  is_local: z.boolean().optional(),
});
const wrapper = z.object({ track: z.unknown().optional(), item: z.unknown().optional() });
const playlist = named.extend({ id: z.string().regex(/^[a-zA-Z0-9]{1,60}$/) });
const ranges = [
  ['short_term', 1],
  ['medium_term', 0.85],
  ['long_term', 0.68],
] as const;

function readTracks(items: unknown[], factor: number) {
  return items.flatMap((raw, index) => {
    const nested = wrapper.safeParse(raw);
    const value = track.safeParse(nested.data?.item ?? nested.data?.track ?? raw);
    if (!value.success || value.data.is_local) return [];
    const title = label(value.data.name);
    const artistName = label(value.data.artists[0]?.name ?? '');
    return title && artistName
      ? [
          {
            title,
            artist: artistName,
            album: value.data.album ? label(value.data.album.name) || undefined : undefined,
            isrc: value.data.external_ids?.isrc,
            weight: rankWeight(index, factor),
          },
        ]
      : [];
  });
}

export class SpotifyProvider extends OAuthMusicProvider {
  readonly name = 'SPOTIFY';
  protected readonly endpoints = {
    authorize: 'https://accounts.spotify.com/authorize',
    token: 'https://accounts.spotify.com/api/token',
    scopes: [
      'user-top-read',
      'user-library-read',
      'playlist-read-private',
      'user-read-recently-played',
    ],
  };

  private async items(path: string, credential: Credential) {
    return list.parse(await this.fetch('https://api.spotify.com/v1/' + path, credential)).items;
  }

  fetchTopArtists = async (credential: Credential) => {
    const groups = await Promise.all(
      ranges.map(async ([range, factor]) =>
        (await this.items(`me/top/artists?limit=30&time_range=${range}`, credential)).flatMap(
          (item, index) => {
            const parsed = artist.safeParse(item);
            if (!parsed.success) return [];
            const name = label(parsed.data.name);
            return name
              ? [
                  {
                    name,
                    genres: (parsed.data.genres ?? []).map(label).filter(Boolean).slice(0, 20),
                    weight: rankWeight(index, factor),
                    popularity: parsed.data.popularity,
                  },
                ]
              : [];
          },
        ),
      ),
    );
    return groups.flat();
  };

  fetchTopTracks = async (credential: Credential) => {
    const groups = await Promise.all([
      ...ranges.map(async ([range, factor]) =>
        readTracks(
          await this.items(`me/top/tracks?limit=30&time_range=${range}`, credential),
          factor,
        ),
      ),
      this.items('me/player/recently-played?limit=30', credential).then((items) =>
        readTracks(items, 0.6),
      ),
    ]);
    return groups.flat().slice(0, 180);
  };

  fetchLikedTracks = async (credential: Credential) =>
    readTracks(await this.items('me/tracks?limit=50', credential), 0.7);

  fetchPlaylists = async (credential: Credential) => {
    const playlists = (await this.items('me/playlists?limit=10', credential)).flatMap((item) => {
      const parsed = playlist.safeParse(item);
      return parsed.success && label(parsed.data.name) ? [parsed.data] : [];
    });
    const results = await Promise.allSettled(
      playlists.slice(0, 8).map(async ({ id, name }) => ({
        id,
        title: label(name),
        tracks: readTracks(await this.items(`playlists/${id}/items?limit=30`, credential), 0.5),
      })),
    );
    const failure = results.find(
      (result) =>
        result.status === 'rejected' &&
        result.reason instanceof ProviderError &&
        [401, 429].includes(result.reason.status),
    );
    if (failure?.status === 'rejected') throw failure.reason;
    const imported = results.flatMap((entry) =>
      entry.status === 'fulfilled' ? [entry.value] : [],
    );
    if (playlists.length && !imported.length) throw new Error('No accessible playlist items');
    return imported;
  };

  async revoke(): Promise<Revocation> {
    return 'ACCOUNT_SETTINGS';
  }
}
