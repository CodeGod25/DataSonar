-- On a brand-new database, alert-service can create alert_deliveries before
-- Prisma migrations run. That makes `prisma migrate deploy` fail with P3005.
-- Drop that early table only when no Prisma tables exist yet. The
-- alert_deliveries migration creates it again with the same schema.
DO $$
BEGIN
  IF to_regclass('public._prisma_migrations') IS NULL
     AND to_regclass('public.users') IS NULL
     AND to_regclass('public.alert_deliveries') IS NOT NULL THEN
    DROP TABLE public.alert_deliveries;
  END IF;
END $$;
