import type { Metadata } from 'next';
import { ProfileOverview } from './profile-overview';

export const metadata: Metadata = { title: 'Your profile' };

export default function ProfilePage() {
  return <ProfileOverview />;
}
