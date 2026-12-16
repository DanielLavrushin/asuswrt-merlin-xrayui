jest.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key, locale: { value: 'en' } }) }));
jest.mock('@modules/Engine', () => ({
  ...jest.requireActual('@modules/Engine'),
  __esModule: true,
  default: { submit: jest.fn(() => Promise.resolve(true)), getWebData: jest.fn() }
}));

import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import TrafficStats from '@main/TrafficStats.vue';
import engine from '@modules/Engine';

let closeModal: () => void = () => undefined;

const ModalStub = defineComponent({
  name: 'Modal',
  setup(_, { slots, expose }) {
    expose({ show: (onClose: () => void) => (closeModal = onClose) });
    return () => h('div', slots.default?.());
  }
});

const MB = 1024 ** 2;
const history = {
  hour: '2026-12-16T22',
  hours: {
    '2026-12-16T21': { outbound: { proxy: [MB, 8 * MB], direct: [MB, 2 * MB] }, user: { alice: [MB, MB] } },
    '2026-12-16T22': { outbound: { proxy: [MB, 4 * MB] } }
  },
  days: { '2026-12-10': { outbound: { old: [MB, 6 * MB] } }, '2026-12-16': { outbound: { proxy: [2 * MB, 12 * MB] } } }
};

const open = async () => {
  const wrapper = mount(TrafficStats, { global: { stubs: { Modal: ModalStub }, mocks: { $t: (key: string) => key } } });
  await wrapper.find('input[value="com.TrafficStats.display"]').trigger('click');
  await flushPromises();
  return wrapper;
};
const button = (wrapper: Awaited<ReturnType<typeof open>>, text: string) => wrapper.findAll('button').find((b) => b.text() === text)!;

describe('TrafficStats.vue', () => {
  beforeEach(() => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    (engine.submit as jest.Mock).mockClear();
    (engine.getWebData as jest.Mock).mockResolvedValue({ data: history });
  });
  afterEach(() => {
    closeModal();
    jest.useRealTimers();
  });

  it('shows the totals of the period and of a selected outbound', async () => {
    const wrapper = await open();
    expect(wrapper.find('.summary').text()).toContain('14 MB');
    expect(wrapper.findAll('tbody tr').map((row) => row.findAll('td').at(-1)?.text())).toEqual(['14 MB', '3 MB']);

    await button(wrapper, 'direct').trigger('click');
    expect(wrapper.find('.summary .when').text()).toBe('com.TrafficStats.period_today, direct');
    expect(wrapper.find('.summary .down').text()).toContain('2 MB');

    await button(wrapper, 'com.TrafficStats.kind_user').trigger('click');
    expect(wrapper.find('.summary .when').text()).toBe('com.TrafficStats.period_today');
    expect(wrapper.findAll('tbody tr')).toHaveLength(1);
  });

  it('shows every outbound in a period where the selected one has no traffic', async () => {
    const wrapper = await open();
    await button(wrapper, 'com.TrafficStats.period_7d').trigger('click');
    await button(wrapper, 'old').trigger('click');
    expect(wrapper.find('.summary .when').text()).toBe('com.TrafficStats.period_7d, old');

    await button(wrapper, 'com.TrafficStats.period_today').trigger('click');
    expect(wrapper.find('.summary .when').text()).toBe('com.TrafficStats.period_today');
    expect(wrapper.find('.summary .down').text()).toContain('14 MB');
  });

  it('opens with the totals of the period after it was closed over a bar', async () => {
    const wrapper = await open();
    await wrapper.findAll('.slot')[21].trigger('mouseenter');
    closeModal();
    await wrapper.find('input[value="com.TrafficStats.display"]').trigger('click');
    expect(wrapper.find('.summary .when').text()).toBe('com.TrafficStats.period_today');
  });

  it('reads out one hour with the pointer and with the arrow keys', async () => {
    const wrapper = await open();
    await wrapper.findAll('.slot')[21].trigger('mouseenter');
    expect(wrapper.find('.summary .when').text()).toBe('Dec 16, 21:00 - 21:59');
    expect(wrapper.find('.summary .down').text()).toContain('10 MB');

    await wrapper.find('.plot').trigger('keydown.right');
    expect(wrapper.find('.summary .when').text()).toBe('Dec 16, 22:00 - 22:59');
    expect(wrapper.find('.summary .down').text()).toContain('4 MB');

    await wrapper.find('.plot').trigger('mouseleave');
    expect(wrapper.find('.summary .when').text()).toBe('com.TrafficStats.period_today');
  });

  it('shows a message instead of a chart while nothing is stored', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    (engine.getWebData as jest.Mock).mockRejectedValue({ response: { status: 404 } });
    const wrapper = await open();
    expect(wrapper.find('.empty').exists()).toBe(true);
    expect(wrapper.find('.chart').exists()).toBe(false);
  });

  it('asks the router only while the window is open', async () => {
    await open();
    await jest.advanceTimersByTimeAsync(10000);
    expect(engine.submit).toHaveBeenCalledTimes(2);
    closeModal();
    await jest.advanceTimersByTimeAsync(60000);
    expect(engine.submit).toHaveBeenCalledTimes(2);
  });
});
