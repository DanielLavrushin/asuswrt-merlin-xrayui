import 'reflect-metadata';
import { mount } from '@vue/test-utils';
import { defineComponent, nextTick } from 'vue';
import QrCodeClient from './QrCodeClient.vue';
import engine from '@/modules/Engine';

jest.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }));

const WAN_IP = '203.0.113.7';
const ModalStub = defineComponent({ name: 'Modal', setup: () => ({ show: jest.fn() }), template: '<div><slot /></div>' });

const mountWindow = (settings: object = { decryption: 'none' }, transport: object = { network: 'tcp' }, stubs: object = { QrcodeVue: true }) => {
  const proxy = { protocol: 'vless', port: 443, tag: 'my-inbound', settings, streamSettings: { ...transport, security: 'reality', realitySettings: { serverNames: ['a.example'] } } };
  const wrapper = mount(QrCodeClient as any, {
    props: { proxy, client: { id: 'my-id' } },
    global: { mocks: { $t: (key: string) => key }, stubs: { modal: ModalStub, ...stubs } }
  });
  const vm = wrapper.vm as unknown as { showQrCode: () => void; customAddress: string; link: string; downloadConfig: () => void };
  vm.showQrCode();
  return { wrapper, vm };
};
const open = (...args: Parameters<typeof mountWindow>) => mountWindow(...args).vm;

describe('QrCodeClient', () => {
  beforeEach(() => {
    engine.deleteCookie('xrayui_share_address');
    window.xray = { router: { wan_ip: WAN_IP } } as any;
  });

  it('remembers a changed server address for every client', async () => {
    const vm = open();
    expect(vm.customAddress).toBe(WAN_IP);

    vm.customAddress = 'home.example.com';
    await nextTick();

    expect(open().link).toContain('@home.example.com:443');
  });

  it.each([['an empty address', ''], ['the WAN address', WAN_IP]])('follows the WAN address again after %s is entered', async (_label, value) => {
    const vm = open();
    vm.customAddress = 'home.example.com';
    await nextTick();
    vm.customAddress = value;
    await nextTick();

    window.xray.router.wan_ip = '203.0.113.99';
    expect(open().customAddress).toBe('203.0.113.99');
  });

  it.each([
    ['a link that fits only at the lowest error correction', 2000, 1],
    ['a link that no QR code can hold', 4000, 0]
  ])('still shows the link for %s', async (_label, length, codes) => {
    const { wrapper, vm } = mountWindow(undefined, { network: 'ws', wsSettings: { path: '/' + 'a'.repeat(length) } }, {});
    await nextTick();

    expect(vm.link.length).toBeGreaterThan(length);
    expect(wrapper.findAll('svg')).toHaveLength(codes);
    expect(wrapper.find('textarea').element.value).toBe(vm.link);
  });

  describe('download', () => {
    const createObjectURL = jest.fn<string, [Blob]>(() => 'blob:x');
    let click: jest.SpyInstance;

    beforeEach(() => {
      createObjectURL.mockClear();
      Object.assign(URL, { createObjectURL, revokeObjectURL: jest.fn() });
      click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    });
    afterEach(() => click.mockRestore());

    it('saves the client configuration under the connection name', () => {
      open().downloadConfig();

      expect(createObjectURL.mock.calls[0][0].type).toBe('application/json');
      expect((click.mock.contexts[0] as HTMLAnchorElement).download).toBe('my-inbound.json');
    });

    it.each([
      ['VLESS Encryption', 'com.QrCodeClient.alert_vless_encryption', { decryption: 'mlkem768x25519plus.native.600s.key' }, undefined],
      ['XHTTP settings that Apply refuses', 'com.Xhttp.error_get_packet_up', undefined, { network: 'xhttp', xhttpSettings: { mode: 'stream-up', extra: { uplinkHTTPMethod: 'GET' } } }]
    ])('refuses an inbound with %s', (_label, message, settings, transport) => {
      const alert = jest.spyOn(window, 'alert').mockImplementation(() => undefined);

      open(settings, transport).downloadConfig();

      expect(alert).toHaveBeenCalledWith(message);
      expect(click).not.toHaveBeenCalled();
      alert.mockRestore();
    });
  });
});
