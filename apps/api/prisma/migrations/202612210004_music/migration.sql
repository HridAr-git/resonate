CREATE TYPE "MusicProviderName" AS ENUM ('DEMO', 'SPOTIFY', 'YOUTUBE', 'LASTFM', 'APPLE');
CREATE TYPE "MusicSyncStatus" AS ENUM ('QUEUED', 'READY', 'PARTIAL', 'REAUTH', 'ERROR');

CREATE TABLE "MusicAccount" (
    "id" UUID PRIMARY KEY,
    "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "provider" "MusicProviderName" NOT NULL,
    "credential" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "snapshot" JSONB,
    "status" "MusicSyncStatus" NOT NULL DEFAULT 'QUEUED',
    "lastSyncAt" TIMESTAMP(3),
    "nextSyncAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE ("userId", "provider")
);
CREATE INDEX "MusicAccount_nextSyncAt_status_idx" ON "MusicAccount"("nextSyncAt", "status");

CREATE TABLE "MusicAuthorization" (
    "stateHash" TEXT PRIMARY KEY,
    "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "sessionId" UUID NOT NULL,
    "provider" "MusicProviderName" NOT NULL,
    "verifier" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "MusicAuthorization_userId_provider_idx" ON "MusicAuthorization"("userId", "provider");
CREATE INDEX "MusicAuthorization_expiresAt_idx" ON "MusicAuthorization"("expiresAt");

CREATE TABLE "TasteProfile" (
    "userId" UUID PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "data" JSONB NOT NULL,
    "itemCount" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "HiddenMusicItem" (
    "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    PRIMARY KEY ("userId", "kind", "key")
);
