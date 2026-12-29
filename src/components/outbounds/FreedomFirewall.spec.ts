import { mount } from '@vue/test-utils';
import { defineComponent, h, reactive } from 'vue';
import FreedomFirewall from './FreedomFirewall.vue';
import { setCoreVersion } from '@/modules/CoreVersion';
import { XrayFreedomOutboundObject } from '@/modules/OutboundObjects';

jest.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string, args?: unknown[]) => (args ? `${key} ${args.join()}` : key) })
}));

const ModalStub = defineComponent({
  name: 'ModalStub',
  props: { title: String },
  setup(props, { slots, expose }) {
    expose({ show: () => undefined, close: () => undefined });
    return () => h('div', { class: props.title?.split('.').pop() }, [slots.default?.(), slots.footer?.()]);
  }
});

const DraggableStub = defineComponent({
  name: 'DraggableStub',
  props: { modelValue: { type: Array, required: true }, itemKey: Function },
  emits: ['update:modelValue'],
  setup(props, { slots }) {
    return () => h('tbody', { class: 'rules' }, props.modelValue.map((element, index) => slots.item?.({ element, index })));
  }
});

const ALLOW = { action: 'allow', ip: ['192.168.50.1'], port: '80,8443' };
const BLOCK = { action: 'block', ip: ['192.168.50.7'], delay: '5' };

const open = (stored: Partial<XrayFreedomOutboundObject> = {}) => {
  const settings = reactive(Object.assign(new XrayFreedomOutboundObject(), stored)) as XrayFreedomOutboundObject;
  const form = mount(FreedomFirewall, {
    props: { settings },
    global: { stubs: { modal: ModalStub, hint: true, draggable: DraggableStub }, mocks: { $t: (key: string) => key } }
  });
  const dialog = form.find('.modal_firewall_rule_title');
  const field = (label: string) =>
    dialog
      .findAll('tr')
      .find((row) => row.find('th').text().split(' ')[0] === label)
      ?.find<HTMLInputElement>('input, select, textarea');
  const press = (label: string, at = 0) => form.findAll(`input[value="${label}"]`)[at].trigger('click');
  return {
    form,
    field,
    press,
    fill: (label: string, value: string) => field(label)!.setValue(value),
    rows: () => form.findAll('.rules tr').map((row) => row.findAll('td').slice(0, 2).map((cell) => cell.text())),
    saved: () => JSON.parse(JSON.stringify({ firewall: settings.firewall, finalRules: settings.finalRules }))
  };
};

const ACTION = 'com.FreedomOutbound.label_firewall_action';
const ADDRESSES = 'com.FreedomOutbound.label_firewall_ips';
const PORTS = 'com.FreedomOutbound.label_firewall_ports';
const NETWORK = 'com.RulesModal.label_network';
const DELAY = 'com.FreedomOutbound.label_udp_noise_delay';
const LEVEL = 'com.GeneralOptionsModal.label_logs_level';
const REPLY = 'com.BlackholeOutbound.label_response';
const REPLY_DATA = 'com.FreedomOutbound.label_firewall_reply_data';

