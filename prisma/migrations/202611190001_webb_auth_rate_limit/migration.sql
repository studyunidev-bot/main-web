CREATE TABLE "webb_auth_rate_limit_buckets" (
    "bucketKey" TEXT NOT NULL,
    "hits" INTEGER NOT NULL,
    "windowEndsAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "webb_auth_rate_limit_buckets_pkey" PRIMARY KEY ("bucketKey")
);

CREATE INDEX "webb_auth_rate_limit_buckets_windowEndsAt_idx"
ON "webb_auth_rate_limit_buckets"("windowEndsAt");
