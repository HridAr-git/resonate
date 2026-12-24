'use client';

import dynamic from 'next/dynamic';
import { PixelErrorBoundary } from './sprite';
import { usePixelMode } from './world';

const Stage = dynamic(() => import('./stage'), {
  ssr: false,
  loading: () => <div className="px-stage-reserve" aria-hidden="true" />,
});

export function PixelScene(props: React.ComponentProps<typeof Stage>) {
  if (usePixelMode() === 'off') return null;
  return (
    <PixelErrorBoundary>
      <div className="px-stage-wrap">
        <Stage {...props} />
      </div>
    </PixelErrorBoundary>
  );
}
