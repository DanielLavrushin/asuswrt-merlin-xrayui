import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HARNESS = path.join(process.cwd(), 'tests', 'backend', 'traffic', 'harness.sh');

const which = (bin: string): string | undefined => {
  const out = spawnSync('sh', ['-c', `command -v ${bin}`], { encoding: 'utf8' });
  return out.status === 0 ? out.stdout.trim() : undefined;
};
const BUSYBOX = process.platform === 'linux' ? which('busybox') : undefined;
const SHELLS: [string, string[]][] = [...(BUSYBOX ? [['busybox sh', [BUSYBOX, 'sh']] as [string, string[]]] : []), ['sh', ['sh']]];
const describeIf = which('jq') !== undefined ? describe : describe.skip;
const itWithFlock = which('flock') !== undefined ? it : it.skip;

type Counters = Record<string, [number, number]>;
interface Bucket {
  outbound?: Counters;
  inbound?: Counters;
  user?: Counters;
}
interface Stored {
  hour: string;
  last?: { run: string; totals: Bucket };
  hours: Record<string, Bucket>;
  days: Record<string, Bucket>;
}

const API_CONFIG = {
  inbounds: [{ tag: 'sys:metrics_in', listen: '127.0.0.1', port: 10086 }],
  policy: { system: { statsOutboundUplink: true } }
};
const CONFIG = { routing: { rules: [{ name: 'sys:metrics' }] } };

const metrics = (bucket: Bucket) => {
  const kind = (counters: Counters = {}) => Object.fromEntries(Object.entries(counters).map(([tag, [uplink, downlink]]) => [tag, { uplink, downlink }]));
  return { memstats: { Alloc: 1 }, observatory: null, stats: { inbound: kind(bucket.inbound), outbound: kind(bucket.outbound), user: kind(bucket.user) } };
};

interface Scenario {
  steps: string[];
  vars?: Record<string, Bucket>;
  stored?: string;
  config?: object;
  env?: Record<string, string>;
}

const run = (shell: string[], { steps, vars = {}, stored, config = CONFIG, env }: Scenario) => {
  const state = fs.mkdtempSync(path.join(os.tmpdir(), 'xrayui-traffic-'));
  try {
    const write = (rel: string, content: string) => {
      fs.mkdirSync(path.dirname(path.join(state, rel)), { recursive: true });
      fs.writeFileSync(path.join(state, rel), content);
    };
    write('opt/etc/xray/xrayui/config-api.json', JSON.stringify(API_CONFIG));
    write('opt/etc/xray/config.json', JSON.stringify(config));
    Object.entries(vars).forEach(([name, bucket]) => write(`${name}.json`, JSON.stringify(metrics(bucket))));
    if (stored !== undefined) write('share/xray_traffic.json', stored);
    const out = spawnSync(shell[0], [...shell.slice(1), HARNESS, state, ...steps], { encoding: 'utf8', env: { ...process.env, ...env } });
    expect(out.stderr).toBe('');
    const file = path.join(state, 'share/xray_traffic.json');
    return {
      events: fs.readFileSync(path.join(state, 'events.log'), 'utf8').split('\n').filter(Boolean),
      stored: fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as Stored) : undefined,
      leftovers: [...fs.readdirSync(path.join(state, 'share')), ...fs.readdirSync(path.join(state, 'tmp'))].filter((f) => f.includes('.tmp.'))
    };
  } finally {
    fs.rmSync(state, { recursive: true, force: true });
  }
};

