import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import engine from '@modules/Engine';
import { setCoreVersion } from './CoreVersion';
import parseJsonOutbound from './parsers/JsonOutboundParser';
import { XrayObject } from './XrayConfig';

const ID = '5783a3e7-e373-51cd-8642-c83782b807c5';
const server = { address: 'node.example', port: 443 };
const vlessUser = { id: ID, encryption: 'none', flow: 'xtls-rprx-vision', email: 'me' };
const vmessUser = { id: ID, security: 'auto', email: 'me' };
const account = { user: 'name', pass: 'secret' };
const trojan = { ...server, password: 'secret', email: 'me' };
const shadowsocks = { ...server, method: 'aes-256-gcm', password: 'secret', email: 'me', uotVersion: 2, ivCheck: true };

const cases: [string, object, object][] = [
  ['vless', { vnext: [{ ...server, users: [vlessUser] }] }, { ...server, ...vlessUser }],
  ['vmess', { vnext: [{ ...server, users: [vmessUser] }] }, { ...server, ...vmessUser }],
  ['trojan', { servers: [trojan] }, trojan],
  ['shadowsocks', { servers: [shadowsocks] }, shadowsocks],
  ['socks', { servers: [{ ...server, users: [account] }] }, { ...server, ...account }],
  ['http', { servers: [{ ...server, users: [account] }] }, { ...server, ...account }]
];

const load = (protocol: string, settings: object) =>
  engine.hydrateConfig(
    plainToInstance(XrayObject, JSON.parse(JSON.stringify({ inbounds: [], outbounds: [{ tag: 'proxy', protocol, settings, streamSettings: { network: 'tcp', security: 'tls' } }] })))
  );
const save = (config: XrayObject) => JSON.parse(JSON.stringify(engine.prepareServerConfig(config))).outbounds[0].settings;
const shown = (config: XrayObject) => JSON.parse(JSON.stringify(config.outbounds[0].settings));

afterEach(() => setCoreVersion('0.0.0'));

describe('outbound settings on disk and in the forms (#485, #493)', () => {
  describe.each(cases)('%s', (protocol, nested, flat) => {
    it.each(['0.0.0', '26.9.9', '26.11.9', '26.12.22'])('writes the flat form for core %s', (core) => {
      setCoreVersion(core);

      expect(save(load(protocol, nested))).toEqual(flat);
      expect(save(load(protocol, flat))).toEqual(flat);
    });

    it.each(['25.9.11', '26.7.28'])('writes the nested form for core %s', (core) => {
      setCoreVersion(core);

      expect(save(load(protocol, nested))).toEqual(nested);
      expect(save(load(protocol, flat))).toEqual(nested);
    });

    it('shows the same values for both forms', () => {
      expect(shown(load(protocol, flat))).toEqual(shown(load(protocol, nested)));
    });

    it('leaves the loaded configuration alone when it prepares the one to save', () => {
      const config = load(protocol, flat);
      const before = JSON.stringify(config);
      save(config);

      expect(JSON.stringify(config)).toBe(before);
    });

    it('reads both forms from an imported outbound', () => {
      const parse = (settings: object) => JSON.parse(JSON.stringify(parseJsonOutbound({ protocol, settings: { ...settings } } as never)?.settings));

      expect(parse(flat)).toEqual(nested);
      expect(parse(nested)).toEqual(nested);
    });
  });

  it('keeps the flat server when an older XRAYUI added an empty vnext next to it', () => {
    const flat = { ...server, id: ID, encryption: 'none' };
    const config = load('vless', { vnext: [{ users: [] }], ...flat });

    expect(shown(config).vnext).toEqual([{ ...server, users: [{ id: ID, encryption: 'none' }] }]);
    expect(save(config)).toEqual(flat);
  });

  it.each([
    ['vless', { ...server, ...vlessUser, reverse: { tag: 'r' }, multiplex: { maxInnerConns: 8 }, testseed: [1, 2, 3, 4] }],
    ['http', { ...server, headers: { 'X-Key': 'v' } }]
  ])('keeps settings of a %s outbound that have no field in the form', (protocol, flat) => {
    expect(save(load(protocol, flat))).toEqual(flat);
  });

  describe.each([
    ['vless', vlessUser, { testpre: 2, testseed: [900, 500, 900, 256] }],
    ['vmess', vmessUser, { experiments: 'NoTerminationSignal' }]
  ])('fields of a %s user that the form does not show', (protocol, user, hidden) => {
    const flat = { ...server, ...user, ...hidden };
    const nested = { vnext: [{ ...server, users: [{ ...user, ...hidden }] }] };

    it.each([
      ['26.7.28', nested],
      ['26.12.22', flat]
    ])('are saved where core %s reads them, also after the client table replaced the user', (core, expected) => {
      setCoreVersion(core);
      const config = load(protocol, flat);
      expect(save(config)).toEqual(expected);

      (config.outbounds[0].settings as unknown as { vnext: { users: object[] }[] }).vnext[0].users = [{ ...user }];
      expect(save(config)).toEqual(expected);
      expect(save(load(protocol, nested))).toEqual(expected);
    });
  });

  it.each(['25.9.11', '26.7.28', '26.12.22'])('keeps the flat form of a VLESS outbound with reverse for core %s', (core) => {
    setCoreVersion(core);
    const flat = { ...server, ...vlessUser, reverse: { tag: 'r' } };

    expect(save(load('vless', flat))).toEqual(flat);
  });

  it('saves the nested form for core 26.7.28 when reverse has no tag, which the core refuses in the flat form', () => {
    setCoreVersion('26.7.28');

    expect(save(load('vless', { ...cases[0][1], reverse: {} }))).toEqual({ ...cases[0][1], reverse: {} });
  });

  it.each([
    ['socks', { user: '', pass: '' }],
    ['http', { level: 0 }]
  ])('saves a %s outbound without a login for core 26.7.28 without a user, which would switch the login on', (protocol, user) => {
    setCoreVersion('26.7.28');

    expect(save(load(protocol, { ...server, ...user }))).toEqual({ servers: [{ ...server, users: [] }] });
  });

  it('never leaves vnext or servers behind', () => {
    for (const [protocol] of cases) {
      const saved = save(load(protocol, {})) ?? {};
      expect(saved).not.toHaveProperty('vnext');
      expect(saved).not.toHaveProperty('servers');
    }
  });

  it.each([
    ['wireguard', { secretKey: 'k', address: ['10.0.0.2/32'], peers: [] }],
    ['hysteria', { version: 2, ...server }],
    ['dns', { address: '1.1.1.1', port: 53 }]
  ])('does not touch the address of a %s outbound', (protocol, settings) => {
    expect(save(load(protocol, settings))).toMatchObject(settings);
  });

  it('sees no unapplied changes when the file on the router still has the nested form', () => {
    const outbounds = [{ tag: 'proxy', protocol: 'vless', settings: cases[0][1], streamSettings: { network: 'tcp', security: 'tls' } }];
    (engine as unknown as { appliedConfigJson: string }).appliedConfigJson = JSON.stringify({ inbounds: [], outbounds });

    expect(engine.hasUnappliedChanges(load('vless', cases[0][2]))).toBe(false);
  });
});
