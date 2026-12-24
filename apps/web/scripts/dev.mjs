import { spawn } from 'node:child_process';
import process from 'node:process';

const host = process.env.DEV_BIND_HOST ?? '127.0.0.1';
if (host !== '127.0.0.1' && host !== '0.0.0.0') {
  throw new Error('DEV_BIND_HOST must be 127.0.0.1 or 0.0.0.0');
}

const next = spawn(
  process.execPath,
  [
    'node_modules/next/dist/bin/next',
    'dev',
    '--hostname',
    host,
    '--port',
    process.env.PORT ?? '3000',
  ],
  { stdio: 'inherit' },
);
next.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => next.kill(signal));
}
