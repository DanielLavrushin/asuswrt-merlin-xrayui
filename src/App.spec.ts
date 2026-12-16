jest.mock('@modules/Engine', () => {
  const original = jest.requireActual('@modules/Engine');
  const SubmitActions = {
    initResponse: 'initResponse'
  };

  // 3) the engine object with the properties your setup uses
  const engine = {
    loadXrayConfig: jest.fn().mockResolvedValue(undefined), // for await engine.loadXrayConfig()
    submit: jest.fn().mockResolvedValue(undefined), // for await engine.submit(...)
    delay: jest.fn().mockResolvedValue(undefined), // for await engine.delay(...)
    getXrayResponse: jest.fn().mockResolvedValue(new original.EngineResponseConfig())
  };

  return {
    ...original,
    __esModule: true,
    default: engine,
    EngineResponseConfig: original.EngineResponseConfig,
    SubmitActions: { ...original.SubmitActions, ...SubmitActions }
  };
});

import { flushPromises, shallowMount } from '@vue/test-utils';
import engine from '@modules/Engine';
import { XrayInboundObject, XrayTunInboundObject } from '@modules/InboundObjects';
import xrayConfig from '@modules/XrayConfig';
import App from './App.vue';

describe('App.vue', () => {
  it('renders correctly', () => {
    const wrapper = shallowMount(App);
    expect(wrapper.exists()).toBe(true);
  });

  it('offers the router interfaces without the ones TUN inbounds create', async () => {
    (engine.getXrayResponse as jest.Mock).mockResolvedValue({ xray: { core_version: '26.9.9', interfaces: ['eth0', 'wgc4', 'xray0', 'mytun'] } });
    const tun = (name?: string) => new XrayInboundObject('tun', Object.assign(new XrayTunInboundObject(), { name }));
    xrayConfig.inbounds = [tun(), tun('mytun')];

    const wrapper = shallowMount(App);
    await flushPromises();

    expect(wrapper.findAll('#xrayui-interfaces option').map((o) => o.attributes('value'))).toEqual(['eth0', 'wgc4']);
  });
});
