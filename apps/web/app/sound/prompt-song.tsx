'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  profileResponseSchema,
  prompts,
  type ProfileData,
  type TasteResponse,
} from '@resonate/shared';
import { api, json } from '../join/client';

type Answer = NonNullable<ProfileData['answers']>[number];
const nothing = { parse: () => undefined };

export function PromptSong({ tracks }: { tracks: TasteResponse['tracks'] }) {
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [prompt, setPrompt] = useState<Answer['prompt']>();
  const [query, setQuery] = useState('');
  const [trackKey, setTrack] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    void api('onboarding/profile', profileResponseSchema)
      .then(({ data }) => {
        if (active) setAnswers(data.answers ?? []);
      })
      .catch(() => {
        if (active) setError('Your prompts could not load.');
      });
    return () => {
      active = false;
    };
  }, [tracks.length]);

  const selected = answers.find((answer) => answer.prompt === prompt) ?? answers[0];
  const normalized = query.trim().toLowerCase();
  const matches = tracks.filter(({ title, artist }) =>
    `${title} ${artist}`.toLowerCase().includes(normalized),
  );

  async function update(event: FormEvent, remove = false) {
    event.preventDefault();
    if (!selected || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await api(
        'onboarding/prompts/track',
        nothing,
        json('PUT', {
          prompt: selected.prompt,
          trackKey: remove ? null : trackKey,
        }),
      );
      const updated = await api('onboarding/profile', profileResponseSchema);
      setAnswers(updated.data.answers ?? []);
      setNotice(remove ? 'Song removed.' : 'Song attached.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The song could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  if (!selected && !error) return null;
  return (
    <section className="sound-section" aria-labelledby="sound-prompt">
      <h2 id="sound-prompt">Add a song to a prompt</h2>
      {selected && (
        <form className="flow-form" onSubmit={(event) => void update(event)}>
          <label>
            Profile prompt
            <select
              value={selected.prompt}
              onChange={(event) => setPrompt(event.target.value as Answer['prompt'])}
            >
              {answers.map((answer) => (
                <option key={answer.prompt} value={answer.prompt}>
                  {prompts[answer.prompt]}
                </option>
              ))}
            </select>
          </label>
          {selected.track && (
            <p>
              Attached · {selected.track.title} by {selected.track.artist}
            </p>
          )}
          <label>
            Search your synced music
            <input
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setTrack('');
              }}
            />
          </label>
          <label>
            Song
            <select value={trackKey} onChange={(event) => setTrack(event.target.value)}>
              <option value="">{matches.length ? 'Choose a song' : 'No matching songs'}</option>
              {matches.map(({ key, title, artist }) => (
                <option key={key} value={key}>
                  {title} · {artist}
                </option>
              ))}
            </select>
          </label>
          <button className="flow-button" type="submit" disabled={!trackKey || busy}>
            Attach to prompt
          </button>
          {selected.track && (
            <button
              type="button"
              className="flow-secondary"
              disabled={busy}
              onClick={(event) => void update(event, true)}
            >
              Remove attached song
            </button>
          )}
        </form>
      )}
      {error && (
        <p className="flow-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
