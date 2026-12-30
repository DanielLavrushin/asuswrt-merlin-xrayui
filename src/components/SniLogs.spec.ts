jest.mock('axios', () => ({ get: jest.fn() }));
jest.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string, args: string[] = []) => [key, ...args].join(' ') }) }));
jest.mock('@/modules/Engine', () => ({
  ...jest.requireActual('@/modules/Engine'),
  __esModule: true,
  default: { submit: jest.fn().mockResolvedValue(true) }
}));
jest.mock('@/modules/XrayConfig', () => ({ __esModule: true, default: { outbounds: [], routing: { rules: [] } } }));

import axios from 'axios';
import { flushPromises, mount, VueWrapper } from '@vue/test-utils';
import SniLogs from '@main/SniLogs.vue';
import engine from '@/modules/Engine';
import xrayConfig from '@/modules/XrayConfig';
import { XrayRoutingRuleObject } from '@/modules/CommonObjects';

const LOG = [
  '10:00:01.100,TCP,192.168.1.10:5000,203.0.113.1:443,mail.example',
  '10:00:02.100,UDP,192.168.1.20:5001,203.0.113.2:443,video.example',
  '10:00:03.100,TCP,192.168.1.20:5002,203.0.113.2:443,video.example',
  'B4SNI version: 1.0',
  '10:00:04.100,TCP,2001:db8::5:5003,2001:db8::9:443,video.example'
].join('\n');

const names: Record<string, string> = { '192.168.1.10': 'laptop', '192.168.1.20': 'tv', '2001:db8::5': 'phone' };

