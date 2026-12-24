import { expect, test, type Page } from '@playwright/test';

const id = '018f0000-0000-7000-8000-000000000001';
const taste = {
  itemCount: 24,
  minimum: 20,
  eligible: true,
  genres: ['dream pop', 'electronic'],
  artists: [],
  tracks: [],
  playlists: [],
  accounts: [],
};
type Status = 'PROFILE' | 'FACE' | 'MUSIC' | 'COMPLETE';
type Fixture = { viewer?: Status; imported?: boolean; step?: number };

async function routes(page: Page, fixture: Fixture = {}) {
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname.slice('/api/v1/'.length);
    const json = (body: unknown, status = 200) => route.fulfill({ json: body, status });
    if (path === 'auth/options') return json({ turnstileSiteKey: null });
    if (path === 'auth/session')
      return fixture.viewer
        ? json({ id, onboardingStatus: fixture.viewer })
        : json({ message: 'Sign in to continue.' }, 401);
    if (path === 'auth/otp/request') return json({ accepted: true, resendAfter: 30 }, 202);
    if (path === 'auth/otp/verify') {
      if (route.request().postDataJSON().code !== '123456')
        return json({ message: 'The code is invalid or expired.' }, 401);
      fixture.viewer = 'PROFILE';
      return json({ id, onboardingStatus: 'PROFILE' });
    }
    if (path === 'onboarding/profile') {
      if (route.request().method() === 'PATCH') fixture.step = route.request().postDataJSON().step;
      return json({ data: { firstName: 'June' }, age: 24, step: fixture.step ?? 0, photos: [] });
    }
    if (path === 'onboarding/profile/complete') {
      fixture.viewer = 'FACE';
      return json({ id, onboardingStatus: 'FACE' });
    }
    if (path === 'onboarding/face/options') return json({ provider: 'DEMO', supportEmail: null });
    if (path === 'onboarding/face/start') return json({ provider: 'DEMO', attemptId: id });
    if (path === 'onboarding/face/complete') {
      fixture.viewer = 'MUSIC';
      return json({ status: 'VERIFIED' });
    }
    if (path === 'music/providers')
      return json([{ provider: 'DEMO', availability: 'SAMPLE', detail: 'Sample' }]);
    if (path === 'music/taste')
      return json(
        fixture.imported ? taste : { ...taste, itemCount: 0, eligible: false, genres: [] },
      );
    if (path === 'music/DEMO/connect') {
      fixture.imported = true;
      fixture.viewer = 'COMPLETE';
      return json({ authorizationUrl: null });
    }
    return json({ message: 'Fixture route missing' }, 404);
  });
}

function slot(page: Page, name: string) {
  return page.locator(`[data-pixel-slot="${name}"]`);
}

async function phone(page: Page) {
  await page.goto('/join');
  await expect(slot(page, 'phone')).toBeVisible();
  await page.getByLabel('Country code').selectOption('+1');
  await page.getByLabel('Phone number').fill('2025550142');
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect(slot(page, 'otp')).toBeVisible();
}

test('pixel decoration preserves sign-in, face, music and skip controls', async ({ page }) => {
  const fixture: Fixture = {};
  await routes(page, fixture);
  await phone(page);
  await page.getByLabel('Verification code').fill('123456');
  await page.getByRole('button', { name: 'Verify code' }).click();
  await expect(slot(page, 'profile-step-1')).toBeVisible();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(slot(page, 'profile-step-2')).toBeVisible();
  for (let step = 2; step <= 7; step++) {
    fixture.step = step - 1;
    await page.goto('/join');
    await expect(slot(page, `profile-step-${step}`)).toBeVisible();
  }
  fixture.viewer = 'FACE';
  await page.goto('/join/face');
  await expect(slot(page, 'face-scanner')).toBeVisible();
  await page.getByRole('checkbox', { name: 'I consent to this face check' }).check();
  await page.getByRole('button', { name: 'Simulate without a camera' }).click();
  await page.getByRole('button', { name: 'Complete demo check' }).click();
  await expect(slot(page, 'face-verified')).toBeVisible();
  await page.getByRole('link', { name: 'Connect your music' }).click();
  await page.getByRole('button', { name: 'Use sample taste profile' }).click();
  await expect(slot(page, 'your-sound-concert')).toBeVisible();
  await page.goto('/today');
  await expect(slot(page, 'match-duo')).toBeVisible();
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(slot(page, 'waiting-rooftop')).toBeVisible();
  await page.getByRole('button', { name: 'Preview a match' }).click();
  await page.getByRole('button', { name: 'Start vibing' }).click();
  await page.getByRole('link', { name: 'Open demo chat' }).click();
  await page.getByLabel('Message', { exact: true }).fill('One more listen.');
  await page.getByRole('button', { name: 'Send message' }).click();
  await expect(page.getByRole('list', { name: 'Demo messages' })).toContainText('One more listen.');
});

