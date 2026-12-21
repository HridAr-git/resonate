import { healthResponseSchema } from '@resonate/shared';
import { expect, it } from 'vitest';
import { createApp } from './app';

it('serves the shared health contract only under the versioned API prefix', async () => {
  const app = await createApp();
  try {
    await app.init();
    const server = app.getHttpAdapter().getInstance();
    const health = await server.inject({ method: 'GET', url: '/api/v1/health' });
    expect(health.statusCode).toBe(200);
    expect(healthResponseSchema.parse(health.json())).toEqual({ status: 'ok', service: 'api' });
    expect((await server.inject({ method: 'GET', url: '/health' })).statusCode).toBe(404);
  } finally {
    await app.close();
  }
});
