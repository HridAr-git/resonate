import { createHash } from 'node:crypto';
import { HttpException, NotFoundException } from '@nestjs/common';
import {
  musicSnapshotSchema,
  profileDataSchema,
  tasteResponseSchema,
  type MusicSnapshot,
  type ProviderName,
} from '@resonate/shared';
import { v7 } from 'uuid';
import { atomic, database } from '../auth';
import { Prisma, type MusicAccount, type MusicSyncStatus } from '../generated/prisma/client';
import type { Runtime } from '../runtime';
import { token, tokenHash } from '../security';
import { MusicJobs, type AccountJob } from './jobs';
import { credentialSchema, ProviderError, type Credential, type MusicProvider } from './provider';
import { buildTaste, emptySnapshot, tasteData } from './taste';

export const MUSIC = Symbol('music');
const day = 24 * 60 * 60_000;
const syncLease = 2 * 60_000;

type MusicIdentity = { userId: string; id: string };

export class MusicService {
  private jobs: MusicJobs | undefined;
  constructor(private readonly runtime: Runtime) {}

  async startJobs() {
    if (!this.runtime.music.redisUrl || !this.runtime.db) return;
    this.jobs = new MusicJobs(
      this.runtime.music.redisUrl,
      () => this.dueAccounts(),
      (job) => this.sync(job, true),
    );
    await this.jobs.start();
  }

  async closeJobs() {
    await this.jobs?.close();
  }

  get providers() {
    return this.runtime.music.options;
  }

  private provider(name: ProviderName) {
    const provider = this.runtime.music.providers.get(name);
    if (!provider) throw new NotFoundException('This provider is unavailable.');
    return provider;
  }

  private redirect(name: ProviderName) {
    return this.runtime.config.APP_ORIGIN + '/api/v1/music/' + name + '/callback';
  }

  async authorize(identity: MusicIdentity, name: ProviderName) {
    const provider = this.provider(name);
    const state = token();
    const verifier = token();
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const url = provider.getAuthUrl({ state, challenge, redirect: this.redirect(name) });
    if (!url) throw new NotFoundException('OAuth is unavailable for this provider.');
    const hash = tokenHash(state);
    const db = database(this.runtime);
    await atomic(db, async (tx) => {
      await tx.musicAuthorization.deleteMany({
        where: { userId: identity.userId, provider: name },
      });
      await tx.musicAuthorization.create({
        data: {
          stateHash: hash,
          userId: identity.userId,
          sessionId: identity.id,
          provider: name,
          expiresAt: new Date(Date.now() + 10 * 60_000),
          verifier: this.runtime.vault.encrypt(verifier, 'music-state:' + hash),
        },
      });
    });
    return url;
  }

  async finishAuthorization(
    identity: MusicIdentity,
    name: ProviderName,
    state: string,
    code?: string,
  ) {
    const db = database(this.runtime);
    const stateHash = tokenHash(state);
    const record = await atomic(db, async (tx) => {
      const pending = await tx.musicAuthorization.findFirst({
        where: {
          stateHash,
          userId: identity.userId,
          sessionId: identity.id,
          provider: name,
          expiresAt: { gt: new Date() },
        },
      });
      if (!pending) throw new NotFoundException('Music authorization expired.');
      await tx.musicAuthorization.delete({ where: { stateHash } });
      return pending;
    });
    if (!code) return false;
    const verifier = this.runtime.vault.decrypt(record.verifier, 'music-state:' + stateHash);
    const credentials = await this.provider(name).handleCallback(
      code,
      verifier,
      this.redirect(name),
    );
    await this.connect(identity.userId, name, credentials);
    return true;
  }

  private credentialPurpose(userId: string, name: ProviderName) {
    return `music:${userId}:${name}`;
  }

