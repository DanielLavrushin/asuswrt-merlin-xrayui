<template>
  <form method="post" name="form" id="ruleForm" action="/start_apply.htm" target="hidden_frame">
    <input type="hidden" name="current_page" :value="page" />
    <input type="hidden" name="next_page" :value="page" />
    <input type="hidden" name="group_id" value="" />
    <input type="hidden" name="modified" value="0" />
    <input type="hidden" name="action_mode" value="apply" />
    <input type="hidden" name="action_wait" value="5" />
    <input type="hidden" name="first_time" value="" />
    <input type="hidden" name="action_script" value="" />
    <input type="hidden" name="amng_custom" value="" />
    <table class="content" align="center" cellpadding="0" cellspacing="0">
      <tbody>
        <tr>
          <td width="17">&nbsp;</td>
          <td valign="top" width="202">
            <main-menu></main-menu>
            <sub-menu></sub-menu>
          </td>
          <td valign="top">
            <tab-menu></tab-menu>
            <table width="98%" border="0" align="left" cellpadding="0" cellspacing="0">
              <tbody>
                <tr>
                  <td valign="top">
                    <table width="760px" border="0" cellpadding="4" cellspacing="0" id="FormTitle" class="FormTitle">
                      <tbody>
                        <tr bgcolor="#4D595D">
                          <td valign="top">
                            <div class="formfontdesc">
                              <div class="xray-head">
                                <div role="heading" aria-level="1" :class="['xray-title', { formfonttitle: !hasShellTitle }]">X-RAY UI v{{ version }}</div>
                                <div class="mode-group" role="group" :aria-label="$t('labels.mode')">
                                  <button type="button" @click="set_mode('advanced')" :aria-pressed="isAdvanced">{{ $t('labels.mode_advanced') }}</button>
                                  <button type="button" @click="set_mode('simple')" :aria-pressed="isSimple">{{ $t('labels.mode_simple') }}</button>
                                </div>
                              </div>
                              <div id="formfontdesc" class="formfontdesc" v-html="$t('labels.xrayui_desc')"></div>
                              <div style="margin: 10px 0 10px 5px" class="splitLine"></div>
                              <service-status v-model:config="config"></service-status>
                              <simple-mode v-if="isSimple" @show-sniffing="show_sniffing"></simple-mode>
                              <inbounds v-if="isAdvanced" @show-transport="show_transport" @show-sniffing="show_sniffing"></inbounds>
                              <outbounds v-if="isAdvanced" @show-transport="show_transport"></outbounds>
                              <routing v-if="isAdvanced"></routing>
                              <dns v-if="isAdvanced"></dns>
                              <reverse-proxy v-if="isAdvanced && coreSupports('legacyReverse')"></reverse-proxy>
                              <sniffing-modal ref="sniffingModal" />
                              <stream-settings-modal ref="transportModal" />
                              <div class="apply_gen">
                                <input class="button_gen" @click.prevent="apply_settings()" type="button" :value="$t('labels.apply')" />
                                <div v-if="unapplied" class="unapplied-changes">{{ $t('com.ClientStatus.unapplied_changes') }}</div>
                              </div>
                              <clients-online v-if="isAdvanced && enableClientsCheck"></clients-online>
                              <traffic-stats v-if="enableTrafficStats"></traffic-stats>
                              <logs-manager
                                ref="logsManager"
                                v-if="isAdvanced"
                                :logs="config.log"
                              ></logs-manager>
                              <version></version>
                            </div>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </tbody>
            </table>
          </td>
        </tr>
      </tbody>
    </table>
  </form>
</template>

