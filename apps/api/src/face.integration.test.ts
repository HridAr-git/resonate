import { expect, it } from 'vitest';
import { createApp } from './app';
import { createRuntime } from './runtime';
import { audioTestAccount } from './test-account';

it.runIf(Boolean(process.env.TEST_DATABASE_URL))(
  'requires biometric consent, limits attempts and binds the verdict to its owner',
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
    const owner = await audioTestAccount(db, 'FACE');
    const outsider = await audioTestAccount(db, 'FACE');
    const early = await audioTestAccount(db);
    const server = app.getHttpAdapter().getInstance();
    const post = (name: string, cookie: string, payload: unknown = {}) =>
      server.inject({
        method: 'POST',
        url: '/api/v1/onboarding/face/' + name,
        headers: { origin, cookie },
        payload,
      });
    try {
      expect((await post('start', early.cookie, { consent: true })).statusCode).toBe(403);
      expect((await post('start', owner.cookie, { consent: false })).statusCode).toBe(400);
      const started = await post('start', owner.cookie, { consent: true });
      expect(started.statusCode).toBe(201);
      const attemptId = started.json().attemptId;
      expect((await post('complete', outsider.cookie, { attemptId })).statusCode).toBe(404);
      expect((await post('complete', owner.cookie, { attemptId })).json()).toEqual({
        status: 'VERIFIED',
      });
      expect(await db.faceAttempt.count({ where: { userId: owner.id } })).toBe(0);
      expect(await db.faceVerification.findUnique({ where: { userId: owner.id } })).toMatchObject({
        provider: 'DEMO',
        confidenceBucket: 'SIMULATED',
      });
      expect((await db.user.findUniqueOrThrow({ where: { id: owner.id } })).onboardingStatus).toBe(
        'MUSIC',
      );

      for (let count = 0; count < 3; count++) {
        expect((await post('start', outsider.cookie, { consent: true })).statusCode).toBe(201);
        expect((await post('cancel', outsider.cookie)).statusCode).toBe(204);
      }
      expect((await post('start', outsider.cookie, { consent: true })).statusCode).toBe(429);
    } finally {
      await db.user.deleteMany({ where: { id: { in: [owner.id, outsider.id, early.id] } } });
      await app.close();
    }
  },
  20_000,
);
