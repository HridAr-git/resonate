import { randomInt } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import {
  authOptionsSchema,
  otpRequestedSchema,
  publicIdSchema,
  requestOtpSchema,
  sessionListSchema,
  verifyOtpSchema,
  viewerSchema,
  type OnboardingStatus,
} from '@resonate/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { parsePhoneNumberFromString } from 'libphonenumber-js/min';
import { v7 } from 'uuid';
import type { ZodType } from 'zod';
import type { Prisma, PrismaClient } from './generated/prisma/client';
import { RUNTIME, type Runtime } from './runtime';
import { equalDigest, token, tokenHash } from './security';

export const SESSION = '__Host-resonate';
const DEVICE = '__Host-resonate-device';
const minute = 60_000;
const hour = 60 * minute;
const absolute = 7 * 24 * hour;
const idle = 30 * minute;
const cookie = { secure: true, httpOnly: true, sameSite: 'lax' as const, path: '/' };
const opaque = /^[A-Za-z0-9_-]{43}$/;

export function validate<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new BadRequestException('Check the submitted fields.');
  return result.data;
}

export function database(runtime: Runtime) {
  if (!runtime.db) throw new ServiceUnavailableException('Local database setup is required.');
  return runtime.db;
}

export async function atomic<T>(
  db: PrismaClient,
  action: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.$transaction(action, {
        isolationLevel: 'Serializable',
        maxWait: 5000,
        timeout: 10_000,
      });
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (attempt >= 5 || (code !== 'P2034' && code !== 'P2002' && code !== 'P2028')) throw error;
      await setTimeout(15 * 2 ** attempt + randomInt(30));
    }
  }
}

function normalizePhone(input: string) {
  const parsed = parsePhoneNumberFromString(input, 'IN');
  if (!parsed?.isValid()) throw new BadRequestException('Enter a valid phone number.');
  return parsed.number;
}

async function takeLimit(
  tx: Prisma.TransactionClient,
  scopes: [string, number][],
  now: Date,
  span = hour,
) {
  const cutoff = new Date(now.getTime() - span);
  for (const [scope, maximum] of scopes) {
    if ((await tx.rateEvent.count({ where: { scope, at: { gt: cutoff } } })) >= maximum)
      return false;
  }
  await tx.rateEvent.createMany({ data: scopes.map(([scope]) => ({ scope, at: now })) });
  return true;
}

function cookieValue(req: FastifyRequest, key: string) {
  const value = req.cookies[key];
  return value && opaque.test(value) ? value : undefined;
}

export async function access(runtime: Runtime, req: FastifyRequest, allowed?: OnboardingStatus[]) {
  const raw = cookieValue(req, SESSION);
  if (!raw) throw new UnauthorizedException('Sign in to continue.');
  const db = database(runtime);
  const hash = tokenHash(raw);
  const session = await db.session.findUnique({
    where: { tokenHash: hash },
    include: { user: true },
  });
  const now = new Date();
  if (!session) {
    const spent = await db.spentSession.findUnique({ where: { tokenHash: hash } });
    if (spent) {
      const previous = await db.session.findUnique({ where: { id: spent.sessionId } });
      if (previous && !previous.revokedAt) {
        await db.$transaction([
          db.session.updateMany({
            where: { id: previous.id, revokedAt: null },
            data: { revokedAt: now },
          }),
          db.auditLog.create({ data: { userId: previous.userId, event: 'SESSION_REUSE' } }),
        ]);
      }
    }
  }
  const device = cookieValue(req, DEVICE);
  if (
    !session ||
    !device ||
    session.deviceHash !== tokenHash(device) ||
    session.revokedAt ||
    session.expiresAt <= now ||
    session.lastSeenAt.getTime() <= now.getTime() - idle
  ) {
    throw new UnauthorizedException('Your session has expired. Sign in again.');
  }
  if (allowed && !allowed.includes(session.user.onboardingStatus)) {
    throw new ForbiddenException('Complete the previous onboarding step first.');
  }
  if (now.getTime() - session.lastSeenAt.getTime() >= minute) {
    await db.session.updateMany({
      where: { id: session.id, tokenHash: hash, revokedAt: null },
      data: { lastSeenAt: now },
    });
  }
  return session;
}

