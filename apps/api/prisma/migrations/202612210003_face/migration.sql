CREATE TABLE "FaceAttempt" (
    "id" UUID PRIMARY KEY,
    "userId" UUID NOT NULL REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "provider" TEXT NOT NULL,
    "session" TEXT,
    "processingAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "FaceVerification" (
    "userId" UUID PRIMARY KEY REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "status" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "confidenceBucket" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL
);
