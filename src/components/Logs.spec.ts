jest.mock('axios', () => ({ get: jest.fn() }));
jest.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));
jest.mock('@/modules/Engine', () => {
  const actual = jest.requireActual('@/modules/Engine');
  return {
    ...actual,
    __esModule: true,
    default: { submit: jest.fn().mockResolvedValue(undefined), openText: jest.fn(), getWebData: jest.fn() }
  };
});

import axios from 'axios';
import { flushPromises, mount, VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import Logs from '@main/Logs.vue';
import engine from '@/modules/Engine';

let closeModal: () => void = () => undefined;

const ModalStub = defineComponent({
  name: 'Modal',
  setup(_, { slots, expose }) {
    expose({ show: (onClose: () => void) => (closeModal = onClose), close: () => undefined });
    return () => h('div', [slots.default?.(), slots.footer?.()]);
  }
});

describe('Logs.vue', () => {
  const get = axios.get as jest.Mock;

  beforeEach(() => {
    jest.useFakeTimers();
    get.mockReset();
    (engine.openText as jest.Mock).mockReset();
    (window as any).xray = { router: { devices_online: {} }, server: { b4sni_isRunning: false } };
  });
  afterEach(() => jest.useRealTimers());

  const open = async (logs = {}) => {
    const wrapper = mount(Logs, {
      props: { logs: { access: '/opt/share/xrayui/logs/xray_access.log', error: '/opt/share/xrayui/logs/xray_error.log', ...logs } as any },
      global: { stubs: { modal: ModalStub }, mocks: { $t: (key: string) => key } }
    });
    await wrapper.find('.actions input[type="button"]').trigger('click');
    await flushPromises();
    jest.advanceTimersByTime(2000);
    await flushPromises();
    return wrapper;
  };
  const showErrorLog = (wrapper: VueWrapper) => wrapper.findAll('.log-tabs button')[1].trigger('click');

  it('reads the log excerpts from their login-protected raw names as text', async () => {
    get.mockResolvedValue({ data: 'line' });
    const wrapper = await open();

    expect(get).toHaveBeenCalledWith('/ext/xrayui/xray_access_partial.cab', { responseType: 'text', timeout: 10000, headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } });
    await showErrorLog(wrapper);
    await jest.advanceTimersByTimeAsync(3000);
    expect(get).toHaveBeenLastCalledWith('/ext/xrayui/xray_error_partial.cab', expect.anything());
  });

  it('opens the shown log as plain text and never the other file', async () => {
    get.mockResolvedValueOnce({ data: 'access line' });
    const wrapper = await open();

    await wrapper.find('input.raw').trigger('click');
    expect(engine.openText).toHaveBeenLastCalledWith('access line');

    get.mockResolvedValueOnce({ data: '' });
    await showErrorLog(wrapper);
    await wrapper.find('input.raw').trigger('click');
    expect(engine.openText).toHaveBeenLastCalledWith('');
  });

  it('keeps the viewer working when a refresh fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    get.mockRejectedValue(new Error('offline'));
    const wrapper = await open();

    expect(wrapper.find('input.raw').exists()).toBe(true);
  });

  it('asks for the next excerpt only after the previous one arrived and stops when closed', async () => {
    const submit = engine.submit as jest.Mock;
    let arrive: (value: { data: string }) => void = () => undefined;
    get.mockImplementation(() => new Promise((resolve) => (arrive = resolve)));
    submit.mockClear();
    const wrapper = await open();

    await jest.advanceTimersByTimeAsync(60000);
    expect(submit).toHaveBeenCalledTimes(1);

    arrive({ data: 'first' });
    await jest.advanceTimersByTimeAsync(3000);
    expect(submit).toHaveBeenCalledTimes(2);

    closeModal();
    arrive({ data: 'late' });
    await jest.advanceTimersByTimeAsync(60000);
    expect(submit).toHaveBeenCalledTimes(2);
    await wrapper.find('input.raw').trigger('click');
    expect(engine.openText).toHaveBeenLastCalledWith('');
  });

  const ACCESS_LOG = [
    '2026/12/16 10:00:01.000001 from 192.168.1.10:5000 accepted tcp:kino.example{{203.0.113.7}}:443 [all-in -> proxy-swiss] email: kid',
    '2026/12/16 10:00:02.000001 from 192.168.1.10:5001 accepted udp:ssl.example.com:443 [all-in >> direct]',
    '2026/12/16 10:00:03.000001 from [fd00::5]:5002 accepted tcp:ads.example:443 [lan-in -> block-ads]',
    '2026/12/16 10:00:04.000001 UDP:1.1.1.1:53 got answer: dns.example. -> [203.0.113.9] 12.5ms',
    '2026/12/16 10:00:05.000001 from 198.51.100.4:4000 rejected  proxy/vless/encoding: invalid request version',
    'a line Xray wrote in another format',
    ''
  ].join('\n');
  const rows = (wrapper: VueWrapper) => wrapper.findAll('tbody tr').map((row) => row.text().replace(/\s+/g, ' '));

  it('shows the newest entry first, with device names, addresses and how the outbound was chosen', async () => {
    (window as any).xray.router.devices_online = { a: { ip: '192.168.1.10', name: 'host', nickName: "kid's pc" } };
    get.mockResolvedValue({ data: ACCESS_LOG });
    const shown = rows(await open());

    expect(shown).toHaveLength(6);
    expect(shown[0]).toBe('a line Xray wrote in another format');
    expect(shown[1]).toMatch(/:00:05from 198\.51\.100\.4:4000 rejected/);
    expect(shown[2]).toContain('dns.example. 203.0.113.9');
    expect(shown[2]).toContain('12.5 ms');
    expect(shown[3]).toContain('fd00::5');
    expect(shown[4]).toContain('direct com.Logs.default');
    expect(shown[5]).toContain("kid's pc 192.168.1.10 kid");
    expect(shown[5]).toContain('kino.example:443 203.0.113.7');
    expect(shown[5]).toContain('proxy-swiss com.Logs.rule');
  });

  it('narrows every kind of row by text and by the values present in the log', async () => {
    get.mockResolvedValue({ data: ACCESS_LOG });
    const wrapper = await open();
    const search = wrapper.find('input[type="search"]');

    await search.setValue('DNS.example');
    expect(rows(wrapper)).toEqual([expect.stringContaining('dns.example.')]);
    await search.setValue('another format');
    expect(rows(wrapper)).toEqual(['a line Xray wrote in another format']);
    await search.setValue('192.168.1.10 203.0.113.7:443');
    expect(rows(wrapper)).toEqual([expect.stringContaining('kino.example')]);
    await search.setValue('nothing like this');
    expect(wrapper.text()).toContain('com.Logs.no_match');

    await wrapper.find('input.clear-filters').trigger('click');
    expect(rows(wrapper)).toHaveLength(6);
    expect(wrapper.findAll('select.outbound option').map((option) => option.text())).toEqual(['com.Logs.all_outbound', 'block-ads', 'direct', 'proxy-swiss']);
    await wrapper.find('select.outbound').setValue('block-ads');
    expect(rows(wrapper)).toEqual([expect.stringContaining('ads.example')]);
  });

  it('limits the error log to a level and the more severe ones', async () => {
    get.mockResolvedValueOnce({ data: ACCESS_LOG });
    const wrapper = await open();
    get.mockResolvedValue({
      data: ['Debug', 'Info', 'Warning', 'Error'].map((level) => `2026/12/16 10:00:01.000001 [${level}] [42] app/dispatcher: <b>${level} text</b>`).join('\n')
    });
    await showErrorLog(wrapper);
    await flushPromises();

    expect(rows(wrapper)).toHaveLength(4);
    expect(wrapper.find('td.message b').exists()).toBe(false);
    const levels = wrapper.findAll('.log-switch button');
    expect(levels.map((level) => level.find('b').text())).toEqual(['4', '3', '2', '1']);
    await levels[2].trigger('click');
    expect(rows(wrapper)).toEqual([expect.stringContaining('Error text'), expect.stringContaining('Warning text')]);
  });

  it('follows one connection through the error log, without repeats and metrics requests', async () => {
    (window as any).xray.router.devices_online = { a: { ip: '192.168.1.10', name: 'laptop' }, b: { ip: '192.168.1.100', name: 'tv' }, c: { ip6: '2001:db8::1', name: 'phone' } };
    get.mockResolvedValueOnce({ data: '' });
    const wrapper = await open();
    get.mockResolvedValue({
      data: [
        '10:00:01.000001 [Debug] [42] proxy/dokodemo: processing connection from: 192.168.1.100:5000',
        '10:00:01.000002 [Info] [42] app/dispatcher: taking detour [proxy] for [tcp:kino.example:443]',
        '10:00:02.000001 [Debug] transport/internet/udp: UDP original destination: udp:203.0.113.4:443',
        '10:00:02.500001 [Debug] transport/internet/udp: UDP original destination: udp:203.0.113.5:443',
        '10:00:03.000001 [Debug] transport/internet/udp: UDP original destination: udp:203.0.113.4:443',
        '10:00:04.000001 [Debug] transport/internet/udp: UDP original destination: udp:203.0.113.4:443',
        '10:00:04.500001 [Info] [43] proxy/dokodemo: received request for [2001:db8::1]:5002',
        '10:00:05.000001 [Info] [77] proxy/dokodemo: received request for 127.0.0.1:5001',
        '10:00:05.000002 [Info] [77] app/dispatcher: taking detour [sys:metrics_out] for [tcp:127.0.0.1:10086]',
        '10:00:06.000001 [Error] [42] app/proxyman/outbound: failed to process outbound traffic > common/retry: all retry attempts failed'
      ]
        .map((line) => `2026/12/16 ${line}`)
        .join('\n')
    });
    await showErrorLog(wrapper);
    await flushPromises();

    const shown = rows(wrapper);
    expect(shown).toHaveLength(6);
    expect(shown[0]).toContain('42 tv');
    expect(wrapper.findAll('tbody tr')[0].findAll('.message div').map((part) => part.text())).toEqual([
      'failed to process outbound traffic',
      'common/retry: all retry attempts failed'
    ]);
    expect(shown[1]).toContain('43 phone');
    expect(shown[2]).toMatch(/:00:04.*udp:203\.0\.113\.4:443 ×3$/);

    await wrapper.findAll('.log-switch button')[3].trigger('click');
    expect(rows(wrapper)).toHaveLength(1);
    await wrapper.find('button.connection').trigger('click');
    expect(rows(wrapper)).toHaveLength(3);
    await wrapper.find('input[type="search"]').setValue('TV');
    expect(rows(wrapper)).toHaveLength(3);
  });

  it('keeps the entries and leaves the router alone while paused, and still switches logs', async () => {
    const submit = engine.submit as jest.Mock;
    get.mockResolvedValue({ data: ACCESS_LOG });
    const wrapper = await open();
    submit.mockClear();
    get.mockClear();

    await wrapper.find('input.toggle-follow').trigger('click');
    await jest.advanceTimersByTimeAsync(60000);
    expect(submit).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(rows(wrapper)).toHaveLength(6);

    get.mockResolvedValue({ data: 'error line' });
    await showErrorLog(wrapper);
    await flushPromises();
    expect(rows(wrapper)).toEqual(['error line']);

    await wrapper.find('input.toggle-follow').trigger('click');
    await jest.advanceTimersByTimeAsync(3000);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('drops an excerpt that arrives after the pause', async () => {
    get.mockResolvedValueOnce({ data: ACCESS_LOG });
    const wrapper = await open();
    let arrive: (value: { data: string }) => void = () => undefined;
    get.mockImplementationOnce(() => new Promise((resolve) => (arrive = resolve)));
    await jest.advanceTimersByTimeAsync(3000);
    expect(get).toHaveBeenCalledTimes(2);

    await wrapper.find('input.toggle-follow').trigger('click');
    arrive({ data: 'late line' });
    await flushPromises();
    expect(rows(wrapper)).toHaveLength(6);
  });

  it('tells loading, an empty log and a failed request apart', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    let answer: (value: { data: string }) => void = () => undefined;
    get.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const wrapper = await open();
    expect(wrapper.text()).toContain('com.Logs.loading');

    answer({ data: '\n' });
    await flushPromises();
    expect(wrapper.text()).toContain('com.Logs.empty');

    get.mockRejectedValue(new Error('offline'));
    await jest.advanceTimersByTimeAsync(3000);
    expect(wrapper.find('[role="alert"]').exists()).toBe(true);

    get.mockResolvedValue({ data: ACCESS_LOG });
    await jest.advanceTimersByTimeAsync(3000);
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(rows(wrapper)).toHaveLength(6);
  });

  it('opens the error log when the access log is off', async () => {
    get.mockResolvedValue({ data: 'error line' });
    const wrapper = await open({ access: 'none' });

    expect(get).toHaveBeenLastCalledWith('/ext/xrayui/xray_error_partial.cab', expect.anything());

    get.mockClear();
    await wrapper.findAll('.log-tabs button')[0].trigger('click');
    await jest.advanceTimersByTimeAsync(10000);
    expect(wrapper.text()).toContain('com.Logs.off');
    expect(wrapper.find('input.toggle-follow').exists()).toBe(false);
    expect(get).not.toHaveBeenCalled();
  });

  describe('SNI tab', () => {
    const submit = engine.submit as jest.Mock;
    const getWebData = engine.getWebData as jest.Mock;
    const showSni = (wrapper: VueWrapper) => wrapper.findAll('.log-tabs button')[2].trigger('click');
    const line = (domain: string) => ({ data: `10:00:00.000,TCP,192.168.1.2:5000,203.0.113.1:443,${domain}` });

    beforeEach(() => {
      getWebData.mockReset();
      window.xray.server.b4sni_isRunning = true;
    });

    it('opens first when both Xray logs are off and never asks for them', async () => {
      submit.mockClear();
      getWebData.mockResolvedValue(line('first.example'));
      const wrapper = await open({ access: 'none', error: undefined });
      expect(wrapper.find('.log-tabs button.active').text()).toBe('com.Logs.sni');
      expect(wrapper.text()).toContain('first.example');

      getWebData.mockResolvedValue(line('second.example'));
      await jest.advanceTimersByTimeAsync(3000);
      expect(wrapper.text()).toContain('second.example');
      expect(submit).not.toHaveBeenCalled();
      expect(get).not.toHaveBeenCalled();
    });

    it('stops refreshing while paused and drops a log that arrives after closing', async () => {
      get.mockResolvedValue({ data: ACCESS_LOG });
      getWebData.mockResolvedValue(line('first.example'));
      const wrapper = await open();
      await showSni(wrapper);
      await flushPromises();
      await wrapper.find('input.toggle-follow').trigger('click');
      await jest.advanceTimersByTimeAsync(10000);
      getWebData.mockClear();
      await jest.advanceTimersByTimeAsync(10000);
      expect(getWebData).not.toHaveBeenCalled();

      let arrive: (value: { data: string }) => void = () => undefined;
      getWebData.mockImplementation(() => new Promise((resolve) => (arrive = resolve)));
      await wrapper.find('input.toggle-follow').trigger('click');
      await jest.advanceTimersByTimeAsync(3000);
      expect(getWebData).toHaveBeenCalledTimes(1);
      closeModal();
      arrive(line('late.example'));
      await flushPromises();
      expect(wrapper.text()).not.toContain('late.example');
    });

    it('shows a log that does not exist yet as empty and reads it once while the capture is stopped', async () => {
      window.xray.server.b4sni_isRunning = false;
      getWebData.mockRejectedValue({ response: { status: 404 } });
      const wrapper = await open({ access: 'none', error: 'none' });
      expect(wrapper.find('[role="alert"]').exists()).toBe(false);
      expect(wrapper.text()).toContain('com.SniLogs.empty_stopped');
      await jest.advanceTimersByTimeAsync(10000);
      expect(getWebData).toHaveBeenCalledTimes(1);
      expect(wrapper.find('input.toggle-follow').exists()).toBe(false);
    });

    it('loads an Xray log that was left before it arrived, even when paused meanwhile', async () => {
      get.mockResolvedValue({ data: ACCESS_LOG });
      getWebData.mockResolvedValue(line('first.example'));
      const wrapper = mount(Logs, {
        props: { logs: { access: '/a.log', error: 'none' } as any },
        global: { stubs: { modal: ModalStub }, mocks: { $t: (key: string) => key } }
      });
      await wrapper.find('.actions input[type="button"]').trigger('click');
      await showSni(wrapper);
      await flushPromises();
      await wrapper.find('input.toggle-follow').trigger('click');
      await wrapper.findAll('.log-tabs button')[0].trigger('click');
      await jest.advanceTimersByTimeAsync(10000);
      expect(rows(wrapper)).toHaveLength(6);
    });
  });
});
