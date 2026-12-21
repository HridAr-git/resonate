import { z } from 'zod';
import {
  DirectProvider,
  label,
  ProviderError,
  providerJson,
  rankWeight,
  type Credential,
} from './provider';

const names = z.object({ name: z.string() });
const track = names.extend({ artist: names });
const ranges = [
  ['1month', 1],
  ['3month', 0.85],
  ['12month', 0.65],
] as const;

function readTracks(rows: unknown[], factor: number) {
  return rows.flatMap((item, index) => {
    const result = track.safeParse(item);
    if (!result.success) return [];
    const title = label(result.data.name);
    const artist = label(result.data.artist.name);
    return title && artist ? [{ title, artist, weight: rankWeight(index, factor) }] : [];
  });
}

export class LastFmProvider extends DirectProvider {
  readonly name = 'LASTFM';
  constructor(private readonly key: string) {
    super();
  }

  private async get(method: string, source: string | undefined, period?: string) {
    if (!source) throw new ProviderError(400);
    const url = new URL('https://ws.audioscrobbler.com/2.0/');
    url.search = new URLSearchParams({
      method,
      user: source,
      api_key: this.key,
      format: 'json',
      limit: '30',
      ...(period ? { period } : {}),
    }).toString();
    const response = await providerJson(url);
    const error = z.object({ error: z.number() }).safeParse(response);
    if (error.success) throw new ProviderError(error.data.error === 29 ? 429 : 502);
    return response;
  }

  async fetchTopArtists(credential: Credential) {
    const schema = z.object({ topartists: z.object({ artist: z.array(names) }) });
    const groups = await Promise.all(
      ranges.map(async ([range, factor]) =>
        schema
          .parse(await this.get('user.getTopArtists', credential.source, range))
          .topartists.artist.flatMap((item, index) => {
            const name = label(item.name);
            return name ? [{ name, weight: rankWeight(index, factor), genres: [] }] : [];
          }),
      ),
    );
    return groups.flat();
  }

  async fetchTopTracks(credential: Credential) {
    const schema = z.object({ toptracks: z.object({ track: z.array(z.unknown()) }) });
    const groups = await Promise.all(
      ranges.map(async ([range, factor]) =>
        readTracks(
          schema.parse(await this.get('user.getTopTracks', credential.source, range)).toptracks
            .track,
          factor,
        ),
      ),
    );
    return groups.flat();
  }

  async fetchLikedTracks(credential: Credential) {
    const schema = z.object({ lovedtracks: z.object({ track: z.array(z.unknown()) }) });
    return readTracks(
      schema.parse(await this.get('user.getLovedTracks', credential.source)).lovedtracks.track,
      0.6,
    );
  }

  async fetchPlaylists() {
    return [];
  }
}
