import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  consentVersion,
  photoOrderSchema,
  photoSlotSchema,
  photoUploadSchema,
  photoViewSchema,
  profileCompleteSchema,
  profileDataSchema,
  profilePatchSchema,
  profileResponseSchema,
  promptTrackSchema,
  publicIdSchema,
  viewerSchema,
} from '@resonate/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { v7 } from 'uuid';
import { z } from 'zod';
import { access, atomic, database, validate } from './auth';
import { photoVariant, renderPhoto, stagedPhoto } from './photo-storage';
import { RUNTIME, type Runtime } from './runtime';
import { equalDigest } from './security';
import { tasteData } from './music/taste';

export function ageOn(birthDate: string, today = new Date()) {
  const date = new Date(birthDate + 'T00:00:00.000Z');
  const beforeBirthday =
    today.getUTCMonth() < date.getUTCMonth() ||
    (today.getUTCMonth() === date.getUTCMonth() && today.getUTCDate() < date.getUTCDate());
  return today.getUTCFullYear() - date.getUTCFullYear() - Number(beforeBirthday);
}

const grantSchema = z.strictObject({
  e: z.coerce.number().int().positive(),
  s: z.string().regex(/^[a-f0-9]{64}$/),
});
const accepted = ['PROFILE', 'FACE', 'MUSIC', 'COMPLETE'] as const;
const uploadLifetime = 300;

function photoPath(
  runtime: Runtime,
  userId: string,
  id: string,
  kind: 'upload' | 'image',
  seconds: number,
) {
  const expiry = Math.floor(Date.now() / 1000) + seconds;
  const signature = runtime.vault.digest('photo:' + kind, `${userId}:${id}:${expiry}`);
  return `/api/v1/onboarding/photos/${id}/${kind}?e=${expiry}&s=${signature}`;
}

function checkGrant(
  runtime: Runtime,
  query: unknown,
  userId: string,
  id: string,
  kind: 'upload' | 'image',
) {
  const { e, s } = validate(grantSchema, query);
  if (
    e < Date.now() / 1000 ||
    !equalDigest(s, runtime.vault.digest('photo:' + kind, `${userId}:${id}:${e}`))
  ) {
    throw new NotFoundException('Photo link expired.');
  }
}

@Controller('onboarding')
export class ProfileController {
  constructor(@Inject(RUNTIME) private readonly runtime: Runtime) {}

  @Put('prompts/track')
  @HttpCode(204)
  async attachTrack(@Req() req: FastifyRequest, @Body() input: unknown) {
    const { userId } = await access(this.runtime, req, ['COMPLETE']);
    const { prompt, trackKey } = validate(promptTrackSchema, input);
    const db = database(this.runtime);
    await atomic(db, async (tx) => {
      const [profile, taste] = await Promise.all([
        tx.profile.findUnique({ where: { userId } }),
        tx.tasteProfile.findUnique({ where: { userId } }),
      ]);
      const data = profileDataSchema.parse(profile?.data ?? {});
      if (!data.answers?.some((answer) => answer.prompt === prompt))
        throw new NotFoundException('Prompt was not found.');
      const track =
        trackKey && taste && tasteData.parse(taste.data).tracks.find(({ key }) => key === trackKey);
      if (trackKey && !track)
        throw new NotFoundException('Choose a song in your own music profile.');
      const answers = data.answers.map((answer) =>
        answer.prompt === prompt
          ? {
              prompt,
              answer: answer.answer,
              ...(track
                ? { track: { key: track.key, title: track.title, artist: track.artist } }
                : {}),
            }
          : answer,
      );
      await tx.profile.update({ where: { userId }, data: { data: { ...data, answers } } });
    });
  }

  @Get('profile')
  async view(@Req() req: FastifyRequest) {
    const { userId } = await access(this.runtime, req, [...accepted]);
    const db = database(this.runtime);
    const [profile, photos] = await Promise.all([
      db.profile.findUnique({ where: { userId } }),
      db.photo.findMany({ where: { userId, status: 'READY' }, orderBy: { position: 'asc' } }),
    ]);
    return profileResponseSchema.parse({
      data: profile?.data ?? {},
      age: profile?.birthCiphertext
        ? ageOn(this.runtime.vault.decrypt(profile.birthCiphertext, 'birth:' + userId))
        : null,
      step: profile?.step ?? 0,
      photos: photos.map(({ id }) => ({
        id,
        url: photoPath(this.runtime, userId, id, 'image', 300),
      })),
    });
  }

