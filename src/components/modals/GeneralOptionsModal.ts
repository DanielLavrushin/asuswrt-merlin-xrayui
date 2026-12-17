import { reactive, toRaw, Ref } from 'vue';
import engine, { EngineHooks, EngineSubscriptions, SubmitActions } from '@/modules/Engine';
import { XrayObject } from '@/modules/XrayConfig';
import { EngineResponseConfig } from '@/modules/Engine';

export default function useGeneralOptions(cfg: XrayObject, ui: Ref<EngineResponseConfig | undefined>) {
  const makeBase = () => ({
    ...(ui.value?.xray ?? {}),
    startup: window.xray.custom_settings.xray_startup === 'y',
    logs_dnsmasq: ui.value?.xray?.dnsmasq ?? false,
    logs_access: cfg.log?.access !== 'none',
    logs_error: cfg.log?.error !== 'none',
    logs_dns: cfg.log?.dnsLog ?? false,
    logs_level: cfg.log?.loglevel ?? 'warning',
    geo_ip_url: ui.value?.geodata?.geoip_url ?? '',
    geo_site_url: ui.value?.geodata?.geosite_url ?? '',
    geo_auto_update: ui.value?.geodata?.auto_update ?? false,
    hooks: ui.value?.xray?.hooks ?? new EngineHooks(),
    subscriptions: ui.value?.xray?.subscriptions ?? new EngineSubscriptions(),
    subscription_auto_refresh: ui.value?.xray?.subscription_auto_refresh ?? 'disabled',
    subscription_auto_fallback: ui.value?.xray?.subscription_auto_fallback ?? false,
    subscription_fallback_interval: ui.value?.xray?.subscription_fallback_interval ?? 5,
    probe_url: ui.value?.xray?.probe_url ?? 'https://www.google.com/generate_204',
    probe_interval: ui.value?.xray?.probe_interval ?? 30,
    traffic_stats: ui.value?.xray?.traffic_stats ?? false,
    tun_routing: ui.value?.xray?.tun_routing ?? 'full',
    watchdog: ui.value?.xray?.watchdog ?? false,
    watchdog_interval: ui.value?.xray?.watchdog_interval ?? 2,
    watchdog_max_attempts: ui.value?.xray?.watchdog_max_attempts ?? 5,
    logs_scribe: ui.value?.integration?.scribe?.enabled ?? false
  });

  const options = reactive({ ...makeBase() });

  const hydrate = () => Object.assign(options, makeBase());

  const persist = async () => {
    try {
      await engine.executeWithLoadingProgress(async () => {
        await engine.submitOrThrow(SubmitActions.generalOptionsApply, { ...toRaw(options), subscriptions: { ...options.subscriptions, protocols: undefined } });
      });
    } catch (error) {
      window.alert(error instanceof Error ? error.message : String(error));
    }
  };

  return {
    options,
    log_levels: ['none', 'debug', 'info', 'warning', 'error'],
    ipset_options: ['off', 'bypass', 'redirect'],
    hydrate,
    persist
  };
}
