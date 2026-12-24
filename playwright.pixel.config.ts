import { defineConfig, devices } from '@playwright/test';

const production = process.env.PIXEL_PRODUCTION === '1';
const url = process.env.PIXEL_BASE_URL ?? `http://localhost:${production ? 3201 : 3200}`;
export default defineConfig({
  testDir: './tests/pixel',
  testMatch: '**/*.e2e.ts',
  outputDir: production ? './test-results/pixel-production' : './test-results/pixel',
  timeout: 360_000,
  expect: { timeout: 25_000 },
  workers: 1,
  use: {
    baseURL: url,
    actionTimeout: 25_000,
    navigationTimeout: 120_000,
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
    trace: process.platform === 'win32' ? 'off' : 'retain-on-failure',
  },
  projects: [
    {
      name: 'mobile-390',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } },
    },
    {
      name: 'desktop-1280',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } },
    },
  ],
  ...(process.env.PIXEL_BASE_URL
    ? {}
    : {
        webServer: {
          command: production
            ? 'pnpm --filter @resonate/web start --port 3201'
            : 'pnpm --filter @resonate/web exec node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3200',
          url,
          timeout: 180_000,
          reuseExistingServer: !process.env.CI,
        },
      }),
});
