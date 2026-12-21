import { apiConfigSchema } from '@resonate/shared';
import { createApp } from './app';
import { createRuntime } from './runtime';

async function start() {
  const config = apiConfigSchema.safeParse(process.env);
  if (!config.success) {
    console.error(
      'Invalid API configuration',
      config.error.issues.map(({ path }) => path.join('.')),
    );
    process.exitCode = 1;
    return;
  }
  const app = await createApp(createRuntime(process.env));
  const host = config.data.NODE_ENV === 'development' ? config.data.DEV_BIND_HOST : '127.0.0.1';
  await app.listen(config.data.API_PORT, host);
}

void start().catch(() => {
  console.error('API failed to start. Check the configured port and available interfaces.');
  process.exitCode = 1;
});
