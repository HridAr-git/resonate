import { notFound } from 'next/navigation';
import { PixelGallery } from './gallery';

export const metadata = { title: 'Pixel gallery', robots: { index: false, follow: false } };

export default function PixelGalleryPage() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return <PixelGallery />;
}
