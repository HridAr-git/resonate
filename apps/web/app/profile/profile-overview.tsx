'use client';

import { ArrowUpRight, Music2, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  cities,
  profileResponseSchema,
  prompts,
  viewerSchema,
  type OnboardingStatus,
} from '@resonate/shared';
import { ButtonLink } from '../../components/ui';
import { api } from '../join/client';
import { PixelScene } from '../../src/pixel/scene';
import { PixelSettings } from '../../src/pixel/settings';
import { usePixelWorld } from '../../src/pixel/world';

type Profile = ReturnType<typeof profileResponseSchema.parse>;
type View =
  { status: 'loading' | 'guest' } | { status: 'ready'; profile: Profile; step: OnboardingStatus };

export function ProfileOverview() {
  const [view, setView] = useState<View>({ status: 'loading' });

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const viewer = await api('auth/session', viewerSchema);
        const profile = await api('onboarding/profile', profileResponseSchema);
        if (active) {
          usePixelWorld.getState().useProfile(viewer.id);
          setView({ status: 'ready', profile, step: viewer.onboardingStatus });
        }
      } catch {
        if (active) setView({ status: 'guest' });
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  const profile = view.status === 'ready' ? view.profile : undefined;
  const data = profile?.data;
  const photo = profile?.photos[0];

  return (
    <main className="flow profile-overview">
      <div className="profile-banner">
        {photo ? (
          <img src={photo.url} alt="Your profile cover" />
        ) : (
          <UserRound size={44} aria-hidden="true" />
        )}
      </div>
      <h1>
        {data?.firstName ?? 'Your profile'}
        {profile?.age ? `, ${profile.age}` : ''}
      </h1>
      {data?.city && <p>{cities[data.city][0]}</p>}
      {data?.bio && <p>{data.bio}</p>}
      {view.status === 'loading' && <p role="status">Loading your profile…</p>}
      {view.status === 'guest' && (
        <>
          <p>Sign in to view your photos and music prompts.</p>
          <ButtonLink href="/join">
            Sign in <ArrowUpRight size={18} aria-hidden="true" />
          </ButtonLink>
        </>
      )}
      {view.status === 'ready' && view.step !== 'COMPLETE' && (
        <ButtonLink
          href={view.step === 'FACE' ? '/join/face' : view.step === 'MUSIC' ? '/sound' : '/join'}
        >
          Continue setup <ArrowUpRight size={18} aria-hidden="true" />
        </ButtonLink>
      )}
      {data?.answers?.length ? (
        <section className="sound-section" aria-labelledby="profile-prompts">
          <h2 id="profile-prompts">Music prompts</h2>
          <ul className="profile-prompt-list">
            {data.answers.map(({ prompt, answer, track }) => (
              <li className="prompt-edit" key={prompt}>
                <h3>{prompts[prompt]}</h3>
                <p>{answer}</p>
                {track && (
                  <span className="profile-song">
                    <Music2 size={16} aria-hidden="true" /> {track.title} · {track.artist}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <PixelSettings />
      <PixelScene scene="room" slot="profile-room" />
    </main>
  );
}
