import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { healthResponseSchema, maxPhotoBytes, type HealthResponse } from '@resonate/shared';
import fastifyCookie from '@fastify/cookie';
import { AuthController } from './auth';
import { createRuntime, RUNTIME, type Runtime } from './runtime';
import { ProfileController } from './profile';
import { FaceController } from './face';
import { MusicController } from './music/controller';
import { MUSIC, MusicService } from './music/service';

@Controller('health')
class HealthController {
  @Get()
  health(): HealthResponse {
    return healthResponseSchema.parse({ status: 'ok', service: 'api' });
  }
}

export async function createApp(runtime: Runtime = createRuntime({ NODE_ENV: 'test' })) {
  const music = new MusicService(runtime);
  @Module({
    controllers: [
      HealthController,
      AuthController,
      ProfileController,
      FaceController,
      MusicController,
    ],
    providers: [
      { provide: RUNTIME, useValue: runtime },
      { provide: MUSIC, useValue: music },
    ],
  })
  class AppModule {}
  const adapter = new FastifyAdapter({
    bodyLimit: 64 * 1024,
    requestTimeout: 15_000,
    trustProxy: runtime.trustedProxy,
    logger: {
      level: 'warn',
      serializers: {
        req: (request: { method?: string }) => ({ method: request.method }),
      },
      redact: [
        'req.headers.authorization',
        'req.headers.cookie',
        'res.headers["set-cookie"]',
        '*.phone',
        '*.otp',
        '*.accessToken',
        '*.refreshToken',
      ],
    },
  });
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter, {
    logger: false,
  });
  await app.register(fastifyCookie);
  adapter
    .getInstance()
    .addContentTypeParser(
      ['image/jpeg', 'image/png', 'image/webp'],
      { parseAs: 'buffer', bodyLimit: maxPhotoBytes },
      (_req, body, done) => done(null, body),
    );
  adapter.getInstance().addHook('onRequest', async (req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'no-referrer');
    reply.header('Cache-Control', 'no-store');
    if (runtime.config.NODE_ENV === 'production') {
      reply.header('Strict-Transport-Security', 'max-age=31536000');
    }
    if (
      req.method !== 'GET' &&
      req.method !== 'HEAD' &&
      req.headers.origin !== runtime.config.APP_ORIGIN
    ) {
      return reply.code(403).send({ statusCode: 403, message: 'Origin is not allowed.' });
    }
  });
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onClose', async () => {
      await music.closeJobs();
      await runtime.db?.$disconnect();
    });
  try {
    await music.startJobs();
  } catch (error) {
    await music.closeJobs();
    throw error;
  }
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();
  return app;
}
