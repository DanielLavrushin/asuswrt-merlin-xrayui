jest.mock('@/modules/Engine', () => ({
  ...jest.requireActual('@/modules/Engine'),
  __esModule: true,
  default: { submitOrThrow: jest.fn(), executeWithLoadingProgress: (action: () => Promise<void>) => action() }
}));

import { ref } from 'vue';
import engine, { EngineResponseConfig } from '@/modules/Engine';
import { XrayObject } from '@/modules/XrayConfig';

const { default: useGeneralOptions } = jest.requireActual<typeof import('./GeneralOptionsModal')>('./GeneralOptionsModal.ts');

describe('useGeneralOptions()', () => {
  it('keeps the options and the fetched server lists when the save fails', async () => {
    window.alert = jest.fn();
    (window as any).xray = { custom_settings: {} };
    const submit = engine.submitOrThrow as jest.Mock;
    submit.mockRejectedValue(new Error('offline'));
    const protocols = { vless: ['vless://id@server.example:443'] };
    const ui = ref({ xray: { subscriptions: { links: ['https://sub.example'], protocols } } } as unknown as EngineResponseConfig);

    const { options, persist } = useGeneralOptions(new XrayObject(), ui as any);
    options.probe_interval = 45;
    await persist();

    expect(window.alert).toHaveBeenCalledWith('offline');
    expect(JSON.parse(JSON.stringify(submit.mock.calls[0][1]))).toMatchObject({ probe_interval: 45, subscriptions: { links: ['https://sub.example'] } });
    expect(JSON.stringify(submit.mock.calls[0][1])).not.toContain('vless://');
    expect(ui.value.xray?.subscriptions?.protocols).toEqual(protocols);
    expect(options.probe_interval).toBe(45);
  });
});