@Controller('auth')
export class AuthController {
  constructor(@Inject(RUNTIME) private readonly runtime: Runtime) {}

  @Get('options')
  options() {
    return authOptionsSchema.parse({ turnstileSiteKey: this.runtime.siteKey });
  }

  @Post('otp/request')
  @HttpCode(202)
  async requestOtp(
    @Body() input: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { phone, turnstileToken } = validate(requestOtpSchema, input);
    const normalized = normalizePhone(phone);
    const db = database(this.runtime);
    if (!(await this.runtime.checkBot(turnstileToken)))
      throw new ForbiddenException('Complete the verification check.');
    const device = cookieValue(req, DEVICE) ?? token();
    reply.setCookie(DEVICE, device, { ...cookie, maxAge: 30 * 24 * 3600 });
    const vault = this.runtime.vault;
    const blindIndex = vault.digest('phone', normalized);
    const nonce = token();
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const now = new Date();
    const deviceHash = tokenHash(device);
    const send = await atomic(db, async (tx) => {
      const previous = await tx.otpChallenge.findUnique({ where: { blindIndex } });
      if (
        previous &&
        ((previous.lockedUntil && previous.lockedUntil > now) ||
          now.getTime() - previous.sentAt.getTime() < 30_000)
      )
        return false;
      const permitted = await takeLimit(
        tx,
        [
          ['send:phone:' + blindIndex, 5],
          ['send:ip:' + vault.digest('ip', req.ip), 25],
          ['send:device:' + deviceHash, 8],
        ],
        now,
      );
      if (!permitted) return false;
      const values = {
        nonce,
        device: deviceHash,
        digest: vault.digest('otp:' + nonce, code),
        sentAt: now,
        expiresAt: new Date(now.getTime() + 5 * minute),
        attempts: 0,
        lockedUntil: null,
      };
      await tx.otpChallenge.upsert({
        where: { blindIndex },
        update: {
          ...values,
          strikes:
            previous && now.getTime() - previous.sentAt.getTime() < 24 * hour
              ? previous.strikes
              : 0,
        },
        create: { blindIndex, ...values },
      });
      return true;
    });
    if (send) {
      try {
        await this.runtime.sms.send(normalized, code, nonce.slice(0, 6));
      } catch {
        req.log.warn('SMS delivery was unsuccessful');
      }
    }
    return otpRequestedSchema.parse({ accepted: true, resendAfter: 30 });
  }

