'use client';

import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { formatScore } from '@/lib/utils';

export interface QualityDimensions {
  dimension: string;
  score: number;
  fullMark: number;
}

interface QualityRadarProps {
  data: QualityDimensions[];
}

export function QualityRadar({ data }: QualityRadarProps) {
  if (!data?.length) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-ink-muted">
        No quality dimensions recorded
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <RadarChart cx="50%" cy="50%" outerRadius="64%" data={data}>
        <PolarGrid stroke="var(--color-line)" />
        <PolarAngleAxis
          dataKey="dimension"
          tick={{ fill: 'var(--color-ink-secondary)', fontSize: 11, fontFamily: 'var(--font-sans)' }}
        />
        <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
        <Radar
          name="Score"
          dataKey="score"
          stroke="var(--color-accent)"
          strokeWidth={1.75}
          fill="var(--color-accent)"
          fillOpacity={0.18}
          isAnimationActive={false}
        />
        <Tooltip
          contentStyle={{
            backgroundColor: 'var(--color-raised)',
            border: '1px solid var(--color-line-strong)',
            borderRadius: '8px',
            color: 'var(--color-ink)',
            fontSize: 12,
            fontFamily: 'var(--font-sans)',
            boxShadow: 'none',
          }}
          labelStyle={{ color: 'var(--color-ink-secondary)', marginBottom: 4 }}
          itemStyle={{ color: 'var(--color-ink)' }}
          formatter={(value) => formatScore(Number(value ?? 0))}
        />
      </RadarChart>
    </ResponsiveContainer>
  );
}
