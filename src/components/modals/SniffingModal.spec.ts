import { mount, shallowMount } from '@vue/test-utils';
import { defineComponent, h, nextTick } from 'vue';
import SniffingModal from '@modal/SniffingModal.vue';
import { XraySniffingObject } from '@/modules/CommonObjects';
import { setCoreVersion } from '@/modules/CoreVersion';

describe('SniffingModal.vue', () => {
  let sniff: XraySniffingObject;
  const closeSpy = jest.fn();
  let onCloseDomains: (() => void) | null = null;
  const TeleportStub = defineComponent({
    name: 'teleport',
    setup(_, { slots }) {
      return () => slots.default?.();
    }
  });

  const ModalStub = defineComponent({
    name: 'modal',
    props: { title: String, width: String },
    setup(_, { slots, expose }) {
      expose({
        show: (cb?: () => void) => {
          onCloseDomains = cb ?? null;
        },
        close: () => {
          if (onCloseDomains) onCloseDomains();
          closeSpy();
        }
      });
      return () => h('div', { 'data-test': 'modal-stub' }, slots.default?.());
    }
  });

  beforeEach(() => {
    sniff = new XraySniffingObject();
    sniff.enabled = true;
    sniff.metadataOnly = false;
    sniff.destOverride = ['http', 'tls'];
    closeSpy.mockClear();
  });

  function mountComponent() {
    return shallowMount(SniffingModal, {
      props: { sniffing: sniff },
      global: {
        stubs: {
          teleport: TeleportStub,
          modal: ModalStub,
          hint: true
        },
        mocks: {
          $t: (key: string, params?: Record<string, any>) => {
            if (key === 'labels.items' && Array.isArray(params) && params.length > 0) {
              return `items: ${params[0]}`;
            }
            return key;
          }
        }
      }
    });
  }
  let wrapper: ReturnType<typeof mountComponent>;

  beforeEach(() => {
    wrapper = mountComponent();
  });
  it('renders exactly one checkbox per destOverride option', () => {
    const boxes = wrapper.findAll('input[id^="destopt-"]');
    expect(boxes).toHaveLength(XraySniffingObject.destOverrideOptions.length);

    const checkedValues = boxes.filter((w) => (w.element as HTMLInputElement).checked).map((w) => (w.element as HTMLInputElement).value);
    expect(checkedValues).toEqual(['http', 'tls']);
  });

  it('watch on metadataOnly clears destOverride', async () => {
    wrapper.vm.sniffing.metadataOnly = true;
    await nextTick();

    expect(wrapper.vm.sniffing.destOverride).toEqual([]);
  });

  it('save() calls modal.close() and emits "save"', async () => {
    const destOpts = wrapper.findAll('input[id^="destopt-"]');
    await destOpts[0].setValue(false);
    const modalWrapper = wrapper.findComponent(ModalStub);
    if (modalWrapper.vm.$.exposed) {
      modalWrapper.vm.$.exposed.close = closeSpy;
    }
    wrapper.vm.save();

    const ev = wrapper.emitted('save')!;
    expect(ev).toHaveLength(1);
    const emittedValue = wrapper.emitted('save')![0][0] as { value: XraySniffingObject };
    expect(emittedValue.value).toHaveProperty('enabled', true);
    expect(emittedValue.value).toHaveProperty('metadataOnly', false);
    expect(emittedValue.value).toHaveProperty('destOverride', ['tls']);
    expect(closeSpy).toHaveBeenCalled();
  });

  it('turn off sniffing"', async () => {
    const sniffRadioOff = wrapper.find('input[id="snifoff"]');
    await sniffRadioOff.setValue(true);

    wrapper.vm.save();

    const ev = wrapper.emitted('save')!;
    expect(ev).toHaveLength(1);
    const emittedValue = wrapper.emitted('save')![0][0] as { value: XraySniffingObject };
    expect(emittedValue.value).toHaveProperty('enabled', false);
    expect(emittedValue.value).toHaveProperty('destOverride', []);
    expect(closeSpy).toHaveBeenCalled();
  });

  it('manage excluded domains list', async () => {
    wrapper.vm.manage_domains_exclude();
    await nextTick();

    const ta = wrapper.find('textarea');
    expect(ta.exists()).toBe(true);
    expect((ta.element as HTMLTextAreaElement).value).toBe('');

    ta.setValue('example.com\ntest.com');
    wrapper.vm.modalDomains.close();
    await nextTick();

    expect(wrapper.vm.sniffing.domainsExcluded).toEqual(['example.com', 'test.com']);

    const badge = wrapper.find('.items-count');
    expect(badge.exists()).toBe(true);
    expect(badge.text()).toBe('items: 2');
  });

  it('manage excluded IPs list', async () => {
    sniff.ipsExcluded = ['10.0.0.0/8'];
    wrapper.vm.manage_ips_exclude();
    await nextTick();
    expect(wrapper.vm.ipsExcludedContent).toBe('10.0.0.0/8');

    wrapper.vm.ipsExcludedContent = ' 10.0.0.0/8 \n\ngeoip:private\r';
    wrapper.vm.modalIps.close();
    expect(wrapper.vm.sniffing.ipsExcluded).toEqual(['10.0.0.0/8', 'geoip:private']);
  });

  it('offers excluded IPs only when the core supports them', async () => {
    const label = 'com.SniffingModal.label_ips_excluded';
    expect(wrapper.text()).toContain(label);
    setCoreVersion('26.3.27');
    await nextTick();
    expect(wrapper.text()).not.toContain(label);
    setCoreVersion('26.4.13');
    await nextTick();
    expect(wrapper.text()).toContain(label);
  });
});
