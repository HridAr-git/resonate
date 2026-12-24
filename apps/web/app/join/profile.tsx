'use client';

import { PixelGuide, PixelNotes } from '../../src/pixel/sprite';
import type { CharacterId, PropId } from '../../src/pixel/catalog';

/* API-owned photo URLs are refreshed while the draft is open. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  cities,
  genders,
  maxPhotoBytes,
  photoOrderSchema,
  photoUploadSchema,
  photoViewSchema,
  profileResponseSchema,
  prompts,
  viewerSchema,
  type ProfileData,
  type OnboardingStatus,
} from '@resonate/shared';
import { api, json } from './client';

const titles = [
  'What should we call you?',
  'When’s your birthday?',
  'Tell us who you are.',
  'Where are you based?',
  'Show a little of your world.',
  'Let’s talk music.',
  'Make it yours.',
];
const genderLabel = {
  WOMAN: 'Woman',
  MAN: 'Man',
  NON_BINARY: 'Non-binary',
  OTHER: 'Another identity',
};
const defaults = {
  meet: [] as NonNullable<ProfileData['preferences']>['meet'],
  minAge: 18,
  maxAge: 50,
  maxDistanceKm: 50,
};
const nothing = { parse: () => undefined };
type Photo = ReturnType<typeof photoViewSchema.parse>;
type Draft = ReturnType<typeof profileResponseSchema.parse>;

function upload(url: string, file: Blob, update: (progress: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', file.type);
    xhr.timeout = 45_000;
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) update(Math.round((100 * event.loaded) / event.total));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error('Photo upload failed.'));
    xhr.onerror = xhr.ontimeout = () => reject(new Error('Photo upload failed.'));
    xhr.send(file);
  });
}

async function cropFile(file: File, zoom: number) {
  const image = await createImageBitmap(file);
  try {
    const width = Math.min(image.width, image.height * 0.8) / zoom;
    const height = width / 0.8;
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 900;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser could not crop this image.');
    context.drawImage(
      image,
      (image.width - width) / 2,
      (image.height - height) / 2,
      width,
      height,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Could not crop this image.'))),
        'image/jpeg',
        0.9,
      ),
    );
  } finally {
    image.close();
  }
}

const pixelSteps: { character: CharacterId; prop: PropId }[] = [
  { character: 'mira', prop: 'name-tag' },
  { character: 'sol', prop: 'cake' },
  { character: 'emi', prop: 'heart' },
  { character: 'rin', prop: 'map' },
  { character: 'navi', prop: 'camera' },
  { character: 'noa', prop: 'mic' },
  { character: 'zai', prop: 'letter' },
];

export function ProfileFlow({
  onComplete,
  celebrate = false,
}: {
  onComplete: (status: OnboardingStatus) => void;
  celebrate?: boolean;
}) {
  const [draft, setDraft] = useState<Draft>();
  const [data, setData] = useState<ProfileData>({});
  const [birthDate, setBirthDate] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [zoom, setZoom] = useState(1);
  const [progress, setProgress] = useState<number>();
  const dragged = useRef<string>(null);

  useEffect(() => {
    let active = true;
    void api('onboarding/profile', profileResponseSchema)
      .then((result) => {
        if (active) {
          setDraft(result);
          setData(result.data);
        }
      })
      .catch((failure: Error) => {
        if (active) setError(failure.message);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => {
      URL.revokeObjectURL(url);
      setPreview(undefined);
    };
  }, [file]);

  const step = draft?.step ?? 0;
  const change = (patch: ProfileData) => setData((existing) => ({ ...existing, ...patch }));
  const doWork = async (work: () => Promise<void>) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await work();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  async function save(next: number, finish = false, partial = false) {
    await doWork(async () => {
      if (!partial) {
        const ready = [
          data.firstName,
          birthDate || draft?.age,
          data.gender && data.preferences?.meet.length,
          data.city,
          (draft?.photos.length ?? 0) >= 3,
          data.answers?.length === 3 && data.answers.every(({ answer }) => answer.trim()),
          true,
        ];
        if (!ready[step] && next > step) throw new Error('Complete this step to continue.');
      }
      const patch = { ...data };
      if (partial || step !== 2) {
        if (patch.preferences && !patch.preferences.meet.length) delete patch.preferences;
      }
      if (patch.answers) patch.answers = patch.answers.filter(({ answer }) => answer.trim());
      const updated = await api(
        'onboarding/profile',
        profileResponseSchema,
        json('PATCH', {
          ...patch,
          birthDate: birthDate || undefined,
          step: next,
        }),
      );
      setDraft(updated);
      setBirthDate('');
      if (finish) {
        const viewer = await api(
          'onboarding/profile/complete',
          viewerSchema,
          json('POST', { terms, privacy }),
        );
        onComplete(viewer.onboardingStatus);
      } else if (partial) {
        window.location.assign('/');
      }
    });
  }

  function locate() {
    if (!navigator.geolocation) {
      setError('Search for your city instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const nearest = Object.entries(cities)
          .map(([id, [, lat, lon]]) => ({
            id: id as keyof typeof cities,
            distance: Math.hypot(
              coords.latitude - lat,
              (coords.longitude - lon) * Math.cos((coords.latitude * Math.PI) / 180),
            ),
          }))
          .sort((a, b) => a.distance - b.distance)[0];
        if (!nearest || nearest.distance > 0.9)
          setError('We couldn’t find a supported city nearby. Try the city list.');
        else {
          change({ city: nearest.id });
          setCityQuery('');
          setError('');
        }
      },
      () => setError('Location is unavailable. Search for your city instead.'),
      { timeout: 7000 },
    );
  }

  function assignPhotos(photos: Photo[]) {
    setDraft((existing) => existing && { ...existing, photos });
  }

  async function addPhoto() {
    if (!file) return;
    let slot: string | undefined;
    await doWork(async () => {
      try {
        const cropped = await cropFile(file, zoom);
        if (cropped.size > maxPhotoBytes) throw new Error('Choose an image under 8 MB.');
        const result = await api(
          'onboarding/photos',
          photoUploadSchema,
          json('POST', { mime: cropped.type, bytes: cropped.size }),
        );
        slot = result.id;
        setProgress(0);
        await upload(result.uploadUrl, cropped, setProgress);
        const photo = await api(
          `onboarding/photos/${slot}/complete`,
          photoViewSchema,
          json('POST', {}),
        );
        assignPhotos([...(draft?.photos ?? []), photo]);
        setFile(undefined);
        setNotice('Photo added.');
      } catch (failure) {
        if (slot)
          await api(`onboarding/photos/${slot}`, nothing, { method: 'DELETE' }).catch(
            () => undefined,
          );
        throw failure;
      } finally {
        setProgress(undefined);
      }
    });
  }

  async function reorder(id: string, target: number) {
    const photos = [...(draft?.photos ?? [])];
    const current = photos.findIndex((photo) => photo.id === id);
    if (current < 0 || target < 0 || target >= photos.length || current === target) return;
    const [photo] = photos.splice(current, 1);
    if (!photo) return;
    photos.splice(target, 0, photo);
    await doWork(async () => {
      await api(
        'onboarding/photos/order',
        nothing,
        json('PUT', photoOrderSchema.parse({ ids: photos.map((item) => item.id) })),
      );
      assignPhotos(photos);
    });
  }

  const preferences = data.preferences ?? defaults;
  const answers = data.answers ?? [];
  let content: ReactNode;
  switch (step) {
    case 0:
      content = (
        <label>
          First name
          <input
            autoComplete="given-name"
            value={data.firstName ?? ''}
            maxLength={50}
            onChange={(event) => change({ firstName: event.target.value })}
          />
        </label>
      );
      break;
    case 1:
      content = (
        <>
          <p>Your profile only shows your age. This app is for people 18 and older.</p>
          <label>
            {draft?.age !== null ? `Birth date saved · age ${draft?.age}` : 'Birth date'}
            <input
              type="date"
              autoComplete="bday"
              value={birthDate}
              onChange={(event) => setBirthDate(event.target.value)}
            />
          </label>
        </>
      );
      break;
    case 2:
      content = (
        <>
          <label>
            Gender
            <select
              value={data.gender ?? ''}
              onChange={(event) =>
                change({ gender: genders.find((gender) => gender === event.target.value) })
              }
            >
              <option value="">Select gender</option>
              {genders.map((gender) => (
                <option key={gender} value={gender}>
                  {genderLabel[gender]}
                </option>
              ))}
            </select>
          </label>
          <label className="flow-check">
            <input
              type="checkbox"
              checked={data.showGender ?? false}
              onChange={(event) => change({ showGender: event.target.checked })}
            />{' '}
            Show on my profile
          </label>
          <fieldset className="preference-chips">
            <legend>Who do you want to meet?</legend>
            {genders.map((gender) => (
              <label className="flow-check" key={gender}>
                <input
                  type="checkbox"
                  checked={preferences.meet.includes(gender)}
                  onChange={(event) =>
                    change({
                      preferences: {
                        ...preferences,
                        meet: event.target.checked
                          ? [...preferences.meet, gender]
                          : preferences.meet.filter((value) => value !== gender),
                      },
                    })
                  }
                />
                {genderLabel[gender]}
              </label>
            ))}
          </fieldset>
          <div className="flow-pair">
            <label>
              Minimum age
              <input
                type="number"
                min={18}
                max={100}
                value={preferences.minAge}
                onChange={(event) =>
                  change({ preferences: { ...preferences, minAge: Number(event.target.value) } })
                }
              />
            </label>
            <label>
              Maximum age
              <input
                type="number"
                min={18}
                max={100}
                value={preferences.maxAge}
                onChange={(event) =>
                  change({ preferences: { ...preferences, maxAge: Number(event.target.value) } })
                }
              />
            </label>
          </div>
          <label>
            Distance in km
            <input
              type="number"
              min={5}
              max={500}
              value={preferences.maxDistanceKm}
              onChange={(event) =>
                change({
                  preferences: { ...preferences, maxDistanceKm: Number(event.target.value) },
                })
              }
            />
          </label>
        </>
      );
      break;
    case 3:
      content = (
        <>
          <label>
            Search city
            <input
              type="search"
              value={cityQuery}
              onChange={(event) => setCityQuery(event.target.value)}
            />
          </label>
          <label>
            City
            <select
              value={data.city ?? ''}
              onChange={(event) =>
                change({
                  city: Object.keys(cities).find((id) => id === event.target.value) as
                    keyof typeof cities | undefined,
                })
              }
            >
              <option value="">Pick a city</option>
              {Object.entries(cities)
                .filter(
                  ([id, [name]]) =>
                    id === data.city || name.toLowerCase().includes(cityQuery.toLowerCase()),
                )
                .map(([id, [name]]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
            </select>
          </label>
          <button type="button" className="flow-secondary" onClick={locate}>
            Use my approximate location
          </button>
        </>
      );
      break;
    case 4:
      content = (
        <>
          <p>Add 3 to 6 photos. Drag them into order or use the move buttons.</p>
          <ol className="photo-grid">
            {draft?.photos.map((photo, index) => (
              <li
                key={photo.id}
                draggable
                onDragStart={() => {
                  dragged.current = photo.id;
                }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  if (dragged.current) void reorder(dragged.current, index);
                  dragged.current = null;
                }}
              >
                <img src={photo.url} alt={`Profile preview ${index + 1}`} />
                <div>
                  <button
                    type="button"
                    aria-label={`Move photo ${index + 1} earlier`}
                    disabled={busy || index === 0}
                    onClick={() => void reorder(photo.id, index - 1)}
                  >
                    ←
                  </button>
                  <button
                    type="button"
                    aria-label={`Move photo ${index + 1} later`}
                    disabled={busy || index === (draft?.photos.length ?? 0) - 1}
                    onClick={() => void reorder(photo.id, index + 1)}
                  >
                    →
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove photo ${index + 1}`}
                    disabled={busy}
                    onClick={() =>
                      void doWork(async () => {
                        await api(`onboarding/photos/${photo.id}`, nothing, { method: 'DELETE' });
                        assignPhotos((draft?.photos ?? []).filter((item) => item.id !== photo.id));
                      })
                    }
                  >
                    ×
                  </button>
                </div>
              </li>
            ))}
          </ol>
          {(draft?.photos.length ?? 0) < 6 && (
            <label>
              Add photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={(event) => {
                  const selected = event.target.files?.[0];
                  event.target.value = '';
                  if (selected && selected.size > maxPhotoBytes) {
                    setError('Choose an image under 8 MB.');
                    return;
                  }
                  setFile(selected);
                  setZoom(1);
                }}
              />
            </label>
          )}
          {preview && file && (
            <>
              <div className="crop-preview">
                <img src={preview} style={{ scale: zoom }} alt="Crop preview" />
              </div>
              <label>
                Crop zoom
                <input
                  type="range"
                  min={1}
                  max={2.5}
                  step={0.05}
                  value={zoom}
                  onChange={(event) => setZoom(Number(event.target.value))}
                />
              </label>
              <button
                type="button"
                disabled={busy}
                className="flow-button"
                onClick={() => void addPhoto()}
              >
                Use this crop
              </button>
            </>
          )}
          {progress !== undefined && (
            <progress value={progress} max={100} aria-label="Photo upload progress" />
          )}
          <label>
            Short bio{' '}
            <input
              maxLength={120}
              value={data.bio ?? ''}
              onChange={(event) => change({ bio: event.target.value })}
            />
          </label>
        </>
      );
      break;
    case 5:
      content = (
        <>
          <p>Pick three prompts. Keep answers under 150 characters.</p>
          {answers.map((answer, index) => (
            <div className="prompt-edit" key={index}>
              <label>
                Prompt {index + 1}
                <select
                  value={answer.prompt}
                  onChange={(event) =>
                    change({
                      answers: answers.map((item, position) =>
                        position === index
                          ? { ...item, prompt: event.target.value as keyof typeof prompts }
                          : item,
                      ),
                    })
                  }
                >
                  {Object.entries(prompts)
                    .filter(
                      ([id]) => id === answer.prompt || !answers.some((item) => item.prompt === id),
                    )
                    .map(([id, title]) => (
                      <option key={id} value={id}>
                        {title}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Your answer
                <textarea
                  maxLength={149}
                  value={answer.answer}
                  onChange={(event) =>
                    change({
                      answers: answers.map((item, position) =>
                        position === index ? { ...item, answer: event.target.value } : item,
                      ),
                    })
                  }
                />
              </label>
              <button
                type="button"
                className="flow-secondary"
                onClick={() =>
                  change({ answers: answers.filter((_, position) => position !== index) })
                }
              >
                Remove prompt
              </button>
            </div>
          ))}
          {answers.length < 3 && (
            <button
              type="button"
              className="flow-secondary"
              onClick={() => {
                const available = (Object.keys(prompts) as (keyof typeof prompts)[]).filter(
                  (id) => !answers.some((answer) => answer.prompt === id),
                );
                const prompt = available[Math.floor(Math.random() * available.length)];
                if (prompt) change({ answers: [...answers, { prompt, answer: '' }] });
              }}
            >
              Surprise me
            </button>
          )}
        </>
      );
      break;
    default:
      content = (
        <>
          <p>These details are optional.</p>
          <label>
            Height in cm
            <input
              type="number"
              min={100}
              max={250}
              value={data.heightCm ?? ''}
              onChange={(event) =>
                change({ heightCm: event.target.value ? Number(event.target.value) : null })
              }
            />
          </label>
          <label>
            What do you do?
            <input
              maxLength={65}
              value={data.job ?? ''}
              onChange={(event) => change({ job: event.target.value })}
            />
          </label>
          <label>
            Dealbreakers
            <input
              maxLength={120}
              value={data.dealbreakers ?? ''}
              onChange={(event) => change({ dealbreakers: event.target.value })}
            />
          </label>
          <details>
            <summary>Prototype terms and privacy</summary>
            <p>
              Only adults may use this prototype. Add photos you have permission to use and treat
              other users with respect. Your phone and birth date are kept private. Your profile,
              photos, and selected music data are used for setup and compatibility.
            </p>
          </details>
          <label className="flow-check">
            <input
              type="checkbox"
              checked={terms}
              onChange={(event) => setTerms(event.target.checked)}
            />{' '}
            I agree to the prototype terms
          </label>
          <label className="flow-check">
            <input
              type="checkbox"
              checked={privacy}
              onChange={(event) => setPrivacy(event.target.checked)}
            />{' '}
            I’ve read the prototype privacy notice
          </label>
        </>
      );
  }

  return (
    <main className="flow">
      {!draft ? (
        <p role="status">{error || 'Loading your profile…'}</p>
      ) : (
        <>
          <div className="flow-actions">
            <span>Profile setup</span>
            <button type="button" disabled={busy} onClick={() => void save(step, false, true)}>
              Save and finish later
            </button>
          </div>
          <PixelNotes position={step + 1} count={titles.length} />
          <progress
            className="flow-progress"
            max={titles.length}
            value={step + 1}
            aria-label={`Profile step ${step + 1} of ${titles.length}`}
          />
          <h1>{titles[step]}</h1>
          {pixelSteps[step] && (
            <PixelGuide
              key={step}
              slot={`profile-step-${step + 1}`}
              {...pixelSteps[step]}
              anim={step === 0 && celebrate ? 'cheer' : 'wave'}
              transition
            />
          )}
          <form
            className="flow-form"
            onSubmit={(event) => {
              event.preventDefault();
              void save(Math.min(step + 1, 6), step === 6);
            }}
          >
            {content}
            {error && (
              <p className="flow-error" role="alert">
                {error}
              </p>
            )}
            {notice && <p role="status">{notice}</p>}
            <button className="flow-button" disabled={busy || (step === 6 && (!terms || !privacy))}>
              {busy ? 'Working…' : step === 6 ? 'Finish profile' : 'Continue'}
            </button>
            {step > 0 && (
              <button
                className="flow-secondary"
                type="button"
                disabled={busy}
                onClick={() => void save(step - 1)}
              >
                Back
              </button>
            )}
          </form>
        </>
      )}
    </main>
  );
}
