import 'reflect-metadata';
import engine from './Engine';
import { buildClientConfig, SharedClient, SharedInbound, xicmpLacksAddress } from './ClientConfig';
import { setCoreVersion } from './CoreVersion';
import { XrayObject } from './XrayConfig';

const ADDRESS = 'home.example.com';
const ID = '51fd5b40-1234-4a1c-9d43-6c1d0f8b2a11';
const OTHER_ID = '0c0c0c0c-5678-4a1c-9d43-6c1d0f8b2a22';

const reality = {
  dest: 'www.example.com:443',
  serverNames: ['www.example.com', 'example.com'],
  privateKey: 'SERVER_PRIVATE_KEY',
  publicKey: 'PUBLIC_KEY',
  shortIds: ['a1b2', 'c3d4']
};
const tls = {
  serverName: 'proxy.example.com',
  alpn: ['http/1.1'],
  certificates: [{ certificateFile: '/opt/cert.crt', keyFile: '/opt/cert.key' }],
  echServerKeys: 'ECH_SERVER_KEYS'
};

const hydrate = (inbound: object): SharedInbound => engine.hydrateConfig({ inbounds: [inbound], outbounds: [] } as unknown as XrayObject).inbounds[0] as unknown as SharedInbound;

const build = (inbound: object, client: SharedClient, address = ADDRESS) => {
  const source = hydrate({ tag: 'in', port: 443, ...inbound });
  const before = JSON.stringify(source);
  const config = JSON.parse(JSON.stringify(buildClientConfig(source, client, address)));
  expect(JSON.stringify(source)).toBe(before);
  expect(config.outbounds).toHaveLength(1);
  return { config, outbound: config.outbounds[0] };
};

