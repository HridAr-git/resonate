import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  disconnectResponseSchema,
  hiddenItemSchema,
  musicConnectResponseSchema,
  musicConnectSchema,
  musicProviderSchema,
} from '@resonate/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { access, validate } from '../auth';
import { RUNTIME, type Runtime } from '../runtime';
import { MUSIC, MusicService } from './service';

const callbackSchema = z.strictObject({
  state: z.string().regex(/^[\w-]{43}$/),
  code: z.string().min(1).max(4096).optional(),
  error: z.string().max(120).optional(),
  error_description: z.string().max(1000).optional(),
  scope: z.string().max(1000).optional(),
  authuser: z.string().regex(/^\d+$/).optional(),
  prompt: z.string().max(120).optional(),
  hd: z.string().max(190).optional(),
});

@Controller('music')
export class MusicController {
  constructor(
    @Inject(RUNTIME) private readonly runtime: Runtime,
    @Inject(MUSIC) private readonly music: MusicService,
  ) {}

  private viewer(req: FastifyRequest) {
    return access(this.runtime, req, ['MUSIC', 'COMPLETE']);
  }

  @Get('providers')
  async providers(@Req() req: FastifyRequest) {
    await this.viewer(req);
    return this.music.providers;
  }

  @Post(':provider/connect')
  @HttpCode(200)
  async connect(
    @Req() req: FastifyRequest,
    @Param('provider') source: unknown,
    @Body() body: unknown,
  ) {
    const viewer = await this.viewer(req);
    const provider = validate(musicProviderSchema, source);
    const input = validate(musicConnectSchema, body);
    if (provider === 'DEMO' || provider === 'APPLE') {
      if (input.username || !input.sample)
        throw new BadRequestException('Choose one sample music profile.');
      await this.music.connect(viewer.userId, provider, { source: input.sample });
    } else if (provider === 'LASTFM') {
      if (input.sample || !input.username)
        throw new BadRequestException('Enter your public Last.fm username.');
      await this.music.connect(viewer.userId, provider, { source: input.username });
    } else {
      if (input.sample || input.username)
        throw new BadRequestException('This provider connects with OAuth.');
      return musicConnectResponseSchema.parse({
        authorizationUrl: await this.music.authorize(viewer, provider),
      });
    }
    return musicConnectResponseSchema.parse({ authorizationUrl: null });
  }

  @Get(':provider/callback')
  async callback(
    @Req() req: FastifyRequest,
    @Param('provider') source: unknown,
    @Query() raw: unknown,
    @Res() reply: FastifyReply,
  ) {
    const viewer = await this.viewer(req);
    const provider = validate(musicProviderSchema, source);
    const { state, code, error } = validate(callbackSchema, raw);
    try {
      const connected = await this.music.finishAuthorization(
        viewer,
        provider,
        state,
        error ? undefined : code,
      );
      return reply.redirect(
        connected ? '/sound?connection=connected' : '/sound?connection=cancelled',
      );
    } catch {
      return reply.redirect('/sound?connection=failed');
    }
  }

  @Post(':provider/disconnect')
  @HttpCode(200)
  async disconnect(@Req() req: FastifyRequest, @Param('provider') source: unknown) {
    const { userId } = await this.viewer(req);
    return disconnectResponseSchema.parse({
      providerAccess: await this.music.disconnect(userId, validate(musicProviderSchema, source)),
    });
  }

  @Post('sync')
  @HttpCode(204)
  async sync(@Req() req: FastifyRequest) {
    const { userId } = await this.viewer(req);
    await this.music.requestSync(userId);
  }

  @Get('taste')
  async taste(@Req() req: FastifyRequest) {
    const { userId } = await this.viewer(req);
    return this.music.view(userId);
  }

  @Post('hidden')
  @HttpCode(204)
  async hide(@Req() req: FastifyRequest, @Body() input: unknown) {
    const { userId } = await this.viewer(req);
    const { kind, key, hidden } = validate(hiddenItemSchema, input);
    await this.music.hide(userId, kind, key, hidden);
  }
}
