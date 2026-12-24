import Link from 'next/link';
import type { ComponentPropsWithoutRef } from 'react';

export function ButtonLink({
  className = '',
  children,
  ...props
}: ComponentPropsWithoutRef<typeof Link>) {
  return (
    <Link {...props} className={`button-link ${className}`}>
      {children}
    </Link>
  );
}

export function PixelHeart() {
  return <span className="pixel-heart-shape" aria-hidden="true" />;
}
