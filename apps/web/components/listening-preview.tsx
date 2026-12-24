'use client';

import { Disc3, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PixelCharacter, PixelErrorBoundary } from '../src/pixel/sprite';
import { preparePreviewAnalysis, usePlaybackBeat } from '../src/pixel/playback';
import { usePixelMode } from '../src/pixel/world';

export function ListeningPreview({ tempo = 92 }: { tempo?: number | null }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const pixelMode = usePixelMode();
  usePlaybackBeat(audio, tempo ?? undefined);

  useEffect(() => setReady(true), []);

  async function toggle() {
    const track = audio.current;
    if (!track) return;
    if (!track.paused) {
      track.pause();
      return;
    }
    setFailed(false);
    try {
      if (tempo === null && pixelMode === 'full') preparePreviewAnalysis(track);
      await track.play();
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="listening-preview">
      <span className="preview-art" aria-hidden="true">
        <Disc3 size={24} />
      </span>
      <div className="preview-title">
        <strong>Sunset Circuit</strong>
        <span>{failed ? 'Preview unavailable' : 'Instrumental demo track'}</span>
      </div>
      <div className="px-mini">
        <PixelErrorBoundary>
          <PixelCharacter character="mira" anim={playing ? 'headbang' : 'idle'} scale={2} />
        </PixelErrorBoundary>
        <div
          className="equalizer"
          data-playing={playing && pixelMode === 'full'}
          aria-hidden="true"
        >
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
      </div>
      <button
        className="preview-play"
        type="button"
        disabled={!ready}
        onClick={() => void toggle()}
        aria-label={playing ? 'Pause Sunset Circuit' : 'Play Sunset Circuit'}
      >
        {playing ? (
          <Pause size={17} fill="currentColor" aria-hidden="true" />
        ) : (
          <Play size={17} fill="currentColor" aria-hidden="true" />
        )}
      </button>
      {/* The preview is instrumental, and its title and playback controls are available above. */}
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio
        ref={audio}
        src="/art/sunset-circuit.mp3"
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />
    </div>
  );
}
