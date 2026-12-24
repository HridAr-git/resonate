'use client';

import { useEffect, useState } from 'react';
import { AudioLines, Eye, EyeOff, Music2, Disc3 } from 'lucide-react';
import {
  disconnectResponseSchema,
  musicConnectResponseSchema,
  musicOptionsSchema,
  providerNames,
  sampleNames,
  tasteResponseSchema,
  type ProviderName,
  type SampleName,
  type TasteResponse,
} from '@resonate/shared';
import { api, json } from '../join/client';
import { PromptSong } from './prompt-song';
import { PixelScene } from '../../src/pixel/scene';
import { PixelGuide, PixelProp, PixelSprite } from '../../src/pixel/sprite';
import { outfit } from '../../src/pixel/motion';
import type { CharacterId } from '../../src/pixel/catalog';

const statuses = {
  QUEUED: 'Syncing',
  READY: 'Connected',
  PARTIAL: 'Partially synced',
  REAUTH: 'Reconnect required',
  ERROR: 'Sync unavailable',
};
const nothing = { parse: () => undefined };
type Provider = ReturnType<typeof musicOptionsSchema.parse>[number];
const playerCast: Record<string, CharacterId> = {
  DEMO: 'june',
  SPOTIFY: 'rin',
  APPLE: 'emi',
  YOUTUBE: 'sol',
  LASTFM: 'navi',
};

