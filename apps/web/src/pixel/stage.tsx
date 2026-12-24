'use client';

import { useEffect, useRef, useState } from 'react';
import { props, type Animation, type CharacterId, type PropId } from './catalog';
import { characterSheet, pixelManifest } from './manifest';
import { frameAt, seasonalTheme, seededRandom } from './motion';
import { usePlaybackState } from './playback';
import { height, scenery, width, type Scene } from './scenery';
import { usePixelMode, usePixelWorld } from './world';

type Actor = {
  id: CharacterId;
  x: number;
  y: number;
  velocity?: number;
  animation: Animation;
  z?: number;
};
type Fixture = { kind: PropId; x: number; y: number; z?: number };
type SceneSet = { actors: Actor[]; objects: Fixture[] };
const sets: Record<Scene, SceneSet> = {
  skyline: {
    actors: [
      { id: 'rin', x: 20, y: 40, velocity: 3, animation: 'walk', z: 1 },
      { id: 'mira', x: 83, y: 45, velocity: 4, animation: 'walk' },
      { id: 'june', x: 155, y: 45, velocity: 4, animation: 'walk' },
    ],
    objects: [
      { kind: 'guitar', x: 39, y: 55 },
      { kind: 'boombox', x: 111, y: 60 },
      { kind: 'heart', x: 181, y: 58 },
    ],
  },
  room: {
    actors: [{ id: 'zai', x: 110, y: 42, animation: 'idle' }],
    objects: [
      { kind: 'vinyl', x: 32, y: 58 },
      { kind: 'cat', x: 167, y: 65 },
      { kind: 'crt', x: 185, y: 59 },
    ],
  },
  concert: {
    actors: [
      { id: 'noa', x: 52, y: 41, animation: 'sing' },
      { id: 'emi', x: 134, y: 40, animation: 'dance' },
    ],
    objects: [
      { kind: 'mic', x: 73, y: 55 },
      { kind: 'vinyl', x: 12, y: 58 },
      { kind: 'keytar', x: 164, y: 59 },
    ],
  },
  waiting: {
    actors: [{ id: 'sol', x: 88, y: 44, animation: 'think' }],
    objects: [
      { kind: 'radio', x: 72, y: 60 },
      { kind: 'clock', x: 128, y: 53 },
      { kind: 'cat', x: 156, y: 62 },
    ],
  },
  shop: {
    actors: [
      { id: 'june', x: 32, y: 43, animation: 'wave' },
      { id: 'navi', x: 146, y: 43, animation: 'idle' },
    ],
    objects: [
      { kind: 'jukebox', x: 111, y: 55 },
      { kind: 'cassette', x: 182, y: 61 },
    ],
  },
  rain: {
    actors: [{ id: 'mira', x: 93, y: 44, animation: 'sleep' }],
    objects: [
      { kind: 'boba', x: 138, y: 60 },
      { kind: 'cat', x: 67, y: 62 },
    ],
  },
  sakura: {
    actors: [{ id: 'zai', x: 62, y: 43, animation: 'wave' }],
    objects: [
      { kind: 'letter', x: 128, y: 53 },
      { kind: 'bird', x: 157, y: 45 },
    ],
  },
};

const sheets = new Map<string, Promise<HTMLImageElement>>();
export function useSprite(url: string) {
  const previous = sheets.get(url);
  if (previous) return previous;
  const pending = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Pixel art could not load.'));
    image.src = url;
  });
  sheets.set(url, pending);
  return pending;
}

const propIndex = new Map(props.map((kind, row) => [kind, row]));
const isVisible = (element: HTMLElement) => {
  const rect = element.getBoundingClientRect();
  return rect.top < window.innerHeight && rect.bottom > 0;
};