describe('buildClientConfig', () => {
  it('turns a VLESS REALITY inbound into a client configuration without server secrets', () => {
    const client = { id: ID, email: 'me', flow: 'xtls-rprx-vision' };
    const { config, outbound } = build(
      {
        protocol: 'vless',
        settings: { decryption: 'none', clients: [client, { id: OTHER_ID, email: 'other' }] },
        streamSettings: { network: 'tcp', security: 'reality', realitySettings: reality, sockopt: { mark: 255, tproxy: 'tproxy' } }
      },
      client
    );

    expect(outbound).toEqual({
      tag: 'proxy',
      protocol: 'vless',
      settings: { address: ADDRESS, port: 443, id: ID, encryption: 'none', flow: 'xtls-rprx-vision' },
      streamSettings: {
        security: 'reality',
        realitySettings: { serverName: 'www.example.com', publicKey: 'PUBLIC_KEY', shortId: 'a1b2', fingerprint: 'firefox' }
      }
    });
    expect(config.inbounds.map((i: any) => [i.protocol, i.listen, i.port])).toEqual([
      ['socks', '127.0.0.1', 10808],
      ['http', '127.0.0.1', 10809]
    ]);
    expect(JSON.stringify(config)).not.toMatch(/SERVER_PRIVATE_KEY|0c0c0c0c|other/);
  });

  it.each([
    ['ws', { wsSettings: { path: '/ws', host: 'h.example.com', headers: { 'X-Key': 'v' } } }],
    ['httpupgrade', { httpupgradeSettings: { path: '/up', host: 'h.example.com' } }],
    ['grpc', { grpcSettings: { serviceName: 'api', multiMode: true } }],
    ['xhttp', { xhttpSettings: { path: '/x', mode: 'packet-up', extra: { xPaddingBytes: '200-900' } } }]
  ])('keeps the %s transport settings and drops the TLS keys', (network, transport) => {
    const { config, outbound } = build(
      { protocol: 'vmess', settings: { clients: [{ id: ID }] }, streamSettings: { network, security: 'tls', tlsSettings: tls, ...transport } },
      { id: ID }
    );

    expect(outbound.settings).toEqual({ address: ADDRESS, port: 443, id: ID });
    expect(outbound.streamSettings).toMatchObject({ network, ...transport });
    expect(outbound.streamSettings.tlsSettings).toEqual({ serverName: 'proxy.example.com', alpn: ['http/1.1'], fingerprint: 'firefox' });
    expect(JSON.stringify(config)).not.toMatch(/cert|ECH_SERVER_KEYS/);
  });

  it.each([
    ['reality', { realitySettings: { privateKey: 'SERVER_KEY' } }],
    ['tls', { tlsSettings: { echServerKeys: 'SERVER_KEY', certificates: [{ key: ['SERVER_KEY'], certificate: ['CERT'] }] } }]
  ])('leaves out the XHTTP download settings with %s keys', (security, keys) => {
    const extra = { xPaddingBytes: '200-900', downloadSettings: { address: 'd.example.com', security, ...keys } };
    const { outbound } = build({ protocol: 'vless', settings: {}, streamSettings: { network: 'xhttp', security: 'tls', tlsSettings: tls, xhttpSettings: { path: '/x', extra } } }, { id: ID });

    expect(outbound.streamSettings.xhttpSettings).toEqual({ path: '/x', extra: { xPaddingBytes: '200-900' } });
  });

  it('leaves out the flow of a client added in the page without one', () => {
    const { outbound } = build({ protocol: 'vless', settings: { clients: [] }, streamSettings: { network: 'tcp', security: 'reality', realitySettings: reality } }, { id: ID, flow: 'none' });

    expect(outbound.settings).toEqual({ address: ADDRESS, port: 443, id: ID, encryption: 'none' });
  });

  it('keeps the mKCP masks that must match on both sides', () => {
    const udp = [{ type: 'mkcp-legacy', settings: { value: 'kcp-seed' } }];
    const { outbound } = build({ protocol: 'vless', settings: { clients: [{ id: ID }] }, streamSettings: { network: 'kcp', security: 'tls', tlsSettings: tls, finalmask: { udp } } }, { id: ID });

    expect(outbound.streamSettings.finalmask).toEqual({ udp });
  });

  it('leaves out the client addresses an xicmp inbound accepts', () => {
    const streamSettings = { network: 'hysteria', security: 'tls', tlsSettings: tls, finalmask: { udp: [{ type: 'xicmp', settings: { dgram: true, ips: ['192.0.2.7'] } }] } };
    const { outbound } = build({ protocol: 'hysteria', settings: { version: 2 }, streamSettings }, { auth: 'secret' }, '203.0.113.7');

    expect(outbound.streamSettings.finalmask).toEqual({ udp: [{ type: 'xicmp', settings: { dgram: true } }] });
  });

  it('writes the flat form whatever core the router runs', () => {
    setCoreVersion('26.7.28');
    const { outbound } = build({ protocol: 'vless', settings: { clients: [] } }, { id: ID });
    setCoreVersion('0.0.0');

    expect(outbound.settings).toEqual({ address: ADDRESS, port: 443, id: ID, encryption: 'none' });
  });

  it('needs an IP address for xicmp, and only for xicmp', () => {
    const inbound = (type: string) => hydrate({ protocol: 'hysteria', port: 443, settings: {}, streamSettings: { network: 'hysteria', finalmask: { udp: [{ type, settings: {} }] } } });

    expect(xicmpLacksAddress(inbound('xicmp'), 'home.example.com')).toBe(true);
    expect(xicmpLacksAddress(inbound('xicmp'), '203.0.113.7')).toBe(false);
    expect(xicmpLacksAddress(inbound('salamander'), 'home.example.com')).toBe(false);
  });

  it('joins the server and client passwords of Shadowsocks 2022', () => {
    const method = '2022-blake3-aes-256-gcm';
    const { outbound } = build({ protocol: 'shadowsocks', settings: { method, password: 'SERVER+/=', clients: [{ password: 'CLIENT@=' }] } }, { password: 'CLIENT@=' });

    expect(outbound.settings).toMatchObject({ address: ADDRESS, port: 443, method, password: 'SERVER+/=:CLIENT@=' });
  });

  it('moves the Hysteria password to the transport and leaves out the server bandwidth', () => {
    const finalmask = { udp: [{ type: 'salamander', settings: { password: 'obfs' } }], quicParams: { congestion: 'brutal', brutalUp: '100 mbps' } };
    const { outbound } = build(
      {
        protocol: 'hysteria',
        port: '443,20000-30000',
        settings: { version: 2, clients: [{ auth: 'secret' }] },
        streamSettings: { network: 'hysteria', security: 'tls', tlsSettings: { ...tls, alpn: ['h3'] }, hysteriaSettings: { version: 2, masquerade: { type: 'string', content: 'x' } }, finalmask }
      },
      { auth: 'secret' }
    );

    expect(outbound.settings).toEqual({ version: 2, address: ADDRESS, port: 443 });
    expect(outbound.streamSettings.hysteriaSettings).toEqual({ version: 2, auth: 'secret' });
    expect(outbound.streamSettings.finalmask).toEqual({ udp: finalmask.udp });
  });
});
