import Link from 'next/link';
import { PixelScene } from './scene';
import { PixelGuide } from './sprite';

export function PixelStatusPage({
  kind,
  retry,
}: {
  kind: 'missing' | 'error' | 'offline' | 'maintenance';
  retry?: () => void;
}) {
  const headings = {
    missing: 'This track is missing',
    error: 'The jukebox needs a restart',
    offline: 'You’re off the air',
    maintenance: 'We’re tuning up',
  };
  const descriptions = {
    missing: 'That page couldn’t be found.',
    error: 'A problem interrupted this page. Try loading it again.',
    offline: 'Reconnect to continue setting up your profile or music.',
    maintenance: 'Use this preview to see the maintenance screen.',
  };
  return (
    <main className="flow px-demo">
      <PixelGuide
        slot={kind}
        character="noa"
        prop={kind === 'maintenance' ? 'jukebox' : 'unplugged'}
        anim={kind === 'offline' ? 'sleep' : 'surprised'}
      />
      <h1>{headings[kind]}</h1>
      <p>{descriptions[kind]}</p>
      <PixelScene scene={kind === 'offline' ? 'rain' : 'shop'} slot={`${kind}-scene`} />
      {retry ? (
        <button type="button" className="flow-button" onClick={retry}>
          Try again
        </button>
      ) : (
        <Link className="button-link" href="/">
          Back to home
        </Link>
      )}
    </main>
  );
}
