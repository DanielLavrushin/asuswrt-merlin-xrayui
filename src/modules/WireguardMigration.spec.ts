import { plainToInstance } from 'class-transformer';
import engine from '@modules/Engine';
import { XrayWireguardInboundObject, migrateWireguardInbound } from './InboundObjects';
import { XrayProtocol } from './Options';
import { setCoreVersion } from './CoreVersion';
import { XrayObject } from './XrayConfig';

const wireguardSettings = (settings: Record<string, unknown>) => ({ secretKey: 'key', mtu: 1420, peers: [], ...settings });

describe('migrateWireguardInbound', () => {
  const legacy = (settings: Record<string, unknown>) => ({ protocol: XrayProtocol.WIREGUARD, settings: wireguardSettings(settings) });
  const settingsOf = (inbound: { settings: unknown }) => inbound.settings as Record<string, unknown>;

  it('turns kernelMode off into noKernelTun on', () => {
    const inbound = legacy({ kernelMode: false });
    migrateWireguardInbound(inbound);

    expect(settingsOf(inbound).noKernelTun).toBe(true);
    expect(settingsOf(inbound)).not.toHaveProperty('kernelMode');
  });

  it('drops kernelMode on without enabling noKernelTun', () => {
    const inbound = legacy({ kernelMode: true });
    migrateWireguardInbound(inbound);

    expect(settingsOf(inbound)).not.toHaveProperty('noKernelTun');
    expect(settingsOf(inbound)).not.toHaveProperty('kernelMode');
  });

  it('keeps an explicit noKernelTun, the key core reads, over kernelMode', () => {
    const inbound = legacy({ kernelMode: false, noKernelTun: false });
    migrateWireguardInbound(inbound);

    expect(settingsOf(inbound).noKernelTun).toBe(false);
    expect(settingsOf(inbound)).not.toHaveProperty('kernelMode');
  });

  it('leaves other protocols untouched', () => {
    const inbound = { protocol: XrayProtocol.SOCKS, settings: { kernelMode: false } };
    migrateWireguardInbound(inbound);

    expect(inbound.settings).toEqual({ kernelMode: false });
  });
});

describe('WireGuard inbound load and Apply', () => {
  const loadAndApply = (settings: Record<string, unknown>) => {
    const disk = { inbounds: [{ tag: 'wg-in', protocol: XrayProtocol.WIREGUARD, port: 51820, settings: wireguardSettings(settings) }], outbounds: [] };
    const loaded = engine.hydrateConfig(plainToInstance(XrayObject, disk));
    const written = JSON.parse(JSON.stringify(engine.prepareServerConfig(loaded))) as { inbounds: { settings: Record<string, unknown> }[] };
    return { ui: loaded.inbounds[0].settings as XrayWireguardInboundObject, written: written.inbounds[0].settings };
  };

  it('keeps an inbound that ran on gVisor on gVisor', () => {
    const { ui, written } = loadAndApply({ kernelMode: false });

    expect(ui.noKernelTun).toBe(true);
    expect(written.noKernelTun).toBe(true);
    expect(written).not.toHaveProperty('kernelMode');
  });

  it('writes neither key for an inbound on the kernel interface', () => {
    const { ui, written } = loadAndApply({ kernelMode: true });

    expect(ui.noKernelTun).toBeUndefined();
    expect(written).not.toHaveProperty('noKernelTun');
    expect(written).not.toHaveProperty('kernelMode');
  });
});

describe('WireGuard outbound name resolution', () => {
  afterEach(() => setCoreVersion('0.0.0'));

  const apply = (settings: Record<string, unknown>, outbound: Record<string, unknown> = {}) => {
    const disk = { inbounds: [], outbounds: [{ tag: 'wg-out', protocol: XrayProtocol.WIREGUARD, settings: wireguardSettings(settings), ...outbound }] };
    const loaded = engine.hydrateConfig(plainToInstance(XrayObject, disk));
    const written = JSON.parse(JSON.stringify(engine.prepareServerConfig(loaded))) as {
      outbounds: { targetStrategy?: string; settings: Record<string, unknown>; streamSettings?: { sockopt?: Record<string, unknown> } }[];
    };
    return written.outbounds[0];
  };

  it.each(['26.9.30', '26.10.31', '0.0.0'])('moves domainStrategy to targetStrategy on core %s', (core) => {
    setCoreVersion(core);
    const written = apply({ domainStrategy: 'ForceIPv4' });

    expect(written.targetStrategy).toBe('ForceIPv4');
    expect(written.settings).not.toHaveProperty('domainStrategy');
  });

  it.each([
    ['ForceIPv4', 'UseIPv4'],
    ['ForceIPv6', 'UseIPv6'],
    ['ForceIPv4v6', 'UseIPv4v6'],
    ['ForceIPv6v4', 'UseIPv6v4'],
    ['ForceIP', undefined]
  ])('keeps the address family of the server for domainStrategy %s', (saved, expected) => {
    setCoreVersion('26.11.9');

    expect(apply({ domainStrategy: saved }).streamSettings?.sockopt?.domainStrategy).toBe(expected);
  });

  it('keeps a sockopt domainStrategy that is already set, and the other sockopt settings', () => {
    setCoreVersion('26.11.9');
    const sockopt = (value: object) => apply({ domainStrategy: 'ForceIPv4' }, { streamSettings: { sockopt: value } }).streamSettings?.sockopt;

    expect(sockopt({ domainStrategy: 'UseIPv6' })).toEqual({ domainStrategy: 'UseIPv6' });
    expect(sockopt({ mark: 255 })).toEqual({ mark: 255, domainStrategy: 'UseIPv4' });
  });

  it('keeps a targetStrategy that is already set', () => {
    setCoreVersion('26.10.31');

    expect(apply({ domainStrategy: 'ForceIP' }, { targetStrategy: 'UseIPv6' }).targetStrategy).toBe('UseIPv6');
  });

  it('writes no strategy when the config has none', () => {
    setCoreVersion('26.10.31');
    const written = apply({});

    expect(written).not.toHaveProperty('targetStrategy');
    expect(written.settings).not.toHaveProperty('domainStrategy');
  });

  it.each([
    ['ForceIPv4', 'ForceIPv4'],
    [undefined, 'ForceIP']
  ])('writes domainStrategy %s as %s on core 26.9.9', (saved, expected) => {
    setCoreVersion('26.9.9');
    const written = apply(saved ? { domainStrategy: saved } : {});

    expect(written.settings.domainStrategy).toBe(expected);
    expect(written).not.toHaveProperty('targetStrategy');
    expect(written.streamSettings?.sockopt).toBeUndefined();
  });

  it('leaves the domainStrategy of other protocols alone', () => {
    setCoreVersion('26.10.31');
    const written = apply({}, { protocol: XrayProtocol.FREEDOM, settings: { domainStrategy: 'UseIPv4' } });

    expect(written.settings.domainStrategy).toBe('UseIPv4');
    expect(written).not.toHaveProperty('targetStrategy');
  });

  it('drops remoteDNS entries that stop Xray from starting', () => {
    expect(apply({ remoteDNS: ['10.0.0.1', 'dns.example.org', '10.0.0.0/24', ' fd00::1 '] }).settings.remoteDNS).toEqual(['10.0.0.1', 'fd00::1']);
    expect(apply({ remoteDNS: ['dns.example.org'] }).settings).not.toHaveProperty('remoteDNS');
  });
});
