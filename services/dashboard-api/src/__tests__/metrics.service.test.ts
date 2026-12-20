const mockCollections: Record<string, any> = {};

jest.mock('../db/mongo', () => ({
  getMongo: () => ({
    collection: (name: string) => mockCollections[name],
  }),
}));

const mockGetCached = jest.fn();
const mockSetCache = jest.fn();

jest.mock('../db/redis', () => ({
  getCached: (...args: unknown[]) => mockGetCached(...args),
  setCache: (...args: unknown[]) => mockSetCache(...args),
}));

jest.mock('../utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

import { getOverviewMetrics } from '../services/metrics.service';

function makeCursor(items: any[]) {
  const cursor: any = {
    sort: () => cursor,
    limit: () => cursor,
    toArray: async () => items,
  };
  return cursor;
}

describe('metrics.service getOverviewMetrics', () => {
  beforeEach(() => {
    mockGetCached.mockReset();
    mockSetCache.mockReset();
    mockGetCached.mockResolvedValue(null);
    mockSetCache.mockResolvedValue(undefined);
    for (const key of Object.keys(mockCollections)) delete mockCollections[key];
  });

  it('aggregates quality reports, alerts, anomalies, and top sources', async () => {
    mockCollections.quality_reports = {
      aggregate: jest
        .fn()
        .mockReturnValueOnce({ toArray: async () => [{ total: 30 }] })
        .mockReturnValueOnce({ toArray: async () => [{ avgScore: 0.8 }] })
        .mockReturnValueOnce({ toArray: async () => [{ _id: 'orders-stream', volume: 30 }] }),
      find: () =>
        makeCursor([
          { composite_score: 0.7, record_count: 10, timestamp: '2026-02-01T09:00:00.000Z' },
          { composite_score: 0.9, record_count: 20, timestamp: '2026-02-01T10:00:00.000Z' },
        ]),
    };
    mockCollections.alerts = {
      countDocuments: jest.fn().mockResolvedValue(1),
    };
    mockCollections.anomalies = {
      countDocuments: jest.fn().mockResolvedValue(2),
      find: () => makeCursor([]),
    };

    const result = await getOverviewMetrics();

    expect(result.totalEvents).toBe(30);
    expect(result.avgQualityScore).toBe(80);
    expect(result.activeAlerts).toBe(1);
    expect(result.anomaliesDetected).toBe(2);
    expect(result.topSources).toEqual([{ sourceId: 'orders-stream', volume: 30 }]);
    expect(result.qualityTrend).toEqual([
      { timestamp: '2026-02-01T10:00:00.000Z', score: 90 },
      { timestamp: '2026-02-01T09:00:00.000Z', score: 70 },
    ]);
    expect(mockSetCache).toHaveBeenCalledWith('metrics:overview', expect.any(Object), 60);
  });

  it('returns cached overview without reading Mongo', async () => {
    const cached = {
      totalEvents: 9,
      avgQualityScore: 95,
      activeAlerts: 0,
      anomaliesDetected: 0,
      eventsOverTime: [],
      qualityTrend: [],
      topSources: [],
    };
    mockGetCached.mockResolvedValueOnce(cached);

    const result = await getOverviewMetrics();

    expect(result).toEqual(cached);
    expect(mockCollections.quality_reports).toBeUndefined();
    expect(mockSetCache).not.toHaveBeenCalled();
  });

  it('marks events as anomalies when timestamps match anomaly records', async () => {
    mockCollections.quality_reports = {
      aggregate: jest.fn().mockReturnValue({ toArray: async () => [] }),
      find: () =>
        makeCursor([
          { composite_score: 0.5, record_count: 4, timestamp: '2026-02-01T10:00:00.000Z' },
        ]),
    };
    mockCollections.alerts = { countDocuments: jest.fn().mockResolvedValue(0) };
    mockCollections.anomalies = {
      countDocuments: jest.fn().mockResolvedValue(1),
      find: () => makeCursor([{ detectedAt: '2026-02-01T10:00:00.000Z' }]),
    };

    const result = await getOverviewMetrics();

    expect(result.avgQualityScore).toBe(0);
    expect(result.eventsOverTime).toEqual([
      { timestamp: '2026-02-01T10:00:00.000Z', volume: 4, isAnomaly: true },
    ]);
  });
});
