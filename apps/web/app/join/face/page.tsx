import type { Metadata } from 'next';
import { FaceFlow } from './verification';

export const metadata: Metadata = { title: 'Face verification' };

export default function FacePage() {
  return <FaceFlow />;
}
