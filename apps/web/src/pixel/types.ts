import { z } from 'zod';
import { animations, cast } from './catalog';

export const animationName = z.enum(
  Object.keys(animations) as [keyof typeof animations, ...(keyof typeof animations)[]],
);
export const characterName = z.enum(
  Object.keys(cast) as [keyof typeof cast, ...(keyof typeof cast)[]],
);
const pixel = z.number().int().nonnegative();
const asset = z.string().regex(/^\/pixel\/(characters|props)\/[a-z0-9-]+-[a-f0-9]{12}\.png$/);

export const animationSchema = z.strictObject({
  name: animationName,
  row: pixel,
  frames: pixel.min(1).max(8),
  fps: z.number().positive().max(30),
  loop: z.boolean(),
});
export const characterSchema = z
  .strictObject({
    id: characterName,
    name: z.string().min(1),
    image: asset,
    frameSize: z.literal(32),
    columns: z.literal(8),
    paletteTags: z.array(z.string()).min(1),
    anchor: z.tuple([pixel.max(31), pixel.max(31)]),
    hitbox: z.tuple([pixel.max(31), pixel.max(31), pixel.min(1).max(32), pixel.min(1).max(32)]),
    emotes: z.partialRecord(animationName, z.string().max(140)).optional(),
    animations: z.array(animationSchema).length(Object.keys(animations).length),
  })
  .refine(
    ({ animations: entries, hitbox }) =>
      new Set(entries.map(({ name }) => name)).size === entries.length &&
      new Set(entries.map(({ row }) => row)).size === entries.length &&
      entries.every(({ row }) => row < entries.length) &&
      hitbox[0] + hitbox[2] <= 32 &&
      hitbox[1] + hitbox[3] <= 32,
  );

export const manifestSchema = z
  .strictObject({
    characters: z.array(characterSchema).min(3).max(8),
    propImage: asset,
  })
  .refine(({ characters }) => new Set(characters.map(({ id }) => id)).size === characters.length);

const asepriteFrame = z.object({
  frame: z.object({ x: pixel, y: pixel, w: z.literal(32), h: z.literal(32) }),
  duration: pixel.min(1).max(5000),
  rotated: z.literal(false).optional(),
  trimmed: z.literal(false).optional(),
});
const aseprite = z.object({
  frames: z.union([z.array(asepriteFrame), z.record(z.string(), asepriteFrame)]),
  meta: z.object({
    frameTags: z.array(
      z.object({
        name: animationName,
        from: pixel,
        to: pixel,
        direction: z.literal('forward').optional(),
      }),
    ),
  }),
});

export function readAseprite(input: unknown) {
  const { frames, meta } = aseprite.parse(input);
  const ordered = Array.isArray(frames) ? frames : Object.values(frames);
  const tags = new Map(meta.frameTags.map((tag) => [tag.name, tag]));
  if (tags.size !== meta.frameTags.length)
    throw new Error('Aseprite animation tags must be unique.');
  return Object.entries(animations).map(([key, [count, , loop]], row) => {
    const name = animationName.parse(key);
    const tag = tags.get(name);
    if (!tag || tag.to - tag.from + 1 !== count || tag.to >= ordered.length)
      throw new Error(`Invalid Aseprite range for ${name}.`);
    const frames = ordered.slice(tag.from, tag.to + 1);
    const fps = Math.min(
      30,
      (1000 * count) / frames.reduce((sum, frame) => sum + frame.duration, 0),
    );
    return { name, row, frames, fps, loop };
  });
}
