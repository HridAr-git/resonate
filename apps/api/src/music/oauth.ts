import { z } from 'zod';
import {
  ProviderError,
  providerJson,
  type Authorization,
  type Credential,
  type MusicProvider,
  type Revocation,
} from './provider';

type OAuthEndpoints = { authorize: string; token: string; scopes: string[] };
const tokenSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().positive(),
});

export abstract class OAuthMusicProvider implements MusicProvider {
  abstract readonly name: 'SPOTIFY' | 'YOUTUBE';
  protected abstract readonly endpoints: OAuthEndpoints;

  constructor(
    protected readonly clientId: string,
    protected readonly clientSecret?: string,
  ) {}

  getAuthUrl(input: Authorization) {
    const url = new URL(this.endpoints.authorize);
    url.search = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: input.redirect,
      response_type: 'code',
      scope: this.endpoints.scopes.join(' '),
      state: input.state,
      code_challenge: input.challenge,
      code_challenge_method: 'S256',
      ...(this.name === 'YOUTUBE' ? { access_type: 'offline', prompt: 'consent' } : {}),
    }).toString();
    return url.toString();
  }

  private async tokenRequest(fields: Record<string, string>, existingRefresh?: string) {
    try {
      const data = tokenSchema.parse(
        await providerJson(this.endpoints.token, {
          method: 'POST',
          body: new URLSearchParams({
            client_id: this.clientId,
            ...(this.clientSecret ? { client_secret: this.clientSecret } : {}),
            ...fields,
          }),
        }),
      );
      return {
        access: data.access_token,
        refresh: data.refresh_token ?? existingRefresh,
        expires: Date.now() + data.expires_in * 1000,
      };
    } catch (error) {
      if (
        fields.grant_type === 'refresh_token' &&
        error instanceof ProviderError &&
        error.status === 400
      ) {
        throw new ProviderError(401);
      }
      throw error;
    }
  }

  async handleCallback(code: string, verifier: string, redirect: string) {
    return this.tokenRequest({
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
      redirect_uri: redirect,
    });
  }

  async refresh(credential: Credential) {
    if (!credential.refresh) throw new ProviderError(401);
    return this.tokenRequest(
      { grant_type: 'refresh_token', refresh_token: credential.refresh },
      credential.refresh,
    );
  }

  protected fetch(url: URL | string, credential: Credential) {
    if (!credential.access) throw new ProviderError(401);
    return providerJson(url, { headers: { Authorization: 'Bearer ' + credential.access } });
  }

  abstract fetchTopArtists: MusicProvider['fetchTopArtists'];
  abstract fetchTopTracks: MusicProvider['fetchTopTracks'];
  abstract fetchLikedTracks: MusicProvider['fetchLikedTracks'];
  abstract fetchPlaylists: MusicProvider['fetchPlaylists'];
  abstract revoke(credential: Credential): Promise<Revocation>;
}
