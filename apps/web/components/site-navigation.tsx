'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AudioLines, Disc3, House, MessageCircle, UserRound } from 'lucide-react';
import type { PropId } from '../src/pixel/catalog';
import { PixelErrorBoundary, PixelProp } from '../src/pixel/sprite';
import { usePixelMode } from '../src/pixel/world';

const destinations = [
  { name: 'Home', href: '/', icon: House, prop: 'home-tab' },
  { name: 'Today', href: '/today', icon: Disc3, prop: 'vinyl' },
  { name: 'Chat', href: '/chat', icon: MessageCircle, prop: 'chat-tab' },
  { name: 'Your Sound', href: '/sound', icon: Disc3, prop: 'sound-tab' },
  { name: 'Profile', href: '/profile', icon: UserRound, prop: 'profile-tab' },
] satisfies { name: string; href: string; icon: typeof House; prop: PropId }[];

export function SiteNavigation({ appName }: { appName: string }) {
  const pathname = usePathname();
  const mode = usePixelMode();

  return (
    <header className="site-header">
      <div className="frame top-bar">
        <Link className="brand" href="/">
          <span className="brand-mark" data-pixel-motion={mode}>
            <AudioLines size={22} aria-hidden="true" />
          </span>
          <span>
            {appName}
            <span className="brand-dot" aria-hidden="true">
              .
            </span>
          </span>
        </Link>
        <nav className="site-nav" aria-label="Main navigation">
          {mode !== 'off' && (
            <span className="px-tab-cat">
              <PixelErrorBoundary>
                <PixelProp kind="cat" animate scale={1} />
              </PixelErrorBoundary>
            </span>
          )}
          {destinations.map(({ name, href, icon: Icon, prop }) => (
            <Link
              key={href}
              href={href}
              prefetch={false}
              aria-current={pathname === href ? 'page' : undefined}
            >
              {mode === 'off' ? (
                <Icon size={19} aria-hidden="true" />
              ) : (
                <span className="px-tab" data-motion={mode}>
                  <PixelErrorBoundary>
                    <PixelProp kind={prop} scale={1} />
                  </PixelErrorBoundary>
                </span>
              )}
              {name}
            </Link>
          ))}
        </nav>
        {pathname === '/' && (
          <Link className="header-cta" href="/join" prefetch={false}>
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}
