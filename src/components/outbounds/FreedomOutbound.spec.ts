import { shallowMount } from '@vue/test-utils';
import FreedomOutbound from './FreedomOutbound.vue';
import FreedomFirewall from './FreedomFirewall.vue';
import { XrayProtocol } from '@/modules/CommonObjects';
import { setCoreVersion } from '@/modules/CoreVersion';
import { XrayFreedomOutboundObject, XrayOutboundObject } from '@/modules/OutboundObjects';

describe('FreedomOutbound.vue firewall', () => {
  afterEach(() => setCoreVersion('0.0.0'));

  it.each([
    ['26.4.25', false],
    ['26.5.3', true],
    ['26.12.22', true]
  ])('on core %s is offered: %s', (core, offered) => {
    setCoreVersion(core);
    const proxy = new XrayOutboundObject(XrayProtocol.FREEDOM, new XrayFreedomOutboundObject());
    const form = shallowMount(FreedomOutbound, { props: { proxy }, global: { mocks: { $t: (key: string) => key } } });

    expect(form.findComponent(FreedomFirewall).exists()).toBe(offered);
  });
});
