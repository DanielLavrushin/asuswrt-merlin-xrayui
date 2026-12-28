import { mount } from '@vue/test-utils';
import { XrayVmessClientObject } from '@/modules/ClientsObjects';
import VmessClients from './VmessClients.vue';

const codes = (mode?: string) =>
  mount(VmessClients, {
    props: { proxy: {}, clients: [new XrayVmessClientObject()], mode },
    global: { stubs: { modal: true, Qr: { template: '<i class="qr" />' } }, mocks: { $t: (key: string) => key } }
  }).findAll('.qr').length;

describe('VmessClients', () => {
  it('offers the share window on an inbound only', () => {
    expect(codes()).toBe(1);
    expect(codes('outbound')).toBe(0);
  });
});
