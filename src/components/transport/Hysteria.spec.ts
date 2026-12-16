import { mount } from '@vue/test-utils';
import { plainToInstance } from 'class-transformer';
import { setCoreVersion } from '@/modules/CoreVersion';
import { XrayStreamSettingsObject } from '@/modules/CommonObjects';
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

describe('Hysteria.vue', () => {
  afterEach(() => setCoreVersion('0.0.0'));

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
