import { z } from 'zod';

export const providerNames = {
  DEMO: 'Sample taste',
  SPOTIFY: 'Spotify',
  YOUTUBE: 'YouTube Music',
  LASTFM: 'Last.fm',
  APPLE: 'Apple Music',
};
export const musicProviderSchema = z.enum(['DEMO', 'SPOTIFY', 'YOUTUBE', 'LASTFM', 'APPLE']);
export type ProviderName = z.infer<typeof musicProviderSchema>;
export const sampleNames = {
  indie: 'Indie after dark',
  kpop: 'K-pop in colour',
  hiphop: 'Golden hour hip-hop',
  classical: 'Modern classical',
  bollywood: 'Bollywood rewind',
  metal: 'Heavy rotation',
  electronic: 'Late night electronics',
  soul: 'Slow-burn soul',
};
export const sampleSchema = z.enum([
  'indie',
  'kpop',
  'hiphop',
  'classical',
  'bollywood',
  'metal',
  'electronic',
  'soul',
]);
export type SampleName = z.infer<typeof sampleSchema>;
export const musicConnectSchema = z.strictObject({
  sample: sampleSchema.optional(),
  username: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,30}$/)
    .optional(),
});
export const musicConnectResponseSchema = z.strictObject({
  authorizationUrl: z.url({ protocol: /^https$/ }).nullable(),
});
export const musicOptionsSchema = z.array(
  z.strictObject({
    provider: musicProviderSchema,
    availability: z.enum(['SAMPLE', 'USERNAME', 'OAUTH', 'DISABLED']),
    detail: z.string(),
  }),
);

const musicLabel = z.string().trim().min(1).max(180);
const weight = z.number().positive().max(1);
export const artistSchema = z.object({
  name: musicLabel,
  genres: z.array(musicLabel).max(20),
  weight,
  popularity: z.number().min(0).max(100).optional(),
});
export const trackSchema = z.object({
  title: musicLabel,
  artist: musicLabel,
  album: musicLabel.optional(),
  isrc: z
    .string()
    .regex(/^[A-Z0-9]{12}$/)
    .optional(),
  weight,
});
export const playlistSchema = z.object({
  id: z.string().min(1).max(128),
  title: musicLabel,
  tracks: z.array(trackSchema).max(100),
});
export const musicSnapshotSchema = z.strictObject({
  artists: z.array(artistSchema).max(180),
  topTracks: z.array(trackSchema).max(180),
  likedTracks: z.array(trackSchema).max(100),
  playlists: z.array(playlistSchema).max(30),
});

export type ArtistSignal = z.infer<typeof artistSchema>;
export type TrackSignal = z.infer<typeof trackSchema>;
export type PlaylistSignal = z.infer<typeof playlistSchema>;
export type MusicSnapshot = z.infer<typeof musicSnapshotSchema>;
export const musicStatusSchema = z.enum(['QUEUED', 'READY', 'PARTIAL', 'REAUTH', 'ERROR']);
export const hiddenItemSchema = z.strictObject({
  kind: z.enum(['ARTIST', 'PLAYLIST']),
  key: z.string().regex(/^[a-zA-Z0-9_-]{43}$/),
  hidden: z.boolean(),
});
export const tasteResponseSchema = z.strictObject({
  itemCount: z.number().int(),
  minimum: z.number().int(),
  eligible: z.boolean(),
  genres: z.array(musicLabel),
  artists: z.array(
    z.strictObject({ key: hiddenItemSchema.shape.key, name: musicLabel, hidden: z.boolean() }),
  ),
  playlists: z.array(
    z.strictObject({ key: hiddenItemSchema.shape.key, title: musicLabel, hidden: z.boolean() }),
  ),
  tracks: z.array(
    z.strictObject({ key: hiddenItemSchema.shape.key, title: musicLabel, artist: musicLabel }),
  ),
  accounts: z.array(
    z.strictObject({
      provider: musicProviderSchema,
      status: musicStatusSchema,
      lastSync: z.iso.datetime().nullable(),
    }),
  ),
});
export const disconnectResponseSchema = z.strictObject({
  providerAccess: z.enum(['REVOKED', 'ACCOUNT_SETTINGS', 'LOCAL_ONLY']),
});
export type TasteResponse = z.infer<typeof tasteResponseSchema>;
