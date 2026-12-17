'use client';

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDateTime, formatScore, formatTime } from '@/lib/utils';

export interface QualityTrendPoint {
  timestamp: string;
  score: number;
}

interface QualityTrendChartProps {
  data: QualityTrendPoint[];
}

const tickStyle = {
  fill: 'var(--color-ink-muted)',
  fontSize: 11,
  fontFamily: 'var(--font-mono)',
};

export function QualityTrendChart({ data }: QualityTrendChartProps) {
  if (!data?.length) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-ink-muted">
        No quality score history
      </div>
    );
  }

  const minScore = Math.min(...data.map((point) => point.score));
  const lowerBound = Math.max(0, Math.min(90, Math.floor((minScore - 4) / 5) * 5));

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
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
          domain={[lowerBound, 100]}
          ticks={[lowerBound, 100]}
          tickLine={false}
          axisLine={false}
          width={40}
          tick={tickStyle}
          tickFormatter={(value) => `${value}%`}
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
          formatter={(value) => formatScore(Number(value ?? 0))}
        />
        <Line
          type="monotone"
          name="Quality score"
          dataKey="score"
          stroke="var(--color-accent)"
          strokeWidth={1.75}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 0, fill: 'var(--color-accent)' }}
          isAnimationActive
          animationDuration={700}
          animationEasing="ease-out"
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
