'use client';

import { useEffect, useRef, useState } from 'react';
import { usePixelMode } from './world';

const finePointer = '(hover: hover) and (pointer: fine) and (min-width: 768px)';

export function PixelCursor() {
  const mode = usePixelMode();
  const [desktop, setDesktop] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const query = window.matchMedia(finePointer);
    const change = () => setDesktop(query.matches);
    query.addEventListener('change', change);
    change();
    return () => query.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    const element = canvas.current;
    const drawing = element?.getContext('2d');
    if (!element || !drawing || mode !== 'full') return;
    let frame = 0;
    let last = 0;
    let pixelX = 1;
    let pixelY = 1;
    const dots: { x: number; y: number; born: number }[] = [];
    const resize = () => {
      element.width = Math.min(window.innerWidth, 1280);
      element.height = Math.min(window.innerHeight, 800);
      pixelX = element.width / window.innerWidth;
      pixelY = element.height / window.innerHeight;
    };
    const tick = (now: number) => {
      frame = 0;
      drawing.clearRect(0, 0, element.width, element.height);
      while (dots[0] && now - dots[0].born > 420) dots.shift();
      for (const dot of dots) {
        const age = Math.max(0, now - dot.born);
        const x = Math.round(dot.x * pixelX);
        const y = Math.round((dot.y - age / 42) * pixelY);
        drawing.globalAlpha = Math.max(0, 0.45 - age / 925);
        drawing.fillStyle = '#9467ae';
        drawing.fillRect(x, y, 2, 6);
        drawing.fillRect(x, y, 5, 2);
        drawing.fillRect(x - 3, y + 4, 5, 3);
      }
      drawing.globalAlpha = 1;
      if (dots.length && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const move = (event: PointerEvent) => {
      const born = performance.now();
      if (event.pointerType !== 'mouse' || document.hidden || born - last < 60) return;
      last = born;
      if (dots.length >= 8) dots.shift();
      dots.push({ x: event.clientX, y: event.clientY, born });
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      dots.length = 0;
      drawing.clearRect(0, 0, element.width, element.height);
    };
    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('visibilitychange', stop);
    return () => {
      stop();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', move);
      document.removeEventListener('visibilitychange', stop);
    };
  }, [mode, desktop]);

  return mode === 'full' && desktop ? (
    <div data-pixel-slot="cursor" aria-hidden="true" role="presentation">
      <canvas ref={canvas} className="px-cursor" />
    </div>
  ) : null;
}
