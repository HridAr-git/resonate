import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { apiConfigSchema, type ApiConfig } from '@resonate/shared';
import { z } from 'zod';
import { PrismaClient } from './generated/prisma/client';
import { Vault } from './security';
import { ConsoleSmsProvider, TwilioVerifyProvider, type SmsProvider } from './sms';
import { photoProviders, type ModerationProvider, type PhotoStorage } from './photo-storage';
import { faceProvider, type FaceVerificationProvider } from './face-provider';
import { musicSettings, type MusicSettings } from './music/settings';

export const RUNTIME = Symbol('runtime');

const settings = apiConfigSchema.and(
  z.object({
    DATABASE_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.url({ protocol: /^postgres(?:ql)?$/ }).optional(),
    ),
    APP_KEYRING: z.string().optional(),
    APP_KEY_ID: z
      .string()
      .regex(/^[\w-]{1,32}$/)
      .default('local'),
    AUTH_HMAC_KEY: z
      .string()
      .regex(/^[\w-]{43}$/)
      .optional(),
    TURNSTILE_SECRET: z.string().min(1).optional(),
    TURNSTILE_SITE_KEY: z.string().min(1).optional(),
    TWILIO_ACCOUNT_SID: z
      .string()
      .regex(/^AC[a-f\d]{32}$/i)
      .optional(),
    TWILIO_AUTH_TOKEN: z.string().min(1).optional(),
    TWILIO_VERIFY_SERVICE_SID: z
      .string()
      .regex(/^VA[a-f\d]{32}$/i)
      .optional(),
    TRUSTED_PROXY: z.string().min(1).optional(),
  }),
);

export type Runtime = {
  config: ApiConfig;
  db: PrismaClient | null;
  vault: Vault;
  sms: SmsProvider;
  siteKey: string | null;
  trustedProxy: string | false;
  checkBot: (token?: string) => Promise<boolean>;
  storage: PhotoStorage;
  moderation: ModerationProvider;
  face: FaceVerificationProvider;
  supportEmail: string | null;
  music: MusicSettings;
};

const secret = () => randomBytes(32).toString('base64url');
const localKeySchema = z.strictObject({
  encryption: z.string().regex(/^[\w-]{43}$/),
  auth: z.string().regex(/^[\w-]{43}$/),
});

function localKeys(persistent: boolean) {
  const generated = { encryption: secret(), auth: secret() };
  if (!persistent) return generated;
  const folder = resolve(__dirname, '../../../.local');
  const target = resolve(folder, 'auth-keys.json');
  mkdirSync(folder, { recursive: true });
  try {
    writeFileSync(target, JSON.stringify(generated), { mode: 0o600, flag: 'wx' });
    return generated;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    return localKeySchema.parse(JSON.parse(readFileSync(target, 'utf8')));
  }
}

export function createRuntime(env: NodeJS.ProcessEnv): Runtime {
  const config = settings.parse(env);
  const production = config.NODE_ENV === 'production';
  const {
    DATABASE_URL,
    APP_KEYRING,
    APP_KEY_ID,
    AUTH_HMAC_KEY,
    TURNSTILE_SECRET,
    TURNSTILE_SITE_KEY,
    TWILIO_ACCOUNT_SID,
    TWILIO_AUTH_TOKEN,
    TWILIO_VERIFY_SERVICE_SID,
  } = config;
  if (
    production &&
    (!DATABASE_URL || !APP_KEYRING || !AUTH_HMAC_KEY || !TURNSTILE_SECRET || !TURNSTILE_SITE_KEY)
  ) {
    throw new Error('Production authentication and storage configuration is incomplete');
  }
  if (production && (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_VERIFY_SERVICE_SID)) {
    throw new Error('Production requires Twilio Verify');
  }
  const keys = !APP_KEYRING || !AUTH_HMAC_KEY ? localKeys(Boolean(DATABASE_URL)) : undefined;
  const keyring = APP_KEYRING
    ? z.record(z.string(), localKeySchema.shape.encryption).parse(JSON.parse(APP_KEYRING))
    : { [APP_KEY_ID]: keys!.encryption };
  const vault = new Vault(APP_KEY_ID, keyring, AUTH_HMAC_KEY ?? keys!.auth);
  return {
    ...photoProviders(env),
    face: faceProvider(env),
    supportEmail: z.email().safeParse(env.SUPPORT_EMAIL).data ?? null,
    music: musicSettings(env),
    config,
    vault,
    db: DATABASE_URL
      ? new PrismaClient({
          adapter: new PrismaPg({ connectionString: DATABASE_URL, connectionTimeoutMillis: 5000 }),
        })
      : null,
    sms: production
      ? new TwilioVerifyProvider(
          TWILIO_ACCOUNT_SID!,
          TWILIO_AUTH_TOKEN!,
          TWILIO_VERIFY_SERVICE_SID!,
        )
      : new ConsoleSmsProvider(config.NODE_ENV),
    siteKey: TURNSTILE_SITE_KEY ?? null,
    trustedProxy: config.TRUSTED_PROXY ?? false,
    async checkBot(token) {
      if (!TURNSTILE_SECRET) return !production;
      if (!token) return false;
      try {
        const answer = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST',
          body: new URLSearchParams({ secret: TURNSTILE_SECRET, response: token }),
          signal: AbortSignal.timeout(5000),
        });
        const result = z
          .object({
            success: z.boolean(),
            hostname: z.string().optional(),
            action: z.string().optional(),
          })
          .parse(await answer.json());
        return (
          answer.ok &&
          result.success &&
          result.action === 'otp' &&
          result.hostname === new URL(config.APP_ORIGIN).hostname
        );
      } catch {
        return false;
      }
    },
  };
}
