import sharp from 'sharp';
import { v7 } from 'uuid';
import { expect, it } from 'vitest';
import { createApp } from './app';
import { audioTestAccount } from './test-account';
import { createRuntime } from './runtime';

it.runIf(Boolean(process.env.TEST_DATABASE_URL))(
  'enforces profile ownership, age, photo processing and onboarding order',
  async () => {
    const origin = 'http://localhost:3000';
    const runtime = createRuntime({
      NODE_ENV: 'test',
      DATABASE_URL: process.env.TEST_DATABASE_URL,
      APP_ORIGIN: origin,
    });
    const app = await createApp(runtime);
    await app.init();
    const db = runtime.db!;
    const owner = await audioTestAccount(db);
    const outsider = await audioTestAccount(db);
    const server = app.getHttpAdapter().getInstance();
    const headers = { origin, cookie: owner.cookie };
    const path = '/api/v1/onboarding/';
    const uploads: string[] = [];
    try {
      expect(
        (
          await server.inject({
            method: 'PATCH',
            url: path + 'profile',
            headers,
            payload: { step: 1, birthDate: '2020-01-01' },
          })
        ).statusCode,
      ).toBe(400);
      const birthDate = '1995-06-15';
      const profile = await server.inject({
        method: 'PATCH',
        url: path + 'profile',
        headers,
        payload: {
          step: 4,
          firstName: 'Asha',
          birthDate,
          city: 'delhi',
          gender: 'WOMAN',
          showGender: true,
          preferences: { meet: ['MAN'], minAge: 23, maxAge: 37, maxDistanceKm: 50 },
          answers: [
            { prompt: 'date', answer: 'An old vinyl.' },
            { prompt: 'ours', answer: 'A duet.' },
            { prompt: 'drive', answer: 'Something slow.' },
          ],
        },
      });
      expect(profile.statusCode).toBe(200);
      expect(profile.body).not.toContain(birthDate);
      expect(
        (await db.profile.findUniqueOrThrow({ where: { userId: owner.id } })).birthCiphertext,
      ).not.toContain(birthDate);
      const complete = () =>
        server.inject({
          method: 'POST',
          url: path + 'profile/complete',
          headers,
          payload: { terms: true, privacy: true },
        });
      expect((await complete()).statusCode).toBe(400);

      const image = await sharp({
        create: { width: 320, height: 320, channels: 3, background: '#9a4b6b' },
      })
        .jpeg()
        .toBuffer();
      for (let index = 0; index < 3; index++) {
        const slot = await server.inject({
          method: 'POST',
          url: path + 'photos',
          headers,
          payload: { mime: 'image/jpeg', bytes: image.length },
        });
        expect(slot.statusCode).toBe(201);
        const { id, uploadUrl } = slot.json();
        uploads.push(id);
        expect(
          (
            await server.inject({
              method: 'PUT',
              url: uploadUrl,
              headers: { ...headers, 'content-type': 'image/jpeg' },
              payload: image,
            })
          ).statusCode,
        ).toBe(204);
        const processed = await server.inject({
          method: 'POST',
          url: path + `photos/${id}/complete`,
          headers,
        });
        expect(processed.statusCode).toBe(200);
        expect(
          (
            await server.inject({
              method: 'GET',
              url: processed.json().url,
              headers: { cookie: outsider.cookie },
            })
          ).statusCode,
        ).toBe(404);
        expect(
          (await server.inject({ method: 'GET', url: processed.json().url, headers })).headers[
            'content-type'
          ],
        ).toContain('image/jpeg');
      }
      expect(
        (
          await server.inject({
            method: 'PUT',
            url: path + 'photos/order',
            headers,
            payload: { ids: [v7()] },
          })
        ).statusCode,
      ).toBe(400);
      expect((await complete()).json()).toMatchObject({ onboardingStatus: 'FACE' });
    } finally {
      for (const id of uploads) {
        await runtime.storage.remove(id + '.jpg');
        await runtime.storage.remove(id + '.small.jpg');
        await runtime.storage.remove(id + '.incoming');
      }
      await db.user.deleteMany({ where: { id: { in: [owner.id, outsider.id] } } });
      await app.close();
    }
  },
  20_000,
);