  @Patch('profile')
  async save(@Req() req: FastifyRequest, @Body() input: unknown) {
    const { userId } = await access(this.runtime, req, ['PROFILE']);
    const { birthDate, step, ...patch } = validate(profilePatchSchema, input);
    let birthCiphertext: string | undefined;
    if (birthDate) {
      const age = ageOn(birthDate);
      if (age < 18 || age > 120)
        throw new BadRequestException('You must be at least 18 and enter a valid birth date.');
      birthCiphertext = this.runtime.vault.encrypt(birthDate, 'birth:' + userId);
    }
    const db = database(this.runtime);
    await atomic(db, async (tx) => {
      const owner = await tx.user.findUnique({ where: { id: userId } });
      if (owner?.onboardingStatus !== 'PROFILE')
        throw new ConflictException('Profile setup is complete.');
      const current = await tx.profile.findUnique({ where: { userId } });
      const data = { ...profileDataSchema.parse(current?.data ?? {}), ...patch };
      await tx.profile.upsert({
        where: { userId },
        create: { userId, data, birthCiphertext, step },
        update: { data, birthCiphertext, step },
      });
    });
    return this.view(req);
  }

  @Post('profile/complete')
  @HttpCode(200)
  async complete(@Req() req: FastifyRequest, @Body() input: unknown) {
    const { userId } = await access(this.runtime, req, ['PROFILE']);
    validate(profileCompleteSchema, input);
    const db = database(this.runtime);
    const user = await atomic(db, async (tx) => {
      const profile = await tx.profile.findUnique({ where: { userId } });
      const data = profileDataSchema.parse(profile?.data ?? {});
      const count = await tx.photo.count({ where: { userId, status: 'READY' } });
      if (
        !profile?.birthCiphertext ||
        !data.firstName ||
        !data.gender ||
        !data.city ||
        !data.preferences ||
        data.answers?.length !== 3 ||
        count < 3 ||
        count > 6
      ) {
        throw new BadRequestException(
          'Complete each required step, add 3 photos, and answer 3 prompts.',
        );
      }
      const age = ageOn(this.runtime.vault.decrypt(profile.birthCiphertext, 'birth:' + userId));
      if (age < 18) throw new BadRequestException('You must be at least 18.');
      await tx.consentRecord.createMany({
        data: ['TERMS', 'PRIVACY'].map((kind) => ({ userId, kind, version: consentVersion })),
        skipDuplicates: true,
      });
      return tx.user.update({
        where: { id: userId, onboardingStatus: 'PROFILE' },
        data: { onboardingStatus: 'FACE' },
      });
    });
    return viewerSchema.parse({ id: user.id, onboardingStatus: user.onboardingStatus });
  }

  @Post('photos')
  async createSlot(@Req() req: FastifyRequest, @Body() input: unknown) {
    const { userId } = await access(this.runtime, req, ['PROFILE']);
    const { bytes, mime } = validate(photoSlotSchema, input);
    const db = database(this.runtime);
    const { slot, expired } = await atomic(db, async (tx) => {
      const expired = await tx.photo.findMany({
        where: {
          userId,
          status: 'PENDING',
          createdAt: { lt: new Date(Date.now() - uploadLifetime * 1000) },
        },
        select: { id: true },
      });
      if (expired.length)
        await tx.photo.deleteMany({
          where: { userId, status: 'PENDING', id: { in: expired.map(({ id }) => id) } },
        });
      const current = await tx.photo.findMany({
        where: { userId },
        select: { position: true },
        orderBy: { position: 'desc' },
      });
      if (current.length >= 6) throw new BadRequestException('You can add up to six photos.');
      const slot = await tx.photo.create({
        data: {
          id: v7(),
          userId,
          mime,
          bytes,
          position: (current[0]?.position ?? -1) + 1,
        },
      });
      return { slot, expired };
    });
    await Promise.allSettled(expired.map(({ id }) => this.runtime.storage.remove(stagedPhoto(id))));
    try {
      return photoUploadSchema.parse({
        id: slot.id,
        expiresIn: uploadLifetime,
        uploadUrl:
          (await this.runtime.storage.presignPut(stagedPhoto(slot.id), mime, bytes)) ??
          photoPath(this.runtime, userId, slot.id, 'upload', uploadLifetime),
      });
    } catch (error) {
      await db.photo.deleteMany({ where: { id: slot.id, userId } });
      throw error;
    }
  }

