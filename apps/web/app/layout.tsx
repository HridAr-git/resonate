import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './globals.css';
import '../src/pixel/pixel.css';
import '../src/pixel/sheets.css';
import localFont from 'next/font/local';
import type { Metadata } from 'next';
import { appNameSchema } from '@resonate/shared';
import type { ReactNode } from 'react';
import { SiteNavigation } from '../components/site-navigation';
import { PixelPreferencesLoader } from '../src/pixel/world';
import { PixelCursor } from '../src/pixel/cursor';
import { PixelErrorBoundary } from '../src/pixel/sprite';

const pixelFont = localFont({
  src: '../src/pixel/fonts/pixelify-sans-latin-400.woff2',
  variable: '--font-pixel',
  display: 'swap',
  preload: false,
});

export const metadata: Metadata = {
  title: appNameSchema.parse(process.env.APP_NAME),
  description: 'Discover one person at a time through the music you both love.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className={pixelFont.variable}>
        <PixelPreferencesLoader />
        <SiteNavigation appName={appNameSchema.parse(process.env.APP_NAME)} />
        {children}
        <PixelErrorBoundary>
          <PixelCursor />
        </PixelErrorBoundary>
      </body>
    </html>
  );
}
