import 'reflect-metadata';
import axios from 'axios';
import engine from './Engine';
import parseJsonOutbound from './parsers/JsonOutboundParser';
import { setCoreVersion } from './CoreVersion';
import type { XrayObject } from './XrayConfig';

jest.mock('axios', () => ({ get: jest.fn() }));

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const outbound = (streamSettings: object) => ({
  tag: 'out',
  protocol: 'vless',
  settings: { address: 'node.example', port: 443, id: '00000000-0000-0000-0000-000000000000', encryption: 'none' },
  streamSettings
});
const inbound = (streamSettings: object) => ({ tag: 'in', port: 443, protocol: 'vless', settings: { clients: [] }, streamSettings });
const save = (config: object) => clone(engine.prepareServerConfig(clone({ inbounds: [], outbounds: [], ...config }) as unknown as XrayObject)) as any;

const xhttp = { path: '/abc', mode: 'packet-up', extra: { noSSEHeader: true } };
const kcpMasks = { udp: [{ type: 'mkcp-legacy', settings: { value: 'p4ss' } }, { type: 'mkcp-legacy', settings: { header: 'wechat' } }] };
const hop = { udp: [{ type: 'udphop', settings: { mode: 'intervalLocal,intervalRemote', interval: 10, remotePorts: '20000-30000' } }] };
const hysteria = { version: 2, auth: 'x' };
const down = (stream: object) => ({ network: 'xhttp', xhttpSettings: { path: '/abc', extra: { downloadSettings: { address: 'down.example', port: 443, ...stream } } } });

const STREAMS: [string, object, object][] = [
  ['method xhttp', { method: 'xhttp', xhttpSettings: xhttp }, { network: 'xhttp', xhttpSettings: xhttp }],
  ['method before network', { network: 'tcp', method: 'xhttp', xhttpSettings: xhttp }, { network: 'xhttp', xhttpSettings: xhttp }],
  ['method null', { network: 'xhttp', method: null, xhttpSettings: xhttp }, { network: 'xhttp', xhttpSettings: xhttp }],
  ['network XHTTP', { network: 'XHTTP', xhttpSettings: xhttp }, { network: 'xhttp', xhttpSettings: xhttp }],
  ['network splithttp', { network: 'splithttp', splithttpSettings: xhttp }, { network: 'xhttp', xhttpSettings: xhttp }],
  ['method SplitHTTP', { method: 'SplitHTTP', splithttpSettings: xhttp }, { network: 'xhttp', xhttpSettings: xhttp }],
  ['method websocket', { method: 'websocket', wsSettings: { path: '/abc' } }, { network: 'ws', wsSettings: { path: '/abc' } }],
  ['network websocket', { network: 'websocket', wsSettings: { path: '/abc' } }, { network: 'ws', wsSettings: { path: '/abc' } }],
  ['method grpc', { method: 'grpc', grpcSettings: { serviceName: 'abc' } }, { network: 'grpc', grpcSettings: { serviceName: 'abc' } }],
  ['method httpupgrade', { method: 'httpupgrade', httpupgradeSettings: { path: '/abc' } }, { network: 'httpupgrade', httpupgradeSettings: { path: '/abc' } }],
  ['network mkcp', { network: 'mkcp', kcpSettings: { mtu: 1200 }, finalmask: kcpMasks }, { network: 'kcp', kcpSettings: { mtu: 1200 }, finalmask: kcpMasks }],
  ['method hysteria', { method: 'hysteria', hysteriaSettings: hysteria, finalmask: hop }, { network: 'hysteria', hysteriaSettings: hysteria, finalmask: hop }],
  ['method raw', { method: 'raw', rawSettings: { header: { type: 'http' } } }, { tcpSettings: { header: { type: 'http' } } }],
  ['method xdrive', { method: 'xdrive', xdriveSettings: { service: 'local' } }, { network: 'xdrive', xdriveSettings: { service: 'local' } }],
  ['security TLS', { security: 'TLS', tlsSettings: { serverName: 'node.example' } }, { security: 'tls', tlsSettings: { serverName: 'node.example' } }],
  ['download method xhttp', down({ method: 'xhttp', xhttpSettings: xhttp }), down({ network: 'xhttp', xhttpSettings: xhttp })],
  ['download splithttp', down({ network: 'splithttp', splithttpSettings: xhttp }), down({ network: 'xhttp', xhttpSettings: xhttp })],
  ['download security TLS', down({ security: 'TLS', tlsSettings: { serverName: 'node.example' } }), down({ security: 'tls', tlsSettings: { serverName: 'node.example' } })]
];

describe.each(['26.6.27', '26.12.22'])('names of the transport, core %s', (core) => {
  beforeEach(() => setCoreVersion(core));
  afterEach(() => setCoreVersion('0.0.0'));

  it.each(STREAMS)('%s keeps its settings on save', (_, written, short) => {
    const expected = save({ inbounds: [inbound(short)], outbounds: [outbound(short)] });
    const settings = Object.keys(short).filter((key) => key.endsWith('Settings'));

    expect(Object.keys(expected.outbounds[0].streamSettings)).toEqual(expect.arrayContaining(settings));
    expect(save({ inbounds: [inbound(written)], outbounds: [outbound(written)] })).toEqual(expected);
  });

  it.each(STREAMS)('%s keeps its settings on JSON import', (_, written, short) => {
    const imported = parseJsonOutbound(clone(outbound(written)) as any);

    expect(save({ outbounds: [imported!] })).toEqual(save({ outbounds: [outbound(short)] }));
  });

  it('reports no unapplied changes after loading', async () => {
    const disk = { inbounds: [inbound(STREAMS[0][1])], outbounds: STREAMS.map(([tag, written]) => ({ ...outbound(written), tag })) };
    (axios.get as jest.Mock).mockResolvedValue({ data: clone(disk) });

    expect(engine.hasUnappliedChanges((await engine.loadXrayConfig())!)).toBe(false);
  });
});
