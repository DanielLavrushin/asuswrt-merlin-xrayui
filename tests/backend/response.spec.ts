import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { plainToInstance } from 'class-transformer';
import engine from '@/modules/Engine';
import { setCoreVersion } from '@/modules/CoreVersion';
import { nestOutboundSettings } from '@/modules/OutboundObjects';
import { XrayObject } from '@/modules/XrayConfig';

const HARNESS = path.join(process.cwd(), 'tests', 'backend', 'response', 'harness.sh');

const which = (bin: string): string | undefined => {
  const out = spawnSync('sh', ['-c', `command -v ${bin}`], { encoding: 'utf8' });
  return out.status === 0 ? out.stdout.trim() : undefined;
};
const BUSYBOX = process.platform === 'linux' ? which('busybox') : undefined;
const HAS_BASE64 = which('base64') !== undefined;
const HAS_OPENSSL = which('openssl') !== undefined;
const SHELLS: [string, string[]][] = [...(BUSYBOX ? [['busybox sh', [BUSYBOX, 'sh']] as [string, string[]]] : []), ['sh', ['sh']]];
const itIf = (condition: boolean) => (condition ? it : it.skip);

const frontend = engine as unknown as { compressPayload(raw: string): string; splitPayload(payload: string, size: number): string[] };

const hex = (i: number) => createHash('sha256').update(String(i)).digest('hex');
const GENERAL = {
  github_proxy: 'https://gh-proxy.example/',
  logs_level: 'info',
  logs_access: true,
  logs_error: false,
  ipsec: 'redirect',
  probe_url: 'https://www.gstatic.com/generate_204',
  hooks: { after_firewall_start: 'logger "правило добавлено"' },
  subscriptions: { links: Array.from({ length: 120 }, (_, i) => `https://sub.example/${hex(i)}`) }
};
const RAW = JSON.stringify(GENERAL);
const GZ = frontend.compressPayload(RAW);
const CHUNKS = frontend.splitPayload(GZ, 2048);
const SETTINGS = ['xray_startup y', ...CHUNKS.map((chunk, i) => `xray_payload${i} ${chunk}`)].join('\n') + '\n';
const PLAIN = frontend.compressPayload(JSON.stringify({ profile: 'b.json' }));
const CONFIG = JSON.stringify({ log: { loglevel: 'warning' }, inbounds: [], outbounds: [] }) + '\n';
const STALE = {
  xray: { profile: 'stale.json', profiles: ['stale.json'], backups: ['stale.tar.gz'], ui_version: '0.69.1' },
  loading: { message: 'Applying general settings...', progress: 10 }
};
const T = 1790000000;
const NOW = Math.floor(Date.now() / 1000);
const LINKS =
  [
    ...Array.from({ length: 20 }, (_, i) => `vless://11111111-2222-3333-4444-555555555555@203.0.113.${i + 1}:443?security=reality&sni=s${i}.example#Server%20${i}`),
    'trojan://secret@203.0.113.30:443#Сервер Б',
    'hy2://pass@203.0.113.31:443?sni=a.example#?>?'
  ].join('\n') + '\n';
const LINKS_B64 = Buffer.from(LINKS).toString('base64').replace(/.{76}/g, '$&\n');
const LINKS_B64URL = Buffer.from(LINKS).toString('base64url');
const LINKS_JUNK = LINKS_B64 + '\n<!-- cached by edge -->\n';
const VMESS = JSON.stringify({ v: '2', ps: 'Сервер ??>', add: '203.0.113.3', port: '443', id: '11111111-2222-3333-4444-555555555555', net: 'ws', path: '/ws?ed=2048' });
const VMESS_B64 = Buffer.from(VMESS).toString('base64url');
const VMESS_JUNK = `${VMESS_B64.slice(0, 40)}%3A${VMESS_B64.slice(40)}`;
const vlessLink = (i: number) =>
  `vless://11111111-2222-3333-4444-${String(i).padStart(12, '0')}@198.51.100.${(i % 250) + 1}:443?encryption=none&security=tls&sni=s${i}.example&type=tcp#Server%20${i}`;
const BIG_LINKS = Array.from({ length: 1500 }, (_, i) => vlessLink(i)).join('\n') + '\n';
const BIG_RULES = Array.from({ length: 2000 }, (_, i) => ({ type: 'field', domain: [`domain:site-${i}.example.com`], outboundTag: 'direct' }));
const SUB_CONFIG = JSON.stringify({
  log: { loglevel: 'warning' },
  inbounds: [],
  outbounds: [
    {
      tag: 'proxy',
      protocol: 'vless',
      surl: 'https://sub.example/big',
      settings: { vnext: [{ address: '203.0.113.200', port: 443, users: [{ id: 'old' }] }] },
      streamSettings: { sockopt: { mark: 255 } }
    },
    { tag: 'json', protocol: 'vless', surl: 'https://sub.example/json', settings: { vnext: [{ address: '203.0.113.201', port: 443, users: [{ id: 'old' }] }] } },
    { tag: 'gone', protocol: 'trojan', surl: 'https://sub.example/gone', settings: { servers: [{ address: '203.0.113.202', port: 443, password: 'x' }] } },
    { tag: 'direct', protocol: 'freedom' }
  ],
  routing: { rules: BIG_RULES }
});
const SUB_JSON = JSON.stringify({
  outbounds: [{ tag: 'json', protocol: 'vless', settings: { vnext: [{ address: 'json.example.com', port: 8443, users: [{ id: 'new', encryption: 'none' }] }] } }],
  routing: { rules: BIG_RULES }
});
const findBinary = (name: string) =>
  (process.env.PATH ?? '')
    .split(path.delimiter)
    .map((d) => path.join(d, name))
    .find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
const EXTERNAL = { RS_EXT_PRINTF: findBinary('printf') ?? '', RS_EXT_ECHO: findBinary('echo') ?? '' };
const poolLink = (i: number, label = `Pool ${i}`) =>
  `vless://11111111-2222-3333-4444-${String(i).padStart(12, '0')}@198.18.${Math.floor(i / 250)}.${(i % 250) + 1}:443?encryption=none&security=reality&pbk=${'k'.repeat(200)}&type=tcp#${encodeURIComponent(label)}`;
const POOL_LABELS: Record<number, string> = { 7: 'Германия Берлин', 123: 'Netherlands AMS', 200: 'ŁÓDŹ Centrum', 250: 'ΕΛΛΆΔΑ Αθήνα', 449: 'ÄRGER Wien' };
const POOL = Array.from({ length: 450 }, (_, i) => poolLink(i, POOL_LABELS[i])).join('\n') + '\n';
const POOL_ENV = {
  ...EXTERNAL,
  RS_POOL_FILTER: ' германия | NETHERLANDS |ärger|łódź|ελλάδα|  ',
  RS_POOL_LABEL: encodeURIComponent('Pool 420'),
  RS_POOL_ADDRESS: 'vless://gone@198.18.1.171:443#nothing'
};
const vmessNode = (add: string, net: string, ps: string) => ({ v: '2', ps, add, port: '443', id: '11111111-2222-3333-4444-555555555555', net });
const vmessLink = (node: object, encoding: BufferEncoding = 'base64', indent?: number) => `vmess://${Buffer.from(JSON.stringify(node, null, indent)).toString(encoding)}`;
const VMESS_OTHER = vmessNode('VM2.example', 'ws', 'Сервер ??>');
const VMESS_POOL = [
  vmessLink(vmessNode('vm1.example', 'ws', 'A')),
  vmessLink(vmessNode('vm1.example', 'tcp', 'B')),
  vmessLink(VMESS_OTHER, 'base64url'),
  vmessLink(vmessNode('2001:db8::1', 'ws', 'DDD')),
  'vmess://not%base64',
  'vless://id@[2001:DB8::2]:8443?type=tcp#E@e:1'
];
const TROJAN_LINKS = [
  'trojan://pwd@node.example:443?type=ws&sni=node.example&host=node.example&path=%2Fws#A',
  'trojan://pwd@node.example:443#B',
  'trojan://pwd@node.example:443?type=ws&security=none#C',
  'trojan://pwd@node.example:443?type=tcp&security=tls&sni=sni.example#D',
  'trojan://pwd@node.example:443?type=tcp&security=reality&sni=sni.example&pbk=key&sid=01#E',
  'vless://id@node.example:443?type=ws&sni=node.example#F'
];
const ssKey = (bytes: number) => Buffer.alloc(bytes, bytes).toString('base64');
const ssWrapped = (bytes: number) => ssKey(bytes).replace(/^.{8}/, '$&\r\n');
const ssDerived = (from: number, bytes: number) => createHash('sha256').update(Buffer.alloc(from, from)).digest().subarray(0, bytes).toString('base64');
const ssLink = (method: string, password: string, encoding: BufferEncoding = 'base64') => `ss://${Buffer.from(`${method}:${password}`).toString(encoding)}@node.example:8388#S`;
const SS2022_LINKS: [string, string][] = [
  [ssLink('2022-blake3-aes-128-gcm', ssKey(32)), ssDerived(32, 16)],
  [ssLink('2022-blake3-aes-128-gcm', `${ssKey(32)}:${ssKey(24)}`, 'base64url'), `${ssDerived(32, 16)}:${ssDerived(24, 16)}`],
  [`ss://2022-blake3-aes-128-gcm:${encodeURIComponent(ssKey(32))}@node.example:8388#S`, ssDerived(32, 16)],
  [ssLink('2022-blake3-aes-128-gcm', `${ssKey(16)}:${ssKey(32)}`), `${ssKey(16)}:${ssDerived(32, 16)}`],
  [ssLink('2022-blake3-aes-128-gcm', ssKey(16)), ssKey(16)],
  [ssLink('2022-blake3-aes-256-gcm', ssKey(32)), ssKey(32)],
  [ssLink('2022-blake3-chacha20-poly1305', ssKey(48)), ssDerived(48, 32)],
  [ssLink('2022-BLAKE3-AES-128-GCM', ssKey(32)), ssDerived(32, 16)],
  [ssLink('2022-blake3-aes-128-gcm', `${ssWrapped(32)}:${ssWrapped(24)}`), `${ssDerived(32, 16)}:${ssDerived(24, 16)}`],
  [ssLink('2022-blake3-aes-128-gcm', 'plain text, longer than a key'), 'plain text, longer than a key'],
  [ssLink('aes-256-gcm', ssKey(48)), ssKey(48)]
];
const SS2022_SERVER = { address: 'node.example', port: 8388, method: '2022-blake3-aes-128-gcm' };
const BIG_GEODATA =Array.from({ length: 9000 }, (_, i) => `domain:list-${i}.example.net`).join('\n');
const BIG_CONFIG_RAW = JSON.stringify({
  log: { loglevel: 'warning' },
  inbounds: [],
  outbounds: [{ tag: 'direct', protocol: 'freedom' }],
  routing: { rules: Array.from({ length: 3000 }, (_, i) => ({ type: 'field', domain: [`domain:big-${hex(i).slice(0, 24)}.example.com`], outboundTag: 'direct' })) }
});
const chunkSettings = (payload: string) =>
  frontend
    .splitPayload(payload, 2048)
    .map((chunk, i) => `xray_payload${i} ${chunk}`)
    .join('\n') + '\n';
const DNS_DOMAINS = Array.from({ length: 4000 }, (_, i) => `domain:host-${i}.example.org`);
const DNS_CONFIG = JSON.stringify({
  inbounds: [],
  outbounds: [{ tag: 'direct', protocol: 'freedom' }],
  routing: { rules: [{ idx: 1, type: 'field', domain: DNS_DOMAINS, outboundTag: 'direct' }] },
  dns: { servers: [{ address: '1.1.1.1', rules: [1] }] }
});
const APPLIED = JSON.stringify({ log: { loglevel: 'debug' }, inbounds: [], outbounds: [{ tag: 'direct', protocol: 'freedom' }] });
const loadingResponse = (message: string) => JSON.stringify({ xray: { profile: 'config.json' }, loading: { message, progress: 100 } });
const DAEMON_CMDLINES = [
  'xray -c /opt/etc/xray/config.json -c /opt/etc/xray/xrayui/config-api.json ',
  'xray run -confdir /opt/etc/xray ',
  '/opt/sbin/xray run -c /opt/etc/xray/config.json ',
  'xray -config /opt/etc/xray/config.json ',
  'xray --config=/opt/etc/xray/config.json ',
  'xray -confdir /opt/etc/xray ',
  'xray ',
  'xray'
];
const HELPER_CMDLINES = [
  'xray api statsquery -s 127.0.0.1:10085 -pattern user>>> -reset ',
  'xray api rmo -s 127.0.0.1:10085 proxy ',
  'xray tls ping example.com ',
  'xray x25519 ',
  'xray version ',
  'xray -version ',
  'xray -h ',
  'xray -c /opt/etc/xray/config.json -c /opt/etc/xray/xrayui/config-api.json -test ',
  'xray run -test -config /tmp/xrayui_fo_test.json ',
  'xray run -dump -c /opt/etc/xray/config.json ',
  'sh -c xray -c /opt/etc/xray/config.json ',
  '/opt/sbin/xrayui service_event serverstatus stop ',
  ''
];
const POOL_OUTBOUND = JSON.stringify({ outbounds: [{ tag: 'p', protocol: 'vless', subPool: { enabled: true, active: 'old' } }] });
const POOL_ID = (host: number) => `vless://11111111-2222-3333-4444-555555555555@203.0.113.${host}:443?security=reality&sni=s${host}.example&pbk=key&sid=01`;
const POOL_A = `${POOL_ID(1)}#A`;
const POOL_B = `${POOL_ID(2)}#B`;
const POOL_SWITCH = {
  'opt/etc/xray/config.json': JSON.stringify({
    outbounds: [
      {
        tag: 'p',
        protocol: 'vless',
        settings: { vnext: [{ address: '203.0.113.1', port: 443, users: [{ id: '11111111-2222-3333-4444-555555555555', encryption: 'none' }] }] },
        streamSettings: { network: 'tcp', security: 'reality', realitySettings: { serverName: 's1.example', publicKey: 'key', shortId: '01' } },
        subPool: { enabled: true, active: POOL_A }
      }
    ]
  }),
  'share/xray_subscriptions.json': JSON.stringify({ vless: [POOL_A, POOL_B] })
};

