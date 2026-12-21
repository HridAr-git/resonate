import 'reflect-metadata';
import { Controller, Get, Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { healthResponseSchema, type HealthResponse } from '@resonate/shared';

@Controller('health')
class HealthController {
  @Get()
  health(): HealthResponse {
    return healthResponseSchema.parse({ status: 'ok', service: 'api' });
  }
}

@Module({ controllers: [HealthController] })
class AppModule {}

export async function createApp() {
  const adapter = new FastifyAdapter({
    bodyLimit: 64 * 1024,
    requestTimeout: 15_000,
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
  app.setGlobalPrefix('api/v1');
  app.enableShutdownHooks();
  return app;
}
