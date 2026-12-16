import { axisMax, formatBytes, TrafficHistory, trafficKeys, trafficView } from './Traffic';

const history: TrafficHistory = {
  hour: '2026-03-01T09',
  hours: {
    '2026-02-28T09': { outbound: { proxy: [1000, 1000] } },
    '2026-02-28T22': { outbound: { proxy: [1, 10] } },
    '2026-03-01T08': { outbound: { proxy: [2, 20], direct: [100, 200] }, user: { alice: [5, 6] } },
    '2026-03-01T09': { outbound: { proxy: [4, 40] } }
  },
  days: {
    '2026-02-22': { outbound: { proxy: [7, 7] } },
    '2026-02-23': { outbound: { proxy: [1, 1] } },
    '2026-03-01': { outbound: { proxy: [6, 60], direct: [100, 200] } }
  }
};

describe('trafficKeys', () => {
  it.each([
    ['today', 24, '2026-03-01T00', '2026-03-01T23'],
    ['24h', 24, '2026-02-28T10', '2026-03-01T09'],
    ['7d', 7, '2026-02-23', '2026-03-01'],
    ['30d', 30, '2026-01-31', '2026-03-01'],
    ['90d', 90, '2025-12-02', '2026-03-01']
  ] as const)('spans the whole %s period', (period, count, first, last) => {
    const keys = trafficKeys(period, history.hour);

    expect([keys.length, keys[0], keys[count - 1]]).toEqual([count, first, last]);
    expect(new Set(keys).size).toBe(count);
  });
});

describe('trafficView', () => {
  it('sums only the buckets of the period, largest first', () => {
    expect(trafficView(history, 'outbound', 'today').rows).toEqual([
      { name: 'direct', up: 100, down: 200 },
      { name: 'proxy', up: 6, down: 60 }
    ]);
    expect(trafficView(history, 'outbound', '24h').rows[1]).toEqual({ name: 'proxy', up: 7, down: 70 });
    expect(trafficView(history, 'outbound', '7d').rows[1]).toEqual({ name: 'proxy', up: 7, down: 61 });
  });

  it('narrows the chart to the selected name and keeps every row', () => {
    const view = trafficView(history, 'outbound', 'today', 'proxy');

    expect(view.points.filter((p) => p.up || p.down)).toEqual([
      { key: '2026-03-01T08', up: 2, down: 20 },
      { key: '2026-03-01T09', up: 4, down: 40 }
    ]);
    expect(view.rows).toHaveLength(2);
  });

  it('has no rows for a kind without traffic', () => {
    expect(trafficView(history, 'inbound', '90d').rows).toEqual([]);
    expect(trafficView(history, 'user', 'today').rows).toEqual([{ name: 'alice', up: 5, down: 6 }]);
  });
});

describe('formatBytes', () => {
  it.each([
    [0, '0 B'],
    [1023, '1023 B'],
    [1024, '1 KB'],
    [1536, '1.5 KB'],
    [12.34 * 1024 ** 2, '12.3 MB'],
    [456.7 * 1024 ** 3, '457 GB'],
    [2.345 * 1024 ** 4, '2.35 TB']
  ])('prints %d as %s', (bytes, text) => expect(formatBytes(bytes)).toBe(text));
});

describe('axisMax', () => {
  it.each([
    [1024, 1024],
    [1025, 2048],
    [5 * 1024 ** 2, 6 * 1024 ** 2],
    [900 * 1024 ** 2, 1024 ** 3]
  ])('rounds %d up to %d', (peak, max) => expect(axisMax(peak)).toBe(max));
});
