import { v7 } from 'uuid';
import type { OnboardingStatus, PrismaClient } from './generated/prisma/client';
import { token, tokenHash } from './security';

export async function audioTestAccount(
  db: PrismaClient,
  onboardingStatus: OnboardingStatus = 'PROFILE',
) {
  const id = v7();
  const session = token();
  const device = token();
  await db.user.create({
    data: {
      id,
      onboardingStatus,
      sessions: {
        create: {
          id: v7(),
          tokenHash: tokenHash(session),
          deviceHash: tokenHash(device),
          expiresAt: new Date(Date.now() + 60_000),
        },
      },
    },
  });
  return { id, cookie: `__Host-resonate=${session}; __Host-resonate-device=${device}` };
}
