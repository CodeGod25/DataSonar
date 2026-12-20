import type { NextFunction, Request, Response } from 'express';

export type MetricLabels = Record<string, string>;

interface Series {
  name: string;
  help: string;
  type: 'counter' | 'gauge';
  labels: MetricLabels;
  value: number;
}

const escapeLabel = (value: string): string =>
  value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');

const renderLabels = (labels: MetricLabels): string => {
  const entries = Object.entries(labels);
  if (entries.length === 0) return '';
  return `{${entries.map(([key, value]) => `${key}="${escapeLabel(value)}"`).join(',')}}`;
};

export class MetricsRegistry {
  private readonly series = new Map<string, Series>();
  private readonly defaultLabels: MetricLabels;
  private readonly startedAt = Date.now();

  constructor(serviceName: string) {
    this.defaultLabels = { service: serviceName };
    this.setGauge('process_uptime_seconds', 'Process uptime in seconds', 0);
  }

  private key(name: string, labels: MetricLabels): string {
    return `${name}|${JSON.stringify(labels)}`;
  }

  increment(name: string, help: string, labels: MetricLabels = {}, value = 1): void {
    const merged = { ...this.defaultLabels, ...labels };
    const key = this.key(name, merged);
    const existing = this.series.get(key);
    if (existing) {
      existing.value += value;
      return;
    }
    this.series.set(key, { name, help, type: 'counter', labels: merged, value });
  }

  setGauge(name: string, help: string, value: number, labels: MetricLabels = {}): void {
    const merged = { ...this.defaultLabels, ...labels };
    const key = this.key(name, merged);
    const existing = this.series.get(key);
    if (existing) {
      existing.value = value;
      return;
    }
    this.series.set(key, { name, help, type: 'gauge', labels: merged, value });
  }

  render(): string {
    this.setGauge(
      'process_uptime_seconds',
      'Process uptime in seconds',
      (Date.now() - this.startedAt) / 1000
    );

    const lines: string[] = [];
    const seen = new Set<string>();
    for (const series of this.series.values()) {
      if (!seen.has(series.name)) {
        lines.push(`# HELP ${series.name} ${series.help}`);
        lines.push(`# TYPE ${series.name} ${series.type}`);
        seen.add(series.name);
      }
      lines.push(`${series.name}${renderLabels(series.labels)} ${series.value}`);
    }
    return `${lines.join('\n')}\n`;
  }
}

export function metricsMiddleware(registry: MetricsRegistry) {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.on('finish', () => {
      const route = req.route?.path || req.path || 'unknown';
      registry.increment('http_requests_total', 'Total HTTP requests', {
        method: req.method,
        route,
        status: String(res.statusCode),
      });
    });
    next();
  };
}

export function metricsHandler(registry: MetricsRegistry) {
  return (_req: Request, res: Response): void => {
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.status(200).send(registry.render());
  };
}