  async connect(userId: string, name: ProviderName, credential: Credential) {
    this.provider(name);
    const db = database(this.runtime);
    const stored = this.runtime.vault.encrypt(
      JSON.stringify(credential),
      this.credentialPurpose(userId, name),
    );
    const account = await atomic(db, async (tx) => {
      const result = await tx.musicAccount.upsert({
        where: { userId_provider: { userId, provider: name } },
        create: { id: v7(), userId, provider: name, credential: stored },
        update: {
          credential: stored,
          snapshot: Prisma.DbNull,
          nextSyncAt: new Date(),
          lastSyncAt: null,
          revision: { increment: 1 },
          status: 'QUEUED',
        },
      });
      await this.recompute(tx, userId);
      return result;
    });
    await this.dispatch(account);
  }

  private async dispatch(account: Pick<MusicAccount, 'id' | 'revision' | 'provider'>) {
    const job = { accountId: account.id, revision: account.revision };
    if (this.jobs && account.provider !== 'DEMO' && account.provider !== 'APPLE')
      await this.jobs.enqueue(job);
    else await this.sync(job, false);
  }

  async requestSync(userId: string) {
    const db = database(this.runtime);
    const now = new Date();
    const accounts = await atomic(db, async (tx) => {
      const scope = 'music-sync:' + userId;
      const recent = await tx.rateEvent.count({
        where: { scope, at: { gt: new Date(now.getTime() - 60_000) } },
      });
      if (recent) throw new HttpException('Please wait a minute before syncing again.', 429);
      await tx.rateEvent.create({ data: { scope, at: now } });
      await tx.musicAccount.updateMany({
        where: { userId, status: 'READY', lastSyncAt: { lt: new Date(now.getTime() - syncLease) } },
        data: { nextSyncAt: now },
      });
      return tx.musicAccount.findMany({
        where: { userId, nextSyncAt: { lte: now }, status: { not: 'REAUTH' } },
      });
    });
    for (const account of accounts) await this.dispatch(account);
  }

  async enqueueRoundSync() {
    for (const job of await this.dueAccounts()) {
      if (this.jobs) await this.jobs.enqueue(job);
      else await this.sync(job, false);
    }
  }

  private async dueAccounts(): Promise<AccountJob[]> {
    const db = database(this.runtime);
    const now = new Date();
    await db.$transaction([
      db.musicAuthorization.deleteMany({ where: { expiresAt: { lt: now } } }),
      db.faceAttempt.deleteMany({ where: { expiresAt: { lt: now } } }),
      db.rateEvent.deleteMany({ where: { at: { lt: new Date(now.getTime() - 2 * day) } } }),
    ]);
    const accounts = await db.musicAccount.findMany({
      where: {
        nextSyncAt: { lte: now },
        status: { not: 'REAUTH' },
        provider: { notIn: ['DEMO', 'APPLE'] },
      },
      orderBy: { nextSyncAt: 'asc' },
      take: 300,
      select: { id: true, revision: true, provider: true },
    });
    return accounts
      .filter((account) => this.runtime.music.providers.has(account.provider))
      .map(({ id, revision }) => ({ accountId: id, revision }));
  }

  private fetch(provider: MusicProvider, credential: Credential) {
    return Promise.allSettled([
      provider.fetchTopArtists(credential),
      provider.fetchTopTracks(credential),
      provider.fetchLikedTracks(credential),
      provider.fetchPlaylists(credential),
    ] as const);
  }