describe('SniLogs.vue', () => {
  const submit = engine.submit as jest.Mock;
  const get = axios.get as jest.Mock;
  let wrapper: VueWrapper<any>;

  const open = (props = {}) => {
    wrapper = mount(SniLogs, {
      props: {
        content: LOG,
        state: 'ready',
        deviceName: (ip: string) => names[ip],
        search: '',
        running: false,
        'onUpdate:search': (search: string) => wrapper.setProps({ search }),
        'onUpdate:running': (running: boolean) => wrapper.setProps({ running }),
        ...props
      },
      global: { mocks: { $t: (key: string, args: string[] = []) => [key, ...args].join(' ') } }
    });
    return wrapper;
  };
  const rows = () => wrapper.findAll('tbody tr').map((row) =>
      row
        .findAll('td')
        .map((cell) => cell.text().replace(/\s+/g, ' '))
        .join(' ')
        .trim()
    );
  const show = (view: string) => wrapper.findAll('.log-switch button')[['by_device', 'by_domain', 'live'].indexOf(view)].trigger('click');

  beforeEach(() => {
    jest.useFakeTimers();
    submit.mockClear();
    get.mockReset();
    (window as any).xray = { server: { b4sni_isRunning: false } };
    xrayConfig.outbounds = [{ tag: 'proxy', isSystem: () => false }] as any;
    xrayConfig.routing!.rules = [];
  });
  afterEach(() => {
    wrapper.unmount();
    jest.useRealTimers();
  });

  it('groups connections by device and by domain and lists them newest first in local time', async () => {
    open();
    expect(rows()).toEqual([expect.stringContaining('tv 192.168.1.20'), expect.stringContaining('phone 2001:db8::5'), expect.stringContaining('laptop 192.168.1.10')]);
    await wrapper.find('.toggle-device').trigger('click');
    expect(rows()[1]).toMatch(/^video\.example 2 TCPUDP/);

    await show('by_domain');
    expect(rows()[0]).toMatch(/^video\.example 3 TCPUDP phone \(1\)tv \(2\)/);

    await show('live');
    const local = new Date(`${new Date().toISOString().slice(0, 10)}T10:00:04Z`).toTimeString().slice(0, 8);
    expect(rows()).toHaveLength(4);
    expect(rows()[0]).toBe(`${local} phone 2001:db8::5 TCP video.example:443 2001:db8::9`);
  });

  it('applies one search to every view', async () => {
    open({ search: 'TV video' });
    expect(rows()).toHaveLength(1);
    expect(wrapper.find('.log-count').text()).toBe('com.Logs.shown 2 4');
    await show('live');
    expect(rows()).toHaveLength(2);
    await show('by_domain');
    expect(rows()[0]).toMatch(/^video\.example 2 /);

    await wrapper.find('input[type="search"]').setValue('nothing');
    expect(wrapper.text()).toContain('com.Logs.no_match');
    await wrapper.find('input.clear-filters').trigger('click');
    expect(rows()).toHaveLength(2);
  });

  it('keeps the selection when the log is refreshed and adds all of it to one new rule', async () => {
    open();
    await show('by_domain');
    await wrapper.find('thead input[type="checkbox"]').setValue(true);
    await wrapper.setProps({ content: `${LOG}\n10:00:05.100,TCP,192.168.1.10:5004,203.0.113.3:443,new.example` });
    expect(wrapper.find('.sni-selected').text()).toContain('com.SniLogs.selected 2');

    await wrapper.find('.sni-selected input').trigger('click');
    const popover = () => document.querySelector('.rule-popover')!;
    const name = popover().querySelector<HTMLInputElement>('input[type="text"]')!;
    name.value = 'media';
    name.dispatchEvent(new Event('input'));
    await flushPromises();
    popover().querySelector<HTMLInputElement>('input.confirm-rule')!.click();
    await flushPromises();

    expect(xrayConfig.routing!.rules).toHaveLength(1);
    expect(xrayConfig.routing!.rules![0]).toMatchObject({ name: 'media', outboundTag: 'proxy', domain: ['domain:video.example', 'domain:mail.example'] });
    expect(wrapper.find('.sni-selected').exists()).toBe(false);
    jest.advanceTimersByTime(1200);
    await flushPromises();
    expect(popover()).toBeNull();
  });

  it('adds a domain to an existing rule once', async () => {
    const rule = Object.assign(new XrayRoutingRuleObject(), { name: 'media', idx: 0, outboundTag: 'proxy', domain: ['domain:video.example'] });
    xrayConfig.routing!.rules = [rule];
    open();
    await show('by_domain');
    for (const button of wrapper.findAll('input.add-rule')) {
      await button.trigger('click');
      document.querySelector<HTMLInputElement>('.rule-popover input.confirm-rule')!.click();
      await flushPromises();
    }
    expect(rule.domain).toEqual(['domain:video.example', 'domain:mail.example']);
  });

  it('numbers unnamed rules as the rules window does', async () => {
    const rule = (idx: number, name?: string) => Object.assign(new XrayRoutingRuleObject(), { idx, name, outboundTag: 'proxy' });
    xrayConfig.routing!.rules = [rule(0, 'sys:metrics'), rule(1), rule(3)];
    xrayConfig.routing!.disabled_rules = [rule(2, 'off')];
    open();
    await show('by_domain');
    await wrapper.find('input.add-rule').trigger('click');
    await flushPromises();
    const options = Array.from(document.querySelectorAll('.rule-popover .rule-option')).map((option) => option.textContent);
    expect(options.filter((text) => text?.includes('Rule #'))).toEqual([expect.stringContaining('Rule #1'), expect.stringContaining('Rule #3')]);
    expect(options.join()).not.toContain('off');
    jest.advanceTimersByTime(1); // Vue skips the popover's click.stop for a click in the millisecond it was rendered
    document.querySelector<HTMLInputElement>('.rule-popover input.confirm-rule')!.click();
    await flushPromises();
    expect(document.querySelector('.rule-popover')!.textContent).toContain('com.SniLogs.added_to_rule Rule #1');
    xrayConfig.routing!.disabled_rules = undefined;
  });

  it('starts the capture without reloading the page and reads the real state back', async () => {
    const page = (pid: string) => ({ data: `b4sni_isRunning: parseInt('${pid}') > 0` });
    get.mockResolvedValueOnce(page('')).mockResolvedValueOnce(page('4321'));
    open({ content: '' });
    expect(wrapper.text()).toContain('com.SniLogs.empty_stopped');

    await wrapper.find('input.toggle-capture').trigger('click');
    await jest.advanceTimersByTimeAsync(1000);
    expect(submit).toHaveBeenCalledWith('xrayui_b4sni_start');
    expect(get).toHaveBeenCalledTimes(2);
    expect(wrapper.text()).toContain('com.SniLogs.running');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(window.xray.server.b4sni_isRunning).toBe(true);
    expect(wrapper.emitted('reload')).toHaveLength(1);
  });

  it('says when the capture did not start', async () => {
    get.mockResolvedValue({ data: "b4sni_isRunning: parseInt('') > 0" });
    open();
    await wrapper.find('input.toggle-capture').trigger('click');
    await jest.advanceTimersByTimeAsync(15000);
    expect(wrapper.find('[role="alert"]').text()).toBe('com.SniLogs.switch_failed');
    expect(wrapper.text()).toContain('com.SniLogs.stopped');
    expect(wrapper.text()).toContain('com.SniLogs.earlier');
  });
});
