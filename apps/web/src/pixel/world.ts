'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { create } from 'zustand';
import type { CharacterId } from './catalog';
import { effectiveMode, type Mode } from './motion';

const key = 'resonate.pixel.mode';
const seasonKey = 'resonate.pixel.season';
type World = {
  mode: Mode;
  slow: boolean;
  season: boolean;
  scope: string;
  mood: string;
  cast: CharacterId[];
  setMode: (mode: Mode) => void;
  setSeason: (enabled: boolean) => void;
  useProfile: (id: string) => void;
  initialize: () => void;
  downgrade: () => void;
  setScene: (mood: string, cast: CharacterId[]) => void;
};

function read(name: string) {
  try {
    return window.localStorage.getItem(name);
  } catch {
    return null;
  }
}
function write(name: string, value: string) {
  try {
    window.localStorage.setItem(name, value);
  } catch {
    /* Browser storage is optional. */
  }
}
function readMode(scope: string): Mode {
  const value = (scope && read(key + scope)) || read(key);
  return value === 'off' || value === 'reduced' ? value : 'full';
}

export const usePixelWorld = create<World>((set, get) => ({
  mode: 'full',
  slow: false,
  season: true,
  scope: '',
  mood: 'calm',
  cast: [],
  initialize: () => set({ mode: readMode(get().scope), season: read(seasonKey) !== 'off' }),
  useProfile: (id) => {
    const scope = ':' + id;
    set({ scope, mode: readMode(scope) });
  },
  setMode: (mode) => {
    if (get().scope) write(key + get().scope, mode);
    write(key, mode);
    set({ mode, slow: false });
  },
  setSeason: (season) => {
    write(seasonKey, season ? 'on' : 'off');
    set({ season });
  },
  downgrade: () => set({ slow: true }),
  setScene: (mood, cast) => set({ mood, cast }),
}));

const motionQuery = '(prefers-reduced-motion: reduce)';
const osReduced = () => window.matchMedia(motionQuery).matches;
const serverReduced = () => true;
const subscribe = (listener: () => void) => {
  const query = window.matchMedia(motionQuery);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
};

export function usePixelMode() {
  const mode = usePixelWorld((state) => state.mode);
  const slow = usePixelWorld((state) => state.slow);
  return effectiveMode(mode, useSyncExternalStore(subscribe, osReduced, serverReduced), slow);
}

export function PixelPreferencesLoader() {
  useEffect(() => usePixelWorld.getState().initialize(), []);
  return null;
}
