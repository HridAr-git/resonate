import { z } from 'zod';
import { publicIdSchema } from './auth';

export const genders = ['WOMAN', 'MAN', 'NON_BINARY', 'OTHER'] as const;
export const cities = {
  bangalore: ['Bengaluru', 12.97, 77.59],
  chennai: ['Chennai', 13.08, 80.27],
  delhi: ['Delhi', 28.61, 77.2],
  gurgaon: ['Gurugram', 28.46, 77.03],
  hyderabad: ['Hyderabad', 17.38, 78.47],
  jaipur: ['Jaipur', 26.91, 75.79],
  kochi: ['Kochi', 9.93, 76.26],
  kolkata: ['Kolkata', 22.57, 88.36],
  lucknow: ['Lucknow', 26.85, 80.95],
  mumbai: ['Mumbai', 19.08, 72.88],
  noida: ['Noida', 28.54, 77.39],
  pune: ['Pune', 18.52, 73.86],
  london: ['London', 51.51, -0.13],
  newyork: ['New York', 40.71, -74.01],
  toronto: ['Toronto', 43.65, -79.38],
  sydney: ['Sydney', -33.87, 151.21],
} as const;

export const prompts = {
  date: 'The song I’d play on a first date is…',
  replay: 'My most replayed song this year…',
  pleasure: 'A guilty pleasure track I’ll never apologise for…',
  concert: 'A concert I’ll never forget…',
  overrated: 'Skip me if you think this artist is overrated…',
  language: 'The song that describes my love language…',
  drive: 'Best album for a long drive…',
  tears: 'A song that makes me cry in public…',
  artist: 'An underrated artist everyone should know…',
  ours: 'Our song would be…',
  wakeup: 'The track I put on when I need a reset…',
  kitchen: 'What I play when I’m cooking for someone…',
  dance: 'The beat that always gets me on the dance floor…',
  inherit: 'The song I grew up hearing at home…',
  lyrics: 'A lyric I think about all the time…',
} as const;

export const citySchema = z.enum(
  Object.keys(cities) as [keyof typeof cities, ...(keyof typeof cities)[]],
);
export const promptIdSchema = z.enum(
  Object.keys(prompts) as [keyof typeof prompts, ...(keyof typeof prompts)[]],
);
const textAnswerSchema = z.strictObject({
  prompt: promptIdSchema,
  answer: z.string().trim().min(1).max(149),
});
const trackKeySchema = z.string().regex(/^[\w-]{43}$/);
const uniquePrompts = (answers: { prompt: string }[]) =>
  new Set(answers.map(({ prompt }) => prompt)).size === answers.length;
export const promptAnswersSchema = z
  .array(
    textAnswerSchema.extend({
      track: z
        .strictObject({
          key: trackKeySchema,
          title: z.string().max(180),
          artist: z.string().max(180),
        })
        .optional(),
    }),
  )
  .max(3)
  .refine(uniquePrompts);
export const promptTrackSchema = z.strictObject({
  prompt: promptIdSchema,
  trackKey: trackKeySchema.nullable(),
});

export const preferenceSchema = z
  .strictObject({
    meet: z
      .array(z.enum(genders))
      .min(1)
      .max(4)
      .refine((items) => new Set(items).size === items.length),
    minAge: z.number().int().min(18).max(100),
    maxAge: z.number().int().min(18).max(100),
    maxDistanceKm: z.number().int().min(5).max(500),
  })
  .refine((value) => value.minAge <= value.maxAge);

export const profileDataSchema = z
  .strictObject({
    firstName: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[\p{L}\p{M}][\p{L}\p{M}'’ -]*$/u),
    gender: z.enum(genders),
    showGender: z.boolean(),
    city: citySchema,
    bio: z.string().trim().max(120),
    answers: promptAnswersSchema,
    preferences: preferenceSchema,
    heightCm: z.number().int().min(100).max(250).nullable(),
    job: z.string().trim().max(65),
    dealbreakers: z.string().trim().max(120),
  })
  .partial();

export const profilePatchSchema = profileDataSchema.extend({
  answers: z.array(textAnswerSchema).max(3).refine(uniquePrompts).optional(),
  birthDate: z.iso.date().optional(),
  step: z.number().int().min(0).max(6),
});

export const maxPhotoBytes = 8 * 1024 * 1024;
export const photoMimeSchema = z.enum(['image/jpeg', 'image/png', 'image/webp']);
export const photoSlotSchema = z.strictObject({
  mime: photoMimeSchema,
  bytes: z.number().int().min(100).max(maxPhotoBytes),
});
export const photoUploadSchema = z.strictObject({
  id: publicIdSchema,
  uploadUrl: z.string(),
  expiresIn: z.number(),
});
export const photoViewSchema = z.strictObject({ id: publicIdSchema, url: z.string() });
export const photoOrderSchema = z.strictObject({
  ids: z
    .array(publicIdSchema)
    .max(6)
    .refine((ids) => new Set(ids).size === ids.length),
});
export const profileResponseSchema = z.strictObject({
  data: profileDataSchema,
  age: z.number().int().nullable(),
  step: z.number().int().min(0).max(6),
  photos: z.array(photoViewSchema).max(6),
});
export const profileCompleteSchema = z.strictObject({
  terms: z.literal(true),
  privacy: z.literal(true),
});
export const consentVersion = '2026-12-21-prototype';
export type ProfileData = z.infer<typeof profileDataSchema>;
