import { z } from 'zod';
import { publicIdSchema } from './auth';

export const faceConsentSchema = z.strictObject({ consent: z.literal(true) });
export const faceCompleteSchema = z.strictObject({ attemptId: publicIdSchema });
export const faceOptionsSchema = z.strictObject({
  provider: z.enum(['DEMO', 'AWS']),
  supportEmail: z.email().nullable(),
});

const awsCredentials = z.strictObject({
  accessKeyId: z.string(),
  secretAccessKey: z.string(),
  sessionToken: z.string(),
  expiration: z.iso.datetime(),
});

export const faceStartSchema = z.discriminatedUnion('provider', [
  z.strictObject({ provider: z.literal('DEMO'), attemptId: publicIdSchema }),
  z.strictObject({
    provider: z.literal('AWS'),
    attemptId: publicIdSchema,
    region: z.string(),
    sessionId: z.string().min(1),
    credentials: awsCredentials,
  }),
]);

export const faceResultSchema = z.strictObject({
  status: z.enum(['PENDING', 'VERIFIED', 'FAILED']),
});

export type FaceStart = z.infer<typeof faceStartSchema>;