test('reduced motion stays static and Off persists without canvases', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await routes(page);
  await page.goto('/profile');
  await expect(slot(page, 'profile-room')).toHaveAttribute('data-motion', 'reduced');
  await expect(page.locator('[data-pixel-prop]').first()).toHaveAttribute('data-animated', 'false');
  await page.getByLabel('Pixel animations').selectOption('off');
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('Pixel animations')).toHaveValue('off');
  await page.goto('/');
  await expect(page.locator('canvas')).toHaveCount(0);
  await page.getByRole('main').getByRole('link', { name: 'Get started' }).click();
  await expect(page.getByRole('button', { name: 'Send code' })).toBeVisible();
});

test('capture twelve stable scene views', async ({ page }, info) => {
  const fixture: Fixture = {};
  await routes(page, fixture);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const capture = async (name: string) => {
    const main = page.locator('main').first();
    await expect(main).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll('main canvas')).every((canvas) => {
        const context = (canvas as HTMLCanvasElement).getContext('2d');
        return context && context.getImageData(0, 0, 1, 1).data.some((value, i) => i < 3 && value);
      }),
    );
    if (process.env.PIXEL_VISUAL_BASELINES === '1') {
      await expect(page).toHaveScreenshot(`${name}.png`, {
        animations: 'disabled',
        fullPage: true,
        maxDiffPixelRatio: 0.01,
      });
    } else {
      const path = info.outputPath(`${name}.png`);
      await page.screenshot({ path, animations: 'disabled', fullPage: true });
    }
  };
  await page.goto('/');
  await expect(slot(page, 'landing-skyline')).toBeVisible();
  await capture('01-landing');
  await phone(page);
  await capture('03-otp');
  await page.goto('/join');
  await expect(slot(page, 'phone')).toBeVisible();
  await capture('02-phone');
  fixture.viewer = 'PROFILE';
  await page.goto('/join');
  await expect(slot(page, 'profile-step-1')).toBeVisible();
  await capture('04-setup');
  fixture.viewer = 'FACE';
  await page.goto('/join/face');
  await expect(slot(page, 'face-scanner')).toBeVisible();
  await capture('05-face');
  fixture.viewer = 'MUSIC';
  await page.goto('/sound');
  await expect(page.getByRole('button', { name: 'Use sample taste profile' })).toBeVisible();
  await capture('06-connect');
  await page.goto('/today');
  await expect(slot(page, 'match-duo')).toBeVisible();
  await capture('07-today');
  await page.getByRole('button', { name: 'Skip', exact: true }).click();
  await expect(slot(page, 'waiting-rooftop')).toBeVisible();
  await capture('08-waiting');
  await page.goto('/chat');
  await capture('09-chat');
  fixture.imported = true;
  await page.goto('/sound');
  await expect(slot(page, 'your-sound-concert')).toBeVisible();
  await capture('10-your-sound');
  await page.goto('/profile');
  await expect(slot(page, 'profile-room')).toBeVisible();
  await capture('11-profile');
  await page.goto('/missing-pixel-route');
  await expect(slot(page, 'missing')).toBeVisible();
  await capture('12-not-found');
  for (const [path, name] of [
    ['/offline', 'offline'],
    ['/maintenance', 'maintenance'],
  ]) {
    await page.goto(path);
    await expect(slot(page, name)).toBeVisible();
  }
});

test('development gallery shows all eight original characters and every frame set', async ({
  page,
}) => {
  test.skip(
    process.env.PIXEL_PRODUCTION === '1' || Boolean(process.env.PIXEL_BASE_URL),
    'The gallery requires a development server.',
  );
  await routes(page);
  await page.goto('/dev/pixel-gallery');
  await expect(page.getByRole('heading', { name: 'Pixel gallery' })).toBeVisible();
  await expect(page.locator('.px-gallery [data-pixel-sprite]')).toHaveCount(96);
  await page.getByRole('button', { name: 'Pause gallery' }).click();
  await expect(page.locator('.px-gallery [data-pixel-sprite]').first()).toHaveAttribute(
    'data-static',
    'true',
  );
});
