import { z } from 'zod';

export const publicIdSchema = z.uuidv7();
export const onboardingStatusSchema = z.enum(['PROFILE', 'FACE', 'MUSIC', 'COMPLETE']);
export type OnboardingStatus = z.infer<typeof onboardingStatusSchema>;

const phoneInput = z
  .string()
  .trim()
  .min(5)
  .max(32)
  .regex(/^\+?[\d ()-]+$/);

export const requestOtpSchema = z.strictObject({
  phone: phoneInput,
  turnstileToken: z.string().min(1).max(2048).optional(),
});

export const verifyOtpSchema = z.strictObject({
  phone: phoneInput,
  code: z.string().regex(/^\d{6}$/),
});

export const otpRequestedSchema = z.strictObject({
  accepted: z.literal(true),
  resendAfter: z.literal(30),
});

export const viewerSchema = z.strictObject({
  id: publicIdSchema,
  onboardingStatus: onboardingStatusSchema,
});

export const sessionListSchema = z.array(
  z.strictObject({
    id: publicIdSchema,
    current: z.boolean(),
    createdAt: z.iso.datetime(),
    lastSeenAt: z.iso.datetime(),
  }),
);

export const authOptionsSchema = z.strictObject({ turnstileSiteKey: z.string().nullable() });
