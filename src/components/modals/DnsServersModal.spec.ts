import { shallowMount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import DnsServersModal from '@modal/DnsServersModal.vue';
import { ruleLabel, XrayRoutingRuleObject } from '@/modules/CommonObjects';

const ModalStub = defineComponent({
  name: 'ModalStub',
  setup(_, { slots, expose }) {
    expose({ show: () => undefined, close: () => undefined });
    return () => h('div', slots.default?.());
  }
});

describe('DnsServersModal rule domains', () => {
  const mountModal = () =>
    shallowMount(DnsServersModal, {
      props: { servers: [] },
      global: { stubs: { modal: ModalStub, hint: true, draggable: true, teleport: true }, mocks: { $t: (k: string) => k } }
    }).vm as unknown as { domainHint: (list?: string[]) => string };

  it('shows domains as plain text', () => {
    expect(mountModal().domainHint(['domain:<img src=x onerror=alert(1)>', 'full:a&b.example', 'geosite:"x"'])).toBe(
      'domain:&lt;img src=x onerror=alert(1)&gt;<br/>full:a&amp;b.example<br/>geosite:&quot;x&quot;'
    );
  });

  it('names a rule without a friendly name by its target and lists', () => {
    const rule = Object.assign(new XrayRoutingRuleObject(), { outboundTag: 'direct', domain: ['a', 'b', 'c', 'd'] });
    expect(ruleLabel(rule)).toBe('to direct | dmns: a, b, c … | ips: n/a');
    rule.name = 'Banks';
    expect(ruleLabel(rule)).toBe('Banks');
  });

  it('keeps ordinary domains unchanged', () => {
    expect(mountModal().domainHint(['geosite:google', 'domain:example.com'])).toBe('geosite:google<br/>domain:example.com');
    expect(mountModal().domainHint(undefined)).toBe('');
  });
});
