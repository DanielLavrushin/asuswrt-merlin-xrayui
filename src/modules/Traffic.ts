export type TrafficKind = 'outbound' | 'inbound' | 'user';
export type TrafficPeriod = 'today' | '24h' | '7d' | '30d' | '90d';

type TrafficBucket = Partial<Record<TrafficKind, Record<string, [number, number]>>>;

export interface TrafficHistory {
  hour: string;
  hours: Record<string, TrafficBucket>;
  days: Record<string, TrafficBucket>;
}

export interface TrafficSum {
  up: number;
  down: number;
}

export interface TrafficView {
  points: (TrafficSum & { key: string })[];
  rows: (TrafficSum & { name: string })[];
}

export const TRAFFIC_KINDS: TrafficKind[] = ['outbound', 'inbound', 'user'];
export const TRAFFIC_PERIODS: TrafficPeriod[] = ['today', '24h', '7d', '30d', '90d'];

const HOUR_MS = 3600000;
const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
const AXIS_STEPS = [1, 2, 4, 6, 8, 10, 20, 40, 60, 80, 100, 200, 400, 600, 800, 1024];

const unitPower = (bytes: number) => Math.min(Math.floor(Math.log2(Math.max(bytes, 1)) / 10), UNITS.length - 1);

export function trafficKeys(period: TrafficPeriod, hour: string): string[] {
  const series = (count: number, stepMs: number, last: string, length: number) =>
    Array.from({ length: count }, (_, i) => new Date(Date.parse(`${last}:00:00Z`) - (count - 1 - i) * stepMs).toISOString().slice(0, length));

  if (period === 'today') return series(24, HOUR_MS, `${hour.slice(0, 10)}T23`, 13);
  if (period === '24h') return series(24, HOUR_MS, hour, 13);
  return series(parseInt(period), 24 * HOUR_MS, hour, 10);
}

export function trafficView(history: TrafficHistory, kind: TrafficKind, period: TrafficPeriod, selected?: string): TrafficView {
  const rows = new Map<string, TrafficSum & { name: string }>();
  const points = trafficKeys(period, history.hour).map((key) => {
    const point = { key, up: 0, down: 0 };
    const bucket = (key.length > 10 ? history.hours : history.days)[key]?.[kind] ?? {};
    for (const [name, [up, down]] of Object.entries(bucket)) {
      const row = rows.get(name) ?? { name, up: 0, down: 0 };
      rows.set(name, { name, up: row.up + up, down: row.down + down });
      if (selected === undefined || name === selected) {
        point.up += up;
        point.down += down;
      }
    }
    return point;
  });
  return { points, rows: [...rows.values()].sort((a, b) => b.up + b.down - a.up - a.down) };
}

export function formatBytes(bytes: number): string {
  const power = unitPower(bytes);
  const value = bytes / 1024 ** power;
  const digits = power === 0 || value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${Number(value.toFixed(digits))} ${UNITS[power]}`;
}

export function axisMax(peak: number): number {
  const unit = 1024 ** unitPower(peak);
  return unit * (AXIS_STEPS.find((step) => step * unit >= peak) ?? Math.ceil(peak / unit));
}