  private async sync(job: AccountJob, retry: boolean) {
    const db = database(this.runtime);
    const now = new Date();
    const claim = new Date(now.getTime() + syncLease);
    const identity = { id: job.accountId, revision: job.revision };
    const account = await db.musicAccount.findFirst({
      where: { ...identity, nextSyncAt: { lte: now } },
    });
    if (!account) return;
    const provider = this.runtime.music.providers.get(account.provider);
    if (!provider) return;
    const acquired = await db.musicAccount.updateMany({
      where: { ...identity, nextSyncAt: { lte: now }, status: { not: 'REAUTH' } },
      data: { nextSyncAt: claim },
    });
    if (!acquired.count) return;
    const purpose = this.credentialPurpose(account.userId, account.provider);
    const previous = musicSnapshotSchema.safeParse(account.snapshot).data ?? emptySnapshot;
    let snapshot: MusicSnapshot | null = previous;
    let status: MusicSyncStatus = 'ERROR';
    let lastSyncAt: Date | undefined;
    let wait = 5 * 60_000;
    let failure: unknown;
    let credentials: Credential = {};
    try {
      credentials = credentialSchema.parse(
        JSON.parse(this.runtime.vault.decrypt(account.credential, purpose)),
      );
      let refreshed = false;
      if (credentials.expires && credentials.expires < Date.now() + 60_000) {
        credentials = await provider.refresh(credentials);
        refreshed = true;
      }
      let result = await this.fetch(provider, credentials);
      if (
        !refreshed &&
        credentials.refresh &&
        result.some(
          (value) =>
            value.status === 'rejected' &&
            value.reason instanceof ProviderError &&
            value.reason.status === 401,
        )
      ) {
        credentials = await provider.refresh(credentials);
        result = await this.fetch(provider, credentials);
      }
      const [artists, tracks, likes, playlists] = result;
      const failed = result.filter((item) => item.status === 'rejected');
      failure =
        failed
          .map((item) => item.reason)
          .find((reason) => reason instanceof ProviderError && reason.status === 429) ??
        failed[0]?.reason;
      if (
        failed.length === result.length &&
        failure instanceof ProviderError &&
        failure.status === 401
      )
        throw failure;
      snapshot = musicSnapshotSchema.parse({
        artists: artists.status === 'fulfilled' ? artists.value : previous.artists,
        topTracks: tracks.status === 'fulfilled' ? tracks.value : previous.topTracks,
        likedTracks: likes.status === 'fulfilled' ? likes.value : previous.likedTracks,
        playlists: playlists.status === 'fulfilled' ? playlists.value : previous.playlists,
      });
      status =
        failed.length === 0 ? 'READY' : failed.length === result.length ? 'ERROR' : 'PARTIAL';
      if (status !== 'ERROR') lastSyncAt = new Date();
      if (status === 'READY') wait = day;
    } catch (error) {
      failure = error;
      if (error instanceof ProviderError && error.status === 401) {
        status = 'REAUTH';
        credentials = {};
        snapshot = null;
      }
    }
    if (failure instanceof ProviderError && failure.status === 429)
      wait = Math.max(60_000, Math.min(day, failure.retryAfterMs));
    const result = await atomic(db, async (tx) => {
      const updated = await tx.musicAccount.updateMany({
        where: { ...identity, nextSyncAt: claim },
        data: {
          credential: this.runtime.vault.encrypt(JSON.stringify(credentials), purpose),
          snapshot: snapshot ?? Prisma.DbNull,
          status,
          lastSyncAt,
          nextSyncAt: new Date(Date.now() + wait),
        },
      });
      if (updated.count) await this.recompute(tx, account.userId);
      return updated.count;
    });
    if (retry && result && status !== 'REAUTH' && failure) {
      throw new ProviderError(failure instanceof ProviderError ? failure.status : 503, wait);
    }
  }

  private async recompute(tx: Prisma.TransactionClient, userId: string) {
    const sources = await tx.musicAccount.findMany({
      where: { userId },
      select: { provider: true, snapshot: true },
    });
    const taste = buildTaste(
      sources
        .filter(({ provider }) => this.runtime.music.providers.has(provider))
        .map(({ provider, snapshot }) => ({ source: provider, snapshot })),
    );
    const itemCount = taste.artists.length + taste.tracks.length;
    const profile = await tx.profile.findUnique({ where: { userId } });
    if (profile) {
      const profileData = profileDataSchema.parse(profile.data);
      const available = new Set(taste.tracks.map(({ key }) => key));
      if (profileData.answers?.some(({ track }) => track && !available.has(track.key))) {
        const answers = profileData.answers.map((answer) =>
          answer.track && !available.has(answer.track.key)
            ? { prompt: answer.prompt, answer: answer.answer }
            : answer,
        );
        await tx.profile.update({ where: { userId }, data: { data: { ...profileData, answers } } });
      }
    }
    await tx.tasteProfile.upsert({
      where: { userId },
      create: { userId, data: taste, itemCount },
      update: { data: taste, itemCount },
    });
    await tx.user.updateMany({
      where: { id: userId, onboardingStatus: { in: ['MUSIC', 'COMPLETE'] } },
      data: {
        onboardingStatus: itemCount >= this.runtime.config.MIN_TASTE_ITEMS ? 'COMPLETE' : 'MUSIC',
      },
    });
  }

