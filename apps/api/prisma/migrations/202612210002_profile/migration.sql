CREATE TABLE "Profile" (
    "userId" UUID PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "data" JSONB NOT NULL,
    "birthCiphertext" TEXT,
    "step" INTEGER NOT NULL DEFAULT 0
);

CREATE TYPE "PhotoStatus" AS ENUM ('PENDING', 'PROCESSING', 'READY');
CREATE TABLE "Photo" (
    "id" UUID PRIMARY KEY,
    "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "status" "PhotoStatus" NOT NULL DEFAULT 'PENDING',
    "position" INTEGER NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "Photo_userId_status_position_idx" ON "Photo"("userId", "status", "position");

CREATE TABLE "ConsentRecord" (
    "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "kind" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("userId", "kind", "version")
);
