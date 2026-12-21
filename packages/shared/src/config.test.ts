import { describe, expect, it } from 'vitest';
import { apiConfigSchema } from './index';

describe('API configuration', () => {
  it('provides local defaults and coerces integer environment values', () => {
    expect(apiConfigSchema.parse({ API_PORT: '4080', APP_NAME: ' Duet ' })).toEqual({
      NODE_ENV: 'development',
      APP_NAME: 'Duet',
      APP_ORIGIN: 'https://localhost:8443',
      API_PORT: 4080,
      DEV_BIND_HOST: '127.0.0.1',
      ROUND_HOURS: 24,
      MIN_TASTE_ITEMS: 20,
    });
  });

  it.each([
    { API_PORT: '0' },
    { ROUND_HOURS: '1.5' },
    { MIN_TASTE_ITEMS: '' },
    { APP_NAME: '  ' },
    { APP_ORIGIN: 'https://localhost/path' },
    { APP_ORIGIN: 'file:///tmp' },
    { NODE_ENV: 'production', APP_ORIGIN: 'http://localhost' },
  ])('rejects invalid values %j', (env) => {
    expect(apiConfigSchema.safeParse(env).success).toBe(false);
  });
});
