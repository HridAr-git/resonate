import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { createApp } from '../app';
import { createRuntime } from '../runtime';
import { audioTestAccount } from '../test-account';
import { SpotifyProvider } from './spotify';

it.runIf(Boolean(process.env.TEST_DATABASE_URL))(
  'imports keyless taste, protects hidden controls, and binds PKCE to one user and session',
  async () => {
    const origin = 'http://localhost:3000';
    const runtime = createRuntime({
      NODE_ENV: 'test',
      DATABASE_URL: process.env.TEST_DATABASE_URL,
      APP_ORIGIN: origin,
    });
    const spotify = new SpotifyProvider('test-oauth-client');
    const demo = runtime.music.providers.get('DEMO')!;
    const sample = { source: 'indie' };
    let sentVerifier = '';
    spotify.handleCallback = async (_code, verifier) => {
      sentVerifier = verifier;
      return { access: 'fake-provider-token', expires: Date.now() + 3600_000 };
    };
    spotify.fetchTopArtists = () => demo.fetchTopArtists(sample);
    spotify.fetchTopTracks = () => demo.fetchTopTracks(sample);
    spotify.fetchLikedTracks = () => demo.fetchLikedTracks(sample);
    spotify.fetchPlaylists = async () => [];
    runtime.music.providers.set('SPOTIFY', spotify);
    const app = await createApp(runtime);
    await app.init();
    const db = runtime.db!;
    const owner = await audioTestAccount(db, 'MUSIC');
    const outsider = await audioTestAccount(db, 'MUSIC');
    const early = await audioTestAccount(db, 'FACE');
    const server = app.getHttpAdapter().getInstance();
    const get = (path: string, cookie: string) =>
      server.inject({ method: 'GET', url: '/api/v1/music/' + path, headers: { cookie } });
    const post = (path: string, cookie: string, payload: unknown = {}) =>
      server.inject({
        method: 'POST',
        url: '/api/v1/music/' + path,
        headers: { origin, cookie },
        payload,
      });

    try {
      expect((await get('taste', early.cookie)).statusCode).toBe(403);
      expect((await get('taste', owner.cookie)).json()).toMatchObject({
        eligible: false,
        itemCount: 0,
      });
      expect((await post('DEMO/connect', owner.cookie, { sample: 'indie' })).statusCode).toBe(200);
      const seeded = (await get('taste', owner.cookie)).json();
      expect(seeded).toMatchObject({
        itemCount: 24,
        eligible: true,
        accounts: [{ provider: 'DEMO', status: 'READY' }],
      });
      expect((await db.user.findUniqueOrThrow({ where: { id: owner.id } })).onboardingStatus).toBe(
        'COMPLETE',
      );
      expect((await post('APPLE/connect', owner.cookie, { sample: 'indie' })).statusCode).toBe(200);
      expect((await get('taste', owner.cookie)).json().itemCount).toBe(24);
      const hidden = { kind: 'ARTIST', key: seeded.artists[0].key, hidden: true };
      expect((await post('hidden', outsider.cookie, hidden)).statusCode).toBe(404);
      expect((await post('hidden', owner.cookie, hidden)).statusCode).toBe(204);
      expect((await get('taste', owner.cookie)).json()).toMatchObject({
        itemCount: 24,
        artists: [expect.objectContaining({ hidden: true }), ...seeded.artists.slice(1)],
      });
      expect((await get('taste', outsider.cookie)).json().artists).toEqual([]);

      const connect = await post('SPOTIFY/connect', owner.cookie);
      const url = new URL(connect.json().authorizationUrl);
      expect(url.searchParams.get('code_challenge_method')).toBe('S256');
      const state = url.searchParams.get('state');
      const callback = `SPOTIFY/callback?state=${state}&code=vendor-code`;
      expect((await get(callback, outsider.cookie)).headers.location).toContain('failed');
      expect((await get(callback, owner.cookie)).headers.location).toContain('connected');
      expect(url.searchParams.get('code_challenge')).toBe(
        createHash('sha256').update(sentVerifier).digest('base64url'),
      );
      expect((await get(callback, owner.cookie)).headers.location).toContain('failed');
      const stored = await db.musicAccount.findUniqueOrThrow({
        where: { userId_provider: { userId: owner.id, provider: 'SPOTIFY' } },
      });
      expect(stored.credential).not.toContain('fake-provider-token');
      expect((await get('taste', owner.cookie)).body).not.toContain(stored.credential);
      expect((await post('SPOTIFY/disconnect', owner.cookie)).json()).toEqual({
        providerAccess: 'ACCOUNT_SETTINGS',
      });
      expect((await post('DEMO/disconnect', owner.cookie)).statusCode).toBe(200);
      expect((await post('APPLE/disconnect', owner.cookie)).statusCode).toBe(200);
      expect((await get('taste', owner.cookie)).json()).toMatchObject({
        eligible: false,
        itemCount: 0,
        accounts: [],
      });
      expect((await db.user.findUniqueOrThrow({ where: { id: owner.id } })).onboardingStatus).toBe(
        'MUSIC',
      );
    } finally {
      await db.user.deleteMany({ where: { id: { in: [owner.id, outsider.id, early.id] } } });
      await app.close();
    }
  },
  20_000,
);