export default function PixelStage({
  scene,
  slot,
  character,
  crowd = 0,
}: {
  scene: Scene;
  slot: string;
  character?: CharacterId;
  crowd?: number;
}) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const mode = usePixelMode();
  const season = usePixelWorld((state) => state.season);
  const [scale, setScale] = useState(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const element = host.current;
    if (!element || mode === 'off') return;
    const resize = () =>
      setScale(Math.min(4, Math.max(1, Math.floor(element.clientWidth / width))));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, [mode]);

  useEffect(() => {
    const node = canvas.current;
    const element = host.current;
    const context = node?.getContext('2d', { alpha: false });
    if (!node || !element || !context || !pixelManifest || mode === 'off') return;
    const atlas = useSprite(pixelManifest.propImage);
    const sceneSet = sets[scene];
    const actors = sceneSet.actors
      .slice(0, 6)
      .map((actor, index) => ({
        ...actor,
        id: index === 0 && character ? character : actor.id,
      }))
      .sort((left, right) => (left.z ?? left.y) - (right.z ?? right.y));
    const highDpi = Math.min(4, Math.max(scale, Math.round(scale * window.devicePixelRatio)));
    node.width = width * highDpi;
    node.height = height * highDpi;
    context.setTransform(highDpi, 0, 0, highDpi, 0, 0);
    context.imageSmoothingEnabled = false;
    let alive = true;
    let loaded = false;
    let onscreen = isVisible(element);
    let frame = 0;
    let last = 0;
    let seconds = 0;
    let debt = 0;
    let slow = 0;
    const step = 1 / 30;
    const random = seededRandom(128);
    const dots = Array.from({ length: 15 }, () => ({
      x: random() * width,
      y: random() * height,
      velocity: 2 + random() * 8,
    }));
    const theme = season ? seasonalTheme(new Date()) : 'everyday';
    const box = (x: number, y: number, w: number, h: number, color: string) => {
      context.fillStyle = color;
      context.fillRect(x, y, w, h);
    };
    const sourceImages = new Map<CharacterId, HTMLImageElement>();
    let objects: HTMLImageElement | undefined;

    function prop(kind: PropId, x: number, y: number, tick: number) {
      const row = propIndex.get(kind);
      if (row === undefined || !objects) return;
      context?.drawImage(
        objects,
        tick * 16,
        row * 16,
        16,
        16,
        Math.round(x),
        Math.round(y),
        16,
        16,
      );
    }

    function draw() {
      if (!context) return;
      const state = usePlaybackState.getState();
      const pulse =
        mode === 'full' && state.playing
          ? Math.max(0, 2 - Math.floor((performance.now() - state.lastBeat) / 55))
          : 0;
      scenery(box, scene, seconds);
      if (scene === 'concert') {
        for (let person = 0; person < Math.min(24, Math.floor(crowd / 2)); person++) {
          const x = person * 9 + 3;
          const y = 67 + (person % 3) - (pulse && person % 2 ? 2 : 0);
          box(x + 1, y, 3, 3, person % 3 ? '#e4a58d' : '#a8b9ed');
          box(x, y + 3, 5, 4, person % 2 ? '#af85c0' : '#392c55');
        }
      }
      for (const [index, actor] of actors.entries()) {
        const sheet = characterSheet(actor.id);
        const image = sourceImages.get(actor.id);
        if (!sheet || !image) continue;
        const moving = seconds < 3 && actor.velocity;
        const name =
          mode !== 'full'
            ? 'idle'
            : state.playing
              ? actor.id === 'rin'
                ? 'headbang'
                : 'dance'
              : scene === 'skyline' && !moving
                ? ((['idle', 'dance', 'heart-eyes'] as const)[index % 3] ?? 'idle')
                : actor.animation;
        const animation = sheet.animations.find((entry) => entry.name === name);
        if (!animation) continue;
        const x = Math.round(actor.x + Math.min(3, seconds) * (actor.velocity ?? 0));
        const y = actor.y - pulse;
        const cell = frameAt(seconds, animation.fps, animation.frames, animation.loop);
        context.drawImage(image, cell * 32, animation.row * 32, 32, 32, x, y, 32, 32);
      }
      for (const object of sceneSet.objects)
        prop(
          object.kind,
          object.x,
          object.y,
          Math.floor(seconds * (object.kind === 'vinyl' ? 3 : 2)) % 4,
        );
      if (mode === 'full') {
        for (let i = 0; i < dots.length; i++) {
          const dot = dots[i];
          if (!dot) continue;
          const x = (dot.x + seconds * dot.velocity) % width;
          const y = (dot.y + seconds * (i % 2 ? 4 : 7)) % height;
          if (theme !== 'everyday' || scene === 'sakura')
            prop(theme === 'winter' ? 'snow' : 'petal', x, y, 0);
          else if (state.playing && i < 7) prop('note', x, y, 0);
          else if (scene === 'waiting' && i < 2)
            box(Math.round(x), Math.round(y / 2), 4, 1, '#e5ba92');
        }
      }
    }
    function tick(now: number) {
      if (!alive || !loaded || !onscreen || document.hidden || mode !== 'full') return;
      if (!last) last = now;
      const gap = now - last;
      last = now;
      slow = gap > 48 ? slow + 1 : Math.max(0, slow - 1);
      if (slow > 18) {
        usePixelWorld.getState().downgrade();
        return;
      }
      debt = Math.min(debt + gap / 1000, step * 3);
      if (debt >= step) {
        while (debt >= step) {
          seconds += step;
          debt -= step;
        }
        draw();
      }
      frame = requestAnimationFrame(tick);
    }
    function resume() {
      cancelAnimationFrame(frame);
      last = 0;
      debt = 0;
      slow = 0;
      if (loaded && onscreen && !document.hidden && mode === 'full')
        frame = requestAnimationFrame(tick);
    }
    const observer = new IntersectionObserver(([entry]) => {
      onscreen = Boolean(entry?.isIntersecting);
      resume();
    });
    observer.observe(element);
    document.addEventListener('visibilitychange', resume);
    void Promise.all([
      atlas,
      ...actors.map(async ({ id }) => {
        const sheet = characterSheet(id);
        if (sheet) sourceImages.set(id, await useSprite(sheet.image));
      }),
    ])
      .then(([image]) => {
        if (!alive) return;
        objects = image;
        loaded = true;
        usePixelWorld.getState().setScene(
          scene,
          actors.map(({ id }) => id),
        );
        draw();
        resume();
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('visibilitychange', resume);
    };
  }, [mode, scale, scene, character, crowd, season]);

  if (mode === 'off' || failed || !pixelManifest) return null;
  return (
    <div
      ref={host}
      className={`px-stage px-stage-${scale}`}
      aria-hidden="true"
      role="presentation"
      data-pixel-slot={slot}
      data-motion={mode}
    >
      <canvas ref={canvas} width={width} height={height} />
    </div>
  );
}
