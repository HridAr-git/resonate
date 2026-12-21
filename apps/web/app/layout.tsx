import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './globals.css';
import type { Metadata } from 'next';
import { appNameSchema } from '@resonate/shared';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: appNameSchema.parse(process.env.APP_NAME),
  description: 'Discover one person at a time through the music you both love.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
