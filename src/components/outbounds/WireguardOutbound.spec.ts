import { mount } from '@vue/test-utils';
import { plainToInstance } from 'class-transformer';
import engine from '@modules/Engine';
import { setCoreVersion } from '@/modules/CoreVersion';
import { XrayOutboundObject, XrayWireguardOutboundObject } from '@/modules/OutboundObjects';
import { XrayObject } from '@/modules/XrayConfig';
import WireguardOutbound from './WireguardOutbound.vue';

const open = (settings: Record<string, unknown>) => {
  const disk = { inbounds: [], outbounds: [{ tag: 'wg-out', protocol: 'wireguard', settings: { secretKey: 'key', address: ['10.0.0.3'], peers: [], ...settings } }] };
  const config = engine.hydrateConfig(plainToInstance(XrayObject, disk));
  const wrapper = mount(WireguardOutbound, {
    props: { proxy: config.outbounds[0] as XrayOutboundObject<XrayWireguardOutboundObject> },
    global: { mocks: { $t: (key: string, args?: unknown[]) => [key, ...(args ?? [])].join(' ') }, stubs: { hint: true, modal: true, OutboundCommon: true } }
  });
  const row = (label: string) => wrapper.findAll('tr').find((r) => r.find('th').exists() && r.find('th').text().includes(label));
  const applied = () => JSON.parse(JSON.stringify(engine.prepareServerConfig(config))).outbounds[0];
  return { row, applied };
};

describe('WireguardOutbound.vue', () => {
  afterEach(() => setCoreVersion('0.0.0'));

  it('shows the saved domain strategy as the target strategy from core 26.9.30', () => {
    setCoreVersion('26.10.31');
    const { row } = open({ domainStrategy: 'ForceIPv4' });

    expect(row('label_domain_strategy')).toBeUndefined();
    expect(row('label_target_strategy')!.find('select').element.value).toBe('ForceIPv4');
  });

  it('does not bring the old value back after AsIs is chosen', async () => {
    setCoreVersion('26.10.31');
    const { row, applied } = open({ domainStrategy: 'ForceIP' });
    await row('label_target_strategy')!.find('select').setValue('AsIs');

    expect(applied()).not.toHaveProperty('targetStrategy');
    expect(applied().settings).not.toHaveProperty('domainStrategy');
  });

  it('offers only the domain strategy on older cores, ForceIP when unset', () => {
    setCoreVersion('26.9.9');
    const { row } = open({});

    expect(row('label_target_strategy')).toBeUndefined();
    expect(row('label_remote_dns')).toBeUndefined();
    expect(row('label_domain_strategy')!.find('select').element.value).toBe('ForceIP');
  });

  it('saves the remote DNS addresses and names the entries it drops', async () => {
    setCoreVersion('26.10.31');
    const { row, applied } = open({});
    await row('label_remote_dns')!.find('input').setValue('10.0.0.1, dns.example.org');

    expect(row('label_remote_dns')!.text()).toContain('warn_xicmp_invalid_ips dns.example.org');
    expect(applied().settings.remoteDNS).toEqual(['10.0.0.1']);
  });

  it('clears the remote DNS when the field is emptied', async () => {
    setCoreVersion('26.10.31');
    const { row, applied } = open({ remoteDNS: ['10.0.0.1'] });
    await row('label_remote_dns')!.find('input').setValue('');

    expect(applied().settings).not.toHaveProperty('remoteDNS');
  });
});