const FLAT_CORE = { RS_XRAY_VERSION: '26.12.22' };
const NODE = { address: 'node.example', port: 443 };
const NODE_ID = '11111111-2222-3333-4444-555555555555';
const NODE_LINKS = [
  `vless://${NODE_ID}@node.example:443?type=tcp&security=tls&flow=xtls-rprx-vision#A`,
  vmessLink(vmessNode('node.example', 'ws', 'B')),
  'trojan://secret@node.example:443#C',
  `ss://${Buffer.from('aes-256-gcm:secret').toString('base64')}@node.example:443#D`
];
const NESTED_OUTBOUNDS = [
  { tag: 'vless', protocol: 'vless', settings: { vnext: [{ ...NODE, users: [{ id: NODE_ID, encryption: 'none' }] }], reverse: { tag: 'r' } }, surl: 'https://sub.example/a', streamSettings: { network: 'tcp' } },
  { tag: 'vmess', protocol: 'vmess', settings: { vnext: [{ ...NODE, users: [{ id: NODE_ID, security: 'auto' }] }] } },
  { tag: 'trojan', protocol: 'trojan', settings: { servers: [{ ...NODE, password: 'secret' }] }, subPool: { enabled: true, active: 'x' } },
  { tag: 'ss', protocol: 'shadowsocks', settings: { servers: [{ ...NODE, method: 'aes-256-gcm', password: 'secret' }] } },
  { tag: 'socks', protocol: 'socks', settings: { servers: [{ ...NODE, users: [{ user: 'u', pass: 'p' }] }] } },
  { tag: 'http', protocol: 'http', settings: { servers: [NODE] } },
  { tag: 'opened by an older XRAYUI', protocol: 'vless', settings: { vnext: [{ users: [] }], ...NODE, id: NODE_ID } },
  { tag: 'empty list', protocol: 'trojan', settings: { servers: [], ...NODE, password: 'secret' } },
  { tag: 'flat', protocol: 'vless', settings: { ...NODE, id: NODE_ID } },
  { tag: 'direct', protocol: 'freedom', settings: { domainStrategy: 'UseIP' } },
  { tag: 'dns', protocol: 'dns' },
  { tag: 'wg', protocol: 'wireguard', settings: { address: ['10.0.0.2/32'], peers: [] } }
];
const FLAT_OUTBOUNDS = [
  { ...NESTED_OUTBOUNDS[0], settings: { ...NODE, id: NODE_ID, encryption: 'none', reverse: { tag: 'r' } } },
  { ...NESTED_OUTBOUNDS[1], settings: { ...NODE, id: NODE_ID, security: 'auto' } },
  { ...NESTED_OUTBOUNDS[2], settings: { ...NODE, password: 'secret' } },
  { ...NESTED_OUTBOUNDS[3], settings: { ...NODE, method: 'aes-256-gcm', password: 'secret' } },
  { ...NESTED_OUTBOUNDS[4], settings: { ...NODE, user: 'u', pass: 'p' } },
  { ...NESTED_OUTBOUNDS[5], settings: NODE },
  { ...NESTED_OUTBOUNDS[6], settings: { ...NODE, id: NODE_ID } },
  { ...NESTED_OUTBOUNDS[7], settings: { ...NODE, password: 'secret' } },
  ...NESTED_OUTBOUNDS.slice(8)
];
const nestedByPage = <T extends { protocol: string; settings?: unknown }>(outbounds: T[]): T[] =>
  outbounds.map((outbound) => {
    const copy = { ...outbound };
    if (!(copy.settings as { reverse?: { tag?: string } } | undefined)?.reverse?.tag) nestOutboundSettings(copy);
    return copy;
  });
const NODE_USER = { id: NODE_ID, encryption: 'none', level: 0 };
const PRECONNECT = { testpre: 2, testseed: [900, 500, 900, 256] };
const FLAT_CONFIG = {
  outbounds: [
    ...FLAT_OUTBOUNDS,
    { tag: 'half flat', protocol: 'vless', settings: { ...NODE, ...NODE_USER, vnext: [{ address: 'old.example', port: 1, users: [] }] } },
    { tag: 'reverse without tag', protocol: 'vless', settings: { ...NODE, ...NODE_USER, reverse: {} } },
    { tag: 'false and zero', protocol: 'shadowsocks', settings: { ...NODE, method: 'aes-256-gcm', password: 'secret', uot: false, ivCheck: false, level: 0, email: 'a@node.example' } },
    { tag: 'headers', protocol: 'http', settings: { ...NODE, user: 'u', pass: 'p', headers: { 'X-A': '1' } } },
    { tag: 'empty login', protocol: 'socks', settings: { ...NODE, user: '', pass: '' } },
    { tag: 'level without login', protocol: 'http', settings: { ...NODE, level: 0 } },
    { tag: 'null id', protocol: 'vless', settings: { ...NODE, id: null } },
    { tag: 'no user', protocol: 'vless', settings: { ...NODE, ...PRECONNECT } },
    { tag: 'account fields', protocol: 'vless', settings: { ...NODE, ...NODE_USER, ...PRECONNECT } }
  ]
};
const RENESTED_CONFIG = {
  outbounds: [...nestedByPage(FLAT_CONFIG.outbounds.slice(0, -1)), { tag: 'account fields', protocol: 'vless', settings: { vnext: [{ ...NODE, users: [{ ...NODE_USER, ...PRECONNECT }] }] } }]
};
const xhttpStream = (scMaxEachPostBytes: unknown, download?: unknown) => ({
  network: 'xhttp',
  xhttpSettings: { path: '/x', extra: { scMaxEachPostBytes, downloadSettings: { address: 'down.example', xhttpSettings: { extra: { scMaxEachPostBytes: download } } } } }
});
const brutalStream = (name: object, congestion: object, downloadName: object = name) => ({
  ...name,
  xhttpSettings: { path: '/x', extra: { downloadSettings: { address: 'down.example', ...downloadName, finalmask: { quicParams: { ...congestion, brutalUp: '60 mbps' } } } } },
  finalmask: { quicParams: { ...congestion, brutalUp: '60 mbps' } }
});
const BRUTAL = { congestion: 'brutal' };
const brutalOutbound = (name: string, congestion: object) => ({ tag: `brutal ${name}`, protocol: 'vless', settings: { ...NODE, id: NODE_ID }, streamSettings: brutalStream({ network: name }, congestion) });
const hysteria = (brutalUp: string, brutalDown: string) => ({ protocol: 'hysteria', settings: { version: 2, ...NODE }, streamSettings: { network: 'hysteria', finalmask: { quicParams: { congestion: 'brutal', brutalUp, brutalDown } } } });
const REVERSE = { reverse: { bridges: [], portals: [{ tag: 'portal', domain: 'reverse.example' }] } };
const REFUSED_CONFIG = {
  inbounds: [
    { tag: 'xhttp-in', protocol: 'vless', settings: { clients: [{ id: NODE_ID, reverse: { tag: 'r' } }] }, streamSettings: xhttpStream('0-500000', '0-0') },
    { tag: 'hy-in', ...hysteria('512kbps', '525 kbps') }
  ],
  outbounds: [
    { tag: 'xhttp', protocol: 'vless', settings: { ...NODE, id: NODE_ID, reverse: { tag: 'r' } }, streamSettings: xhttpStream('1000-2000', -5) },
    { tag: 'half', ...hysteria('0.5 mbps', '100 mbps') },
    { tag: 'always refused', ...hysteria('100 kbps', '512') },
    { tag: 'was hysteria', protocol: 'vless', settings: { ...NODE, id: NODE_ID }, streamSettings: { network: 'xhttp', finalmask: { quicParams: { congestion: 'Brutal', brutalUp: '60 mbps' } } } },
    { tag: 'large units', ...hysteria('0.0005 gbps', '0.0000005 tbps') },
    brutalOutbound('xhttp', BRUTAL),
    brutalOutbound('tcp', BRUTAL)
  ],
  dns: { tag: 'dnsQuery', hosts: { 'nas.example': '192.168.50.5' } }
};
const ACCEPTED_CONFIG = {
  inbounds: [
    { ...REFUSED_CONFIG.inbounds[0], streamSettings: xhttpStream(500000, '0-0') },
    { tag: 'hy-in', ...hysteria('525 kbps', '525 kbps') }
  ],
  outbounds: [
    { ...REFUSED_CONFIG.outbounds[0], streamSettings: xhttpStream('1000-2000', 1000000) },
    { tag: 'half', ...hysteria('525 kbps', '100 mbps') },
    REFUSED_CONFIG.outbounds[2],
    { ...REFUSED_CONFIG.outbounds[3], streamSettings: { network: 'xhttp', finalmask: { quicParams: { brutalUp: '60 mbps' } } } },
    { tag: 'large units', ...hysteria('525 kbps', '525 kbps') },
    brutalOutbound('xhttp', {}),
    brutalOutbound('tcp', BRUTAL)
  ],
  dns: { ...REFUSED_CONFIG.dns, servers: [{ address: 'localhost', tag: 'sys:localhost' }] }
};
const hopStream = (stream: object) => ({ network: 'hysteria', security: 'tls', tlsSettings: { serverName: 'node.example', alpn: ['h3'] }, hysteriaSettings: { version: 2, auth: 'x' }, ...stream });
const quicHop = (udpHop: object, rest: object = {}) => hopStream({ finalmask: { quicParams: { udpHop }, ...rest } });
const hopMask = (settings: object) => hopStream({ finalmask: { udp: [{ type: 'salamander', settings: { password: 'secret' } }, { type: 'udphop', settings }] } });
const HOP_STREAMS: Record<string, object[]> = {
  quic: [
    quicHop({ ports: '20000-30000', interval: 10 }),
    quicHop({ ports: '20000-30000' }),
    quicHop({ ports: '20000-30000', interval: '0-30' }),
    quicHop({ ports: '20000,30000', interval: '10-40' }, { udp: [{ type: 'salamander', settings: { password: 'secret' } }] }),
    quicHop({ ports: '20000-30000' }, { udp: [{ type: 'xicmp', settings: { ips: ['203.0.113.7'] } }] }),
    quicHop({ ports: ' 20000-20010,   30000  , env:HOP_PORTS,', interval: 10 }),
    hopStream({ finalmask: { quicParams: { congestion: 'brutal', brutalUp: '60 mbps', udpHop: { ports: 443, interval: 3 } } } })
  ],
  hysteria: [{ port: '20000-30000', interval: 10 }, { port: '20000-30000' }].map((udphop) => hopStream({ hysteriaSettings: { version: 2, auth: 'x', udphop } })),
  mask: [
    hopMask({ mode: 'intervalLocal,intervalRemote', interval: 10, remotePorts: '20000-30000' }),
    hopMask({ mode: 'intervalLocal,intervalRemote', interval: '10-40', remotePorts: '20000-30000' }),
    hopMask({ mode: 'perConnRemote', interval: 30, remoteIPs: ['203.0.113.0/24'], remotePorts: '20000-30000' }),
    hopMask({ mode: 'intervalLocal', interval: 30 })
  ]
};
const HOP_CORES: [string, keyof typeof HOP_STREAMS, Record<string, string>][] = [
  ['26.2.6', 'hysteria', { RS_XRAY_VERSION: '26.2.6' }],
  ['26.3.23', 'quic', { RS_XRAY_VERSION: '26.3.23' }],
  ['26.7.28', 'quic', { RS_XRAY_VERSION: '26.7.28' }],
  ['26.9.9', 'mask', { RS_XRAY_VERSION: '26.9.9' }],
  ['26.9.30', 'mask', { RS_XRAY_VERSION: '26.9.30' }],
  ['26.12.22', 'mask', FLAT_CORE],
  ['0.0.0', 'mask', { RS_XRAY_MISSING: '1' }]
];
const RAW_REQUEST = { rawSettings: { header: { type: 'http', request: { method: 'GET', path: ['/'] } } } };
const NAMED_STREAMS: [object, object][] = [
  [brutalStream({ method: 'xhttp' }, BRUTAL), brutalStream({ network: 'xhttp' }, BRUTAL)],
  [brutalStream({ network: 'tcp', method: 'SplitHTTP' }, BRUTAL, { network: 'XHTTP' }), brutalStream({ network: 'xhttp' }, BRUTAL)],
  [brutalStream({ network: 'xhttp', method: 'raw' }, BRUTAL), brutalStream({ network: 'tcp' }, BRUTAL)],
  [{ ...HOP_STREAMS.quic[0], network: 'tcp', method: 'Hysteria' }, HOP_STREAMS.quic[0]],
  [{ network: 'grpc', method: null }, { network: 'grpc' }],
  [{ method: 'raw', ...RAW_REQUEST }, { network: 'tcp', ...RAW_REQUEST }],
  [{ network: 'WebSocket', security: 'TLS' }, { network: 'ws', security: 'tls' }],
  [{ method: 'mkcp', security: 'none' }, { network: 'kcp', security: 'none' }]
];
const namedConfig = (side: 0 | 1) => {
  const proxies = NAMED_STREAMS.map((pair, i) => ({ tag: `name ${i}`, protocol: 'hysteria', settings: { version: 2, ...NODE }, streamSettings: pair[side] }));
  return { inbounds: proxies, outbounds: [...proxies, ...[{ security: 'tls' }, { method: 5 }, null].map((streamSettings) => ({ protocol: 'freedom', streamSettings }))], dns: { servers: ['localhost'] } };
};
const CHAINED = { sockopt: { dialerProxy: 'proxy' } };
const UNUSABLE_HOPS = [
  quicHop({ ports: '20000:30000', interval: 10 }),
  quicHop({ ports: '20000 - 30000' }),
  quicHop({ ports: '30000-20000' }),
  quicHop({ ports: '20000-70000' }),
  quicHop({ ports: 0 }),
  quicHop({ ports: '020000' }),
  quicHop({ ports: [20000, 30000] }),
  quicHop({ interval: 10 }),
  hopStream({ hysteriaSettings: { version: 2, auth: 'x', udphop: { port: 'abc' } } })
];
const REALM = { type: 'realm', settings: { url: 'realm://token@realm.example/room' } };
const TURN = { type: 'turn', settings: { server: 'turn.example:3478' } };
const IGNORED_HOPS = [...UNUSABLE_HOPS, HOP_STREAMS.quic[4], quicHop({ ports: '20000-30000' }, { udp: [REALM] }), quicHop({ ports: '20000-30000' }, { udp: [TURN] })];
const LISTED_HOP = { ...hopMask({ mode: 'intervalLocal,intervalRemote', interval: 10, remotePorts: '443,   20000  , env:HOP_PORTS,' }), ...CHAINED };
const LIMITED_HOPS = [LISTED_HOP, ...[CHAINED, { sockopt: { interface: 'wgc1' } }, { sockopt: { mark: 5 } }, { sockopt: { interface: '', mark: 0 } }, {}].flatMap((limit) =>
  [HOP_STREAMS.quic[0], HOP_STREAMS.quic[3], HOP_STREAMS.hysteria[0], ...HOP_STREAMS.mask].map((stream) => ({ ...stream, ...limit }))
)];
const limitedOutbounds = () => hopOutbounds(LIMITED_HOPS).map((outbound, i) => (i < LIMITED_HOPS.length - HOP_STREAMS.mask.length - 3 ? outbound : { ...outbound, sendThrough: '192.0.2.1' }));
const hopPlaces = ({ hysteriaSettings, finalmask }: any) => ({
  hysteria: hysteriaSettings.udphop && { interval: 30, ...hysteriaSettings.udphop },
  quic: finalmask?.quicParams?.udpHop && { interval: 30, ...finalmask.quicParams.udpHop },
  masks: finalmask?.udp ?? []
});
const hopOutbounds = (streams: object[]) => streams.map((streamSettings, i) => ({ tag: `hop ${i}`, protocol: 'hysteria', settings: { version: 2, ...NODE }, streamSettings }));
const ODD_STREAMS = [undefined, null, {}, { network: 'hysteria' }, hopStream({ finalmask: {} }), hopStream({ finalmask: null, hysteriaSettings: null }), hopStream({ finalmask: { udp: null, quicParams: null } }), { network: 'tcp', finalmask: { quicParams: { udpHop: { ports: '1-2' } } } }];
const savedForCore = (core: string, outbounds: object[]) => {
  setCoreVersion(core);
  const config = engine.hydrateConfig(plainToInstance(XrayObject, JSON.parse(JSON.stringify({ inbounds: [], outbounds }))));
  const saved = JSON.parse(JSON.stringify(engine.prepareServerConfig(config))).outbounds;
  setCoreVersion('0.0.0');
  return saved;
};
const reverseCopy = (version: string, config: object, copy: string): Scenario => ({
  steps: ['restore_reverse'],
  env: { RS_XRAY_VERSION: version },
  files: { 'opt/etc/xray/config.json': JSON.stringify(config), 'opt/etc/xray/config.json.reverse': copy }
});
const refusedConfig = (env: Record<string, string>, config: object = { ...REFUSED_CONFIG, ...REVERSE }): Scenario => ({
  steps: ['migrate_outbounds'],
  env,
  files: { 'opt/etc/xray/config.json': JSON.stringify(config) }
});
const FREEDOM_RULES = [{ action: 'allow', ip: ['192.0.2.1'], port: '80' }];
const FREEDOM_CORES: [string, 'finalRules' | 'firewall'][] = [
  ['26.4.25', 'finalRules'],
  ['26.11.9', 'finalRules'],
  ['26.12.22', 'firewall']
];
const freedomConfig = (settings: object) => ({
  inbounds: [],
  outbounds: [{ tag: 'direct', protocol: 'freedom', settings }],
  dns: ACCEPTED_CONFIG.dns
});
const NESTED_CONFIG = JSON.stringify({ log: { loglevel: 'warning' }, inbounds: [], outbounds: NESTED_OUTBOUNDS, routing: { rules: [] } });

