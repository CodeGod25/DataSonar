const mockPrismaPipeline = {
  findMany: jest.fn(),
  findUnique: jest.fn(),
};

const mockCollections: Record<string, any> = {};

jest.mock('../db/prisma', () => ({
  getPrisma: () => ({ pipeline: mockPrismaPipeline }),
}));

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

import {
  getPipelineDetail,
  listPipelines,
  normalizeQualityDimensions,
  normalizeScore,
} from '../services/pipelines.service';

function makeCursor(items: any[]) {
  const cursor: any = {
    sort: () => cursor,
    limit: () => cursor,
    toArray: async () => items,
  };
  return cursor;
}

describe('pipelines.service normalizers', () => {
  it('normalizeScore picks the right field and rounds', () => {
    expect(normalizeScore({ overallScore: 88.5 })).toBe(88.5);
    expect(normalizeScore({ latestScore: 91.234 })).toBe(91.23);
    expect(normalizeScore({ composite_score: 0.8055 })).toBe(80.55);
    expect(normalizeScore({ composite_score: 80.55 })).toBe(80.55);
    expect(normalizeScore({ latestQualityScore: 77 })).toBe(77);
    expect(normalizeScore({})).toBeNull();
    expect(normalizeScore(null)).toBeNull();
  });

  it('normalizeQualityDimensions maps both stored shapes', () => {
    expect(normalizeQualityDimensions(null)).toBeNull();

    expect(
      normalizeQualityDimensions({
        scores: { accuracy: 91, completeness: 82, consistency: 73, timeliness: 64, validity: 55, uniqueness: 46 },
      })
    ).toEqual({ accuracy: 91, completeness: 82, consistency: 73, timeliness: 64, validity: 55, uniqueness: 46 });

    expect(
      normalizeQualityDimensions({
        dimensions: {
          accuracy: { score: 0.9 },
          completeness: { score: 0.8 },
          consistency: { score: 0.7 },
          timeliness: { score: 0.6 },
          validity: { score: 0.5 },
          uniqueness: { score: 0.4 },
        },
      })
    ).toEqual({ accuracy: 90, completeness: 80, consistency: 70, timeliness: 60, validity: 50, uniqueness: 40 });
  });
});

describe('getPipelineDetail', () => {
  beforeEach(() => {
    mockGetCached.mockResolvedValue(null);
    mockSetCache.mockResolvedValue(undefined);
    mockPrismaPipeline.findUnique.mockReset();
    for (const key of Object.keys(mockCollections)) delete mockCollections[key];
  });

  it('returns registryId when the pipeline exists in the registry', async () => {
    mockPrismaPipeline.findUnique.mockResolvedValueOnce({
      id: 'uuid-1',
      name: 'orders-stream',
      sourceType: 'stream',
      status: 'ACTIVE',
      lastEventAt: new Date('2026-02-01T10:00:00.000Z'),
      eventCount: BigInt(5),
      createdAt: new Date('2026-01-01T10:00:00.000Z'),
    });
    mockCollections.pipeline_snapshots = { findOne: jest.fn().mockResolvedValue(null) };
    mockCollections.quality_reports = {
      findOne: jest.fn().mockResolvedValue({
        sourceId: 'orders-stream',
        composite_score: 0.8055,
        dimensions: { accuracy: { score: 0.9 } },
      }),
    };
    mockCollections.schema_events = { find: () => makeCursor([]) };
    mockCollections.anomalies = { find: () => makeCursor([]) };

    const detail = await getPipelineDetail('uuid-1');

    expect(detail).not.toBeNull();
    expect(detail?.registryId).toBe('uuid-1');
    expect(detail?.name).toBe('orders-stream');
    expect(detail?.overallScore).toBe(80.55);
    expect(detail?.eventCount).toBe('5');
    expect(detail?.qualityDimensions?.accuracy).toBe(90);
  });

  it('returns registryId null when only telemetry exists', async () => {
    mockPrismaPipeline.findUnique.mockResolvedValue(null);
    mockCollections.pipeline_snapshots = {
      findOne: jest.fn().mockResolvedValue({
        sourceId: 'legacy-source',
        name: 'Legacy source',
        sourceType: 'api',
        status: 'ACTIVE',
        eventCount: 12,
        createdAt: '2026-01-01T10:00:00.000Z',
      }),
    };
    mockCollections.quality_reports = { findOne: jest.fn().mockResolvedValue(null) };
    mockCollections.schema_events = { find: () => makeCursor([]) };
    mockCollections.anomalies = { find: () => makeCursor([]) };

    const detail = await getPipelineDetail('legacy-source');

    expect(detail).not.toBeNull();
    expect(detail?.registryId).toBeNull();
    expect(detail?.name).toBe('Legacy source');
    expect(detail?.eventCount).toBe('12');
  });

  it('returns null when no registry row, snapshot, or quality report exists', async () => {
    mockPrismaPipeline.findUnique.mockResolvedValue(null);
    mockCollections.pipeline_snapshots = { findOne: jest.fn().mockResolvedValue(null) };
    mockCollections.quality_reports = { findOne: jest.fn().mockResolvedValue(null) };
    mockCollections.schema_events = { find: () => makeCursor([]) };
    mockCollections.anomalies = { find: () => makeCursor([]) };

    await expect(getPipelineDetail('missing')).resolves.toBeNull();
  });
});

describe('listPipelines', () => {
  beforeEach(() => {
    mockGetCached.mockResolvedValue(null);
    mockSetCache.mockResolvedValue(undefined);
    mockPrismaPipeline.findMany.mockReset();
    for (const key of Object.keys(mockCollections)) delete mockCollections[key];
  });

  it('merges registry pipelines with telemetry-only snapshots', async () => {
    mockPrismaPipeline.findMany.mockResolvedValue([
      {
        id: 'uuid-1',
        name: 'orders-stream',
        sourceType: 'stream',
        status: 'ACTIVE',
        lastEventAt: null,
        eventCount: BigInt(0),
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    mockCollections.quality_reports = {
      aggregate: () => ({
        toArray: async () => [
          {
            _id: 'orders-stream',
            latestScore: 91.5,
            totalVolume: 42,
            lastEventAt: '2026-02-01T10:00:00.000Z',
            sourceName: 'Orders',
            sourceType: 'stream',
          },
        ],
      }),
    };
    mockCollections.pipeline_snapshots = {
      find: () =>
        makeCursor([
          {
            sourceId: 'orders-stream',
            name: 'Orders',
            sourceType: 'stream',
            status: 'ACTIVE',
            lastEventAt: '2026-02-01T10:00:00.000Z',
            eventCount: 42,
          },
          {
            sourceId: 'legacy-source',
            name: 'Legacy source',
            sourceType: 'api',
            status: 'ERROR',
            lastEventAt: '2026-01-15T10:00:00.000Z',
            eventCount: 7,
          },
        ]),
    };

    const result = await listPipelines();

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      id: 'uuid-1',
      name: 'orders-stream',
      eventCount: '42',
      latestQualityScore: 91.5,
    });
    expect(result[1]).toMatchObject({
      id: 'legacy-source',
      name: 'Legacy source',
      status: 'ERROR',
      eventCount: '7',
    });
    expect(mockSetCache).toHaveBeenCalledWith('pipelines:list', expect.any(Array), 30);
  });

  it('serves cached pipelines when present', async () => {
    const cached = [{ id: 'cached', name: 'cached' }];
    mockGetCached.mockResolvedValueOnce(cached);

    await expect(listPipelines()).resolves.toBe(cached);
    expect(mockPrismaPipeline.findMany).not.toHaveBeenCalled();
  });
});
