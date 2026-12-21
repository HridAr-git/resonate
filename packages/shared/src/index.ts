import { z } from 'zod';
export * from './auth';
export * from './profile';
export * from './face';
export * from './music';

const integer = (min: number, max: number) =>
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max));

export const appNameSchema = z.string().trim().min(1).max(60).default('Resonate');

export const apiConfigSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_NAME: appNameSchema,
    APP_ORIGIN: z
      .url({ protocol: /^https?$/ })
      .refine((value) => new URL(value).origin === value, 'Use an origin with no path')
      .default('https://localhost:8443'),
    API_PORT: integer(1, 65535).prefault('3001'),
    DEV_BIND_HOST: z.enum(['127.0.0.1', '0.0.0.0']).default('127.0.0.1'),
    ROUND_HOURS: integer(1, 168).prefault('24'),
    MIN_TASTE_ITEMS: integer(1, 1000).prefault('20'),
  })
  .refine(
    (config) => config.NODE_ENV !== 'production' || config.APP_ORIGIN.startsWith('https://'),
    { path: ['APP_ORIGIN'], message: 'Production requires an HTTPS origin' },
  );

export type ApiConfig = z.infer<typeof apiConfigSchema>;

export const healthResponseSchema = z.strictObject({
  status: z.literal('ok'),
  service: z.literal('api'),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;
