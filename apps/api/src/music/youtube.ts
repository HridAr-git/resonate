import { z } from 'zod';
import { OAuthMusicProvider } from './oauth';
import { label, ProviderError, rankWeight, type Credential, type Revocation } from './provider';

const page = z.object({ items: z.array(z.unknown()) });
const video = z.object({
  snippet: z.object({ title: z.string(), channelTitle: z.string(), categoryId: z.string() }),
});
const titled = z.object({ snippet: z.object({ title: z.string() }) });
const playlist = titled.extend({ id: z.string().regex(/^[\w-]{1,100}$/) });
const playlistVideo = z.object({
  contentDetails: z.object({ videoId: z.string().regex(/^[\w-]{11}$/) }),
});

function musicVideos(items: unknown[], factor: number) {
  return items.flatMap((item, index) => {
    const parsed = video.safeParse(item);
    if (!parsed.success || parsed.data.snippet.categoryId !== '10') return [];
    const { title, channelTitle } = parsed.data.snippet;
    return label(title) && label(channelTitle)
      ? [{ title: label(title), artist: label(channelTitle), weight: rankWeight(index, factor) }]
      : [];
  });
}

export class YouTubeProvider extends OAuthMusicProvider {
  readonly name = 'YOUTUBE';
  protected readonly endpoints = {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    scopes: ['https://www.googleapis.com/auth/youtube.readonly'],
  };

  private async items(method: string, query: Record<string, string>, credential: Credential) {
    const url = new URL('https://youtube.googleapis.com/youtube/v3/' + method);
    url.search = new URLSearchParams(query).toString();
    return page.parse(await this.fetch(url, credential)).items;
  }

  fetchTopArtists = async (credential: Credential) => {
    const results = await this.items(
      'subscriptions',
      { part: 'snippet', mine: 'true', maxResults: '30' },
      credential,
    );
    return results.flatMap((item, index) => {
      const parsed = titled.safeParse(item);
      const name = parsed.success ? label(parsed.data.snippet.title) : '';
      return name ? [{ name, genres: [], weight: rankWeight(index, 0.45) }] : [];
    });
  };

  fetchTopTracks = async () => [];

  fetchLikedTracks = async (credential: Credential) =>
    musicVideos(
      await this.items(
        'videos',
        { part: 'snippet', myRating: 'like', maxResults: '50' },
        credential,
      ),
      0.75,
    );

  fetchPlaylists = async (credential: Credential) => {
    const rows = await this.items(
      'playlists',
      { part: 'snippet', mine: 'true', maxResults: '8' },
      credential,
    );
    return Promise.all(
      rows.flatMap((item) => {
        const parsed = playlist.safeParse(item);
        const title = parsed.success ? label(parsed.data.snippet.title) : '';
        if (!parsed.success || !title) return [];
        const { id } = parsed.data;
        return [this.playlistTracks(id, credential).then((tracks) => ({ title, id, tracks }))];
      }),
    );
  };

  private async playlistTracks(id: string, credential: Credential) {
    const rows = await this.items(
      'playlistItems',
      { part: 'contentDetails', playlistId: id, maxResults: '30' },
      credential,
    );
    const ids = rows.flatMap((item) => {
      const parsed = playlistVideo.safeParse(item);
      return parsed.success ? [parsed.data.contentDetails.videoId] : [];
    });
    if (!ids.length) return [];
    return musicVideos(
      await this.items('videos', { part: 'snippet', id: ids.join(',') }, credential),
      0.5,
    );
  }

  async revoke(credential: Credential): Promise<Revocation> {
    const token = credential.refresh ?? credential.access;
    if (!token) return 'LOCAL_ONLY';
    const response = await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(7000),
      redirect: 'error',
    });
    await response.body?.cancel();
    if (response.status !== 200 && response.status !== 400)
      throw new ProviderError(response.status);
    return response.ok ? 'REVOKED' : 'ACCOUNT_SETTINGS';
  }
}
