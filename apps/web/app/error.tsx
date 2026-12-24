'use client';

import { PixelStatusPage } from '../src/pixel/status-page';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <PixelStatusPage kind="error" retry={reset} />;
}
