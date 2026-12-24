import { mount } from '@vue/test-utils';
import Sockopt from './Sockopt.vue';
import { XrayStreamSettingsObject } from '@/modules/CommonObjects';
import { setCoreVersion } from '@/modules/CoreVersion';

jest.mock('@modules/XrayConfig', () => ({ __esModule: true, default: { outbounds: [] } }));

const mountSockopt = (proxyType: string) => {
  const transport = new XrayStreamSettingsObject();
  const wrapper = mount(Sockopt, {
    props: { transport, proxyType },
    global: { mocks: { $t: (key: string) => key }, stubs: { hint: true } }
  });
  return { wrapper, transport };
};

const row = (wrapper: ReturnType<typeof mount>, label: string) => wrapper.findAll('tr').find((r) => r.find('th').exists() && r.find('th').text().includes(label))!;

describe('Sockopt.vue', () => {
  it('writes the TCP keepalive values into the transport as numbers', async () => {
    const { wrapper, transport } = mountSockopt('inbound');

    await row(wrapper, 'com.SockOpt.label_tcp_keepalive_idle').find('input').setValue('300');
    await row(wrapper, 'com.SockOpt.label_tcp_keepalive_interval').find('input').setValue('30');

    expect(transport.sockopt!.tcpKeepAliveIdle).toBe(300);
    expect(transport.sockopt!.tcpKeepAliveInterval).toBe(30);
  });

  it('leaves cleared keepalive fields out of the saved settings', async () => {
    const { wrapper, transport } = mountSockopt('inbound');

    await row(wrapper, 'com.SockOpt.label_tcp_keepalive_idle').find('input').setValue('300');
    await row(wrapper, 'com.SockOpt.label_tcp_keepalive_idle').find('input').setValue('');
    await row(wrapper, 'com.SockOpt.label_tcp_keepalive_interval').find('input').setValue('0');

    expect(transport.sockopt!.normalize()).toBeUndefined();
  });

  it('says keepalive is off by default on an inbound and does not offer negative values', () => {
    const { wrapper } = mountSockopt('inbound');
    const idle = row(wrapper, 'com.SockOpt.label_tcp_keepalive_idle');

    expect(idle.text()).toContain('default: off');
    expect(idle.find('input').attributes('min')).toBe('0');
  });

  it('shows the 45 s outbound default and allows -1 to turn it off', () => {
    const { wrapper } = mountSockopt('outbound');
    const interval = row(wrapper, 'com.SockOpt.label_tcp_keepalive_interval');

    expect(interval.text()).toContain('default: 45 s, -1 = off');
    expect(interval.find('input').attributes('min')).toBe('-1');
  });

  it('accepts an interface name as text and offers the router interfaces', async () => {
    const { wrapper, transport } = mountSockopt('outbound');
    const input = row(wrapper, 'com.SockOpt.label_tproxy_interface').find('input');

    await input.setValue(' wgc4 ');

    expect(transport.sockopt!.normalize()!.interface).toBe('wgc4');
    expect(input.attributes('type')).toBe('text');
    expect(input.attributes('list')).toBe('xrayui-interfaces');
  });

  it('caps both keepalive inputs at the 32767 s Linux limit', () => {
    const { wrapper } = mountSockopt('inbound');

    expect(row(wrapper, 'com.SockOpt.label_tcp_keepalive_idle').find('input').attributes('max')).toBe('32767');
    expect(row(wrapper, 'com.SockOpt.label_tcp_keepalive_interval').find('input').attributes('max')).toBe('32767');
  });

  it('offers IPv6 only on inbounds and Happy Eyeballs only on outbounds', () => {
    const inbound = mountSockopt('inbound').wrapper;
    expect(row(inbound, 'com.SockOpt.label_v6only')).toBeDefined();
    expect(row(inbound, 'com.SockOpt.label_he_delay')).toBeUndefined();
    const outbound = mountSockopt('outbound').wrapper;
    expect(row(outbound, 'com.SockOpt.label_v6only')).toBeUndefined();
    expect(row(outbound, 'com.SockOpt.label_he_delay')).toBeDefined();
  });

  it('shows the other Happy Eyeballs settings once a delay is set', async () => {
    const { wrapper, transport } = mountSockopt('outbound');
    expect(row(wrapper, 'com.SockOpt.label_he_interleave')).toBeUndefined();

    await row(wrapper, 'com.SockOpt.label_he_delay').find('input').setValue('250');
    await row(wrapper, 'com.SockOpt.label_he_ipv6').find('input').setValue(true);
    await row(wrapper, 'com.SockOpt.label_he_interleave').find('input').setValue('2');
    await row(wrapper, 'com.SockOpt.label_he_concurrent').find('input').setValue('3');
    expect(transport.sockopt!.happyEyeballs).toEqual({ tryDelayMs: 250, prioritizeIPv6: true, interleave: 2, maxConcurrentTry: 3 });

    for (const label of ['delay', 'interleave', 'concurrent']) {
      expect(row(wrapper, `com.SockOpt.label_he_${label}`).find('input').attributes('max')).toBe('4294967295');
    }

    await row(wrapper, 'com.SockOpt.label_he_delay').find('input').setValue('');
    expect(row(wrapper, 'com.SockOpt.label_he_interleave')).toBeUndefined();
    expect(transport.sockopt!.normalize()).toBeUndefined();
  });

  it('hides Happy Eyeballs on cores without it', () => {
    setCoreVersion('25.5.16');
    expect(row(mountSockopt('outbound').wrapper, 'com.SockOpt.label_he_delay')).toBeUndefined();
    setCoreVersion('25.6.7');
    expect(row(mountSockopt('outbound').wrapper, 'com.SockOpt.label_he_delay')).toBeDefined();
  });
});