<script lang="ts">
  import { computed, defineComponent, inject, onBeforeUnmount, onMounted, Ref, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import engine, { EngineResponseConfig, SubmitActions } from '@/modules/Engine';
  import { coreSupports, getCoreVersion } from '@/modules/CoreVersion';
  import { XhttpConfigError } from '@/modules/TransportObjects';
  import { ApplyCheckError, balancersWithoutOutbounds, checkBeforeApply } from '@/modules/ApplyChecks';

  import Modal from '@main/Modal.vue';

  import { IProtocolType } from '@/modules/Interfaces';
  import { XrayInboundObject } from '@/modules/InboundObjects';
  import { XrayOutboundObject } from '@/modules/OutboundObjects';

  import ServiceStatus from './ServiceStatus.vue';
  import Inbounds from './Inbounds.vue';
  import Outbounds from './Outbounds.vue';
  import Routing from './Routing.vue';
  import Dns from './Dns.vue';
  import Version from './Version.vue';
  import ClientsOnline from './ClientsOnline.vue';
  import ReverseProxy from './ReverseProxy.vue';

  import SniffingModal from '@modal/SniffingModal.vue';
  import StreamSettingsModal from '@modal/StreamSettingsModal.vue';
  import LogsManager from './Logs.vue';
  import MainMenu from './asus/MainMenu.vue';
  import TabMenu from './asus/TabMenu.vue';
  import SubMenu from './asus/SubMenu.vue';
  import SimpleMode from './SimpleMode.vue';
  import TrafficStats from './TrafficStats.vue';

  export default defineComponent({
    name: 'MainForm',
    components: {
      TabMenu,
      MainMenu,
      SubMenu,
      Modal,
      Routing,
      Inbounds,
      Dns,
      Version,
      Outbounds,
      ServiceStatus,
      SniffingModal,
      ClientsOnline,
      StreamSettingsModal,
      LogsManager,
      ReverseProxy,
      SimpleMode,
      TrafficStats
    },

    setup() {
      const { t } = useI18n();
      const config = ref(engine.xrayConfig);
      const transportModal = ref();
      const sniffingModal = ref();
      const logsManager = ref();
      const enableClientsCheck = ref<boolean>(false);
      const enableTrafficStats = ref<boolean>(false);
      const mode = ref<string>(engine.getCookie('xrayui_mode') || 'advanced');
      const isAdvanced = computed(() => mode.value === 'advanced');
      const isSimple = computed(() => mode.value === 'simple');
      const uiResponse = inject<Ref<EngineResponseConfig>>('uiResponse')!;
      watch(
        () => uiResponse?.value,
        (newVal) => {
          if (!newVal) return;
          if (newVal?.xray) {
            enableClientsCheck.value = newVal.xray.clients_check;
            enableTrafficStats.value = !!newVal.xray.traffic_stats;
          }
        },
        { immediate: true }
      );

      const unapplied = ref(false);
      let unappliedTimer: ReturnType<typeof setTimeout> | undefined;
      watch(
        [config, () => getCoreVersion()],
        () => {
          clearTimeout(unappliedTimer);
          unappliedTimer = setTimeout(() => {
            unapplied.value = engine.hasUnappliedChanges(config.value);
          }, 500);
        },
        { deep: true }
      );

      const warnBeforeUnload = (event: BeforeUnloadEvent) => {
        if (engine.unloadConfirmed || !engine.hasUnappliedChanges(config.value)) return;
        event.preventDefault();
        event.returnValue = '';
        setTimeout(() => window.hideLoading());
      };
      onMounted(() => window.addEventListener('beforeunload', warnBeforeUnload));
      onBeforeUnmount(() => {
        window.removeEventListener('beforeunload', warnBeforeUnload);
        clearTimeout(unappliedTimer);
      });

      const show_transport = (proxy: XrayInboundObject<IProtocolType> | XrayOutboundObject<IProtocolType>, type: string) => {
        transportModal.value.show(proxy, type);
      };

      const show_sniffing = (proxy: XrayInboundObject<IProtocolType>) => {
        sniffingModal.value.show(proxy);
      };

      const apply_settings = async () => {
        // Xray starts fine with such a balancer, but its traffic leaves through the first outbound, so ask instead of stopping
        const emptyBalancers = balancersWithoutOutbounds(config.value);
        if (
          emptyBalancers.length &&
          !window.confirm(t('com.ApplyChecks.confirm_balancer_no_outbounds', { tags: emptyBalancers.join(', '), first: config.value.outbounds[0]?.tag ?? '' }))
        )
          return;

        if (logsManager.value?.follow) {
          logsManager.value.follow = false;
          window.showLoading(6);
        }

        try {
          await engine.executeWithLoadingProgress(async () => {
            await engine.keepRotatedOutbounds(config.value);
            const cfg = engine.prepareServerConfig(config.value);
            checkBeforeApply(cfg);
            await engine.submitOrThrow(SubmitActions.configurationApply, cfg);
            await engine.loadXrayConfig();
          });
        } catch (error) {
          window.hideLoading();
          if (error instanceof XhttpConfigError) window.alert(t(`com.Xhttp.${error.key}`, { tag: error.tag ?? '' }));
          else if (error instanceof ApplyCheckError) window.alert(t(`com.ApplyChecks.${error.key}`, error.params));
          else window.alert(error instanceof Error ? error.message : String(error));
        }
      };

      const set_mode = (newMode: string) => {
        engine.setCookie('xrayui_mode', newMode);
        mode.value = newMode;
      };

      return {
        logsManager,
        enableClientsCheck,
        enableTrafficStats,
        config,
        engine,
        transportModal,
        sniffingModal,
        unapplied,
        version: window.xray.custom_settings.xray_version,
        page: window.location.pathname.substring(1),
        hasShellTitle: document.documentElement.dataset.xrayuiSkin === 'ui4',
        mode,
        isAdvanced,
        isSimple,
        coreSupports,
        show_transport,
        show_sniffing,
        apply_settings,
        set_mode
      };
    }
  });
</script>
<style lang="scss">
  .apply_gen {
    margin-bottom: 10px;
    .unapplied-changes {
      margin-top: 6px;
      color: var(--x-accent);
    }
  }
  .FormTable {
    tr.proxy-row th {
      font-weight: bold;
    }

    tr.proxy-row:hover th {
      text-shadow: 2px 2px 25px var(--x-accent);
    }

    tr.proxy-row:hover > :last-child {
      border-right-color: var(--x-accent);
    }

    tr.proxy-row:hover > * {
      border-left-color: var(--x-accent);
    }
  }
  .xray-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 14px;
  }
  .xray-title {
    margin: 0;
    color: var(--x-text);
    font-size: 18px;
    font-weight: bold;
    text-align: left;
  }
  .mode-group {
    display: flex;
    margin-left: auto;

    button {
      min-width: 110px;
      height: 32px;
      padding: 0 12px;
      border: 1px solid var(--x-border);
      background: var(--x-mode);
      color: var(--x-tab-text);
      font: 14px Arial, Helvetica, sans-serif;
      cursor: pointer;

      &:first-child {
        border-radius: 8px 0 0 8px;
      }
      &:last-child {
        margin-left: -1px;
        border-radius: 0 8px 8px 0;
      }
      &[aria-pressed='true'] {
        background: var(--x-mode-on);
        color: var(--x-tab-on-text);
        font-weight: bold;
      }
    }
  }
</style>
