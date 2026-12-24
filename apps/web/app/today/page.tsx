'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ListeningPreview } from '../../components/listening-preview';
import { PixelScene } from '../../src/pixel/scene';
import { PixelCharacter, PixelGuide, PixelParticles, PixelProp } from '../../src/pixel/sprite';
import { usePlaybackState } from '../../src/pixel/playback';

export default function TodayPage() {
  const [status, setStatus] = useState<'match' | 'vibing' | 'skipping' | 'waiting'>('match');
  const [seconds, setSeconds] = useState(30);
  const playing = usePlaybackState((state) => state.playing);

  useEffect(() => {
    if (status !== 'skipping') return;
    const timer = window.setTimeout(() => {
      setSeconds(30);
      setStatus('waiting');
    }, 700);
    return () => window.clearTimeout(timer);
  }, [status]);
  useEffect(() => {
    if (status !== 'waiting') return;
    const timer = window.setInterval(() => setSeconds((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  return (
    <main className="flow sound px-demo">
      <h1>Today</h1>
      <p>Try a sample match. This preview uses fictional listeners.</p>
      {status === 'waiting' ? (
        <section aria-labelledby="waiting-heading" data-pixel-page="waiting">
          <PixelScene scene="waiting" slot="waiting-rooftop" />
          <h2 id="waiting-heading">The next set is warming up</h2>
          <p className="px-clock-label">
            <PixelProp kind="clock" scale={1} />{' '}
            {seconds ? `Demo countdown · ${seconds}s` : 'Demo countdown complete'}
          </p>
          <div className="px-demo-actions">
            <button className="flow-button" type="button" onClick={() => setStatus('match')}>
              Preview a match
            </button>
          </div>
        </section>
      ) : (
        <section aria-labelledby="match-preview" data-pixel-page="today-match">
          <div className="sound-hero px-match-head">
            <h2 id="match-preview">June &amp; you</h2>
            <p>Dream pop and late-night playlists</p>
            <div className="px-duo" data-pixel-slot="match-duo">
              <PixelCharacter
                character="june"
                anim={status === 'skipping' ? 'wave' : playing ? 'dance' : 'heart-eyes'}
                accessory="vinyl"
                interactive
              />
              <PixelProp
                kind={
                  status === 'skipping'
                    ? 'broken-heart'
                    : status === 'vibing'
                      ? 'high-five'
                      : 'heart'
                }
                animate
              />
              <PixelCharacter
                character="mira"
                anim={status === 'vibing' ? 'cheer' : status === 'skipping' ? 'sad' : 'dance'}
                flip
              />
              <PixelParticles key={status} kind={status === 'vibing' ? 'note' : 'heart'} />
            </div>
          </div>
          <ListeningPreview />
          <div className="px-demo-actions">
            {status === 'vibing' ? (
              <Link className="button-link" href="/chat">
                Open demo chat
              </Link>
            ) : (
              <button
                type="button"
                className="flow-button"
                disabled={status === 'skipping'}
                onClick={() => setStatus('vibing')}
              >
                Start vibing
              </button>
            )}
            <button
              type="button"
              className="flow-secondary"
              disabled={status === 'skipping'}
              onClick={() => setStatus('skipping')}
            >
              Skip
            </button>
          </div>
        </section>
      )}
      {status === 'skipping' && (
        <PixelGuide slot="skip-goodbye" character="june" anim="wave" prop="broken-heart" />
      )}
    </main>
  );
}
