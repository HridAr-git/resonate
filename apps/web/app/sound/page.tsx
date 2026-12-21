import type { Metadata } from 'next';
import { MusicFlow } from './sound';

export const metadata: Metadata = { title: 'Your Sound' };

export default function SoundPage() {
  return <MusicFlow />;
}
