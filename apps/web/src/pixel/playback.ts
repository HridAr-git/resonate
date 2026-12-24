'use client';

import { useEffect } from 'react';
import { create } from 'zustand';
import { usePixelMode } from './world';

const playback = create(() => ({ playing: false, bpm: 100, beat: 0, lastBeat: 0, level: 0 }));
export const usePlaybackState = playback;
const analyses = new WeakMap<HTMLAudioElement, { context: AudioContext; analyser: AnalyserNode }>();
let active: HTMLAudioElement | null = null;

export async function preparePreviewAnalysis(audio: HTMLAudioElement) {
  if (analyses.has(audio) || !audio.src) return;
  const url = new URL(audio.src, location.href);
  if (url.origin !== location.origin && audio.crossOrigin !== 'anonymous') return;
  if (!window.AudioContext) return;
  const context = new AudioContext();
  try {
    await context.resume();
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    const source = context.createMediaElementSource(audio);
    source.connect(analyser);
    analyser.connect(context.destination);
    analyses.set(audio, { context, analyser });
  } catch {
    void context.close();
  }
}

export function usePlaybackBeat(ref: React.RefObject<HTMLAudioElement | null>, knownBpm?: number) {
  const mode = usePixelMode();
  useEffect(() => {
    const audio = ref.current;
    if (!audio || mode !== 'full') return;
    let beats: number[] = [];
    let previousLevel = 0;
    let timer: number | undefined;
    const spectrum = new Uint8Array(128);
    const bpm = knownBpm ?? 100;
    function pulse() {
      if (!audio || active !== audio || document.hidden) return;
      const now = performance.now();
      const state = playback.getState();
      const analyser = analyses.get(audio)?.analyser;
      let level = 0;
      if (analyser) {
        analyser.getByteFrequencyData(spectrum);
        level = spectrum.slice(0, 7).reduce((sum, value) => sum + value, 0) / (255 * 7);
      }
      const gap = now - state.lastBeat;
      const detected =
        !knownBpm && analyser && level > 0.34 && level - previousLevel > 0.07 && gap > 320;
      const fallback = gap >= 60_000 / state.bpm && (knownBpm || !analyser || gap > 1100);
      previousLevel = level;
      if (detected || fallback) {
        if (detected && gap >= 330 && gap <= 950) {
          beats = [...beats.slice(-4), gap].sort((a, b) => a - b);
        }
        const median = beats[Math.floor(beats.length / 2)];
        playback.setState({
          beat: state.beat + 1,
          lastBeat: now,
          bpm: knownBpm ?? (median ? Math.round(60_000 / median) : 100),
          level,
        });
      } else if (analyser) playback.setState({ level });
    }
    const stop = () => {
      window.clearInterval(timer);
      timer = undefined;
      if (active === audio) {
        active = null;
        playback.setState({ playing: false, level: 0 });
      }
    };
    const start = () => {
      stop();
      if (audio.paused || document.hidden) return;
      active?.pause();
      active = audio;
      playback.setState({ playing: true, bpm, lastBeat: 0 });
      timer = window.setInterval(pulse, 40);
      pulse();
    };
    audio.addEventListener('play', start);
    audio.addEventListener('pause', stop);
    audio.addEventListener('ended', stop);
    document.addEventListener('visibilitychange', start);
    if (!audio.paused) start();
    return () => {
      stop();
      audio.removeEventListener('play', start);
      audio.removeEventListener('pause', stop);
      audio.removeEventListener('ended', stop);
      document.removeEventListener('visibilitychange', start);
    };
  }, [ref, knownBpm, mode]);
  useEffect(() => {
    const audio = ref.current;
    return () => {
      if (!audio) return;
      audio.pause();
      const analyser = analyses.get(audio);
      if (analyser) {
        void analyser.context.close();
        analyses.delete(audio);
      }
    };
  }, [ref]);
  return playback;
}
