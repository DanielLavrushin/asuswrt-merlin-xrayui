import { shallowMount } from '@vue/test-utils';
import FreedomOutbound from './FreedomOutbound.vue';
import { XrayProtocol } from '@/modules/CommonObjects';
import { setCoreVersion } from '@/modules/CoreVersion';
import { XrayFreedomOutboundObject, XrayOutboundObject } from '@/modules/OutboundObjects';

const BLOCK = { action: 'block', ip: ['192.168.50.7'] };

const open = (settings: Partial<XrayFreedomOutboundObject> = {}) => {
  const proxy = new XrayOutboundObject(XrayProtocol.FREEDOM, Object.assign(new XrayFreedomOutboundObject(), settings));
  const form = shallowMount(FreedomOutbound, { props: { proxy }, global: { mocks: { $t: (key: string) => key } } });
  return {
    form,
    addresses: () => form.find('textarea'),
    ports: () => form.findAll('tr').find((row) => row.text().includes('label_allowed_ports'))?.find('input'),
    saved: () => JSON.parse(JSON.stringify(proxy.normalize()?.settings ?? {}))
  };
};

describe('FreedomOutbound.vue allowed addresses', () => {
  afterEach(() => setCoreVersion('0.0.0'));

  it('hides the field on a core without rules', () => {
    setCoreVersion('26.4.25');

    expect(open().addresses().exists()).toBe(false);
  });

  it('puts the allowed addresses in front of the other rules', async () => {
    const { addresses, ports, saved } = open({ firewall: [BLOCK] });
    expect(ports()).toBeUndefined();

    await addresses().setValue('192.168.50.1\n10.0.0.0/24, fd00::1\n');
    await ports()!.setValue('80, 8443');

    expect(saved()).toEqual({ firewall: [{ action: 'allow', ip: ['192.168.50.1', '10.0.0.0/24', 'fd00::1'], port: '80,8443' }, BLOCK] });
  });

  it('writes the older name for an older core', async () => {
    setCoreVersion('26.11.9');
    const { addresses, saved } = open();

    await addresses().setValue('192.168.50.1');

    expect(saved()).toEqual({ finalRules: [{ action: 'allow', ip: ['192.168.50.1'] }] });
  });

  it('shows a saved rule and removes only this rule when the addresses are cleared', async () => {
    const { addresses, ports, saved } = open({ finalRules: [BLOCK, { action: 'Allow', ip: '192.168.50.1', port: 80 }] });
    expect((addresses().element as HTMLTextAreaElement).value).toBe('192.168.50.1');
    expect((ports()!.element as HTMLInputElement).value).toBe('80');

    await addresses().setValue('');

    expect(ports()).toBeUndefined();
    expect(saved()).toEqual({ firewall: [BLOCK] });
  });

  it('keeps the ports when the addresses are typed again', async () => {
    const { addresses, saved } = open({ firewall: [{ action: 'allow', ip: ['192.168.50.1'], port: '80' }] });

    await addresses().setValue('');
    await addresses().setValue('192.168.50.2');

    expect(saved()).toEqual({ firewall: [{ action: 'allow', ip: ['192.168.50.2'], port: '80' }] });
  });

  it('writes nothing for an untouched form', () => {
    expect(open().saved()).toEqual({});
  });
});
