import { AlertRule } from '../infra/alertConfig.repository';
import { AlertPayload } from '../schemas/alert.schema';

export function ruleMatchesAlert(rule: AlertRule, alert: AlertPayload): boolean {
  const severity = alert.severity.toUpperCase();
  const allowedSeverities = rule.severityFilter.map((item) => item.toUpperCase());
  if (!allowedSeverities.includes(severity)) {
    return false;
  }

  if (rule.sourceFilter.length === 0) {
    return true;
  }

  const alertSources = new Set(
    [alert.source_id, alert.pipeline_id].map((value) => value.toLowerCase())
  );
  return rule.sourceFilter.some((source) => alertSources.has(source.trim().toLowerCase()));
}
