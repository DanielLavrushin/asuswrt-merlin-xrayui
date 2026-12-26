import { mount } from '@vue/test-utils';
import { plainToInstance } from 'class-transformer';
import { nextTick, reactive } from 'vue';
import { setCoreVersion } from '@/modules/CoreVersion';
import { XraySockoptObject, XrayStreamSettingsObject } from '@/modules/CommonObjects';
import { XrayFinalMaskSettingsObject, XrayStreamHysteriaSettingsObject } from '@/modules/TransportObjects';
import Hysteria from './Hysteria.vue';

const warns = (core: string, serverAddress: string, ips: string[], proxyType = 'outbound') => {
  setCoreVersion(core);
  const transport = new XrayStreamSettingsObject();
  transport.network = 'hysteria';
  transport.hysteriaSettings = new XrayStreamHysteriaSettingsObject();
  transport.finalmask = plainToInstance(XrayFinalMaskSettingsObject, { udp: [{ type: 'xicmp', settings: { ips } }] });
  const wrapper = mount(Hysteria, { props: { transport, proxyType, serverAddress }, global: { mocks: { $t: (key: string) => key }, stubs: { hint: true } } });
  expect(wrapper.text()).toContain('label_xicmp_ips');
  return wrapper.text().includes('warn_xicmp_needs_ips');
};

const hopWarnings = (core: string, remotePorts: string, extra: { mask?: string; sockopt?: object; sendThrough?: string } = {}, proxyType = 'outbound') => {
  setCoreVersion(core);
  const transport = new XrayStreamSettingsObject();
  transport.network = 'hysteria';
  transport.hysteriaSettings = new XrayStreamHysteriaSettingsObject();
  transport.sockopt = plainToInstance(XraySockoptObject, extra.sockopt);
  const udp = [...(extra.mask ? [{ type: extra.mask, settings: {} }] : []), { type: 'udphop', settings: { remotePorts } }];
  transport.finalmask = plainToInstance(XrayFinalMaskSettingsObject, { udp });
  const $t = (key: string, args: string[] = []) => [key.split('.').pop(), ...args].join(' ');
  const wrapper = mount(Hysteria, { props: { transport, proxyType, sendThrough: extra.sendThrough }, global: { mocks: { $t }, stubs: { hint: true } } });
  return wrapper.findAll('div').map((div) => div.text()).filter((text) => text.startsWith('warn_udphop'));
};

describe('Hysteria.vue', () => {
  afterEach(() => setCoreVersion('0.0.0'));

  it.each([
    ['26.12.22', '20000-30000', {}, []],
    ['26.12.22', '', {}, []],
    ['26.12.22', '20000:30000', {}, ['warn_udphop_ports']],
    ['26.7.28', '30000-20000', {}, ['warn_udphop_ports']],
    ['26.12.22', '20000-30000', { mask: 'xicmp' }, ['warn_udphop_mask xicmp']],
    ['26.7.28', '20000-30000', { mask: 'realm' }, ['warn_udphop_mask realm']],
    ['26.12.22', '20000-30000', { mask: 'realm', sockopt: { dialerProxy: 'proxy' } }, ['warn_udphop_mask realm']],
    ['26.12.22', '20000-30000', { mask: 'salamander', sockopt: { dialerProxy: 'proxy' } }, ['warn_udphop_dialer_proxy']],
    ['26.7.28', '20000-30000', { sockopt: { dialerProxy: 'proxy' } }, ['warn_udphop_dialer_proxy']],
    ['26.12.22', '20000:30000', { sockopt: { dialerProxy: 'proxy' } }, ['warn_udphop_ports']],
    ['26.9.9', '20000-30000', { sockopt: { interface: 'wgc1' } }, ['warn_udphop_binding']],
    ['26.9.9', '20000-30000', { sendThrough: '192.0.2.1' }, ['warn_udphop_binding']],
    ['26.9.9', '20000-30000', { sendThrough: '0.0.0.0' }, []],
    ['26.12.22', '20000-30000', { sockopt: { interface: 'wgc1' }, sendThrough: '192.0.2.1' }, []]
  ])('on core %s, hop ports "%s", %j: warns %j', (core, ports, extra, expected) => {
    expect(hopWarnings(core, ports, extra)).toEqual(expected);
  });

  it('follows a change of the ports, the mask and the socket options', async () => {
    setCoreVersion('26.12.22');
    const transport = reactive(new XrayStreamSettingsObject());
    transport.network = 'hysteria';
    transport.hysteriaSettings = new XrayStreamHysteriaSettingsObject();
    transport.finalmask = plainToInstance(XrayFinalMaskSettingsObject, { udp: [{ type: 'salamander', settings: {} }, { type: 'udphop', settings: { remotePorts: '20000-30000' } }] });
    const wrapper = mount(Hysteria, { props: { transport, proxyType: 'outbound' }, global: { mocks: { $t: (key: string) => key.split('.').pop() }, stubs: { hint: true } } });
    const warnings = async () => {
      await nextTick();
      return wrapper.findAll('div').map((div) => div.text()).filter((text) => text.startsWith('warn_udphop'));
    };

    expect(await warnings()).toEqual([]);
    transport.sockopt = plainToInstance(XraySockoptObject, { dialerProxy: 'proxy' });
    expect(await warnings()).toEqual(['warn_udphop_dialer_proxy']);
    Object.assign(transport.finalmask.udp![1].settings!, { remotePorts: '20000:30000' });
    expect(await warnings()).toEqual(['warn_udphop_ports']);
    transport.finalmask.udp![0].type = 'realm';
    expect(await warnings()).toEqual(['warn_udphop_mask', 'warn_udphop_ports']);
  });

  it('does not warn about port hopping on an inbound', () => {
    expect(hopWarnings('26.12.22', '20000:30000', { mask: 'realm' }, 'inbound')).toEqual([]);
  });

  it.each([
    ['26.11.9', 'hy.example.org', [], true],
    ['26.11.9', 'hy.example.org', ['hy.example.org'], true],
    ['26.11.9', 'hy.example.org', ['203.0.113.10'], false],
    ['26.11.9', '203.0.113.10', [], false],
    ['26.11.9', '[2001:db8::10]', [], false],
    ['26.9.9', 'hy.example.org', [], false]
  ])('on core %s, server %s, xicmp addresses %j: asks for addresses %s', (core, server, ips, expected) => {
    expect(warns(core, server, ips)).toBe(expected);
  });

  it('does not ask for them on an inbound', () => {
    expect(warns('26.11.9', '', [], 'inbound')).toBe(false);
  });
});
