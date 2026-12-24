import type { Animation, CharacterId } from './catalog';

export type Mode = 'full' | 'reduced' | 'off';

export function effectiveMode(mode: Mode, prefersReduced: boolean, slow: boolean): Mode {
  if (mode === 'off') return 'off';
  return prefersReduced || slow || mode === 'reduced' ? 'reduced' : 'full';
}

export function frameAt(seconds: number, fps: number, frames: number, loop: boolean) {
  const frame = Math.max(0, Math.floor(seconds * fps + 1e-7));
  return loop ? frame % frames : Math.min(frames - 1, frame);
}

export function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const reactions = {
  match: 'heart-eyes',
  tap: 'cheer',
  skip: 'wave',
  warning: 'surprised',
  fail: 'sad',
  lock: 'sleep',
  typing: 'think',
  preview: 'dance',
  pause: 'idle',
  sent: 'cheer',
} as const satisfies Record<string, Animation>;

export function outfit(genre?: string): CharacterId {
  const label = genre?.toLowerCase() ?? '';
  if (/rock|metal|punk/.test(label)) return 'rin';
  if (/hip.hop|rap/.test(label)) return 'sol';
  if (/classical|orchestra|baroque/.test(label)) return 'noa';
  if (/k.pop/.test(label)) return 'emi';
  if (/bollywood|desi|filmi/.test(label)) return 'zai';
  if (/electro|techno|house|synth/.test(label)) return 'navi';
  return 'mira';
}

export function seasonalTheme(date: Date) {
  const month = date.getMonth() + 1;
  if (month === 12) return 'winter';
  if (month >= 3 && month <= 5) return 'spring';
  return 'everyday';
}
