'use client';

import { useState } from 'react';
import {
  animations,
  cast,
  props,
  type Animation,
  type CharacterId,
} from '../../../src/pixel/catalog';
import { PixelProp, PixelSprite } from '../../../src/pixel/sprite';

export function PixelGallery() {
  const [playing, setPlaying] = useState(true);
  const [scale, setScale] = useState<2 | 3 | 4>(2);
  return (
    <main className="frame px-gallery" data-pixel-page="gallery">
      <h1>Pixel gallery</h1>
      <div className="px-demo-actions">
        <button className="flow-button" type="button" onClick={() => setPlaying(!playing)}>
          {playing ? 'Pause gallery' : 'Play gallery'}
        </button>
        <label>
          Scale{' '}
          <select
            value={scale}
            onChange={(event) => setScale(Number(event.target.value) as 2 | 3 | 4)}
          >
            <option value={2}>2×</option>
            <option value={3}>3×</option>
            <option value={4}>4×</option>
          </select>
        </label>
      </div>
      {(Object.keys(cast) as CharacterId[]).map((id) => (
        <section key={id}>
          <h2>{cast[id].name}</h2>
          <ul className="px-gallery-grid">
            {(Object.keys(animations) as Animation[]).map((anim) => (
              <li key={anim}>
                <PixelSprite character={id} anim={anim} scale={scale} playing={playing} />
                <span>{anim}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section>
        <h2>Props</h2>
        <ul className="px-gallery-grid">
          {props.map((kind) => (
            <li key={kind}>
              <PixelProp kind={kind} animate={playing} />
              <span>{kind}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