type Bin = 'host' | 'nobase64' | 'bare';

interface Scenario {
  steps: string[];
  bin?: Bin;
  env?: Record<string, string>;
  files?: Record<string, string>;
  dirs?: string[];
  links?: Record<string, string>;
  mtimes?: Record<string, number>;
}

interface Result {
  response: { xray?: Record<string, unknown>; loading?: unknown };
  events: string[];
  read: (rel: string) => string | undefined;
  stderr: string;
}

const scenarios: Record<string, Scenario> = {
  'broken core': { steps: ['respond'], env: { RS_XRAY_BROKEN: 'exec format error <%' }, files: { 'opt/etc/xray/config.json': '{}' } },
  'missing core': { steps: ['respond'], env: { RS_XRAY_MISSING: '1' }, files: { 'opt/etc/xray/config.json': '{}' } },
  'core that cannot be loaded': { steps: ['respond'], env: { RS_XRAY_UNLOADABLE: '1' }, files: { 'opt/etc/xray/config.json': '{}' } },
  'core for another cpu': {
    steps: ['respond'],
    env: { RS_XRAY_BROKEN: '/opt/sbin/xray: line 1: syntax error: unexpected word (expecting ")")' },
    files: { 'opt/etc/xray/config.json': '{}' }
  },
  'core crashing with a dotted trace': {
    steps: ['respond'],
    env: { RS_XRAY_BROKEN: 'fatal error: out of memory in google.golang.org/protobuf@v1.36.6/internal/impl.go:12' },
    files: { 'opt/etc/xray/config.json': '{}' }
  },
  'allowInsecure on a missing core': { steps: ['allow_insecure'], env: { RS_XRAY_MISSING: '1' } },
  'allowInsecure on an old core': { steps: ['allow_insecure'], env: { RS_XRAY_VERSION: '26.3.26' } },
  'allowInsecure on a current core': { steps: ['allow_insecure'], env: { RS_XRAY_VERSION: '26.3.27' } },
  'core switch while running': { steps: ['core_switch'] },
  'core switch while stopped': { steps: ['core_switch'], env: { RS_SW_RUNNING: 'no' } },
  'core switch with a failed download': { steps: ['core_switch'], env: { RS_SW_DOWNLOAD: 'fail' } },
  'core switch with a binary that does not run': { steps: ['core_switch'], env: { RS_SW_BINARY: 'broken' } },
  'core switch where the new core does not start': { steps: ['core_switch'], env: { RS_SW_STARTS: 'no' } },
  'switch handler success': { steps: ['switch_dispatch'], env: { RS_SW_RC: '0' }, files: { 'opt/etc/xray/config.json': '{}' } },
  'switch handler failure': { steps: ['switch_dispatch'], env: { RS_SW_RC: '1' }, files: { 'opt/etc/xray/config.json': '{}' } },
  'switch handler start failure': { steps: ['switch_dispatch'], env: { RS_SW_RC: '2' }, files: { 'opt/etc/xray/config.json': '{}' } },
  'xray process command lines': { steps: ['daemon_ids'], files: { cmdlines: [...DAEMON_CMDLINES, ...HELPER_CMDLINES].join('\n') + '\n' } },
  'stop a running daemon': { steps: ['stop_xray'], files: { procs: '4242\n', 'run/xray.pid': '4242' } },
  'stop a daemon that ignores SIGTERM': { steps: ['stop_xray'], env: { RS_STOP_ON: 'KILL' }, files: { procs: '4242\n', 'run/xray.pid': '4242' } },
  'stop a daemon that survives SIGKILL': { steps: ['stop_xray'], env: { RS_STOP_ON: 'never' }, files: { procs: '4242\n4343\n', 'run/xray.pid': '4242' } },
  'stop while stopped': { steps: ['stop_xray'], files: { 'run/xray.pid': '4242' } },
  'stop handler success': { steps: ['stop_dispatch'], env: { RS_STOP_RC: '0' }, files: { 'opt/etc/xray/config.json': '{}' } },
  'stop handler failure': { steps: ['stop_dispatch'], env: { RS_STOP_RC: '1' }, files: { 'opt/etc/xray/config.json': '{}' } },
  'failover switch while Xray is stopped': { steps: ['apply_outbound'], files: { 'opt/etc/xray/config.json': POOL_OUTBOUND } },
  'failover switch with a working hot-swap': { steps: ['apply_outbound'], files: { 'opt/etc/xray/config.json': POOL_OUTBOUND, 'run/xray.pid': '4242' } },
  'failover switch when the hot-swap fails': {
    steps: ['apply_outbound'],
    env: { RS_SWAP: 'fail' },
    files: { 'opt/etc/xray/config.json': POOL_OUTBOUND, 'run/xray.pid': '4242' }
  },
  'failover switch when Xray is stopped during the hot-swap': {
    steps: ['apply_outbound'],
    env: { RS_SWAP: 'stopped' },
    files: { 'opt/etc/xray/config.json': POOL_OUTBOUND, 'run/xray.pid': '4242' }
  },
  'failover switch when Xray is stopped during the restart': {
    steps: ['apply_outbound'],
    env: { RS_SWAP: 'fail', RS_RESTART: 'stopped' },
    files: { 'opt/etc/xray/config.json': POOL_OUTBOUND, 'run/xray.pid': '4242' }
  },
  'failover switch that Xray does not start with': {
    steps: ['apply_outbound'],
    env: { RS_SWAP: 'fail', RS_RESTART: 'crashed' },
    files: { 'opt/etc/xray/config.json': POOL_OUTBOUND, 'run/xray.pid': '4242' }
  },
  'failover rotation while Xray is stopped': { steps: ['switch_next'], files: POOL_SWITCH },
  'failover rotation while Xray is running': { steps: ['switch_next'], files: { ...POOL_SWITCH, 'run/xray.pid': '4242' } },
  'profiles and backups': {
    steps: ['respond'],
    env: { profile: 'b.json' },
    files: {
      'opt/etc/xray/config.json': '{}',
      'opt/etc/xray/b.json': '{}',
      'opt/etc/xray/my profile.json': '{}',
      'opt/etc/xray/notes.txt': '',
      'opt/etc/xray/config.json-temp.bak': '{}',
      'store/shared.json': '{}',
      'share/backup/old.tar.gz': '',
      'share/backup/xrayui-2026-09-01.tar.gz': '',
      'share/backup/before update.tar.gz': '',
      'share/backup/notes.txt': ''
    },
    dirs: ['opt/etc/xray/foo.json', 'share/backup/folder.tar.gz'],
    links: { 'opt/etc/xray/linked.json': 'store/shared.json', 'opt/etc/xray/dangling.json': 'store/gone.json' },
    mtimes: {
      'share/backup/old.tar.gz': T - 300,
      'share/backup/xrayui-2026-09-01.tar.gz': T - 200,
      'share/backup/before update.tar.gz': T - 100,
      'share/backup/folder.tar.gz': T,
      'share/backup/notes.txt': T
    }
  },
  'symlinked profile directory': {
    steps: ['respond'],
    files: { 'store/xray/a.json': '{}', 'store/xray/config.json': '{}' },
    dirs: ['opt/etc'],
    links: { 'opt/etc/xray': 'store/xray' }
  },
  'network interfaces': {
    steps: ['respond'],
    files: {
      ip_addr:
        '22: eth0    inet 203.0.113.7/26 brd 203.0.113.63 scope global eth0\\       valid_lft forever preferred_lft forever\n' +
        '32: br0    inet 192.168.1.1/24 brd 192.168.1.255 scope global br0\\       valid_lft forever preferred_lft forever\n' +
        '32: br0    inet6 2001:db8::1/64 scope global \\       valid_lft forever preferred_lft forever\n' +
        '41: wgc4    inet 10.2.0.2/32 scope global wgc4\\       valid_lft forever preferred_lft forever\n'
    }
  },
  'custom geodata files': {
    steps: ['tagfiles'],
    files: { 'share/data/b.dat': '', 'share/data/a.dat': '', 'share/data/my list.dat': '' },
    dirs: ['share/data/nested.dat']
  },
  'subscription body with base64': { steps: ['sub_body'], files: { payload: LINKS_B64 } },
  'subscription body without base64': { steps: ['sub_body'], bin: 'nobase64', files: { payload: LINKS_B64 } },
  'subscription body without base64 or openssl': { steps: ['sub_body'], bin: 'bare', files: { payload: LINKS_B64 } },
  'plain subscription body': { steps: ['sub_body'], bin: 'bare', files: { payload: LINKS } },
  'url-safe subscription body with base64': { steps: ['sub_body'], files: { payload: LINKS_B64URL } },
  'url-safe subscription body without base64': { steps: ['sub_body'], bin: 'nobase64', files: { payload: LINKS_B64URL } },
  'subscription body with junk with base64': { steps: ['sub_body'], files: { payload: LINKS_JUNK } },
  'subscription body with junk without base64': { steps: ['sub_body'], bin: 'nobase64', files: { payload: LINKS_JUNK } },
  'vmess link with base64': { steps: ['sub_link'], files: { payload: VMESS_B64 } },
  'vmess link without base64': { steps: ['sub_link'], bin: 'nobase64', files: { payload: VMESS_B64 } },
  'vmess link without base64 or openssl': { steps: ['sub_link'], bin: 'bare', files: { payload: VMESS_B64 } },
  'vmess link with junk with base64': { steps: ['sub_link'], files: { payload: VMESS_JUNK } },
  'vmess link with junk without base64': { steps: ['sub_link'], bin: 'nobase64', files: { payload: VMESS_JUNK } },
  'stale staging sessions': {
    steps: ['sweep'],
    files: { 'tmp/xrayui-staging/old/chunk-0': 'x', 'tmp/xrayui-staging/fresh/chunk-0': 'x', 'tmp/xrayui-staging/stray': '' },
    mtimes: { 'tmp/xrayui-staging/old': NOW - 900, 'tmp/xrayui-staging/fresh': NOW - 60, 'tmp/xrayui-staging/stray': NOW - 900 }
  },
  'error progress cleanup': {
    steps: ['clear_loading'],
    files: { 'www/xray-ui-response.json': loadingResponse('Error: settings upload was empty or corrupted. Try again.') }
  },
  'success progress cleanup': { steps: ['clear_loading'], files: { 'www/xray-ui-response.json': loadingResponse('General settings applied.') } },
  'error progress replaced during the wait': {
    steps: ['clear_loading'],
    env: { RS_NEXT_LOADING: JSON.stringify({ xray: { profile: 'config.json' }, loading: { message: 'Restarting Xray service...', progress: 35 } }) },
    files: { 'www/xray-ui-response.json': loadingResponse('Error: another restart or switch is in progress. Try again.') }
  },
  'large subscriptions': {
    steps: ['subs'],
    env: EXTERNAL,
    files: { 'opt/etc/xray/config.json': SUB_CONFIG, 'sub/big': Buffer.from(BIG_LINKS).toString('base64'), 'sub/json': SUB_JSON }
  },
  'subscription picked by its name': {
    steps: ['subs'],
    env: EXTERNAL,
    files: {
      'opt/etc/xray/config.json': JSON.stringify({
        inbounds: [],
        outbounds: [{ tag: 'Узел 7', protocol: 'vless', surl: 'https://sub.example/named', settings: { vnext: [{ address: '203.0.113.250', port: 443, users: [{ id: 'old' }] }] } }]
      }),
      'sub/named': Array.from({ length: 20 }, (_, i) => poolLink(i, `Узел ${i}`)).join('\n') + '\n'
    }
  },
  'large plain subscription': {
    steps: ['subs'],
    env: EXTERNAL,
    files: { 'opt/etc/xray/config.json': SUB_CONFIG, 'sub/big': BIG_LINKS, 'sub/json': Buffer.from(SUB_JSON).toString('base64') }
  },
  'large failover pool': { steps: ['pool_ops'], env: POOL_ENV, files: { pool: POOL } },
  'vmess failover pool': { steps: ['pool_hostports'], env: { RS_POOL_ADDRESS: vmessLink(VMESS_OTHER, 'base64', 2) }, files: { pool: VMESS_POOL.join('\n') + '\n' } },
  'shadowsocks 2022 links': { steps: ['parse_passwords'], env: EXTERNAL, files: { pool: SS2022_LINKS.map(([link]) => link).join('\n') + '\n' } },
  'shadowsocks 2022 keys in JSON subscriptions': {
    steps: ['subs'],
    files: {
      'opt/etc/xray/config.json': JSON.stringify({
        inbounds: [],
        outbounds: ['servers', 'short', 'both', 'empty', 'wrapped', 'other', 'vless'].map((tag) => ({ tag, protocol: tag === 'vless' ? tag : 'shadowsocks', surl: 'https://sub.example/ss' }))
      }),
      'sub/ss': JSON.stringify({
        outbounds: [
          { tag: 'servers', protocol: 'shadowsocks', settings: { servers: [{ ...SS2022_SERVER, password: `${ssKey(32)}:${ssKey(16)}` }] } },
          { tag: 'short', protocol: 'shadowsocks', settings: { ...SS2022_SERVER, password: ssKey(32) } },
          { tag: 'both', protocol: 'shadowsocks', settings: { ...SS2022_SERVER, password: ssKey(32), servers: [{ ...SS2022_SERVER, password: ssKey(24) }] } },
          { tag: 'empty', protocol: 'shadowsocks', settings: { ...SS2022_SERVER, password: ssKey(32), servers: [] } },
          { tag: 'wrapped', protocol: 'shadowsocks', settings: { ...SS2022_SERVER, password: `${ssWrapped(32)}:${ssWrapped(16)}` } },
          { tag: 'other', protocol: 'shadowsocks', settings: { ...SS2022_SERVER, method: 'aes-256-gcm', password: 'secret\n' } },
          { tag: 'vless', protocol: 'vless', settings: { address: 'node.example', port: 443, id: 'x' } }
        ]
      })
    }
  },
  'trojan links without security': { steps: ['parse_links'], files: { pool: TROJAN_LINKS.join('\n') + '\n' } },
  'vmess subscription picked by its server': {
    steps: ['subs'],
    files: {
      'opt/etc/xray/config.json': JSON.stringify({
        inbounds: [],
        outbounds: [{ tag: 'vm', protocol: 'vmess', surl: 'https://sub.example/vmess', settings: { vnext: [{ address: 'vm2.example', port: 443, users: [{ id: 'old' }] }] } }]
      }),
      'sub/vmess': VMESS_POOL.join('\n') + '\n'
    }
  },
  'node links on a core that reads vnext': { steps: ['parse_settings'], env: { RS_XRAY_VERSION: '26.11.9' }, files: { pool: NODE_LINKS.join('\n') + '\n' } },
  'node links on a core without vnext': { steps: ['parse_settings'], env: FLAT_CORE, files: { pool: NODE_LINKS.join('\n') + '\n' } },
  'subscriptions on a core without vnext': {
    steps: ['subs'],
    env: FLAT_CORE,
    files: {
      'opt/etc/xray/config.json': JSON.stringify({
        inbounds: [],
        outbounds: ['links', 'json', 'slow'].map((tag) => ({ tag, protocol: 'vless', surl: `https://sub.example/${tag}`, settings: { ...NODE, id: 'old' } }))
      }),
      'sub/links': NODE_LINKS.join('\n') + '\n',
      'sub/json': JSON.stringify({ outbounds: [{ ...NESTED_OUTBOUNDS[0], tag: 'json' }] }),
      'sub/slow': JSON.stringify({ outbounds: [{ ...REFUSED_CONFIG.outbounds[1], tag: 'slow' }] })
    }
  },
  'flat JSON subscription on 26.7.28': {
    steps: ['subs', 'migrate_outbounds'],
    env: { RS_XRAY_VERSION: '26.7.28' },
    files: {
      'opt/etc/xray/config.json': JSON.stringify({ inbounds: [], outbounds: [{ tag: 'json', protocol: 'trojan', surl: 'https://sub.example/json', settings: { servers: [{ ...NODE, password: 'old' }] } }] }),
      'sub/json': JSON.stringify({ outbounds: [{ ...FLAT_OUTBOUNDS[2], tag: 'json', streamSettings: { method: 'splithttp' } }] })
    }
  },
  'nested config on a core without vnext': { steps: ['migrate_outbounds'], env: FLAT_CORE, files: { 'opt/etc/xray/config.json': NESTED_CONFIG } },
  'nested config on a core that does not run': { steps: ['migrate_outbounds'], env: { RS_XRAY_MISSING: '1' }, files: { 'opt/etc/xray/config.json': NESTED_CONFIG } },
  'nested config on a core that reads both forms': { steps: ['migrate_outbounds'], env: { RS_XRAY_VERSION: '26.9.9' }, files: { 'opt/etc/xray/config.json': NESTED_CONFIG } },
  'nested config behind a symlink': {
    steps: ['migrate_outbounds'],
    env: FLAT_CORE,
    files: { 'store/real.json': NESTED_CONFIG },
    dirs: ['opt/etc/xray'],
    links: { 'opt/etc/xray/config.json': 'store/real.json' }
  },
  'test button with a second profile': { steps: ['test_dispatch'] },
  'test button during a restart': { steps: ['test_dispatch'], env: { RS_LOCK_RC: '1' } },
  'refused settings on 26.12.22': refusedConfig(FLAT_CORE),
  'refused settings on a core that does not run': refusedConfig({ RS_XRAY_MISSING: '1' }),
  'refused settings on 26.11.9': refusedConfig({ RS_XRAY_VERSION: '26.11.9' }),
  'refused settings on 26.4.25': refusedConfig({ RS_XRAY_VERSION: '26.4.25' }),
  'refused settings on 26.4.17': refusedConfig({ RS_XRAY_VERSION: '26.4.17' }),
  'accepted settings on 26.12.22': refusedConfig(FLAT_CORE, ACCEPTED_CONFIG),
  ...Object.fromEntries(
    FREEDOM_CORES.flatMap(([core, name]) => {
      const other = name === 'firewall' ? 'finalRules' : 'firewall';
      const env = { RS_XRAY_VERSION: core };
      return [
        [`renamed freedom rules on ${core}`, refusedConfig(env, freedomConfig({ domainStrategy: 'UseIP', [other]: FREEDOM_RULES }))],
        [`both names of freedom rules on ${core}`, refusedConfig(env, freedomConfig({ [name]: FREEDOM_RULES, [other]: [] }))],
        [`freedom rules on ${core}`, refusedConfig(env, freedomConfig({ [name]: FREEDOM_RULES }))]
      ];
    })
  ),
  'flat config on 26.7.28': refusedConfig({ RS_XRAY_VERSION: '26.7.28' }, { ...FLAT_CONFIG, ...REVERSE }),
  'flat config on 25.8.3': refusedConfig({ RS_XRAY_VERSION: '25.8.3' }, { ...FLAT_CONFIG, ...REVERSE }),
  ...Object.fromEntries(
    HOP_CORES.map(([core, , env]) => [`port hopping on ${core}`, refusedConfig(env, { inbounds: [], outbounds: hopOutbounds(Object.values(HOP_STREAMS).flat()), dns: ACCEPTED_CONFIG.dns })])
  ),
  ...Object.fromEntries(
    HOP_CORES.map(([core, , env]) => [
      `JSON subscription with port hopping on ${core}`,
      {
        steps: ['subs', 'migrate_outbounds'],
        env,
        files: {
          'opt/etc/xray/config.json': JSON.stringify({ inbounds: [], dns: ACCEPTED_CONFIG.dns, outbounds: Object.keys(HOP_STREAMS).map((tag) => ({ tag, protocol: 'hysteria', surl: 'https://sub.example/hop', settings: { version: 2, ...NODE } })) }),
          'sub/hop': JSON.stringify({ outbounds: Object.entries(HOP_STREAMS).map(([tag, [streamSettings]]) => ({ tag, protocol: 'hysteria', settings: { version: 2, ...NODE }, streamSettings })) })
        }
      }
    ])
  ),
  ...Object.fromEntries(
    HOP_CORES.flatMap(([core, place, env]) => [
      [`port hopping that ${core} cannot use`, refusedConfig(env, { inbounds: [], dns: ACCEPTED_CONFIG.dns, outbounds: hopOutbounds(place === 'mask' ? IGNORED_HOPS : UNUSABLE_HOPS) })],
      [`port hopping with a proxy, an interface, a mark or an address on ${core}`, refusedConfig(env, { inbounds: [], dns: ACCEPTED_CONFIG.dns, outbounds: limitedOutbounds() })]
    ])
  ),
  ...Object.fromEntries(
    HOP_CORES.flatMap(([core, , env]) => [
      [`transports named by method on ${core}`, refusedConfig(env, namedConfig(0))],
      [`transports named by network on ${core}`, refusedConfig(env, namedConfig(1))]
    ])
  ),
  'chained JSON subscription with port hopping': {
    steps: ['subs', 'migrate_outbounds'],
    env: FLAT_CORE,
    files: {
      'opt/etc/xray/config.json': JSON.stringify({ inbounds: [], dns: ACCEPTED_CONFIG.dns, outbounds: [{ tag: 'json', protocol: 'hysteria', surl: 'https://sub.example/hop', settings: { version: 2, ...NODE }, streamSettings: { network: 'hysteria', ...CHAINED } }] }),
      'sub/hop': JSON.stringify({ outbounds: hopOutbounds([HOP_STREAMS.quic[0]]) })
    }
  },
  'streams without port hopping on 26.12.22': refusedConfig(FLAT_CORE, { inbounds: [], outbounds: [NESTED_OUTBOUNDS[2], ...ODD_STREAMS.map((streamSettings) => ({ protocol: 'hysteria', settings: { version: 2, ...NODE }, streamSettings }))], dns: ACCEPTED_CONFIG.dns }),
  'reverse copy on 26.4.17': reverseCopy('26.4.17', { outbounds: [] }, JSON.stringify({ outbounds: ['old'], ...REVERSE })),
  'reverse copy on 26.4.25': reverseCopy('26.4.25', { outbounds: [] }, JSON.stringify(REVERSE)),
  'reverse copy next to a section': reverseCopy('26.4.17', { reverse: { bridges: [{ tag: 'new', domain: 'new.example' }] } }, JSON.stringify(REVERSE)),
  'reverse copy with the tag of an outbound': reverseCopy('26.4.17', { outbounds: [{ tag: 'portal', protocol: 'freedom' }] }, JSON.stringify(REVERSE)),
  'reverse copy with the tag of a client': reverseCopy('26.4.17', { inbounds: [{ protocol: 'vless', settings: { clients: [{ id: NODE_ID }, { id: NODE_ID, reverse: { tag: 'portal' } }] } }], outbounds: [] }, JSON.stringify(REVERSE)),
  'broken reverse copy': reverseCopy('26.4.17', { outbounds: [] }, '{"reverse": '),
  'reverse copy without a section': reverseCopy('26.4.17', { outbounds: [] }, '{}'),
  'profile with a reverse copy': { steps: ['delete_profile'], files: { 'opt/etc/xray/config.json': '{}', 'opt/etc/xray/second.json': '{}', 'opt/etc/xray/second.json.reverse': JSON.stringify(REVERSE) } },
  'broken config on a core without vnext': { steps: ['migrate_outbounds'], env: FLAT_CORE, files: { 'opt/etc/xray/config.json': '{"outbounds": [' } },
  'config update that emits two documents': { steps: ['update_file'], env: { RS_FILTER: '., .' }, files: { 'opt/etc/xray/config.json': CONFIG } },
  'config update through a symlink': {
    steps: ['update_file'],
    env: { RS_FILTER: '.log.loglevel = "info"' },
    files: { 'store/real.json': CONFIG },
    dirs: ['opt/etc/xray'],
    links: { 'opt/etc/xray/config.json': 'store/real.json' }
  },
  'apply a config over 128 KiB': {
    steps: ['apply'],
    env: EXTERNAL,
    files: { 'opt/etc/xray/config.json': CONFIG, 'jffs/addons/custom_settings.txt': chunkSettings(frontend.compressPayload(BIG_CONFIG_RAW)) }
  },
  'save a custom geodata list over 128 KiB': {
    steps: ['geodata_save'],
    env: EXTERNAL,
    dirs: ['share/data'],
    files: { 'jffs/addons/custom_settings.txt': chunkSettings(frontend.compressPayload(JSON.stringify({ tag: 'biglist', content: BIG_GEODATA }))) }
  },
  'save a custom geodata list loaded back from the router': {
    steps: ['geodata_save'],
    dirs: ['share/data'],
    files: { 'jffs/addons/custom_settings.txt': chunkSettings(frontend.compressPayload(JSON.stringify({ tag: 'short', content: 'domain:a.example\ndomain:b.example\n\n' }))) }
  },
  'save a custom geodata list with a path in its tag': {
    steps: ['geodata_save'],
    dirs: ['share/data'],
    files: { 'jffs/addons/custom_settings.txt': chunkSettings(frontend.compressPayload(JSON.stringify({ tag: '../escape', content: 'domain:x.example' }))) }
  },
  'config update': { steps: ['update_file'], env: { RS_FILTER: '.log.loglevel = "info"' }, files: { 'opt/etc/xray/config.json': CONFIG } },
  'config update with a broken filter': { steps: ['update_file'], env: { RS_FILTER: '.log.loglevel = ' }, files: { 'opt/etc/xray/config.json': CONFIG } },
  'config update that is not an object': { steps: ['update_file'], env: { RS_FILTER: '.inbounds' }, files: { 'opt/etc/xray/config.json': CONFIG } },
  'general options save with a large config': {
    steps: ['save_general'],
    env: EXTERNAL,
    files: { 'opt/etc/xray/config.json': SUB_CONFIG, 'jffs/addons/custom_settings.txt': SETTINGS }
  },
  'apply with large DNS rule domains': {
    steps: ['apply'],
    env: EXTERNAL,
    files: { 'opt/etc/xray/config.json': CONFIG, 'jffs/addons/custom_settings.txt': `xray_payload0 ${DNS_CONFIG}\n` }
  },
  apply: {
    steps: ['apply'],
    files: { 'opt/etc/xray/config.json': CONFIG, 'jffs/addons/custom_settings.txt': `xray_payload0 ${APPLIED}\n` }
  },
  'apply without a current config': {
    steps: ['apply'],
    dirs: ['opt/etc/xray'],
    files: { 'jffs/addons/custom_settings.txt': `xray_payload0 ${APPLIED}\n` }
  },
  'empty directories': { steps: ['respond'], dirs: ['opt/etc/xray', 'share/backup'] },
  'missing directories': { steps: ['respond'] },
  'gz payload with base64': { steps: ['decode'], files: { payload: GZ } },
  'gz payload without base64': { steps: ['decode'], bin: 'nobase64', files: { payload: GZ } },
  'gz payload without base64 or openssl': { steps: ['decode'], bin: 'bare', files: { payload: GZ } },
  'plain payload': { steps: ['decode'], bin: 'bare', files: { payload: PLAIN } },
  'failing save': { steps: ['save_general'], env: { RS_APPLY_RC: '1' }, files: { 'opt/etc/xray/config.json': CONFIG } },
  'succeeding save': { steps: ['save_general'], env: { RS_APPLY_RC: '0' }, files: { 'opt/etc/xray/config.json': CONFIG } },
  'save without base64': {
    steps: ['save_general'],
    bin: 'nobase64',
    files: { 'opt/etc/xray/config.json': CONFIG, 'jffs/addons/custom_settings.txt': SETTINGS }
  },
  'save without base64 or openssl': {
    steps: ['save_general'],
    bin: 'bare',
    files: { 'opt/etc/xray/config.json': CONFIG, 'jffs/addons/custom_settings.txt': SETTINGS }
  }
};

