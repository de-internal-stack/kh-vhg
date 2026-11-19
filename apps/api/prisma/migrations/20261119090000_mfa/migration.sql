-- Two-factor authentication (P3). Additive only.
ALTER TABLE "users" ADD COLUMN "mfa_enabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN "mfa_secret" TEXT;
ALTER TABLE "users" ADD COLUMN "mfa_last_step" BIGINT;
ALTER TABLE "users" ADD COLUMN "mfa_recovery" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
