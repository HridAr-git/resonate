CREATE TYPE "OnboardingStatus" AS ENUM ('PROFILE', 'FACE', 'MUSIC', 'COMPLETE');

CREATE TABLE "User" (
    "id" UUID PRIMARY KEY,
    "onboardingStatus" "OnboardingStatus" NOT NULL DEFAULT 'PROFILE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "PhoneIdentity" (
    "blindIndex" TEXT PRIMARY KEY,
    "ciphertext" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" UUID NOT NULL UNIQUE REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "OtpChallenge" (
    "blindIndex" TEXT PRIMARY KEY,
    "nonce" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "device" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "strikes" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3)
);

CREATE TABLE "RateEvent" (
    "id" BIGSERIAL PRIMARY KEY,
    "scope" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "RateEvent_scope_at_idx" ON "RateEvent"("scope", "at");
CREATE INDEX "RateEvent_at_idx" ON "RateEvent"("at");

CREATE TABLE "Session" (
    "id" UUID PRIMARY KEY,
    "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "tokenHash" TEXT NOT NULL UNIQUE,
    "deviceHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3)
);
CREATE INDEX "Session_userId_revokedAt_idx" ON "Session"("userId", "revokedAt");

CREATE TABLE "SpentSession" (
    "tokenHash" TEXT PRIMARY KEY,
    "sessionId" UUID NOT NULL REFERENCES "Session"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "AuditLog" (
    "id" BIGSERIAL PRIMARY KEY,
    "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "event" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt");
