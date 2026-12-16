jest.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
jest.mock('@modules/Engine', () => ({
  ...jest.requireActual('@modules/Engine'),
  __esModule: true,
  default: { submit: jest.fn(), getWebData: jest.fn(), openText: jest.fn() }
}));

import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import SniLogs from '@main/SniLogs.vue';
import engine from '@modules/Engine';

let closeModal: () => void = () => undefined;

const ModalStub = defineComponent({
  name: 'Modal',
  setup(_, { slots, expose }) {
    expose({ show: (onClose: () => void) => (closeModal = onClose), close: () => undefined });
    return () => h('div', [slots.default?.(), slots.footer?.()]);
  }
});

describe('SniLogs.vue', () => {
  it('drops a log that arrives after the window was closed', async () => {
    (window as any).xray = { router: { devices_online: {} }, server: {} };
    const arrivals: ((value: { data: string }) => void)[] = [];
    (engine.getWebData as jest.Mock).mockImplementation(() => new Promise((resolve) => arrivals.push(resolve)));
    const wrapper = mount(SniLogs, { global: { stubs: { modal: ModalStub }, mocks: { $t: (key: string) => key } } });
    const display = wrapper.find('input[value="com.SniLogs.display"]');
    const line = (domain: string) => ({ data: `10:00:00.000,TCP,192.168.1.2:5000,1.1.1.1:443,${domain}` });

    await display.trigger('click');
    closeModal();
    arrivals[0](line('old.example'));
    await flushPromises();
    await display.trigger('click');
    expect(wrapper.text()).not.toContain('old.example');

    arrivals[1](line('new.example'));
    await flushPromises();
    expect(wrapper.text()).toContain('new.example');
    closeModal();
    wrapper.unmount();
  });
});