describe('FreedomFirewall.vue', () => {
  let alertSpy: jest.SpyInstance;

  beforeEach(() => {
    alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => undefined);
  });

  afterEach(() => {
    alertSpy.mockRestore();
    setCoreVersion('0.0.0');
  });

  it('adds an allow rule after the saved rules', async () => {
    const { fill, press, saved } = open({ firewall: [BLOCK] });

    await press('labels.add');
    await fill(ADDRESSES, '192.168.50.1\n10.0.0.0/24, fd00::1\n');
    await fill(PORTS, '80, 8443');
    await press('labels.save');

    expect(saved()).toEqual({ firewall: [BLOCK, { action: 'allow', ip: ['192.168.50.1', '10.0.0.0/24', 'fd00::1'], port: '80,8443' }] });
  });

  it('writes the older name for an older core', async () => {
    setCoreVersion('26.11.9');
    const { fill, press, saved } = open();

    await press('labels.add');
    await fill(ADDRESSES, '192.168.50.1');
    await press('labels.save');

    expect(saved()).toEqual({ finalRules: [{ action: 'allow', ip: ['192.168.50.1'] }] });
  });

  it('lists every rule, hand-written forms included', () => {
    const { rows } = open({ firewall: [{ action: 'Allow', ip: 'geoip:private', network: ['tcp', 'udp'], port: 80 }, BLOCK, { action: 'allow', network: 'udp' }] });

    expect(rows()).toEqual([
      ['Allow', 'geoip:private | 80'],
      ['block', '192.168.50.7'],
      ['allow', 'com.FreedomOutbound.firewall_all_addresses | udp']
    ]);
  });

  it('edits one rule in place and keeps the others', async () => {
    const { field, fill, press, saved } = open({ firewall: [ALLOW, BLOCK] });

    await press('labels.edit', 1);
    expect(field(ACTION)!.element.value).toBe('block');
    expect(field(DELAY)!.element.value).toBe('5');
    await fill(NETWORK, 'udp');
    await fill(LEVEL, 'none');
    await fill(REPLY, 'custom');
    await fill(REPLY_DATA, 'aGk=');
    await press('labels.save');

    expect(saved()).toEqual({ firewall: [ALLOW, { ...BLOCK, network: 'udp', logLevel: 'none', reply: { type: 'custom', customResponseData: 'aGk=' } }] });
  });

  it('drops the block-only fields when a rule becomes an allow rule', async () => {
    const { field, fill, press, saved } = open({ firewall: [{ ...BLOCK, logLevel: 'none', reply: { type: 'http' } }] });

    await press('labels.edit');
    await fill(ACTION, 'allow');
    expect([DELAY, LEVEL, REPLY].map(field)).toEqual([undefined, undefined, undefined]);
    await press('labels.save');

    expect(saved()).toEqual({ firewall: [{ action: 'allow', ip: ['192.168.50.7'] }] });
  });

  it('deletes the chosen rule only and leaves no empty list', async () => {
    const { form, saved } = open({ firewall: [ALLOW, BLOCK] });

    await form.findAll('input[aria-label="labels.delete"]')[0].trigger('click');
    expect(saved()).toEqual({ firewall: [BLOCK] });
    await form.find('input[aria-label="labels.delete"]').trigger('click');
    expect(saved()).toEqual({});
  });

  it('saves the order after dragging', async () => {
    const { form, saved } = open({ firewall: [ALLOW, BLOCK] });

    form.findComponent(DraggableStub).vm.$emit('update:modelValue', [BLOCK, ALLOW]);

    expect(saved()).toEqual({ firewall: [BLOCK, ALLOW] });
  });

  it('moves a rule up without dragging', async () => {
    const LAST = { action: 'allow', ip: ['192.168.50.9'] };
    const { form, saved } = open({ firewall: [ALLOW, BLOCK, LAST] });
    const up = () => form.findAll('input[aria-label="labels.reorder"]');

    expect(up()).toHaveLength(2);
    await up()[1].trigger('click');
    expect(saved()).toEqual({ firewall: [ALLOW, LAST, BLOCK] });
    await up()[0].trigger('click');
    expect(saved()).toEqual({ firewall: [LAST, ALLOW, BLOCK] });
  });

  it.each([
    [ADDRESSES, '192.168.50', 'alert_firewall_ips'],
    [ADDRESSES, 'router.lan', 'alert_firewall_ips'],
    [PORTS, '80;443', 'alert_firewall_ports'],
    [DELAY, 'abc', 'alert_firewall_delay'],
    [DELAY, '0-3000000000', 'alert_firewall_delay']
  ])('refuses %s %s that stops Xray from starting', async (label, value, key) => {
    const { fill, press, saved } = open({ firewall: [BLOCK] });

    await press('labels.edit');
    await fill(label, value);
    await press('labels.save');

    expect(alertSpy).toHaveBeenCalledWith(`com.FreedomOutbound.${key} ${value}`);
    expect(saved()).toEqual({ firewall: [BLOCK] });
  });

  it.each([
    [false, { firewall: [BLOCK] }],
    [true, { firewall: [BLOCK, { action: 'allow', port: '80' }] }]
  ])('asks before an allow rule opens all addresses, answer %s', async (answer, expected) => {
    const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(answer);
    const { fill, press, saved } = open({ firewall: [BLOCK] });

    await press('labels.add');
    await fill(PORTS, '80');
    await press('labels.save');

    expect(confirmSpy).toHaveBeenCalledWith('com.FreedomOutbound.confirm_firewall_allow_all');
    expect(saved()).toEqual(expected);
    confirmSpy.mockRestore();
  });

  it('refuses reply data that is not Base64', async () => {
    const { fill, press, saved } = open({ firewall: [BLOCK] });

    await press('labels.edit');
    await fill(REPLY, 'custom');
    await fill(REPLY_DATA, 'aGk');
    await press('labels.save');

    expect(alertSpy).toHaveBeenCalledWith('com.FreedomOutbound.alert_firewall_reply');
    expect(saved()).toEqual({ firewall: [BLOCK] });
  });

  it.each([
    ['26.7.28', [false, false, false]],
    ['26.11.9', [true, true, false]],
    ['26.12.22', [true, true, true]]
  ])('offers the block fields core %s reads', async (core, expected) => {
    setCoreVersion(core);
    const { field, fill } = open();

    await fill(ACTION, 'block');

    expect([DELAY, LEVEL, REPLY].map((label) => !!field(label))).toEqual(expected);
  });
});