export function MusicFlow() {
  const [taste, setTaste] = useState<TasteResponse>();
  const [providers, setProviders] = useState<Provider[]>([]);
  const [sample, setSample] = useState<SampleName>('indie');
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const connection = new URLSearchParams(window.location.search).get('connection');
    if (connection) {
      window.history.replaceState(null, '', window.location.pathname);
      if (connection === 'failed')
        setError('Music authorization expired or failed. Connect again to retry.');
      if (connection === 'cancelled') setNotice('Music connection cancelled.');
    }
    void Promise.all([
      api('music/providers', musicOptionsSchema),
      api('music/taste', tasteResponseSchema),
    ])
      .then(([options, result]) => {
        if (active) {
          setProviders(options);
          setTaste(result);
        }
      })
      .catch((failure: Error) => {
        if (active) setError(failure.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const syncing = taste?.accounts.some((account) => account.status === 'QUEUED') ?? false;
  const sampleProvider = providers.find(
    ({ provider, availability }) => provider === 'DEMO' && availability === 'SAMPLE',
  );
  useEffect(() => {
    if (!syncing) return;
    const timer = window.setInterval(() => {
      void api('music/taste', tasteResponseSchema)
        .then(setTaste)
        .catch(() => undefined);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [syncing]);

  async function work(operation: () => Promise<string | void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const message = await operation();
      if (message) setNotice(message);
      setTaste(await api('music/taste', tasteResponseSchema));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'We couldn’t update your sound.');
    } finally {
      setBusy(false);
    }
  }

  async function connect(provider: Provider) {
    await work(async () => {
      const payload =
        provider.availability === 'SAMPLE'
          ? { sample }
          : provider.availability === 'USERNAME'
            ? { username }
            : {};
      const result = await api(
        `music/${provider.provider}/connect`,
        musicConnectResponseSchema,
        json('POST', payload),
      );
      if (result.authorizationUrl) window.location.assign(result.authorizationUrl);
    });
  }

  async function disconnect(provider: ProviderName) {
    await work(async () => {
      const response = await api(
        `music/${provider}/disconnect`,
        disconnectResponseSchema,
        json('POST', {}),
      );
      return response.providerAccess === 'ACCOUNT_SETTINGS'
        ? 'Local music data removed. Remove Resonate from the provider’s account settings to revoke access there.'
        : 'Music source and its local data removed.';
    });
  }

  const hiddenButton = (
    kind: 'ARTIST' | 'PLAYLIST',
    key: string,
    hidden: boolean,
    name: string,
  ) => (
    <button
      type="button"
      className="sound-hide"
      disabled={busy}
      aria-pressed={hidden}
      aria-label={`${hidden ? 'Show' : 'Hide'} ${name}`}
      onClick={() =>
        void work(() => api('music/hidden', nothing, json('POST', { kind, key, hidden: !hidden })))
      }
    >
      {hidden ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
    </button>
  );

  return (
    <main className="flow sound">
      <a href="/" className="flow-back">
        <AudioLines size={20} aria-hidden="true" /> Back to home
      </a>
      <h1>{taste?.itemCount ? 'Your Sound.' : 'Bring your music.'}</h1>
      {loading && <p role="status">Loading your sound…</p>}
      {error && (
        <p role="alert" className="flow-error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!loading && !taste && (
        <>
          <PixelGuide slot="music-empty" character="noa" prop="ghost" />
          <a className="button-link" href="/join">
            Return to setup
          </a>
        </>
      )}
      {taste && (
        <>
          {taste.itemCount > 0 ? (
            <section aria-label="Taste preview" className="sound-hero">
              <Disc3 size={43} aria-hidden="true" />
              <p>{taste.genres.slice(0, 3).join(' · ') || 'Your listening profile'}</p>
              <span>{taste.itemCount} artists and tracks</span>
              {taste.eligible && <strong>Music setup complete</strong>}
              {taste.genres.length > 0 && (
                <div className="px-vinyl-wall" aria-hidden="true">
                  {taste.genres.slice(0, 6).map((genre) => (
                    <PixelProp key={genre} kind="vinyl" animate />
                  ))}
                </div>
              )}
              <PixelScene
                scene="concert"
                slot="your-sound-concert"
                character={outfit(taste.genres[0])}
                crowd={taste.itemCount}
              />
            </section>
          ) : (
            <p>
              Connect a source or try a fictional taste profile to see what your listening says
              about you.
            </p>
          )}
          {!taste.eligible && (
            <p>Music setup needs at least {taste.minimum} unique artists and tracks.</p>
          )}
          {syncing && (
            <>
              <p role="status">Your music is syncing. This screen updates when it’s ready.</p>
              <PixelGuide slot="music-sync" character="june" anim="walk" prop="note" />
              <PixelScene scene="shop" slot="music-jukebox" />
            </>
          )}
          {sampleProvider && (
            <div className="sound-sample">
              <label>
                Sample taste profile
                <select
                  value={sample}
                  onChange={(event) => setSample(event.target.value as SampleName)}
                >
                  {Object.entries(sampleNames).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="flow-button"
                disabled={busy}
                onClick={() => void connect(sampleProvider)}
              >
                Use sample taste profile
              </button>
            </div>
          )}
          <section className="sound-section" aria-labelledby="music-sources">
            <h2 id="music-sources">Music sources</h2>
            <div className="sound-sources">
              {providers.map((provider) => {
                const account = taste.accounts.find((item) => item.provider === provider.provider);
                if (provider.provider === 'DEMO' && !account) return null;
                return (
                  <article key={provider.provider}>
                    <div className="px-provider">
                      <div>
                        <h3>
                          {providerNames[provider.provider]}
                          {provider.provider === 'YOUTUBE' && <small>Beta</small>}
                        </h3>
                        <p>{account ? statuses[account.status] : provider.detail}</p>
                        {account?.lastSync && (
                          <p>Synced {new Date(account.lastSync).toLocaleDateString()}</p>
                        )}
                      </div>
                      <PixelSprite
                        character={playerCast[provider.provider] ?? 'mira'}
                        anim={account?.status === 'QUEUED' ? 'walk' : 'idle'}
                        scale={1}
                      />
                    </div>
                    {provider.availability === 'USERNAME' && !account && (
                      <label>
                        Last.fm username
                        <input
                          autoComplete="off"
                          value={username}
                          maxLength={30}
                          onChange={(event) => setUsername(event.target.value)}
                        />
                      </label>
                    )}
                    <div className="flow-actions">
                      {provider.provider !== 'DEMO' &&
                        provider.availability !== 'DISABLED' &&
                        (!account ||
                          account.status === 'REAUTH' ||
                          provider.availability === 'SAMPLE') && (
                          <button
                            type="button"
                            className="flow-secondary"
                            disabled={
                              busy || (provider.availability === 'USERNAME' && !username.trim())
                            }
                            onClick={() => void connect(provider)}
                          >
                            {account?.status === 'REAUTH'
                              ? 'Reconnect'
                              : provider.provider === 'APPLE'
                                ? 'Use Apple Music sample'
                                : 'Connect'}
                          </button>
                        )}
                      {account && (
                        <button
                          type="button"
                          className="flow-secondary"
                          disabled={busy}
                          onClick={() => void disconnect(provider.provider)}
                        >
                          Disconnect
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            {taste.accounts.length > 0 && (
              <button
                type="button"
                className="flow-secondary"
                disabled={busy || syncing}
                onClick={() =>
                  void work(async () => {
                    await api('music/sync', nothing, json('POST', {}));
                    return 'Sync request processed. Recently synced sources may already be up to date.';
                  })
                }
              >
                Sync music
              </button>
            )}
          </section>
          <details className="sound-section">
            <summary>What we read and how it’s used</summary>
            <p>
              Approved connections read listening signals such as artists, tracks, likes, and
              playlists. Access is read-only. Disconnecting removes the source and its imported data
              from Resonate. Hidden artists and playlists still count toward compatibility and stay
              out of what other users see.
            </p>
          </details>
          {taste.artists.length > 0 && (
            <section className="sound-section" aria-labelledby="top-artists">
              <h2 id="top-artists">Your top artists</h2>
              <ul className="sound-list">
                {taste.artists.map(({ key, name, hidden }) => (
                  <li key={key}>
                    <Music2 aria-hidden="true" />{' '}
                    <span>
                      {name}
                      {hidden && <small>Hidden</small>}
                    </span>
                    {hiddenButton('ARTIST', key, hidden, name)}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {taste.playlists.length > 0 && (
            <section className="sound-section" aria-labelledby="playlists">
              <h2 id="playlists">Playlists</h2>
              <ul className="sound-list">
                {taste.playlists.map(({ key, title, hidden }) => (
                  <li key={key}>
                    <Disc3 aria-hidden="true" />{' '}
                    <span>
                      {title}
                      {hidden && <small>Hidden</small>}
                    </span>
                    {hiddenButton('PLAYLIST', key, hidden, title)}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {taste.eligible && <PromptSong tracks={taste.tracks} />}
          {taste.tracks.length > 0 && (
            <section className="sound-section" aria-labelledby="tracks">
              <h2 id="tracks">Track rotation</h2>
              <ul className="sound-list">
                {taste.tracks.slice(0, 15).map(({ key, title, artist }) => (
                  <li key={key}>
                    <Music2 aria-hidden="true" />
                    <span>
                      {title}
                      <small>{artist}</small>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </main>
  );
}
