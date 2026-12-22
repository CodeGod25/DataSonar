-- Alert delivery log table, owned by alert-service but created here so a new
-- database gets it through Prisma migrations.
CREATE TABLE IF NOT EXISTS alert_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_config_id uuid,
  rule_name varchar(100) NOT NULL,
  channel varchar(20) NOT NULL,
  destination varchar(500) NOT NULL,
  alert_id varchar(200),
  source_id varchar(200),
  pipeline_id varchar(200),
  severity varchar(20),
  anomaly_types text[] NOT NULL DEFAULT '{}',
  summary text,
  quality_score double precision,
  status varchar(20) NOT NULL,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS alert_deliveries_created_at_idx
  ON alert_deliveries (created_at DESC);

CREATE INDEX IF NOT EXISTS alert_deliveries_status_idx
  ON alert_deliveries (status);
