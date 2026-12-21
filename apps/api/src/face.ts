import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpException,
  Inject,
  NotFoundException,
  Post,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  consentVersion,
  faceCompleteSchema,
  faceConsentSchema,
  faceOptionsSchema,
  faceResultSchema,
  faceStartSchema,
} from '@resonate/shared';
import type { FastifyRequest } from 'fastify';
import { v7 } from 'uuid';
import { access, atomic, database, validate } from './auth';
import { photoVariant } from './photo-storage';
import { RUNTIME, type Runtime } from './runtime';

@Controller('onboarding/face')
export class FaceController {
  constructor(@Inject(RUNTIME) private readonly runtime: Runtime) {}

  @Get('options')
  async options(@Req() req: FastifyRequest) {
    await access(this.runtime, req, ['FACE']);
    return faceOptionsSchema.parse({
      provider: this.runtime.face.name,
      supportEmail: this.runtime.supportEmail,
    });
  }

  @Post('start')
  async start(@Req() req: FastifyRequest, @Body() input: unknown) {
    const { userId } = await access(this.runtime, req, ['FACE']);
    validate(faceConsentSchema, input);
    const db = database(this.runtime);
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const id = v7();
    await atomic(db, async (tx) => {
      const scope = 'face:' + userId;
      if ((await tx.rateEvent.count({ where: { scope, at: { gt: dayAgo } } })) >= 3) {
        throw new HttpException(
          'You’ve used today’s checks. Try again tomorrow or contact support.',
          429,
        );
      }
      await tx.faceAttempt.deleteMany({ where: { userId, expiresAt: { lt: now } } });
      const active = await tx.faceAttempt.count({ where: { userId } });
      if (active)
        throw new ConflictException('A check is already open. Complete it or cancel it first.');
      await tx.rateEvent.create({ data: { scope, at: now } });
      await tx.consentRecord.upsert({
        where: { userId_kind_version: { userId, kind: 'BIOMETRIC', version: consentVersion } },
        create: { userId, kind: 'BIOMETRIC', version: consentVersion },
        update: {},
      });
      await tx.faceAttempt.create({
        data: {
          id,
          userId,
          provider: this.runtime.face.name,
          expiresAt: new Date(now.getTime() + 3 * 60_000),
        },
      });
    });
    try {
      const start = await this.runtime.face.start(id);
      if (start.provider === 'AWS') {
        await db.faceAttempt.update({
          where: { id, userId },
          data: {
            session: this.runtime.vault.encrypt(start.sessionId, 'face:' + id),
            expiresAt: new Date(Date.now() + 3 * 60_000),
          },
        });
      }
      return faceStartSchema.parse(start);
    } catch {
      await db.faceAttempt.deleteMany({ where: { id, userId } });
      throw new ServiceUnavailableException('Face verification is temporarily unavailable.');
    }
  }

  @Post('complete')
  @HttpCode(200)
  async complete(@Req() req: FastifyRequest, @Body() input: unknown) {
    const { userId } = await access(this.runtime, req, ['FACE']);
    const { attemptId: id } = validate(faceCompleteSchema, input);
    const db = database(this.runtime);
    const now = new Date();
    const attempt = await db.faceAttempt.findFirst({
      where: { id, userId, provider: this.runtime.face.name, expiresAt: { gt: now } },
    });
    if (!attempt || (attempt.provider === 'AWS' && !attempt.session))
      throw new NotFoundException('This check has expired.');
    const claimed = await db.faceAttempt.updateMany({
      where: {
        id,
        userId,
        OR: [{ processingAt: null }, { processingAt: { lt: new Date(now.getTime() - 45_000) } }],
      },
      data: { processingAt: now },
    });
    if (!claimed.count) return faceResultSchema.parse({ status: 'PENDING' });
    try {
      const outcome = await this.runtime.face.complete(
        attempt.session ? this.runtime.vault.decrypt(attempt.session, 'face:' + id) : null,
        async () => {
          const photos = await db.photo.findMany({
            where: { userId, status: 'READY' },
            orderBy: { position: 'asc' },
            take: 3,
          });
          return Promise.all(
            photos.map((photo) => this.runtime.storage.get(photoVariant(photo.id))),
          );
        },
      );
      if (outcome.status === 'PENDING') {
        await db.faceAttempt.updateMany({
          where: { id, userId, processingAt: now },
          data: { processingAt: null },
        });
        return faceResultSchema.parse({ status: 'PENDING' });
      }
      await atomic(db, async (tx) => {
        const deleted = await tx.faceAttempt.deleteMany({
          where: { id, userId, processingAt: now },
        });
        if (!deleted.count) throw new ConflictException('The check was cancelled.');
        const verdict = {
          status: outcome.status,
          confidenceBucket: outcome.bucket,
          provider: attempt.provider,
          checkedAt: new Date(),
        };
        await tx.faceVerification.upsert({
          where: { userId },
          create: { userId, ...verdict },
          update: verdict,
        });
        if (outcome.status === 'VERIFIED')
          await tx.user.update({
            where: { id: userId, onboardingStatus: 'FACE' },
            data: { onboardingStatus: 'MUSIC' },
          });
      });
      return faceResultSchema.parse({ status: outcome.status });
    } catch {
      await db.faceAttempt.updateMany({
        where: { id, userId, processingAt: now },
        data: { processingAt: null },
      });
      throw new ServiceUnavailableException('Could not complete the check. Try again.');
    }
  }

  @Post('cancel')
  @HttpCode(204)
  async cancel(@Req() req: FastifyRequest) {
    const { userId } = await access(this.runtime, req, ['FACE']);
    await database(this.runtime).faceAttempt.deleteMany({ where: { userId } });
  }
}
