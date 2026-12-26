import { mount } from '@vue/test-utils';
import { ref } from 'vue';
import { XrayOutboundObject, XrayVmessOutboundObject } from '@/modules/OutboundObjects';
import { XrayRoutingObject } from '@/modules/CommonObjects';
import xrayConfig from '@/modules/XrayConfig';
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

  describe('skip check', () => {
    afterEach(() => {
      xrayConfig.routing = new XrayRoutingObject();
    });

    const open = (fields: Record<string, unknown>, balancers: unknown[] = [], check_connection = true) => {
      xrayConfig.routing = Object.assign(new XrayRoutingObject(), { balancers });
      const proxy = Object.assign(new XrayOutboundObject<XrayVmessOutboundObject>(), { tag: 'lan-tv', protocol: 'freedom', ...fields });
      const form = document.body.appendChild(document.createElement('div'));
      form.className = 'formfontdesc';
      const wrapper = mount(OutboundCommon, {
        attachTo: form,
        props: { proxy },
        global: { provide: { uiResponse: ref({ xray: { check_connection } }) }, mocks: { $t: (key: string) => key }, stubs: { hint: true } }
      });
      return { wrapper, proxy, box: () => wrapper.find<HTMLInputElement>('input.skip-check') };
    };
    const leastPing = { tag: 'fast', selector: ['lan'], strategy: { type: 'leastPing' } };

    it('sets the option on a free outbound and is absent on a blackhole', async () => {
      const { box, wrapper } = open({});
      expect(box().element.disabled).toBe(false);
      await box().setValue(true);
      expect((wrapper.vm as unknown as { proxy: { skipCheck?: boolean } }).proxy.skipCheck).toBe(true);
      expect(open({ protocol: 'blackhole' }).box().exists()).toBe(false);
    });

    it('warns about the balancers and the pool that need the check only when it is on', async () => {
      const { box, wrapper } = open({ subPool: { enabled: true } }, [leastPing]);
      expect(box().element.disabled).toBe(false);
      expect(wrapper.text()).not.toContain('warn_skip_check');
      await box().setValue(true);
      expect(wrapper.text()).toContain('warn_skip_check_balancer');
      expect(wrapper.text()).toContain('warn_skip_check_pool');
      expect(open({ tag: 'other', skipCheck: true }, [leastPing]).wrapper.text()).not.toContain('warn_skip_check');
    });

    it('does not warn while the connection check is off, when balancers probe their outbounds anyway', () => {
      const { wrapper } = open({ skipCheck: true, subPool: { enabled: true } }, [leastPing], false);
      expect(wrapper.text()).toContain('label_skip_check');
      expect(wrapper.text()).not.toContain('warn_skip_check');
    });
  });
});
