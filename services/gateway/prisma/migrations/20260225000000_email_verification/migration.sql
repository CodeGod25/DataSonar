-- Add email verification flag to users.
-- Accounts that already exist stay usable, so mark them as verified.
ALTER TABLE "users" ADD COLUMN "email_verified" BOOLEAN NOT NULL DEFAULT false;

UPDATE "users" SET "email_verified" = true;