const isDir = (p: string) => path.isAbsolute(p) && fs.existsSync(p) && fs.statSync(p).isDirectory();

const mirror = (dir: string, without: string[]): string => {
  fs.mkdirSync(dir, { recursive: true });
  const seen = new Set(without);
  for (const d of (process.env.PATH ?? '').split(path.delimiter).filter(isDir)) {
    for (const name of fs.readdirSync(d)) {
      if (seen.has(name)) continue;
      seen.add(name);
      fs.symlinkSync(path.join(d, name), path.join(dir, name));
    }
  }
  return dir;
};

const BINS_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'xrayui-response-bin-'));
const BINS: Record<Bin, string> = {
  host: process.env.PATH ?? '/usr/bin:/bin',
  nobase64: mirror(path.join(BINS_ROOT, 'nobase64'), ['base64']),
  bare: mirror(path.join(BINS_ROOT, 'bare'), ['base64', 'openssl'])
};
const OVERRIDES = Object.fromEntries(Object.entries(process.env).filter((e): e is [string, string] => /^RS_[A-Z]+_SCRIPT$/.test(e[0]) && e[1] !== undefined));

const exec = (shell: string[], args: string[], env: Record<string, string>) =>
  new Promise<{ stderr: string; code: number | null }>((resolve, reject) => {
    const child = spawn(shell[0], [...shell.slice(1), ...args], { env });
    let stderr = '';
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', reject);
    child.on('close', (code) => resolve({ stderr, code }));
  });

