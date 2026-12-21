import { randomInt } from 'node:crypto';
import { expect, it } from 'vitest';
import { createApp } from './app';
import { createRuntime } from './runtime';

const origin = 'http://localhost:3000';
const enabled = Boolean(process.env.TEST_DATABASE_URL);

it.runIf(enabled)(
  'verifies private login, resend cooldown, OTP lockout, rotation and reuse',
  async () => {
    const delivered = new Map<string, string>();
    const runtime = createRuntime({
      NODE_ENV: 'test',
      DATABASE_URL: process.env.TEST_DATABASE_URL,
      APP_ORIGIN: origin,
    });
    runtime.sms = {
      async send(phone, code) {
        delivered.set(phone, code);
      },
    };
    const app = await createApp(runtime);
    const phone = '+1202555' + String(randomInt(100, 200)).padStart(4, '0');
    const locked = '+1312555' + String(randomInt(100, 200)).padStart(4, '0');
    try {
      await app.init();
      const server = app.getHttpAdapter().getInstance();
      const post = (path: string, payload: unknown, cookie?: string, requestOrigin = origin) =>
        server.inject({
          method: 'POST',
          url: '/api/v1/auth/' + path,
          payload,
          headers: cookie ? { origin: requestOrigin, cookie } : { origin: requestOrigin },
        });
      const get = (path: string, cookie: string) =>
        server.inject({ method: 'GET', url: '/api/v1/auth/' + path, headers: { cookie } });
      const cookies = (headers: string | string[] | undefined) =>
        (Array.isArray(headers) ? headers : [headers ?? ''])
          .map((line) => line.split(';')[0])
          .join('; ');
      expect(
        (await post('otp/request', { phone }, undefined, 'https://different.invalid')).statusCode,
      ).toBe(403);

      const requested = await post('otp/request', { phone });
      expect(requested.statusCode).toBe(202);
      const device = cookies(requested.headers['set-cookie']);
      const firstCode = delivered.get(phone)!;
      const throttled = await post('otp/request', { phone }, device);
      expect(throttled.json()).toEqual(requested.json());
      expect(delivered.get(phone)).toBe(firstCode);
      const verified = await post('otp/verify', { phone, code: firstCode }, device);
      expect(verified.statusCode).toBe(200);
      expect(verified.json()).toEqual({ id: expect.any(String), onboardingStatus: 'PROFILE' });
      expect(verified.body).not.toContain(phone);
      expect(verified.headers['set-cookie']).toMatch(/Secure/i);
      expect(verified.headers['set-cookie']).toMatch(/HttpOnly/i);
      expect((await post('otp/verify', { phone, code: firstCode }, device)).statusCode).toBe(401);

      const session = [device, cookies(verified.headers['set-cookie'])].join('; ');
      expect((await get('sessions', session)).json()).toEqual([
        expect.objectContaining({ current: true }),
      ]);
      const replacement = await post('session/refresh', {}, session);
      expect(replacement.statusCode).toBe(204);
      const rotated = [device, cookies(replacement.headers['set-cookie'])].join('; ');
      expect((await get('session', rotated)).statusCode).toBe(200);
      expect((await get('session', session)).statusCode).toBe(401);
      expect((await get('session', rotated)).statusCode).toBe(401);

      const locking = await post('otp/request', { phone: locked });
      const lockingDevice = cookies(locking.headers['set-cookie']);
      const valid = delivered.get(locked)!;
      const wrong = valid === '000000' ? '111111' : '000000';
      for (let attempt = 0; attempt < 5; attempt++) {
        expect(
          (await post('otp/verify', { phone: locked, code: wrong }, lockingDevice)).statusCode,
        ).toBe(401);
      }
      expect(
        (await post('otp/verify', { phone: locked, code: valid }, lockingDevice)).statusCode,
      ).toBe(401);
    } finally {
      await app.close();
    }
  },
  20_000,
);