  @Post('otp/verify')
  @HttpCode(200)
  async verifyOtp(
    @Body() input: unknown,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { phone, code } = validate(verifyOtpSchema, input);
    const normalized = normalizePhone(phone);
    const device = cookieValue(req, DEVICE);
    const vault = this.runtime.vault;
    const blindIndex = vault.digest('phone', normalized);
    const now = new Date();
    const raw = token();
    const db = database(this.runtime);
    const user = await atomic(db, async (tx) => {
      const validRate = await takeLimit(
        tx,
        [
          ['verify:ip:' + vault.digest('ip', req.ip), 100],
          ['verify:phone:' + blindIndex, 25],
          ['verify:device:' + tokenHash(device ?? 'missing'), 30],
        ],
        now,
      );
      const challenge = await tx.otpChallenge.findUnique({ where: { blindIndex } });
      const matches = equalDigest(
        vault.digest('otp:' + (challenge?.nonce ?? 'invalid'), code),
        challenge?.digest ?? '0'.repeat(64),
      );
      if (
        !validRate ||
        !device ||
        !challenge ||
        challenge.device !== tokenHash(device) ||
        challenge.expiresAt <= now ||
        challenge.attempts >= 5 ||
        (challenge.lockedUntil && challenge.lockedUntil > now)
      )
        return null;
      if (!matches) {
        const attempts = challenge.attempts + 1;
        await tx.otpChallenge.update({
          where: { blindIndex },
          data:
            attempts === 5
              ? {
                  attempts,
                  strikes: { increment: 1 },
                  lockedUntil: new Date(
                    now.getTime() + Math.min(24 * hour, 5 * minute * 2 ** challenge.strikes),
                  ),
                }
              : { attempts },
        });
        return null;
      }
      await tx.otpChallenge.update({
        where: { blindIndex },
        data: { digest: '0'.repeat(64), expiresAt: now, strikes: 0 },
      });
      const identity = await tx.phoneIdentity.findUnique({
        where: { blindIndex },
        include: { user: true },
      });
      const account =
        identity?.user ??
        (await tx.user.create({
          data: {
            id: v7(),
            phone: {
              create: { blindIndex, ciphertext: vault.encrypt(normalized, 'phone:' + blindIndex) },
            },
          },
        }));
      await tx.session.updateMany({
        where: { userId: account.id, deviceHash: tokenHash(device), revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.session.create({
        data: {
          id: v7(),
          userId: account.id,
          deviceHash: tokenHash(device),
          tokenHash: tokenHash(raw),
          expiresAt: new Date(now.getTime() + absolute),
        },
      });
      await tx.auditLog.create({ data: { userId: account.id, event: 'LOGIN' } });
      return account;
    });
    if (!user) throw new UnauthorizedException('The code is invalid or expired.');
    reply.setCookie(SESSION, raw, { ...cookie, maxAge: absolute / 1000 });
    return viewerSchema.parse({ id: user.id, onboardingStatus: user.onboardingStatus });
  }

  @Get('session')
  async viewer(@Req() req: FastifyRequest) {
    const { user } = await access(this.runtime, req);
    return viewerSchema.parse({ id: user.id, onboardingStatus: user.onboardingStatus });
  }

  @Post('session/refresh')
  @HttpCode(204)
  async refresh(@Req() req: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const session = await access(this.runtime, req);
    const raw = token();
    const db = database(this.runtime);
    const rotated = await atomic(db, async (tx) => {
      const result = await tx.session.updateMany({
        where: { id: session.id, tokenHash: session.tokenHash, revokedAt: null },
        data: { tokenHash: tokenHash(raw), lastSeenAt: new Date() },
      });
      if (result.count === 0) return false;
      await tx.spentSession.create({
        data: { tokenHash: session.tokenHash, sessionId: session.id },
      });
      return true;
    });
    if (!rotated) throw new UnauthorizedException('Session changed. Sign in again.');
    reply.setCookie(SESSION, raw, { ...cookie, expires: session.expiresAt });
  }

  @Get('sessions')
  async sessions(@Req() req: FastifyRequest) {
    const current = await access(this.runtime, req);
    const records = await database(this.runtime).session.findMany({
      where: {
        userId: current.userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        lastSeenAt: { gt: new Date(Date.now() - idle) },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return sessionListSchema.parse(
      records.map(({ id, createdAt, lastSeenAt }) => ({
        id,
        current: id === current.id,
        createdAt: createdAt.toISOString(),
        lastSeenAt: lastSeenAt.toISOString(),
      })),
    );
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  async revoke(@Req() req: FastifyRequest, @Param('id') input: unknown) {
    const id = validate(publicIdSchema, input);
    const session = await access(this.runtime, req);
    await this.endSessions(session.userId, id);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    const session = await access(this.runtime, req);
    await this.endSessions(session.userId, session.id);
    reply.clearCookie(SESSION, cookie);
  }

  @Post('logout-everywhere')
  @HttpCode(204)
  async logoutEverywhere(
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const session = await access(this.runtime, req);
    await this.endSessions(session.userId);
    reply.clearCookie(SESSION, cookie);
  }

  private async endSessions(userId: string, id?: string) {
    const db = database(this.runtime);
    await db.$transaction(async (tx) => {
      const ended = await tx.session.updateMany({
        where: { userId, id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (ended.count) await tx.auditLog.create({ data: { userId, event: 'SESSION_REVOKE' } });
    });
  }
}
