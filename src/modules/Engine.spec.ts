import { GetXrayConfig } from '@/../tests/FakesLoader';

const mainConfig = GetXrayConfig('main.json');
jest.mock('axios', () => ({
  get: jest.fn(() => Promise.resolve({ data: mainConfig })),
  post: jest.fn()
}));

import axios from 'axios';
import engine, { SubmitActions } from '@modules/Engine';
import { XrayProtocol } from './Options';
import { XrayDokodemoDoorInboundObject, XrayInboundObject } from './InboundObjects';
import { XrayUiCustomSettings, XrayUiGlobal } from '@/global';
describe('XrayConfig', () => {
  let xrayConfig: Awaited<ReturnType<typeof engine.loadXrayConfig>>;
  beforeAll(async () => {
    jest.resetModules();
    jest.clearAllMocks();
    jest.useFakeTimers();

    xrayConfig = await engine.loadXrayConfig();

    window.xray = {
      custom_settings: {} as XrayUiCustomSettings
    } as XrayUiGlobal;
  });
  describe('loadXrayConfig', () => {
    it('should load the Xray configuration', async () => {
      expect(xrayConfig).toBeDefined();
      expect(xrayConfig?.inbounds).toBeDefined();
      expect(xrayConfig?.outbounds).toBeDefined();
      expect(xrayConfig?.routing).toBeDefined();

      expect(xrayConfig?.inbounds.length).toBe(3);

      const firstInbound = xrayConfig?.inbounds[0]!;
      expect(firstInbound.port).toBe(5599);
      expect(firstInbound.protocol).toBe(XrayProtocol.DOKODEMODOOR);
      expect(firstInbound).toBeInstanceOf(XrayInboundObject<XrayDokodemoDoorInboundObject>);
      expect(firstInbound.settings).toBeInstanceOf(XrayDokodemoDoorInboundObject);
    });
  });

  describe('submit()', () => {
    const post = axios.post as jest.Mock;
    const applied = '<script>var page = "Main_Login.asp"; function leave(){ top.location.href = "/"; }</script><script>restart_needed_time(0);</script>';
    const signedOut = "<HTML><HEAD><script>window.top.location.href='#Main_Login.asp';</script>\n</HEAD></HTML>";
    const sentForms = () => post.mock.calls.map((call) => call[1] as URLSearchParams);
    const sentSettings = () => sentForms().map((form) => JSON.parse(form.get('amng_custom')!) as Record<string, string>);

    let seed = 7;
    const noise = (length: number) =>
      Array.from({ length }, () => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[seed % 62];
      }).join('');

    const finish = async <T>(promise: Promise<T>): Promise<T> => {
      promise.catch(() => undefined);
      await jest.runAllTimersAsync();
      return promise;
    };

    beforeEach(() => {
      post.mockReset().mockResolvedValue({ data: applied });
      window.location.hash = '';
    });

    it('posts the Xray configuration without creating a frame or a form', async () => {
      const appendSpy = jest.spyOn(document.body, 'appendChild');

      await finish(engine.submit(SubmitActions.configurationApply, engine.prepareServerConfig(xrayConfig!)));

      expect(post).toHaveBeenCalledTimes(1);
      expect(post.mock.calls[0][0]).toBe('/start_apply.htm');
      expect(Object.fromEntries(sentForms()[0])).toEqual({
        action_mode: 'apply',
        action_script: SubmitActions.configurationApply,
        modified: '0',
        action_wait: '',
        amng_custom: JSON.stringify(window.xray.custom_settings)
      });
      expect(appendSpy).not.toHaveBeenCalled();
      expect(document.querySelector('iframe, form')).toBeNull();
    });

    it('sends no settings with an action that has no payload', async () => {
      await finish(engine.submit(SubmitActions.checkConnectionStatus));

      expect(sentForms()[0].has('amng_custom')).toBe(false);
    });

    it('does not send chunks or staged uploads left over from earlier requests', async () => {
      const uploadKeys = () => sentSettings().map((settings) => Object.keys(settings).filter((key) => key.startsWith('xray_payload') || key.startsWith('xray_stage')));

      window.xray.custom_settings.xray_payload7 = 'left over from an earlier page';
      window.xray.custom_settings.xray_staged_session = 'old-session';
      window.xray.custom_settings.xray_stage_data = 'old chunk';
      await finish(engine.submit(SubmitActions.configurationApply, { data: noise(5000) }, 0));
      await finish(engine.submit(SubmitActions.configurationApply, { serverName: 'a.example' }, 0));

      expect(uploadKeys()).toEqual([['xray_payload0', 'xray_payload1', 'xray_payload2'], ['xray_payload0']]);
    });

    it('opens the login page when the router answers that the session has ended', async () => {
      await finish(engine.submit(SubmitActions.checkConnectionStatus));
      expect(window.location.hash).toBe('');

      post.mockResolvedValue({ data: signedOut });
      await finish(engine.submit(SubmitActions.checkConnectionStatus));
      expect(window.location.hash).toBe('#Main_Login.asp');
    });

    it('settles when the router does not answer, so polling goes on', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      post.mockRejectedValue(new Error('timeout of 60000ms exceeded'));

      await expect(finish(engine.submit(SubmitActions.checkConnectionStatus))).resolves.toBe(false);
      expect(post.mock.calls[0][2]).toMatchObject({ timeout: 60000 });
    });

    it('stops a staged upload at the first chunk that did not reach the router', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const config = { data: noise(20000) };

      await finish(engine.submit(SubmitActions.configurationApply, config, 0));
      const sent = sentForms().map((form) => form.get('action_script'));
      expect(sent.length).toBeGreaterThan(3);
      expect(sent.slice(0, -1).every((action) => action === SubmitActions.configurationStageChunk)).toBe(true);
      expect(sent[sent.length - 1]).toBe(SubmitActions.configurationApply);

      post.mockReset().mockResolvedValueOnce({ data: applied }).mockRejectedValueOnce(new Error('offline'));
      await expect(finish(engine.submit(SubmitActions.configurationApply, config, 0))).rejects.toThrow('Staged chunk 2/');
      expect(post).toHaveBeenCalledTimes(2);
      expect(Object.keys(window.xray.custom_settings).filter((key) => key.startsWith('xray_stage'))).toEqual([]);

      post.mockReset().mockResolvedValueOnce({ data: applied }).mockResolvedValue({ data: signedOut });
      await expect(finish(engine.submit(SubmitActions.configurationApply, config, 0))).rejects.toThrow('Staged chunk 2/');
      expect(post).toHaveBeenCalledTimes(2);
    });

    it('reports settings that the router did not confirm', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined);
      const small = { data: 'a' };
      const staged = { data: noise(20000) };

      await finish(engine.submitOrThrow(SubmitActions.configurationApply, small));
      post.mockRejectedValue(new Error('offline'));
      await expect(finish(engine.submitOrThrow(SubmitActions.configurationApply, small))).rejects.toThrow('did not confirm');

      post.mockReset().mockResolvedValue({ data: applied });
      await finish(engine.submitOrThrow(SubmitActions.configurationApply, staged));
      const last = post.mock.calls.length;
      post.mockReset().mockImplementation(() => (post.mock.calls.length < last ? Promise.resolve({ data: applied }) : Promise.reject(new Error('offline'))));
      await expect(finish(engine.submitOrThrow(SubmitActions.configurationApply, staged))).rejects.toThrow('did not confirm');
      expect(post).toHaveBeenCalledTimes(last);
    });

    it('takes the loading overlay down when the action fails', async () => {
      Object.assign(window, { showLoading: jest.fn(), hideLoading: jest.fn() });

      await expect(finish(engine.executeWithLoadingProgress(() => Promise.reject(new Error('offline'))))).rejects.toThrow('offline');
      expect(window.showLoading).toHaveBeenCalledTimes(1);
      expect(window.hideLoading).toHaveBeenCalledTimes(1);
    });
  });
});
