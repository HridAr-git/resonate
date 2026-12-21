import { Queue, Worker } from 'bullmq';
import { z } from 'zod';
import { ProviderError } from './provider';

const queueName = 'resonate-music';
const jobOptions = {
  attempts: 4,
  backoff: { type: 'music-backoff' },
  removeOnComplete: true,
  removeOnFail: { count: 100 },
};
const jobSchema = z.strictObject({
  accountId: z.uuidv7(),
  revision: z.number().int().nonnegative(),
});
export type AccountJob = z.infer<typeof jobSchema>;

function connectionOptions(value: string) {
  const url = new URL(value);
  return {
    host: url.hostname,
    port: Number(url.port) || 6379,
    username: url.username ? decodeURIComponent(url.username) : undefined,
    password: url.password ? decodeURIComponent(url.password) : undefined,
    db: url.pathname.length > 1 ? Number(url.pathname.slice(1)) : 0,
    tls: url.protocol === 'rediss:' ? {} : undefined,
  };
}

export class MusicJobs {
  private readonly queue: Queue;
  private readonly worker: Worker;

  constructor(
    url: string,
    due: () => Promise<AccountJob[]>,
    sync: (job: AccountJob) => Promise<void>,
  ) {
    const connection = connectionOptions(url);
    this.queue = new Queue(queueName, {
      connection: { ...connection, maxRetriesPerRequest: 1, enableOfflineQueue: false },
    });
    this.worker = new Worker(
      queueName,
      async (job) => {
        if (job.name === 'scan') {
          for (const account of await due()) await this.enqueue(account);
          return;
        }
        if (job.name !== 'sync') throw new Error('Unknown music job');
        await sync(jobSchema.parse(job.data));
      },
      {
        connection,
        concurrency: 2,
        settings: {
          backoffStrategy(attempt, _type, error) {
            const retryAfter = error instanceof ProviderError ? error.retryAfterMs : 0;
            return Math.max(Math.min(retryAfter, 60 * 60_000), 30_000 * 2 ** (attempt - 1));
          },
        },
      },
    );
    this.worker.on('error', () => console.warn('Music sync worker disconnected'));
    this.queue.on('error', () => console.warn('Music sync queue disconnected'));
  }

  async start() {
    await this.queue.waitUntilReady();
    await this.queue.upsertJobScheduler(
      'scan-for-daily-sync',
      { every: 15 * 60_000 },
      {
        name: 'scan',
        data: {},
        opts: { removeOnComplete: true, removeOnFail: { count: 20 } },
      },
    );
  }

  async enqueue(job: AccountJob) {
    await this.queue.add('sync', job, { ...jobOptions, jobId: `${job.accountId}-${job.revision}` });
  }

  async close() {
    await this.worker.close();
    await this.queue.close();
  }
}
