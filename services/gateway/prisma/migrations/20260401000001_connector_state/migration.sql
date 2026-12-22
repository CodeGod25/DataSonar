-- Last run state for database connector pipelines. Written by ingestion-service.
CREATE TABLE IF NOT EXISTS connector_state (
  pipeline_id uuid PRIMARY KEY REFERENCES pipelines(id) ON DELETE CASCADE,
  last_run_at timestamptz,
  last_status varchar(20),
  last_error text,
  last_rows integer,
  last_duration_ms integer,
  last_event_id varchar(200),
  total_runs integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
