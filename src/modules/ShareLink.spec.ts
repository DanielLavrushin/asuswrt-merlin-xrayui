import 'reflect-metadata';
import engine from './Engine';
import ProxyParser from './parsers/ProxyParser';
import { buildClientConfig, SharedInbound } from './ClientConfig';
import { buildShareLink } from './ShareLink';
import { XrayObject } from './XrayConfig';

const ID = '51fd5b40-1234-4a1c-9d43-6c1d0f8b2a11';
const ADDRESS = 'home.example.com';
const none = { security: 'none' };
const tls = { security: 'tls', tlsSettings: { serverName: 's.example.com' } };
const reality = { security: 'reality', realitySettings: { serverNames: ['r.example.com'], privateKey: 'PRIVATE', publicKey: 'PUBLIC', shortIds: ['a1b2'], spiderX: '/' } };

const hydrate = (protocol: string, streamSettings: object) =>
  engine.hydrateConfig({ inbounds: [{ tag: 'in', port: 443, protocol, settings: { clients: [] }, streamSettings }], outbounds: [] } as unknown as XrayObject)
    .inbounds[0] as unknown as SharedInbound;
const link = (inbound: SharedInbound, remark = 'in') => buildShareLink(inbound, { id: ID }, ADDRESS, remark);
const parse = (url: string) =>
  JSON.parse(JSON.stringify(engine.prepareServerConfig({ inbounds: [], outbounds: [new ProxyParser(url).getOutbound()] } as unknown as XrayObject).outbounds[0]));
const withoutAlpn = ({ tlsSettings, ...stream }: any = {}) => ({ ...stream, tlsSettings: tlsSettings && { ...tlsSettings, alpn: undefined } });

const transports: [string, object][] = [
  ['tcp', { network: 'tcp' }],
  ['tcp with an HTTP header', { network: 'tcp', tcpSettings: { header: { type: 'http', request: { path: ['/a', '/b'], headers: { Host: ['h.example.com'] } } } } }],
  ['ws', { network: 'ws', wsSettings: { path: '/secret?ed=2048', host: 'h.example.com' } }],
  ['httpupgrade', { network: 'httpupgrade', httpupgradeSettings: { path: '/up', host: 'h.example.com' } }],
  ['grpc', { network: 'grpc', grpcSettings: { serviceName: 'api', authority: 'g.example.com', multiMode: true } }],
  ['xhttp', { network: 'xhttp', xhttpSettings: { path: '/x', host: 'h.example.com', mode: 'packet-up' } }],
  ['xhttp with extra', { network: 'xhttp', xhttpSettings: { path: '/x', mode: 'stream-up', extra: { xPaddingBytes: '200-900', headers: { 'X-Key': 'a b' } } } }],
  ['kcp', { network: 'kcp', finalmask: { udp: [{ type: 'mkcp-legacy', settings: { value: 'kcp seed' } }] } }],
  ['kcp with a header', { network: 'kcp', finalmask: { udp: [{ type: 'mkcp-legacy', settings: { header: 'srtp' } }] } }]
];

describe('buildShareLink', () => {
  describe.each(['vless', 'vmess'])('%s', (protocol) => {
    it.each(transports.flatMap(([name, transport]) => [none, tls, reality].map((security) => [name, security.security, { ...transport, ...security }] as const)))(
      'gives back the settings of %s with %s',
      (_name, _security, stream) => {
        const inbound = hydrate(protocol, stream);
        const before = JSON.stringify(inbound);
        const url = link(inbound);
        const parsed = parse(url);
        const expected = JSON.parse(JSON.stringify(buildClientConfig(inbound, { id: ID }, ADDRESS))).outbounds[0];

        expect(JSON.stringify(inbound)).toBe(before);
        expect(url).not.toContain('undefined');
        expect(url).not.toContain('PRIVATE');
        expect(withoutAlpn(parsed.streamSettings)).toEqual(withoutAlpn(expected.streamSettings));
        expect(parsed.settings.vnext[0]).toMatchObject({ address: ADDRESS, port: 443, users: [{ id: ID }] });
      }
    );
  });

  it('leaves out values the inbound does not have', () => {
    expect(link(hydrate('vless', { network: 'tcp', security: 'reality', realitySettings: {} }))).toBe(`vless://${ID}@${ADDRESS}:443?security=reality&type=tcp&fp=firefox#in`);
  });

  it('leaves out the XHTTP download settings, which can hold server keys', () => {
    const downloadSettings = { address: 'd.example.com', security: 'reality', realitySettings: { privateKey: 'PRIVATE' } };
    const extra = (url: string) => new URL(url).searchParams.get('extra');
    const build = (settings: object) => link(hydrate('vless', { network: 'xhttp', xhttpSettings: { path: '/x', extra: { downloadSettings, ...settings } }, ...tls }));

    expect(extra(build({}))).toBeNull();
    expect(JSON.parse(extra(build({ xPaddingBytes: '200-900' }))!)).toEqual({ xPaddingBytes: '200-900' });
  });

  it('follows the selected security when settings of the other one remain', () => {
    const inbound = hydrate('vless', { ...reality, ...tls, network: 'tcp' });

    expect(inbound.streamSettings?.realitySettings).toBeDefined();
    expect(link(inbound)).toContain('security=tls');
    expect(link(inbound)).not.toContain('pbk');
  });

  it('writes VMess links as the base64 JSON that client apps read', () => {
    const ws = { network: 'ws', wsSettings: { path: '/ws', host: 'h.example.com' }, ...tls };
    const url = link(hydrate('vmess', ws), 'Дом 🏠');

    expect(JSON.parse(atob(url.slice('vmess://'.length)))).toMatchObject({
      ps: 'Дом 🏠',
      add: ADDRESS,
      port: 443,
      id: ID,
      net: 'ws',
      type: 'none',
      host: 'h.example.com',
      path: '/ws',
      tls: 'tls',
      sni: 's.example.com'
    });
  });

  it.each([
    ['kcp', transports[7][1], { type: 'none', path: 'kcp seed' }],
    ['grpc', transports[4][1], { type: 'multi', path: 'api', host: 'g.example.com' }]
  ])('uses the VMess field names of client apps for %s', (_name, transport, fields) => {
    const url = link(hydrate('vmess', { ...transport, ...tls }));

    expect(JSON.parse(atob(url.slice('vmess://'.length)))).toMatchObject(fields);
  });

  it.each([
    ['REALITY keys', { network: 'tcp', ...reality }],
    ['XHTTP settings', { ...transports[6][1], ...tls }]
  ])('keeps the URI form of VMess for %s, which the JSON form cannot carry', (_name, stream) => {
    expect(link(hydrate('vmess', stream))).toMatch(/^vmess:\/\/51fd5b40.*@home\.example\.com:443\?/);
  });
});