async function run(shell: string[], scenario: Scenario): Promise<Result> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xrayui-response-'));
  const at = (rel: string) => path.join(dir, rel);
  try {
    for (const rel of scenario.dirs ?? []) fs.mkdirSync(at(rel), { recursive: true });
    const files = { 'www/xray-ui-response.json': JSON.stringify(STALE), ...scenario.files };
    for (const [rel, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(at(rel)), { recursive: true });
      fs.writeFileSync(at(rel), content);
    }
    for (const [rel, target] of Object.entries(scenario.links ?? {})) fs.symlinkSync(at(target), at(rel));
    for (const [rel, time] of Object.entries(scenario.mtimes ?? {})) fs.utimesSync(at(rel), time, time);
    const env = { PATH: BINS[scenario.bin ?? 'host'], HOME: os.tmpdir(), ...OVERRIDES, ...scenario.env };
    const out = await exec(shell, [HARNESS, dir, ...scenario.steps], env);
    if (out.code === 70) throw new Error(out.stderr);
    const read = (rel: string) => (fs.existsSync(at(rel)) && fs.statSync(at(rel)).isFile() ? fs.readFileSync(at(rel), 'utf8') : undefined);
    const snapshot: Record<string, string | undefined> = {};
    for (const rel of [
      'www/xray-ui-response.json',
      'events.log',
      'decoded',
      'opt/etc/xray/config.json',
      'jffs/addons/custom_settings.txt',
      'share/data/biglist',
      'share/data/short',
      'share/escape'
    ])
      snapshot[rel] = read(rel);
    return {
      response: JSON.parse(snapshot['www/xray-ui-response.json'] ?? '{}'),
      events: (snapshot['events.log'] ?? '').split('\n').filter((l) => l !== ''),
      read: (rel) => snapshot[rel],
      stderr: out.stderr
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const results = new Map<string, Promise<Result>>();
const result = (shell: string[], name: string): Promise<Result> => {
  if (!scenarios[name]) throw new Error(`unknown scenario ${name}`);
  const key = `${shell.join(' ')}:${name}`;
  if (!results.has(key)) results.set(key, run(shell, scenarios[name]));
  return results.get(key)!;
};
const finalProgress = (r: Result) => r.events.filter((e) => e.startsWith('PROGRESS: ') && e.endsWith('|100'));

jest.setTimeout(120000);

afterAll(() => {
  fs.rmSync(BINS_ROOT, { recursive: true, force: true });
});

const LARGE_VALUES: Record<string, string[]> = {
  'failover.sh': ['pool', 'list', 'labeled', 'matched', 'candidates', 'failed', 'FAILOVER_STATE'],
  'subscriptions.sh': ['fetched', 'decoded', 'lines', 'cfg'],
  '_helper.sh': ['decoded', 'raw', 'assembled'],
  'response.sh': ['incoming_config'],
  'geodata.sh': ['datfile', 'filecontent'],
  'general_opts.sh': ['json_content'],
  'install.sh': ['json_content'],
  'api.sh': ['json_content']
};

it('never passes large values to printf, echo or [ in the backend', () => {
  const offenders: string[] = [];
  for (const [file, names] of Object.entries(LARGE_VALUES)) {
    const vars = names.join('|');
    const ref = `\\$(?:(?:${vars})|\\{(?:${vars})(?!:\\+)(?:\\}|[#%:][^"]*))"`;
    const pattern = new RegExp(`(\\[ !?\\s*-[nz] "${ref}|\\btest -[nz] "${ref}|\\[ "${ref} !?=|(printf|echo)\\b[^|;]*"${ref})`);
    fs.readFileSync(path.join(process.cwd(), 'src', 'backend', file), 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (pattern.test(line)) offenders.push(`${file}:${i + 1}: ${line.trim()}`);
      });
  }
  expect(offenders).toEqual([]);
});

it('builds the gz fixtures exactly as the frontend submits them', () => {
  expect(GZ.startsWith('gz:')).toBe(true);
  expect(CHUNKS.length).toBeGreaterThan(1);
  expect(PLAIN.startsWith('gz:')).toBe(false);
  for (const encoded of [VMESS_B64, LINKS_B64URL]) {
    expect(encoded.length % 4).not.toBe(0);
    expect(encoded).toMatch(/[-_]/);
  }
  expect(LINKS_JUNK.length).toBeGreaterThan(2048);
  for (const big of [BIG_LINKS, SUB_CONFIG, SUB_JSON]) expect(big.length).toBeGreaterThan(131072);
  expect(DNS_CONFIG.length).toBeLessThan(131072);
  expect(POOL.length).toBeGreaterThan(131072);
  expect(BIG_CONFIG_RAW.length).toBeGreaterThan(131072);
  expect(BIG_GEODATA.length).toBeGreaterThan(131072);
  expect(DNS_CONFIG.length * 2).toBeGreaterThan(131072);
  expect(EXTERNAL.RS_EXT_PRINTF).not.toBe('');
  expect(EXTERNAL.RS_EXT_ECHO).not.toBe('');
});

describe.each(SHELLS)('response backend under %s', (_label, shell) => {
  const get = (name: string) => result(shell, name);

  beforeAll(async () => {
    await Promise.all(Object.keys(scenarios).map((name) => get(name).catch(() => undefined)));
  });

  describe('initial_response with firmware BusyBox find', () => {
    it('lists regular and symlinked profile files and skips directories, dangling links and other files', async () => {
      const r = await get('profiles and backups');
      expect(r.response.xray?.profiles).toEqual(['b.json', 'config.json', 'linked.json', 'my profile.json']);
      expect(r.response.xray?.profile).toBe('b.json');
    });

    it('lists backups newest first and skips directories and other files', async () => {
      const r = await get('profiles and backups');
      expect(r.response.xray?.backups).toEqual(['before update.tar.gz', 'xrayui-2026-09-01.tar.gz', 'old.tar.gz']);
    });

    it('follows a symlinked profile directory', async () => {
      const r = await get('symlinked profile directory');
      expect(r.response.xray?.profiles).toEqual(['a.json', 'config.json']);
    });

    it.each(['empty directories', 'missing directories'])('returns empty lists and the default profile for %s', async (name) => {
      const r = await get(name);
      expect(r.response.xray?.profiles).toEqual([]);
      expect(r.response.xray?.backups).toEqual([]);
      expect(r.response.xray?.profile).toBe('config.json');
    });

    it('lists each interface that has an address once', async () => {
      const r = await get('network interfaces');
      expect(r.response.xray?.interfaces).toEqual(['eth0', 'br0', 'wgc4']);
    });

    it('returns an empty interface list when ip prints nothing', async () => {
      const r = await get('missing directories');
      expect(r.response.xray?.interfaces).toEqual([]);
    });

    it('writes a complete response without calling find', async () => {
      for (const name of ['profiles and backups', 'symlinked profile directory', 'empty directories', 'missing directories']) {
        const r = await get(name);
        expect(r.events).toContain('initial_response rc=0');
        expect(r.response.loading).toBeUndefined();
        expect(r.response.xray?.core_version).toBe('26.3.27');
        expect(r.response.xray?.core_error).toBe('');
        expect(r.response.xray?.ui_version).toBe('0.70.0');
        expect(r.stderr).not.toContain('find: unrecognized');
      }
    });
  });

  describe('initial_response core probe', () => {
    it('reports why a present core does not run, without markup characters', async () => {
      const r = await get('broken core');
      expect(r.events).toContain('initial_response rc=0');
      expect(r.response.xray?.core_version).toBe('');
      expect(r.response.xray?.core_error).toBe('exec format error %');
      expect(r.events).toContain('WARN: Failed to get Xray version: exec format error %');
    });

    it('reports a missing core as not installed', async () => {
      const r = await get('missing core');
      expect(r.events).toContain('initial_response rc=0');
      expect(r.response.xray?.core_version).toBe('');
      expect(r.response.xray?.core_error).toBe('not installed');
    });

    it('does not call a present core that cannot be loaded missing', async () => {
      const r = await get('core that cannot be loaded');
      expect(r.response.xray?.core_version).toBe('');
      expect(r.response.xray?.core_error).toBe('/opt/sbin/xray cannot be executed (missing loader or interpreter)');
    });

    it('explains a core built for another CPU instead of showing the shell syntax error', async () => {
      const r = await get('core for another cpu');
      expect(r.response.xray?.core_version).toBe('');
      expect(r.response.xray?.core_error).toBe("exec format error: the binary is not built for this router's CPU");
    });

    it('does not take a version number from a crash trace', async () => {
      const r = await get('core crashing with a dotted trace');
      expect(r.response.xray?.core_version).toBe('');
      expect(r.response.xray?.core_error).toContain('fatal error: out of memory');
    });
  });

  describe('core_supports_allow_insecure', () => {
    it.each([
      ['allowInsecure on a missing core', 'no'],
      ['allowInsecure on an old core', 'yes'],
      ['allowInsecure on a current core', 'no']
    ])('%s: %s', async (name, expected) => {
      const r = await get(name);
      expect(r.events).toContain(`allowInsecure=${expected}`);
    });
  });

  describe('switch_xray_version', () => {
    const NEW_CORE = 'core: echo "Xray 26.7.28 (Xray, Penetrates Everything.)"';

    it('replaces the binary before stopping Xray, then restarts it', async () => {
      const r = await get('core switch while running');
      expect(r.events).toContain('switch rc=0');
      expect(r.events).toContain(NEW_CORE);
      expect(r.events).toContain('sbin: geoip.dat geosite.dat xray ');
      expect(r.events).toContain('tmp: ');
      const order = r.events.filter((e) => ['stop', 'start', 'dnsmasq_restart'].includes(e));
      expect(order).toEqual(['stop', 'start', 'dnsmasq_restart']);
    });

    it('leaves a stopped Xray stopped', async () => {
      const r = await get('core switch while stopped');
      expect(r.events).toContain('switch rc=0');
      expect(r.events).toContain(NEW_CORE);
      expect(r.events).not.toContain('stop');
      expect(r.events).not.toContain('start');
    });

    it.each(['core switch with a failed download', 'core switch with a binary that does not run'])('keeps the running core untouched on %s', async (name) => {
      const r = await get(name);
      expect(r.events).toContain('switch rc=1');
      expect(r.events).toContain('core: old-core');
      expect(r.events).toContain('sbin: xray ');
      expect(r.events).toContain('tmp: ');
      expect(r.events).not.toContain('stop');
      expect(r.events.some((e) => e.startsWith('ERROR: '))).toBe(true);
    });

    it('reports a new core that does not start with the current configuration', async () => {
      const r = await get('core switch where the new core does not start');
      expect(r.events).toContain('switch rc=2');
      expect(r.events).toContain(NEW_CORE);
      expect(r.events).toContain('ERROR: Error: Xray 26.7.28 was installed, but it did not start with the current configuration.');
    });

    it.each([
      ['switch handler success', 'Switched Xray version successfully!'],
      ['switch handler failure', 'Error: failed to switch the Xray version. The details are in the system log.'],
      ['switch handler start failure', 'Error: the new Xray version was installed, but Xray did not start with the current configuration. The details are in the system log.']
    ])('%s ends with the matching message', async (name, message) => {
      const r = await get(name);
      expect(finalProgress(r)).toEqual([`PROGRESS: ${message}|100`]);
      expect(r.events).not.toContain('restart');
    });
  });

  describe('stopping Xray', () => {
    it('treats every long-running xray as the daemon and skips the command-line helpers', async () => {
      const r = await get('xray process command lines');
      expect(r.events).toEqual([...DAEMON_CMDLINES.map((c) => `daemon: ${c}`), ...HELPER_CMDLINES.map((c) => `helper: ${c}`)]);
    });

    it('removes the PID file before signalling the daemon', async () => {
      const r = await get('stop a running daemon');
      expect(r.events).toContain('kill -TERM pidfile=gone');
      expect(r.events).not.toContain('kill -9 pidfile=gone');
      expect(r.events.indexOf('traffic_collect')).toBeLessThan(r.events.indexOf('kill -TERM pidfile=gone'));
      expect(r.events).toContain('traffic_collect');
      expect(r.events.slice(-3)).toEqual(['cleanup_firewall', 'stop rc=0', 'pidfile gone']);
    });

    it('sends SIGKILL to a daemon that ignores SIGTERM', async () => {
      const r = await get('stop a daemon that ignores SIGTERM');
      expect(r.events.filter((e) => e.startsWith('kill '))).toEqual(['kill -TERM pidfile=gone', 'kill -9 pidfile=gone']);
      expect(r.events).toContain('WARN: Xray did not stop in time. Sending SIGKILL.');
      expect(r.events).toContain('stop rc=0');
    });

    it('fails with every surviving PID logged, and still removes the firewall rules and the PID file', async () => {
      const r = await get('stop a daemon that survives SIGKILL');
      expect(r.events).toContain('ERROR: Xray daemon is still running after SIGKILL (PID: 4242).');
      expect(r.events).toContain('ERROR: Xray daemon is still running after SIGKILL (PID: 4343).');
      expect(r.events.slice(-3)).toEqual(['cleanup_firewall', 'stop rc=1', 'pidfile gone']);
    });

    it('succeeds without signals when Xray is not running', async () => {
      const r = await get('stop while stopped');
      expect(r.events).toContain('INFO: Xray daemon is not running.');
      expect(r.events.some((e) => e.startsWith('kill '))).toBe(false);
      expect(r.events.slice(-3)).toEqual(['cleanup_firewall', 'stop rc=0', 'pidfile gone']);
    });

    it.each([
      ['stop handler success', 'Xray service stopped successfully.'],
      ['stop handler failure', 'Error: Xray is still running. The details are in the system log.']
    ])('%s ends with the matching message', async (name, message) => {
      const r = await get(name);
      expect(r.events).toContain('stop');
      expect(finalProgress(r)).toEqual([`PROGRESS: ${message}|100`]);
    });

    it('keeps a stopped Xray stopped when auto-fallback switches an endpoint', async () => {
      const r = await get('failover switch while Xray is stopped');
      expect(r.events).toContain("INFO: Failover: Xray is stopped - 'p' uses the new endpoint on the next start");
      expect(r.events).toContain('apply rc=3');
      expect(r.events).toContain('active new');
      expect(r.events).not.toContain('swap p');
      expect(r.events).not.toContain('restart');
    });

    it('hot-swaps the endpoint of a running Xray without a restart', async () => {
      const r = await get('failover switch with a working hot-swap');
      expect(r.events).toEqual(['swap p', 'apply rc=0', 'active new']);
    });

    it('restarts a running Xray when the hot-swap fails', async () => {
      const r = await get('failover switch when the hot-swap fails');
      expect(r.events).toEqual(['swap p', 'INFO: Failover: hot-swap failed - restarting Xray', 'restart', 'apply rc=0', 'active new']);
    });

    it('does not restart Xray when it was stopped during the hot-swap', async () => {
      const r = await get('failover switch when Xray is stopped during the hot-swap');
      expect(r.events).toEqual(['swap p', "INFO: Failover: Xray was stopped - 'p' uses the new endpoint on the next start", 'apply rc=3', 'active new']);
    });

    it('does not restart Xray again when it was stopped during the fallback restart', async () => {
      const r = await get('failover switch when Xray is stopped during the restart');
      expect(r.events).toEqual([
        'swap p',
        'INFO: Failover: hot-swap failed - restarting Xray',
        'restart',
        "INFO: Failover: Xray was stopped - 'p' uses the new endpoint on the next start",
        'apply rc=3',
        'active new'
      ]);
    });

    it('restores the previous endpoint when Xray does not start with the new one', async () => {
      const r = await get('failover switch that Xray does not start with');
      expect(r.events).toEqual([
        'swap p',
        'INFO: Failover: hot-swap failed - restarting Xray',
        'restart',
        "ERROR: Failover: Xray did not start with the new endpoint of 'p' - restoring the previous one",
        'restart',
        'apply rc=1',
        'active old'
      ]);
    });

    it.each([
      ['failover rotation while Xray is stopped', 'switch rc=1'],
      ['failover rotation while Xray is running', 'switch rc=0']
    ])('records the switch and quarantines the old endpoint on %s', async (name, rc) => {
      const r = await get(name);
      expect(r.events).toContain(rc);
      expect(r.events).toContain(`active ${POOL_B}`);
      const state = r.events.find((e) => e.startsWith('state '));
      expect(JSON.parse(state!.slice(6))).toEqual({ failed: [POOL_ID(1)], verified: false, consecutive_failures: 0, switches: 1 });
    });
  });

  describe('get_custom_geodata_tagfiles with firmware BusyBox find', () => {
    it('lists custom geodata files without their extension and skips directories', async () => {
      const r = await get('custom geodata files');
      expect(r.events).toContain('tagfiles rc=0');
      expect((r.response as { geodata?: { tags?: string[] } }).geodata?.tags).toEqual(['a', 'b', 'my list']);
      expect(r.stderr).not.toContain('find: unrecognized');
    });
  });

  describe('subscription decoding', () => {
    itIf(HAS_BASE64)('decodes a base64 subscription body with base64', async () => {
      const r = await get('subscription body with base64');
      expect(r.read('decoded')).toBe(LINKS);
    });

    itIf(HAS_OPENSSL)('decodes a base64 subscription body with openssl when base64 is missing', async () => {
      const r = await get('subscription body without base64');
      expect(r.read('decoded')).toBe(LINKS);
    });

    it('keeps the body as it is when neither base64 nor openssl is available', async () => {
      const r = await get('subscription body without base64 or openssl');
      expect(r.events).toContain('subscription_decode_body rc=0');
      expect(r.read('decoded')).toBe(LINKS_B64);
    });

    it('passes a plain list of links through unchanged', async () => {
      const r = await get('plain subscription body');
      expect(r.read('decoded')).toBe(LINKS);
    });

    itIf(HAS_BASE64)('decodes an unpadded URL-safe subscription body with base64', async () => {
      const r = await get('url-safe subscription body with base64');
      expect(r.read('decoded')).toBe(LINKS);
    });

    itIf(HAS_OPENSSL)('decodes an unpadded URL-safe subscription body with openssl when base64 is missing', async () => {
      const r = await get('url-safe subscription body without base64');
      expect(r.read('decoded')).toBe(LINKS);
    });

    it.each(['subscription body with junk with base64', 'subscription body with junk without base64'])('keeps a body with non-base64 junk undecoded: %s', async (name) => {
      const r = await get(name);
      expect(r.read('decoded')).toBe(LINKS_JUNK);
    });

    itIf(HAS_BASE64)('decodes an unpadded URL-safe vmess link with base64', async () => {
      const r = await get('vmess link with base64');
      expect(r.read('decoded')).toBe(VMESS);
    });

    itIf(HAS_OPENSSL)('decodes an unpadded URL-safe vmess link with openssl when base64 is missing', async () => {
      const r = await get('vmess link without base64');
      expect(r.read('decoded')).toBe(VMESS);
    });

    it('returns nothing for a vmess link when neither base64 nor openssl is available', async () => {
      const r = await get('vmess link without base64 or openssl');
      expect(r.read('decoded')).toBe('');
    });

    it.each(['vmess link with junk with base64', 'vmess link with junk without base64'])('rejects a vmess link with non-base64 characters: %s', async (name) => {
      const r = await get(name);
      expect(r.events).toContain('subscription_b64d rc=1');
      expect(r.read('decoded')).toBe('');
    });
  });

  describe('sweep_stale_staging with firmware BusyBox find', () => {
    it('removes staging sessions older than five minutes and keeps recent ones and plain files', async () => {
      const r = await get('stale staging sessions');
      expect(r.events).toContain('sweep rc=0');
      expect(r.events).toContain('staging: fresh stray ');
      expect(r.stderr).not.toContain('find: unrecognized');
    });
  });

  describe('remove_loading_progress', () => {
    const sleeps = (res: Result) => res.events.filter((e) => e.startsWith('sleep '));

    it('keeps an error on screen longer before clearing it', async () => {
      const r = await get('error progress cleanup');
      expect(sleeps(r)).toEqual(['sleep 1', 'sleep 5']);
      expect(r.response.loading).toBeUndefined();
      expect(r.response.xray?.profile).toBe('config.json');
    });

    it('clears other messages after the usual delay', async () => {
      const r = await get('success progress cleanup');
      expect(sleeps(r)).toEqual(['sleep 1']);
      expect(r.response.loading).toBeUndefined();
    });

    it('leaves the progress of an action that started during the wait', async () => {
      const r = await get('error progress replaced during the wait');
      expect(sleeps(r)).toEqual(['sleep 1', 'sleep 5']);
      expect(r.response.loading).toEqual({ message: 'Restarting Xray service...', progress: 35 });
    });
  });

  describe('process_subscriptions with bodies and a config over 128 KiB', () => {
    const outbound = (r: Result, tag: string) => (JSON.parse(r.read('opt/etc/xray/config.json') ?? '{}').outbounds as Record<string, any>[]).find((o) => o.tag === tag);

    it.each(['large subscriptions', 'large plain subscription'])('refreshes every reachable outbound: %s', async (name) => {
      const r = await get(name);
      expect(r.events).toContain('process_subscriptions rc=0');
      expect(r.stderr).not.toContain('Argument list too long');
      const proxy = outbound(r, 'proxy');
      expect(proxy?.settings.vnext[0].address).toBe('198.51.100.1');
      expect(proxy?.streamSettings.sockopt).toEqual({ mark: 255 });
      expect(proxy?.surl).toBe('https://sub.example/big');
      expect(outbound(r, 'json')?.settings.vnext[0].address).toBe('json.example.com');
      expect(outbound(r, 'gone')?.settings.servers[0].address).toBe('203.0.113.202');
      expect(r.events.some((e) => e.startsWith("WARN: Subscription URL of outbound 'gone'"))).toBe(true);
      expect(JSON.parse(r.read('opt/etc/xray/config.json') ?? '{}').routing.rules).toHaveLength(BIG_RULES.length);
    });
  });

  describe('subscription picked by its name', () => {
    it('picks the link whose percent-encoded name matches the outbound tag', async () => {
      const r = await get('subscription picked by its name');
      expect(r.events).toContain('process_subscriptions rc=0');
      const ob = JSON.parse(r.read('opt/etc/xray/config.json') ?? '{}').outbounds[0];
      expect(ob.tag).toBe('Узел 7');
      expect(ob.settings.vnext[0].address).toBe('198.18.0.8');
    });
  });

  describe('auto-fallback pool over 128 KiB', () => {
    it('filters, orders and searches the whole pool without jq regex support', async () => {
      const r = await get('large failover pool');
      expect(r.stderr).not.toContain('Argument list too long');
      expect(r.stderr).not.toContain('ONIGURUMA');
      expect(r.events).toContain('all: 450');
      expect(r.events).toContain(`filtered: ${[7, 123, 200, 250, 449].map((i) => poolLink(i, POOL_LABELS[i])).join(' ')} `);
      expect(r.events).toContain('unmatched: 450');
      expect(r.events).toContain('WARN: Failover: no pool entry matches the rotation filters - using the whole pool');
      expect(r.events).toContain(`next: ${poolLink(401)}`);
      expect(r.events).toContain(`origin: ${poolLink(300)}`);
      expect(r.events).toContain('has known rc=0');
      expect(r.events).toContain('has unknown rc=1');
      expect(r.events).toContain('list has rc=0');
      expect(r.events).toContain(`by label: ${poolLink(420)}`);
      expect(r.events).toContain(`by address: ${poolLink(420)}`);
    });
  });

  describe('subscription links of one server (#477)', () => {
    it('reads the server of vmess links for ordering and replacement', async () => {
      const r = await get('vmess failover pool');
      expect(r.stderr).not.toContain('ONIGURUMA');
      expect(r.events.filter((e) => e.startsWith('hostport: '))).toEqual(
        ['vm1.example:443', 'vm1.example:443', 'vm2.example:443', '2001:db8::1:443', '', '2001:db8::2:8443'].map((hp) => `hostport: ${hp}`)
      );
      const [a, b, ...others] = VMESS_POOL;
      expect(r.events).toContain(`order: ${[...others, b, a].join(' ')} `);
      expect(r.events).toContain(`by address: ${VMESS_POOL[2]}`);
    });

    it('keeps a vmess outbound with a subscription URL on its server', async () => {
      const r = await get('vmess subscription picked by its server');
      expect(r.events).toContain('process_subscriptions rc=0');
      const ob = JSON.parse(r.read('opt/etc/xray/config.json') ?? '{}').outbounds[0];
      expect(ob.settings.vnext[0].address).toBe('VM2.example');
    });

    it('uses TLS for trojan links that do not name a security', async () => {
      const r = await get('trojan links without security');
      expect(r.events.map((e) => JSON.parse(e))).toEqual([
        ['ws', 'tls', 'node.example'],
        ['tcp', 'tls', null],
        ['ws', 'none', null],
        ['tcp', 'tls', 'sni.example'],
        ['tcp', 'reality', null],
        ['ws', 'none', null]
      ]);
    });
  });

  it('shortens the keys of shadowsocks 2022 links that Xray 26.9.30 and later refuse (#472)', async () => {
    const r = await get('shadowsocks 2022 links');
    expect(r.events).toEqual(SS2022_LINKS.map(([, password]) => password));
  });

  it('shortens them in JSON subscriptions as well (#472)', async () => {
    const r = await get('shadowsocks 2022 keys in JSON subscriptions');
    const [servers, short, both, empty, wrapped, other, vless] = JSON.parse(r.read('opt/etc/xray/config.json') ?? '{}').outbounds;
    expect(servers.settings).toEqual({ servers: [{ ...SS2022_SERVER, password: `${ssDerived(32, 16)}:${ssKey(16)}` }] });
    for (const outbound of [short, both, empty]) expect(outbound.settings).toEqual({ servers: [{ ...SS2022_SERVER, password: ssDerived(32, 16) }] });
    expect(wrapped.settings).toEqual({ servers: [{ ...SS2022_SERVER, password: `${ssDerived(32, 16)}:${ssWrapped(16)}` }] });
    expect(other.settings).toEqual({ servers: [{ ...SS2022_SERVER, method: 'aes-256-gcm', password: 'secret\n' }] });
    expect(vless.settings).toEqual({ vnext: [{ address: 'node.example', port: 443, users: [{ id: 'x' }] }] });
  });

  describe('cores that refuse vnext and servers (#485, #493)', () => {
    const user = { id: NODE_ID, encryption: 'none', flow: 'xtls-rprx-vision' };
    const saved = (r: Result) => JSON.parse(r.read('opt/etc/xray/config.json') ?? '{}');

    it('reads links into the form of the installed core', async () => {
      const [nested, flat] = await Promise.all(['node links on a core that reads vnext', 'node links on a core without vnext'].map(async (name) => (await get(name)).events.map((e) => JSON.parse(e))));
      expect(nested[0]).toEqual({ vnext: [{ ...NODE, users: [user] }] });
      expect(flat[0]).toEqual({ ...NODE, ...user });
      expect(nested[1].vnext[0]).toMatchObject(NODE);
      expect(flat[1]).toEqual({ ...NODE, ...nested[1].vnext[0].users[0] });
      expect(flat[2]).toEqual(nested[2].servers[0]);
      expect(flat[2]).toMatchObject({ ...NODE, password: 'secret' });
      expect(flat[3]).toEqual(nested[3].servers[0]);
      expect(flat[3]).toMatchObject({ ...NODE, method: 'aes-256-gcm', password: 'secret' });
    });

    it('writes subscription servers in the flat form', async () => {
      const r = await get('subscriptions on a core without vnext');
      expect(r.events).toContain('process_subscriptions rc=0');
      const [links, json, slow] = saved(r).outbounds;
      expect(links.settings).toEqual({ ...NODE, ...user });
      expect(json.settings).toEqual(FLAT_OUTBOUNDS[0].settings);
      expect(slow.streamSettings).toEqual(ACCEPTED_CONFIG.outbounds[1].streamSettings);
    });

    it('writes the servers of a flat JSON subscription so that the next start has nothing to convert', async () => {
      const r = await get('flat JSON subscription on 26.7.28');
      expect(saved(r).outbounds[0]).toMatchObject({ settings: NESTED_OUTBOUNDS[2].settings, streamSettings: { network: 'xhttp' } });
      expect(r.events).toEqual(['process_subscriptions rc=0', 'migrate rc=0', 'migrate again rc=0']);
    });

    it.each([
      ['refused settings on 26.12.22', ACCEPTED_CONFIG],
      ['refused settings on a core that does not run', { ...ACCEPTED_CONFIG, ...REVERSE }],
      ['refused settings on 26.11.9', REFUSED_CONFIG],
      ['refused settings on 26.4.25', { ...REFUSED_CONFIG, outbounds: nestedByPage(REFUSED_CONFIG.outbounds) }],
      ['refused settings on 26.4.17', { ...REFUSED_CONFIG, ...REVERSE, outbounds: nestedByPage(REFUSED_CONFIG.outbounds) }],
      ['flat config on 26.7.28', RENESTED_CONFIG],
      ['flat config on 25.8.3', { ...RENESTED_CONFIG, ...REVERSE }]
    ])('replaces what the installed core refuses, once: %s', async (name, expected) => {
      const r = await get(name);
      expect(saved(r)).toEqual(expected);
      expect(r.events.filter((e) => e === 'backup')).toHaveLength(1);
      expect(r.events).toContain('migrate again rc=0');
      expect(r.events.filter((e) => e.startsWith('reverse copy'))).toEqual('reverse' in expected ? [] : [`reverse copy: ${JSON.stringify(REVERSE.reverse)}`]);
    });

    it.each(['nested config on a core without vnext', 'nested config on a core that does not run', 'nested config behind a symlink'])('converts the configuration once and keeps the rest of it: %s', async (name) => {
      const r = await get(name);
      expect(saved(r)).toEqual({ ...JSON.parse(NESTED_CONFIG), outbounds: FLAT_OUTBOUNDS });
      expect(r.events.filter((e) => e === 'backup')).toHaveLength(1);
      expect(r.events).toContain('migrate rc=0');
      expect(r.events).toContain('migrate again rc=0');
      expect(r.events.some((e) => e.startsWith('ERROR'))).toBe(false);
    });

    it.each(FREEDOM_CORES)('names the freedom rules the way core %s reads them, as Apply does: %s', async (core, name) => {
      const renamed = await get(`renamed freedom rules on ${core}`);
      const other = name === 'firewall' ? 'finalRules' : 'firewall';
      const settings = { domainStrategy: 'UseIP', [name]: FREEDOM_RULES };
      expect(saved(renamed)).toEqual(freedomConfig(settings));
      expect(savedForCore(core, freedomConfig({ domainStrategy: 'UseIP', [other]: FREEDOM_RULES }).outbounds)[0].settings).toEqual(settings);
      expect(renamed.events.filter((e) => e === 'backup')).toHaveLength(1);
      expect(saved(await get(`both names of freedom rules on ${core}`))).toEqual(freedomConfig({ [name]: FREEDOM_RULES }));
      expect((await get(`freedom rules on ${core}`)).events).toEqual(['migrate rc=0', 'migrate again rc=0']);
    });

    it.each(HOP_CORES)('moves port hopping to where core %s reads it, as Apply does', async (core, place) => {
      const r = await get(`port hopping on ${core}`);
      const converted = saved(r).outbounds.map((o: { streamSettings: object }) => o.streamSettings);
      const expected = Object.entries(HOP_STREAMS).flatMap(([form, streams]) => {
        if (form === place) return streams;
        return savedForCore(core, hopOutbounds(streams)).map(({ streamSettings: s }: any) => {
          const { udphop } = s.hysteriaSettings;
          if (udphop) udphop.interval ??= 30;
          return s;
        });
      });
      if (place === 'mask') expected[4] = HOP_STREAMS.quic[4];
      expect(converted).toEqual(expected);
      expect(r.events.filter((e) => e === 'backup')).toHaveLength(1);
    });

    it.each(HOP_CORES)('writes the port hopping of a JSON subscription so that core %s reads it and the next start has nothing to convert', async (core, place) => {
      const r = await get(`JSON subscription with port hopping on ${core}`);
      const streams = JSON.stringify(saved(r).outbounds.map((o: { streamSettings: object }) => o.streamSettings));
      expect(streams.match(/"udphop":/g) ?? []).toHaveLength(place === 'hysteria' ? 3 : 0);
      expect(streams.match(/"udpHop":/g) ?? []).toHaveLength(place === 'quic' ? 3 : 0);
      expect(streams.match(/"type":"udphop"/g) ?? []).toHaveLength(place === 'mask' ? 3 : 0);
      expect(r.events).toEqual(['process_subscriptions rc=0', 'migrate rc=0', 'migrate again rc=0']);
    });

    it.each(HOP_CORES)('puts port hopping with a proxy, an interface, a mark or an address where Apply does on core %s', async (core) => {
      const r = await get(`port hopping with a proxy, an interface, a mark or an address on ${core}`);
      const converted = saved(r).outbounds;
      const applied = savedForCore(core, limitedOutbounds());
      expect(converted.map((o: any) => hopPlaces(o.streamSettings))).toEqual(applied.map((o: any) => hopPlaces(o.streamSettings)));
      expect(converted.map(({ sendThrough, streamSettings: { sockopt } }: any) => ({ sendThrough, sockopt }))).toEqual(limitedOutbounds().map(({ sendThrough, streamSettings: { sockopt } }: any) => ({ sendThrough, sockopt })));
      expect(r.events).toContain('migrate again rc=0');
      expect(r.events.filter((e) => e === 'backup')).toHaveLength(1);
    });

    it.each(HOP_CORES)('leaves port hopping that would stop or break the outbound on core %s as it is', async (core) => {
      const name = `port hopping that ${core} cannot use`;
      const r = await get(name);
      expect(r.read('opt/etc/xray/config.json')).toBe(scenarios[name].files!['opt/etc/xray/config.json']);
      expect(r.events).toEqual(['migrate rc=0', 'migrate again rc=0']);
    });

    it.each(HOP_CORES)('names the transport the way every core reads it, on core %s', async (core) => {
      const r = await get(`transports named by method on ${core}`);
      const names = (proxies: any[]) => proxies.map(({ streamSettings: s }) => s?.network);
      expect(saved(r)).toEqual(saved(await get(`transports named by network on ${core}`)));
      expect(names(saved(r).inbounds)).toEqual(['xhttp', 'xhttp', 'tcp', 'hysteria', 'grpc', 'tcp', 'ws', 'kcp']);
      expect(names(saved(r).outbounds)).toEqual([...names(saved(r).inbounds), undefined, undefined, undefined]);
      expect(r.events.filter((e) => e === 'backup')).toHaveLength(1);
      expect(r.events).toContain('migrate again rc=0');
    });

    it('takes the dialerProxy of the outbound into account for a JSON subscription', async () => {
      const r = await get('chained JSON subscription with port hopping');
      expect(saved(r).outbounds[0].streamSettings).toEqual({ ...HOP_STREAMS.hysteria[0], ...CHAINED });
      expect(r.events).toEqual(['process_subscriptions rc=0', 'migrate rc=0', 'migrate again rc=0']);
    });

    it('converts the other outbounds next to streams without port hopping', async () => {
      const r = await get('streams without port hopping on 26.12.22');
      const before = JSON.parse(scenarios['streams without port hopping on 26.12.22'].files!['opt/etc/xray/config.json']).outbounds;
      expect(saved(r).outbounds).toEqual([FLAT_OUTBOUNDS[2], ...before.slice(1)]);
    });

    it('puts the Reverse Proxy section back once on a core that has it', async () => {
      const r = await get('reverse copy on 26.4.17');
      expect(saved(r)).toEqual({ outbounds: [], ...REVERSE });
      expect(r.events.filter((e) => !/^(INFO|OK)/.test(e))).toEqual(['restore rc=0', 'restore again rc=0', 'copies: config.json.*']);
    });

    it.each([
      ['reverse copy on 26.4.25', 'config.json.reverse'],
      ['reverse copy next to a section', 'config.json.reverse.old'],
      ['reverse copy with the tag of an outbound', 'config.json.reverse'],
      ['reverse copy with the tag of a client', 'config.json.reverse'],
      ['broken reverse copy', 'config.json.reverse'],
      ['reverse copy without a section', 'config.json.reverse']
    ])('leaves the configuration alone: %s', async (name, copy) => {
      const r = await get(name);
      expect(r.read('opt/etc/xray/config.json')).toBe(scenarios[name].files!['opt/etc/xray/config.json']);
      expect(r.events.filter((e) => !/^(INFO|WARN)/.test(e))).toEqual(['restore rc=0', 'restore again rc=0', `copies: ${copy}`]);
    });

    it('deletes the reverse copy of a deleted profile, which a new profile of that name would get back', async () => {
      expect((await get('profile with a reverse copy')).events).toContain('files: config.json');
    });

    it('converts the active profile before the test button tests it', async () => {
      expect((await get('test button with a second profile')).events).toEqual(['lock', 'migrate second.json', 'api second.json', 'unlock', 'test second.json']);
    });

    it('leaves the file to the action that holds the restart lock and still answers the test button', async () => {
      expect((await get('test button during a restart')).events).toEqual(['lock', 'test second.json']);
    });

    it.each([
      ['nested config on a core that reads both forms', NESTED_CONFIG],
      ['accepted settings on 26.12.22', JSON.stringify(ACCEPTED_CONFIG)],
      ['broken config on a core without vnext', '{"outbounds": [']
    ])('leaves the file alone: %s', async (name, content) => {
      const r = await get(name);
      expect(r.read('opt/etc/xray/config.json')).toBe(content);
      expect(r.events).toEqual(['migrate rc=0', 'migrate again rc=0']);
    });
  });

  describe('jq_update_file', () => {
    it('updates the file when the filter produces an object', async () => {
      const r = await get('config update');
      expect(r.events).toContain('jq_update_file rc=0');
      expect(JSON.parse(r.read('opt/etc/xray/config.json') ?? '{}').log.loglevel).toBe('info');
    });

    it.each(['config update with a broken filter', 'config update that is not an object', 'config update that emits two documents'])(
      'leaves the file untouched and removes its temp files: %s',
      async (name) => {
        const r = await get(name);
        expect(r.events).toContain('jq_update_file rc=1');
        expect(r.read('opt/etc/xray/config.json')).toBe(CONFIG);
        expect(r.events).toContain('files: config.json ');
      }
    );

    it('writes through a symlinked config and keeps the link', async () => {
      const r = await get('config update through a symlink');
      expect(r.events).toContain('jq_update_file rc=0');
      expect(JSON.parse(r.read('opt/etc/xray/config.json') ?? '{}').log.loglevel).toBe('info');
      expect(r.events).toContain('files: config.json ');
    });
  });

  describe('saving a configuration over 128 KiB', () => {
    itIf(HAS_BASE64)('saves General Options without emptying a large config', async () => {
      const r = await get('general options save with a large config');
      expect(r.stderr).not.toContain('Argument list too long');
      const config = JSON.parse(r.read('opt/etc/xray/config.json') ?? '{}');
      expect(config.log.loglevel).toBe('info');
      expect(config.routing.rules).toHaveLength(BIG_RULES.length);
      expect(finalProgress(r)).toEqual(['PROGRESS: General settings applied.|100']);
      expect(r.events).toContain('traffic_collect');
      expect(r.events.indexOf('traffic_collect')).toBeLessThan(r.events.indexOf('SET: traffic_stats=false'));
    });

    it('applies a config whose DNS rule domains grow it past 128 KiB', async () => {
      const r = await get('apply with large DNS rule domains');
      expect(r.stderr).not.toContain('Argument list too long');
      expect(r.events).toContain('apply_config rc=0');
      const config = JSON.parse(r.read('opt/etc/xray/config.json') ?? '{}');
      expect(config.routing.rules[0].domain).toHaveLength(DNS_DOMAINS.length);
      expect(config.dns.servers[0].domains).toHaveLength(DNS_DOMAINS.length);
    });
  });

  describe('uploads over 128 KiB', () => {
    itIf(HAS_BASE64)('applies a configuration whose decoded size is over 128 KiB', async () => {
      const r = await get('apply a config over 128 KiB');
      expect(r.stderr).not.toContain('Argument list too long');
      expect(r.events).toContain('apply_config rc=0');
      expect(JSON.parse(r.read('opt/etc/xray/config.json') ?? '{}').routing.rules).toHaveLength(3000);
    });

    itIf(HAS_BASE64)('saves a custom geodata list over 128 KiB', async () => {
      const r = await get('save a custom geodata list over 128 KiB');
      expect(r.stderr).not.toContain('Argument list too long');
      expect(r.events).toContain('geodata_recompile rc=0');
      expect(r.events).toContain('recompile_all');
      expect(r.read('share/data/biglist')).toBe(`${BIG_GEODATA}\n`);
    });

    itIf(HAS_BASE64)('does not add blank lines when a list is saved again', async () => {
      const r = await get('save a custom geodata list loaded back from the router');
      expect(r.events).toContain('geodata_recompile rc=0');
      expect(r.read('share/data/short')).toBe('domain:a.example\ndomain:b.example\n');
    });

    itIf(HAS_BASE64)('refuses a custom geodata tag that contains a path', async () => {
      const r = await get('save a custom geodata list with a path in its tag');
      expect(r.events).toContain('geodata_recompile rc=1');
      expect(r.events).not.toContain('recompile_all');
      expect(r.read('share/escape')).toBeUndefined();
    });
  });

  describe('apply_config', () => {
    it('writes the new configuration without reporting the end of the action itself', async () => {
      const r = await get('apply');
      expect(r.events).toContain('apply_config rc=0');
      expect(JSON.parse(r.read('opt/etc/xray/config.json') ?? '{}')).toMatchObject(JSON.parse(APPLIED));
      expect(finalProgress(r)).toEqual([]);
    });

    it('ends with an error when the current configuration cannot be backed up', async () => {
      const r = await get('apply without a current config');
      expect(r.events).toContain('apply_config rc=1');
      expect(finalProgress(r)).toEqual([expect.stringMatching(/^PROGRESS: Error: failed to back up/)]);
      expect(r.read('opt/etc/xray/config.json')).toBeUndefined();
    });
  });

  describe('decode_payload', () => {
    itIf(HAS_BASE64)('decodes a frontend gz payload with base64', async () => {
      const r = await get('gz payload with base64');
      expect(r.events).toContain('decode_payload rc=0');
      expect(r.read('decoded')).toBe(`${RAW}\n`);
    });

    itIf(HAS_OPENSSL)('decodes a frontend gz payload with openssl when base64 is missing', async () => {
      const r = await get('gz payload without base64');
      expect(r.events).toContain('decode_payload rc=0');
      expect(r.read('decoded')).toBe(`${RAW}\n`);
    });

    it('fails without output when neither base64 nor openssl is available', async () => {
      const r = await get('gz payload without base64 or openssl');
      expect(r.events).toContain('decode_payload rc=1');
      expect(r.read('decoded')).toBe('');
    });

    it('passes a plain payload through unchanged', async () => {
      const r = await get('plain payload');
      expect(r.events).toContain('decode_payload rc=0');
      expect(r.read('decoded')).toBe(`${PLAIN}\n`);
    });
  });

  describe('applygeneraloptions dispatch', () => {
    it('neither rebuilds the response nor reports success when the save fails', async () => {
      const r = await get('failing save');
      expect(r.events).toContain('apply_general_options');
      expect(finalProgress(r)).toEqual([]);
      expect(r.events.some((e) => e.startsWith('OK: Saved initial response'))).toBe(false);
      expect(r.response).toEqual(STALE);
    });

    it('rebuilds the response and then reports success when the save succeeds', async () => {
      const r = await get('succeeding save');
      const order = ['apply_general_options', 'OK: Saved initial response successfully.', 'PROGRESS: General settings applied.|100'];
      expect(r.events.filter((e) => order.includes(e))).toEqual(order);
      expect(finalProgress(r)).toEqual(['PROGRESS: General settings applied.|100']);
    });

    itIf(HAS_OPENSSL)('saves a gz payload on a router without base64', async () => {
      const r = await get('save without base64');
      expect(r.events).toContain('SET: ipsec=redirect');
      expect(r.events).toContain(`SET: subscriptionLinks=${GENERAL.subscriptions.links.join('|')}`);
      expect(JSON.parse(r.read('opt/etc/xray/config.json') ?? '{}').log.loglevel).toBe('info');
      expect((r.response.xray?.hooks as Record<string, string>).after_firewall_start).toBe(GENERAL.hooks.after_firewall_start);
      expect(r.read('jffs/addons/custom_settings.txt')).toBe('xray_startup y\n');
      expect(finalProgress(r)).toEqual(['PROGRESS: General settings applied.|100']);
    });

    it('changes nothing and reports an error on a router without base64 or openssl', async () => {
      const r = await get('save without base64 or openssl');
      expect(finalProgress(r)).toEqual([expect.stringMatching(/^PROGRESS: Error: /)]);
      expect(r.events.some((e) => e.startsWith('SET: '))).toBe(false);
      expect(r.read('opt/etc/xray/config.json')).toBe(CONFIG);
      expect(r.response).toEqual(STALE);
    });
  });
});
