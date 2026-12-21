import type { ArtistSignal, PlaylistSignal, ProviderName, TrackSignal } from '@resonate/shared';
import { z } from 'zod';

export const credentialSchema = z.strictObject({
  source: z.string().optional(),
  access: z.string().optional(),
  refresh: z.string().optional(),
  expires: z.number().optional(),
});
export type Credential = z.infer<typeof credentialSchema>;
export type Authorization = { state: string; challenge: string; redirect: string };
export type Revocation = 'REVOKED' | 'ACCOUNT_SETTINGS' | 'LOCAL_ONLY';

export interface MusicProvider {
  readonly name: ProviderName;
  getAuthUrl(input: Authorization): string | null;
  handleCallback(code: string, verifier: string, redirect: string): Promise<Credential>;
  fetchTopArtists(credential: Credential): Promise<ArtistSignal[]>;
  fetchTopTracks(credential: Credential): Promise<TrackSignal[]>;
  fetchLikedTracks(credential: Credential): Promise<TrackSignal[]>;
  fetchPlaylists(credential: Credential): Promise<PlaylistSignal[]>;
  refresh(credential: Credential): Promise<Credential>;
  revoke(credential: Credential): Promise<Revocation>;
}

export abstract class DirectProvider implements MusicProvider {
  abstract readonly name: ProviderName;
  getAuthUrl() {
    return null;
  }
  async handleCallback(): Promise<Credential> {
    throw new Error('This provider uses a direct connection');
  }
  abstract fetchTopArtists(credential: Credential): Promise<ArtistSignal[]>;
  abstract fetchTopTracks(credential: Credential): Promise<TrackSignal[]>;
  abstract fetchLikedTracks(credential: Credential): Promise<TrackSignal[]>;
  abstract fetchPlaylists(credential: Credential): Promise<PlaylistSignal[]>;
  async refresh(credential: Credential) {
    return credential;
  }
  async revoke(): Promise<Revocation> {
    return 'LOCAL_ONLY';
  }
}

export class ProviderError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfterMs = 0,
  ) {
    super('The music provider returned an error');
  }
}

export async function providerJson(url: URL | string, options: RequestInit = {}): Promise<unknown> {
  const response = await fetch(url, {
    ...options,
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    const retry = response.headers.get('retry-after');
    const milliseconds = retry?.match(/^\d+$/)
      ? Number(retry) * 1000
      : retry
        ? Date.parse(retry) - Date.now()
        : 0;
    await response.body?.cancel();
    throw new ProviderError(
      response.status,
      Number.isFinite(milliseconds) ? Math.max(0, milliseconds) : 0,
    );
  }
  return response.json();
}

export const rankWeight = (index: number, factor = 1) =>
  Math.max(0.04, factor / Math.log2(index + 2));
export const label = (value: string) =>
  value
    .replace(/\+?\d[\d .()-]{8,}\d/g, '•••')
    .trim()
    .slice(0, 180);
