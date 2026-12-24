'use client';

import { Component, useEffect, useState, type ReactNode } from 'react';
import { cast, type Animation, type CharacterId, type PropId } from './catalog';
import { seasonalTheme, seededRandom } from './motion';
import { usePixelMode, usePixelWorld } from './world';

export class PixelErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function PixelSprite({
  character,
  anim = 'idle',
  scale = 2,
  flip = false,
  playing = true,
  onAnimationEnd,
}: {
  character: CharacterId;
  anim?: Animation;
  scale?: 1 | 2 | 3 | 4;
  flip?: boolean;
  playing?: boolean;
  onAnimationEnd?: () => void;
}) {
  const mode = usePixelMode();
  if (mode === 'off' || !cast[character]) return null;
  const name = mode === 'reduced' ? 'idle' : anim;
  return (
    <span
      key={name}
      aria-hidden="true"
      role="presentation"
      className={`px-sprite px-c-${character} px-a-${name} px-scale-${scale}${flip ? ' px-flip' : ''}`}
      data-pixel-sprite={character}
      data-anim={name}
      data-static={mode !== 'full' || !playing}
      data-loop={['cheer', 'sad', 'surprised', 'heart-eyes'].includes(name) ? 'once' : 'loop'}
      onAnimationEnd={onAnimationEnd}
    />
  );
}

export function PixelProp({
  kind,
  scale = 2,
  animate = false,
}: {
  kind: PropId;
  scale?: 1 | 2 | 3 | 4;
  animate?: boolean;
}) {
  const mode = usePixelMode();
  if (mode === 'off') return null;
  return (
    <span
      aria-hidden="true"
      role="presentation"
      className={`px-prop px-p-${kind} px-scale-${scale}`}
      data-pixel-prop={kind}
      data-animated={animate && mode === 'full'}
    />
  );
}

export function PixelParticles({ kind = 'heart' }: { kind?: PropId }) {
  if (usePixelMode() !== 'full') return null;
  return (
    <span className="px-burst" aria-hidden="true" role="presentation">
      {[0, 1, 2, 3, 4].map((index) => (
        <span key={index}>
          <PixelProp kind={index % 2 ? 'star' : kind} scale={1} />
        </span>
      ))}
    </span>
  );
}

export function PixelSpeechBubble({ text, typing = false }: { text: string; typing?: boolean }) {
  const mode = usePixelMode();
  if (mode === 'off') return null;
  return (
    <span
      className="px-speech"
      aria-hidden="true"
      role="presentation"
      data-typing={typing && mode === 'full'}
    >
      {text}
    </span>
  );
}

export function PixelCharacter({
  character,
  anim = 'idle',
  accessory,
  scale = 2,
  flip,
  interactive = false,
  seasonal = false,
}: {
  character: CharacterId;
  anim?: Animation;
  accessory?: PropId;
  scale?: 2 | 3 | 4;
  flip?: boolean;
  interactive?: boolean;
  seasonal?: boolean;
}) {
  const mode = usePixelMode();
  const season = usePixelWorld((state) => state.season);
  const [reaction, react] = useState<Animation>();
  const setup = anim === 'idle' && mode === 'full';
  useEffect(() => {
    if (!setup) return;
    const random = seededRandom(character.charCodeAt(0) * 17);
    let rest: ReturnType<typeof setTimeout> | undefined;
    const interval = window.setInterval(
      () => {
        if (document.hidden) return;
        react(random() > 0.5 ? 'wave' : 'think');
        rest = setTimeout(() => react(undefined), 700);
      },
      7000 + random() * 4000,
    );
    return () => {
      window.clearInterval(interval);
      clearTimeout(rest);
    };
  }, [character, setup]);
  useEffect(() => {
    if (mode !== 'full' || reaction !== 'cheer') return;
    const timeout = window.setTimeout(() => react(undefined), 950);
    return () => window.clearTimeout(timeout);
  }, [reaction, mode]);
  if (mode === 'off') return null;
  const figure = (
    <span
      className="px-character"
      data-hop={mode === 'full' && reaction === 'cheer'}
      aria-hidden="true"
    >
      <PixelSprite character={character} anim={reaction ?? anim} scale={scale} flip={flip} />
      {accessory && (
        <span className="px-accessory">
          <PixelProp kind={accessory} scale={1} />
        </span>
      )}
      {seasonal && season && seasonalTheme(new Date()) === 'winter' && (
        <span className="px-hat">
          <PixelProp kind="hat" scale={1} />
        </span>
      )}
      {reaction === 'cheer' && <PixelParticles kind="heart" />}
    </span>
  );
  if (!interactive || mode !== 'full') return figure;
  return (
    <button
      type="button"
      className="px-character-button"
      aria-label={`Cheer with ${cast[character]?.name ?? 'the character'}`}
      onClick={() => react('cheer')}
    >
      {figure}
    </button>
  );
}

export function PixelGuide({
  slot,
  character,
  anim,
  prop,
  message,
  transition = false,
}: {
  slot: string;
  character: CharacterId;
  anim?: Animation;
  prop?: PropId;
  message?: string;
  transition?: boolean;
}) {
  const mode = usePixelMode();
  if (mode === 'off') return null;
  return (
    <PixelErrorBoundary>
      <div
        className="px-guide"
        data-pixel-slot={slot}
        data-enter={transition && mode === 'full'}
        aria-hidden="true"
        role="presentation"
      >
        <PixelCharacter character={character} anim={anim} accessory={prop} seasonal />
        {message && <PixelSpeechBubble text={message} typing={transition} />}
      </div>
    </PixelErrorBoundary>
  );
}

export function PixelNotes({ position, count }: { position: number; count: number }) {
  if (usePixelMode() === 'off') return null;
  return (
    <div className="px-notes" aria-hidden="true" role="presentation">
      {Array.from({ length: count }, (_, index) => (
        <span key={index} data-active={index < position}>
          <PixelProp kind="note" scale={1} />
        </span>
      ))}
    </div>
  );
}