  @Put('photos/:id/upload')
  @HttpCode(204)
  async upload(
    @Req() req: FastifyRequest,
    @Param('id') input: unknown,
    @Query() query: unknown,
    @Body() bytes: unknown,
  ) {
    const { userId } = await access(this.runtime, req, ['PROFILE']);
    const id = validate(publicIdSchema, input);
    checkGrant(this.runtime, query, userId, id, 'upload');
    const pending = await database(this.runtime).photo.findFirst({
      where: { id, userId, status: 'PENDING' },
    });
    if (!pending) throw new NotFoundException('Upload is unavailable.');
    if (
      !Buffer.isBuffer(bytes) ||
      bytes.length !== pending.bytes ||
      req.headers['content-type'] !== pending.mime
    ) {
      throw new BadRequestException('Upload size or type does not match the requested photo.');
    }
    try {
      await this.runtime.storage.put(stagedPhoto(id), bytes, pending.mime, true);
    } catch {
      throw new ConflictException('This upload has already been attempted.');
    }
  }

  @Post('photos/:id/complete')
  @HttpCode(200)
  async process(@Req() req: FastifyRequest, @Param('id') input: unknown) {
    const { userId } = await access(this.runtime, req, ['PROFILE']);
    const id = validate(publicIdSchema, input);
    const db = database(this.runtime);
    const row = await db.photo.findFirst({ where: { id, userId } });
    if (!row) throw new NotFoundException('Photo was not found.');
    if (row.status === 'READY')
      return photoViewSchema.parse({ id, url: photoPath(this.runtime, userId, id, 'image', 300) });
    if (
      !(
        await db.photo.updateMany({
          where: { id, userId, status: 'PENDING' },
          data: { status: 'PROCESSING' },
        })
      ).count
    ) {
      throw new ConflictException('Photo processing is in progress.');
    }
    const { storage, moderation } = this.runtime;
    try {
      const bytes = await storage.get(stagedPhoto(id));
      if (bytes.length !== row.bytes) throw new Error('Unexpected upload size');
      const { large, small } = await renderPhoto(bytes, row.mime);
      if (!(await moderation.allow(large))) throw new Error('Photo rejected by moderation');
      await storage.put(photoVariant(id), large, 'image/jpeg');
      await storage.put(photoVariant(id, true), small, 'image/jpeg');
      await storage.remove(stagedPhoto(id));
      await db.photo.update({
        where: { id, userId, status: 'PROCESSING' },
        data: { status: 'READY' },
      });
      return photoViewSchema.parse({ id, url: photoPath(this.runtime, userId, id, 'image', 300) });
    } catch {
      await Promise.allSettled(
        [stagedPhoto(id), photoVariant(id), photoVariant(id, true)].map((key) =>
          storage.remove(key),
        ),
      );
      await db.photo.deleteMany({ where: { id, userId, status: 'PROCESSING' } });
      throw new BadRequestException(
        'Could not approve this photo. Try a clear JPEG, PNG, or WebP.',
      );
    }
  }

  @Get('photos/:id/image')
  async image(
    @Req() req: FastifyRequest,
    @Param('id') input: unknown,
    @Query() query: unknown,
    @Res() reply: FastifyReply,
  ) {
    const { userId } = await access(this.runtime, req, [...accepted]);
    const id = validate(publicIdSchema, input);
    checkGrant(this.runtime, query, userId, id, 'image');
    if (!(await database(this.runtime).photo.count({ where: { id, userId, status: 'READY' } }))) {
      throw new NotFoundException('Photo was not found.');
    }
    const key = photoVariant(id, true);
    const url = await this.runtime.storage.presignGet(key);
    if (url) return reply.redirect(url);
    return reply.type('image/jpeg').send(await this.runtime.storage.get(key));
  }

  @Put('photos/order')
  @HttpCode(204)
  async order(@Req() req: FastifyRequest, @Body() input: unknown) {
    const { userId } = await access(this.runtime, req, ['PROFILE']);
    const { ids } = validate(photoOrderSchema, input);
    const db = database(this.runtime);
    await atomic(db, async (tx) => {
      const ready = await tx.photo.findMany({
        where: { userId, status: 'READY' },
        select: { id: true },
      });
      if (ready.length !== ids.length || ready.some((photo) => !ids.includes(photo.id))) {
        throw new BadRequestException('Photo order must include all of your approved photos.');
      }
      for (const [position, id] of ids.entries()) {
        await tx.photo.update({ where: { id, userId }, data: { position } });
      }
    });
  }

  @Delete('photos/:id')
  @HttpCode(204)
  async remove(@Req() req: FastifyRequest, @Param('id') input: unknown) {
    const { userId } = await access(this.runtime, req, ['PROFILE']);
    const id = validate(publicIdSchema, input);
    const result = await database(this.runtime).photo.deleteMany({
      where: { id, userId, status: { not: 'PROCESSING' } },
    });
    if (!result.count) throw new NotFoundException('Photo was not found or is still processing.');
    await Promise.all(
      [stagedPhoto(id), photoVariant(id), photoVariant(id, true)].map((key) =>
        this.runtime.storage.remove(key),
      ),
    );
  }
}
