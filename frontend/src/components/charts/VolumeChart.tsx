'use client';

import {
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCompact, formatDateTime, formatTime } from '@/lib/utils';

export interface VolumeDataPoint {
  timestamp: string;
  volume: number;
  isAnomaly: boolean;
}

interface VolumeChartProps {
  data: VolumeDataPoint[];
}

const tickStyle = {
  fill: 'var(--color-ink-muted)',
  fontSize: 11,
  fontFamily: 'var(--font-mono)',
};

export function VolumeChart({ data }: VolumeChartProps) {
  if (!data?.length) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-ink-muted">
        No volume data in this window
      </div>
    );
  }

  const chartData = data.map((point) => ({
    ...point,
    anomalyVolume: point.isAnomaly ? point.volume : null,
  }));

  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--color-line)" />
        <XAxis
          dataKey="timestamp"
          tickLine={false}
          axisLine={false}
          tick={tickStyle}
          minTickGap={40}
          tickMargin={8}
          tickFormatter={(value) => formatTime(String(value))}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={44}
          tickCount={3}
          tick={tickStyle}
          tickFormatter={(value) => formatCompact(Number(value))}
        />
        <Tooltip
          cursor={{ stroke: 'var(--color-line-strong)' }}
          contentStyle={{
            backgroundColor: 'var(--color-surface)',
            border: '1px solid var(--color-line)',
            borderRadius: '12px',
            color: 'var(--color-ink)',
            fontSize: 12,
            fontFamily: 'var(--font-sans)',
            fontVariantNumeric: 'tabular-nums',
            boxShadow: '0 10px 30px rgba(29, 30, 32, 0.12)',
          }}
          labelStyle={{ color: 'var(--color-ink-secondary)', marginBottom: 4 }}
          itemStyle={{ color: 'var(--color-ink)', fontFamily: 'var(--font-mono)', fontSize: 12 }}
          labelFormatter={(label) => formatDateTime(String(label))}
          formatter={(value) => formatCompact(Number(value ?? 0))}
        />
        <Line
          type="monotone"
          name="Volume"
          dataKey="volume"
          stroke="var(--color-accent)"
          strokeWidth={1.75}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 0, fill: 'var(--color-accent)' }}
          isAnimationActive
          animationDuration={700}
          animationEasing="ease-out"
        />
        <Scatter
          name="Anomaly"
          dataKey="anomalyVolume"
          fill="var(--color-crit)"
          isAnimationActive={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