  async view(userId: string) {
    const db = database(this.runtime);
    const [profile, accounts, hidden] = await Promise.all([
      db.tasteProfile.findUnique({ where: { userId } }),
      db.musicAccount.findMany({ where: { userId }, orderBy: { provider: 'asc' } }),
      db.hiddenMusicItem.findMany({ where: { userId } }),
    ]);
    const data = profile ? tasteData.parse(profile.data) : buildTaste([]);
    const minimum = this.runtime.config.MIN_TASTE_ITEMS;
    const itemCount = profile?.itemCount ?? 0;
    const invisible = new Set(hidden.map(({ kind, key }) => kind + ':' + key));
    return tasteResponseSchema.parse({
      itemCount,
      minimum,
      eligible: itemCount >= minimum,
      genres: data.genres.slice(0, 12).map(({ name }) => name),
      artists: data.artists.map(({ name, key }) => ({
        name,
        key,
        hidden: invisible.has('ARTIST:' + key),
      })),
      playlists: data.playlists.map(({ name, key }) => ({
        key,
        title: name,
        hidden: invisible.has('PLAYLIST:' + key),
      })),
      tracks: data.tracks.slice(0, 100).map(({ key, title, artist }) => ({ key, title, artist })),
      accounts: accounts.map(({ provider, status, lastSyncAt }) => ({
        provider,
        status,
        lastSync: lastSyncAt?.toISOString() ?? null,
      })),
    });
  }

  async hide(userId: string, kind: 'ARTIST' | 'PLAYLIST', key: string, hide: boolean) {
    const db = database(this.runtime);
    await atomic(db, async (tx) => {
      const profile = await tx.tasteProfile.findUnique({ where: { userId } });
      const data = profile ? tasteData.parse(profile.data) : buildTaste([]);
      if (!(kind === 'ARTIST' ? data.artists : data.playlists).some((entry) => entry.key === key)) {
        throw new NotFoundException('This item is not in your music profile.');
      }
      if (hide)
        await tx.hiddenMusicItem.upsert({
          where: { userId_kind_key: { userId, kind, key } },
          create: { userId, kind, key },
          update: {},
        });
      else await tx.hiddenMusicItem.deleteMany({ where: { userId, kind, key } });
    });
  }

  async disconnect(userId: string, name: ProviderName) {
    const db = database(this.runtime);
    const removed = await atomic(db, async (tx) => {
      const account = await tx.musicAccount.findUnique({
        where: { userId_provider: { userId, provider: name } },
      });
      if (!account) throw new NotFoundException('This provider is not connected.');
      await tx.musicAccount.delete({ where: { id: account.id } });
      await tx.musicAuthorization.deleteMany({ where: { userId, provider: name } });
      await this.recompute(tx, userId);
      return account;
    });
    const provider = this.runtime.music.providers.get(name);
    if (!provider)
      return name === 'SPOTIFY' || name === 'YOUTUBE' ? 'ACCOUNT_SETTINGS' : 'LOCAL_ONLY';
    try {
      const credentials = credentialSchema.parse(
        JSON.parse(
          this.runtime.vault.decrypt(removed.credential, this.credentialPurpose(userId, name)),
        ),
      );
      return await provider.revoke(credentials);
    } catch {
      return 'ACCOUNT_SETTINGS';
    }
  }
}
