import { musicOptionsSchema, type ProviderName } from '@resonate/shared';
import { z } from 'zod';
import { SampleMusicProvider } from './demo';
import { LastFmProvider } from './lastfm';
import { SpotifyProvider } from './spotify';
import { YouTubeProvider } from './youtube';
import type { MusicProvider } from './provider';

export function musicSettings(env: NodeJS.ProcessEnv) {
  const providers = new Map<ProviderName, MusicProvider>();
  const demo = env.NODE_ENV !== 'production';
  if (demo) {
    providers.set('DEMO', new SampleMusicProvider('DEMO'));
    providers.set('APPLE', new SampleMusicProvider('APPLE'));
  }
  if (env.SPOTIFY_APPROVED_USE === 'true' && env.SPOTIFY_CLIENT_ID) {
    providers.set('SPOTIFY', new SpotifyProvider(env.SPOTIFY_CLIENT_ID));
  }
  if (env.GOOGLE_APPROVED_USE === 'true' && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    providers.set('YOUTUBE', new YouTubeProvider(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET));
  }
  if (env.LASTFM_API_KEY) providers.set('LASTFM', new LastFmProvider(env.LASTFM_API_KEY));

  return {
    providers,
    redisUrl: env.REDIS_URL ? z.url({ protocol: /^rediss?$/ }).parse(env.REDIS_URL) : null,
    options: musicOptionsSchema.parse([
      {
        provider: 'DEMO',
        availability: demo ? 'SAMPLE' : 'DISABLED',
        detail: 'Eight fictional listening profiles.',
      },
      {
        provider: 'SPOTIFY',
        availability: providers.has('SPOTIFY') ? 'OAUTH' : 'DISABLED',
        detail: providers.has('SPOTIFY')
          ? 'Connect approved read-only Spotify access.'
          : 'Compatibility use requires Spotify approval.',
      },
      {
        provider: 'YOUTUBE',
        availability: providers.has('YOUTUBE') ? 'OAUTH' : 'DISABLED',
        detail: providers.has('YOUTUBE')
          ? 'Read music likes and playlists through YouTube Data API.'
          : 'Beta · Compatibility use requires YouTube approval.',
      },
      {
        provider: 'LASTFM',
        availability: providers.has('LASTFM') ? 'USERNAME' : 'DISABLED',
        detail: providers.has('LASTFM')
          ? 'Import public listening data by username.'
          : 'Connects public listening data when configured.',
      },
      {
        provider: 'APPLE',
        availability: demo ? 'SAMPLE' : 'DISABLED',
        detail: 'Sample connection for the prototype.',
      },
    ]),
  };
}

export type MusicSettings = ReturnType<typeof musicSettings>;
