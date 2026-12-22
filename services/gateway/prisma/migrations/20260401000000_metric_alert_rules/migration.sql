-- Metric alert rules: watch a pipeline metric and alert when a threshold is crossed.
CREATE TABLE "metric_alert_rules" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "pipeline" VARCHAR(200) NOT NULL DEFAULT '',
    "metric" VARCHAR(50) NOT NULL,
    "comparator" VARCHAR(5) NOT NULL,
    "threshold" DOUBLE PRECISION NOT NULL,
    "window_minutes" INTEGER NOT NULL DEFAULT 15,
    "severity" "AlertSeverity" NOT NULL,
    "channel" "AlertChannel" NOT NULL,
    "destination" VARCHAR(500) NOT NULL,
    "cooldown_minutes" INTEGER NOT NULL DEFAULT 15,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "metric_alert_rules_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "metric_alert_rules" ADD CONSTRAINT "metric_alert_rules_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "metric_alert_rules_user_id_idx" ON "metric_alert_rules"("user_id");