describeIf.each(SHELLS)('traffic.sh under %s', (_name, shell) => {
  it('stores the first counters in the current hour and day, without system tags', () => {
    const r = run(shell, {
      steps: ['2026-12-16T22,42,100,a'],
      vars: { a: { outbound: { proxy: [10, 200], idle: [0, 0], 'sys:dns-out': [5, 5] }, inbound: { 'all-in': [12, 210], 'sys:metrics_in': [9, 9] }, user: { alice: [1, 2] } } }
    });
    const bucket = { outbound: { proxy: [10, 200] }, inbound: { 'all-in': [12, 210] }, user: { alice: [1, 2] } };

    expect(r.events).toEqual(['curl', 'collect rc=0']);
    expect(r.stored?.hour).toBe('2026-12-16T22');
    expect(r.stored?.hours).toEqual({ '2026-12-16T22': bucket });
    expect(r.stored?.days).toEqual({ '2026-12-16': bucket });
    expect(r.leftovers).toEqual([]);
  });

  it('adds only the growth while the same Xray keeps running', () => {
    const r = run(shell, {
      steps: ['2026-12-16T22,42,100,a', '2026-12-16T22,42,100,b', '2026-12-17T00,42,100,c'],
      vars: { a: { outbound: { proxy: [10, 200] } }, b: { outbound: { proxy: [15, 260], direct: [1, 1] } }, c: { outbound: { proxy: [16, 360], direct: [1, 1] } } }
    });

    expect(r.stored?.hours).toEqual({ '2026-12-16T22': { outbound: { proxy: [15, 260], direct: [1, 1] } }, '2026-12-17T00': { outbound: { proxy: [1, 100] } } });
    expect(r.stored?.days).toEqual({ '2026-12-16': { outbound: { proxy: [15, 260], direct: [1, 1] } }, '2026-12-17': { outbound: { proxy: [1, 100] } } });
  });

  it.each([
    ['a new process', '43,900'],
    ['a reused pid', '42,900']
  ])('counts from zero again after a restart with %s, even when the new counters are higher', (_label, next) => {
    const r = run(shell, {
      steps: ['2026-12-16T22,42,100,a', `2026-12-16T22,${next},b`],
      vars: { a: { outbound: { proxy: [10, 200] } }, b: { outbound: { proxy: [11, 300] } } }
    });

    expect(r.stored?.days).toEqual({ '2026-12-16': { outbound: { proxy: [21, 500] } } });
  });

  it('takes the whole counter when something else reset it', () => {
    const r = run(shell, {
      steps: ['2026-12-16T22,42,100,a', '2026-12-16T22,42,100,b'],
      vars: { a: { user: { alice: [10, 200] } }, b: { user: { alice: [3, 4] } } }
    });

    expect(r.stored?.days).toEqual({ '2026-12-16': { user: { alice: [13, 204] } } });
  });

  it('does not count the same bytes twice after a failed read', () => {
    const r = run(shell, {
      steps: ['2026-12-16T22,42,100,a', '2026-12-16T22,42,100,missing', '2026-12-16T22,42,100,b'],
      vars: { a: { outbound: { proxy: [10, 200] } }, b: { outbound: { proxy: [12, 210] } } }
    });

    expect(r.events).toEqual(['curl', 'collect rc=0', 'curl', 'collect rc=0', 'curl', 'collect rc=0']);
    expect(r.stored?.days).toEqual({ '2026-12-16': { outbound: { proxy: [12, 210] } } });
  });

  it('moves to the current hour and keeps the history while Xray is stopped', () => {
    const r = run(shell, { steps: ['2026-12-16T22,42,100,a', '2026-12-17T09,,,'], vars: { a: { outbound: { proxy: [10, 200] } } } });

    expect(r.events).toEqual(['curl', 'collect rc=0', 'collect rc=0']);
    expect(r.stored?.hour).toBe('2026-12-17T09');
    expect(r.stored?.days['2026-12-16']).toEqual({ outbound: { proxy: [10, 200] } });
  });

  it('keeps 24 hours and 90 days', () => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const hours = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`2026-12-15T${pad(i)}`, { outbound: { proxy: [1, i] } }]));
    const days = Object.fromEntries(Array.from({ length: 90 }, (_, i) => [new Date(Date.UTC(2026, 8, 17 + i)).toISOString().slice(0, 10), { outbound: { proxy: [1, i] } }]));
    const r = run(shell, { steps: ['2026-12-16T00,42,100,a'], vars: { a: { outbound: { proxy: [10, 200] } } }, stored: JSON.stringify({ v: 1, hours, days }) });

    const hourKeys = Object.keys(r.stored?.hours ?? {}).sort();
    const dayKeys = Object.keys(r.stored?.days ?? {}).sort();
    expect([hourKeys.length, hourKeys[0], hourKeys[23]]).toEqual([24, '2026-12-15T01', '2026-12-16T00']);
    expect([dayKeys.length, dayKeys[0], dayKeys[89]]).toEqual([90, '2026-09-18', '2026-12-16']);
  });

  it.each([
    ['an empty file', ''],
    ['a cut off file', '{"v":1,"days":{"2026-12-'],
    ['a list', '[]']
  ])('starts over from %s', (_label, stored) => {
    const r = run(shell, { steps: ['2026-12-16T22,42,100,a'], vars: { a: { outbound: { proxy: [10, 200] } } }, stored });

    expect(r.stored?.days).toEqual({ '2026-12-16': { outbound: { proxy: [10, 200] } } });
  });

  it('reads the counters of the old profile before switching to another one', () => {
    const r = run(shell, { steps: ['2026-12-16T22,42,100,a'], vars: { a: { outbound: { proxy: [10, 200] } } }, env: { TR_ACTION: 'change_config_profile' } });

    expect(r.events).toEqual(['curl', 'SET: profile=other.json', 'restart', 'collect rc=0']);
    expect(r.stored?.days).toEqual({ '2026-12-16': { outbound: { proxy: [10, 200] } } });
  });

  itWithFlock('waits for a collection that is already running instead of skipping its own', () => {
    const r = run(shell, { steps: ['2026-12-16T22,42,100,a'], vars: { a: { outbound: { proxy: [10, 200] } } }, env: { TR_BUSY: '0.5' } });

    expect(r.events).toEqual(['other collection done', 'curl', 'collect rc=0']);
    expect(r.stored?.days).toEqual({ '2026-12-16': { outbound: { proxy: [10, 200] } } });
  });

  itWithFlock('skips a periodic collection while another one is running', () => {
    const r = run(shell, { steps: ['2026-12-16T22,42,100,a'], vars: { a: { outbound: { proxy: [10, 200] } } }, env: { TR_BUSY: '0.5', TR_ACTION: 'traffic_collect -n' } });

    expect(r.events).toEqual(['collect rc=0', 'other collection done']);
    expect(r.stored).toBeUndefined();
  });

  it('does not ask an Xray that was started before the option was turned on', () => {
    const r = run(shell, { steps: ['2026-12-16T22,42,100,a,false', '2026-12-16T22,43,900,b'], vars: { a: { user: { alice: [10, 200] } }, b: { user: { alice: [1, 2] } } } });

    expect(r.events).toEqual(['collect rc=0', 'curl', 'collect rc=0']);
    expect(r.stored?.days).toEqual({ '2026-12-16': { user: { alice: [1, 2] } } });
  });

  it('does not ask an Xray whose configuration has no metrics rule', () => {
    const r = run(shell, { steps: ['2026-12-16T22,42,100,a'], vars: { a: { outbound: { proxy: [10, 200] } } }, config: { routing: { rules: [] } } });

    expect(r.events).toEqual(['collect rc=0']);
  });

  it.each([
    ['the option is off', { TR_ENABLED: 'false' }],
    ['the clock is not set yet', { TR_NTP: '0' }]
  ])('does nothing when %s', (_label, env) => {
    const r = run(shell, { steps: ['2026-12-16T22,42,100,a'], vars: { a: { outbound: { proxy: [10, 200] } } }, env });

    expect(r.events).toEqual(['collect rc=0']);
    expect(r.stored).toBeUndefined();
  });
});
