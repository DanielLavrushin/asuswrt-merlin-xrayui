import { mount } from '@vue/test-utils';
import { ref } from 'vue';
import { XrayOutboundObject, XrayVmessOutboundObject } from '@/modules/OutboundObjects';
import OutboundCommon from './OutboundCommon.vue';

jest.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));

describe('OutboundCommon.vue', () => {
  it('offers only the VMess servers of a subscription that the backend can read', () => {
    const readable = `vmess://${btoa(JSON.stringify({ ps: 'readable', add: 'a.example.com', port: 443, id: 'id', net: 'tcp' }))}`;
    const proxy = new XrayOutboundObject<XrayVmessOutboundObject>();
    proxy.protocol = 'vmess';
    const form = document.body.appendChild(document.createElement('div'));
    form.className = 'formfontdesc';
    const wrapper = mount(OutboundCommon, {
      attachTo: form,
      props: { proxy },
      global: {
        provide: { uiResponse: ref({ xray: { subscriptions: { protocols: { vmess: [readable, 'vmess://id@b.example.com:443?type=tcp#uri'] } } } }) },
        mocks: { $t: (key: string) => key },
        stubs: { hint: true }
      }
    });

    expect(wrapper.findAll('.subscription-list option').map((option) => option.text())).toEqual(['readable']);
  });
});
