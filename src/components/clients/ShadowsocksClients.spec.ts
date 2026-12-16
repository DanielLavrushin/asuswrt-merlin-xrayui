import { mount } from '@vue/test-utils';
import { nextTick, reactive } from 'vue';
import { XrayShadowsocksClientObject } from '@/modules/ClientsObjects';
import { setCoreVersion } from '@/modules/CoreVersion';
import ShadowsocksClients from './ShadowsocksClients.vue';

const build = (method: string, clients: XrayShadowsocksClientObject[] = []) => {
  const proxy = reactive({ tag: 'ss-in', settings: { method } });
  const wrapper = mount(ShadowsocksClients, { props: { clients, proxy }, global: { mocks: { $t: (key: string) => key }, stubs: { Qr: true } } });
  const vm = wrapper.vm as unknown as { newClient: XrayShadowsocksClientObject; regenerate: () => void; addClient: () => void };
  return { clients, proxy, vm, keyBytes: () => atob(vm.newClient.password).length };
};

describe('ShadowsocksClients', () => {
  let alertSpy: jest.SpyInstance;
  beforeEach(() => (alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => undefined)));
  afterEach(() => {
    alertSpy.mockRestore();
    setCoreVersion('0.0.0');
  });

  it('offers a key of the length the encryption method of the inbound needs', async () => {
    const { proxy, vm, keyBytes } = build('2022-blake3-aes-128-gcm');
    expect(keyBytes()).toBe(16);

    proxy.settings.method = '2022-blake3-aes-256-gcm';
    await nextTick();
    expect(keyBytes()).toBe(32);

    proxy.settings.method = '2022-blake3-aes-128-gcm';
    await nextTick();
    vm.regenerate();
    expect(keyBytes()).toBe(16);
  });

  const addTwo = (method: string, existing: XrayShadowsocksClientObject[] = []) => {
    const { clients, vm } = build(method, existing);
    ['Phone', 'phone'].forEach((email) => {
      vm.newClient.email = email;
      vm.addClient();
    });
    return clients.length;
  };

  it('refuses a second client with the same email on a Shadowsocks 2022 inbound', () => {
    expect(addTwo('2022-blake3-aes-128-gcm')).toBe(1);
    expect(alertSpy).toHaveBeenCalledWith('com.ApplyChecks.error_ss2022_duplicate_email');
  });

  it('allows it with other encryption methods, as Xray does', () => {
    expect(addTwo('aes-256-gcm')).toBe(2);
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('allows it on cores before 26.9.30, as Xray does', () => {
    setCoreVersion('26.9.9');
    expect(addTwo('2022-blake3-aes-128-gcm')).toBe(2);
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('allows it for relay destinations, as Xray does', () => {
    const destination = Object.assign(new XrayShadowsocksClientObject(), { email: 'phone', address: '203.0.113.1', port: 8388 });
    expect(addTwo('2022-blake3-aes-128-gcm', [destination])).toBe(3);
    expect(alertSpy).not.toHaveBeenCalled();
  });
});
