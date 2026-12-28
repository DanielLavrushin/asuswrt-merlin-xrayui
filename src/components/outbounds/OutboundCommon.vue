<template>
  <tr ref="rowRef" class="unlocked">
    <th>
      {{ $t('com.OutboundCommon.label_tag') }}
      <hint v-html="$t('com.OutboundCommon.hint_tag')"></hint>
    </th>
    <td>
      <input type="text" class="input_20_table" v-model="proxy.tag" />
    </td>
  </tr>

  <tr class="unlocked">
    <th>
      {{ $t('com.OutboundCommon.label_subscription_url') }}
      <hint v-html="$t('com.OutboundCommon.hint_subscription_url')"></hint>
    </th>
    <td>
      <input type="text" class="input_32_table" v-model="proxy.surl" />
      <span class="row-buttons">
        <input :aria-label="$t('labels.delete')" class="button_gen button_gen_small" type="button" :title="$t('labels.delete')" value="&#10005;" v-show="isLocked" @click="clear_url" />
      </span>
    </td>
  </tr>
  <tr class="unlocked subscription-list" v-if="!proxy.surl && protocols.length > 0">
    <th>
      {{ $t('com.OutboundCommon.label_subscription_type') }}
      <hint v-html="$t('com.OutboundCommon.hint_subscription_type')"></hint>
    </th>
    <td>
      <select class="input_option" v-model="subscription" @change="apply_subscription">
        <option v-for="protocol in protocols" :key="protocol.tag" :value="protocol">
          {{ protocol.tag }}
        </option>
      </select>
    </td>
  </tr>
  <tr class="unlocked" v-if="showSubPoolToggle">
    <th>
      {{ $t('com.OutboundCommon.label_auto_fallback') }}
      <hint v-html="$t('com.OutboundCommon.hint_auto_fallback')"></hint>
    </th>
    <td>
      <label class="go-option">
        <input type="checkbox" v-model="subPoolEnabled" />
      </label>
      <span v-if="subPoolEnabled && !globalFallbackOn" class="pool-warning">{{ $t('com.OutboundCommon.warn_auto_fallback_global_off') }}</span>
    </td>
  </tr>
  <tr class="unlocked" v-else-if="showSubPoolWarning">
    <th>
      {{ $t('com.OutboundCommon.label_auto_fallback') }}
    </th>
    <td style="color: var(--x-accent)">
      {{ $t('com.OutboundCommon.warn_auto_fallback_requires_observatory') }}
    </td>
  </tr>

  <tr class="unlocked" v-if="proxy.protocol !== 'blackhole'">
    <th>
      {{ $t('com.OutboundCommon.label_skip_check') }}
      <hint v-html="$t('com.OutboundCommon.hint_skip_check')"></hint>
    </th>
    <td>
      <label class="go-option">
        <input type="checkbox" class="skip-check" v-model="proxy.skipCheck" />
      </label>
      <div v-for="warning in skipCheckWarnings" :key="warning" class="pool-warning">{{ warning }}</div>
    </td>
  </tr>

  <tr class="unlocked">
    <th>
      {{ $t('com.OutboundCommon.label_send_through') }}
      <hint v-html="$t('com.OutboundCommon.hint_send_through')"></hint>
    </th>
    <td>
      <input type="text" class="input_20_table" v-model="proxy.sendThrough" autocomplete="off" autocorrect="off" autocapitalize="off" />
      <span class="xray-note">default: 0.0.0.0</span>
    </td>
  </tr>
</template>

<script lang="ts">
  import { defineComponent, ref, computed, watch, nextTick, inject, Ref } from 'vue';
  import { XrayOutboundObject } from '@/modules/OutboundObjects';
  import { IProtocolType } from '@/modules/Interfaces';
  import Hint from '@main/Hint.vue';
  import { EngineResponseConfig } from '@modules/Engine';
  import { XrayParsedUrlObject } from '@modules/CommonObjects';
  import ProxyParser from '@modules/parsers/ProxyParser';
  import { ApplyCheckError, balancersCheckingOutbound } from '@modules/ApplyChecks';
  import xrayConfig from '@modules/XrayConfig';
  import { useI18n } from 'vue-i18n';

  const isVmessUri = (link: string): boolean => link.startsWith('vmess://') && link.includes('@');

  export default defineComponent({
    name: 'OutboundCommon',
    components: { Hint },
    props: { proxy: XrayOutboundObject<IProtocolType> },
    emits: ['apply-parsed'],
    setup(props, { emit }) {
      const { t } = useI18n();
      const proxy = ref<XrayOutboundObject<IProtocolType>>(props.proxy ?? new XrayOutboundObject<IProtocolType>());
      const isLocked = computed(() => !!proxy.value.surl?.trim());
      const rowRef = ref<HTMLElement | null>(null);
      const ui = inject<Ref<EngineResponseConfig>>('uiResponse')!;
      const subscription = ref<XrayParsedUrlObject | undefined>(undefined);

      const toggle = (state: boolean) => {
        nextTick(() => {
          const tables = rowRef.value?.closest('.formfontdesc')?.querySelectorAll('table') as NodeListOf<HTMLElement>;
          tables.forEach((table) => table.classList.toggle('locked', state));
        });
      };

      const clear_url = () => {
        proxy.value.surl = '';
      };

      const protocols = computed(() => {
        const coll = ui.value.xray?.subscriptions?.protocols?.[proxy.value.protocol];
        if (coll) {
          return coll
            .filter((x) => !isVmessUri(x))
            .map((x) => {
              try {
                return new XrayParsedUrlObject(x);
              } catch (e) {
                return undefined;
              }
            })
            .filter((x) => x !== undefined) as XrayParsedUrlObject[];
        }
        return [];
      });

      const hasSubPool = computed(() => {
        return protocols.value.length > 0 || !!proxy.value.subPool?.enabled;
      });

      const showSubPoolToggle = computed(() => {
        return !isLocked.value && hasSubPool.value && !!ui.value.xray?.check_connection;
      });

      const showSubPoolWarning = computed(() => {
        return !isLocked.value && hasSubPool.value && !ui.value.xray?.check_connection;
      });

      const globalFallbackOn = computed(() => !!ui.value.xray?.subscription_auto_fallback);

      const subPoolEnabled = computed({
        get: () => proxy.value.subPool?.enabled ?? false,
        set: (val: boolean) => {
          if (val) {
            proxy.value.subPool = { enabled: true, active: proxy.value.subPool?.active, origin: proxy.value.subPool?.origin };
          } else {
            proxy.value.subPool = undefined;
          }
        }
      });

      const skipCheckWarnings = computed(() => {
        if (!proxy.value.skipCheck || !ui.value.xray?.check_connection) return [];
        const balancers = balancersCheckingOutbound(xrayConfig.routing?.balancers, proxy.value.tag);
        return [
          ...(balancers.length > 0 ? [t('com.OutboundCommon.warn_skip_check_balancer', [balancers.join(', ')])] : []),
          ...(subPoolEnabled.value ? [t('com.OutboundCommon.warn_skip_check_pool')] : [])
        ];
      });

      const apply_subscription = () => {
        if (subscription.value) {
          let parsedProxy;
          try {
            parsedProxy = new ProxyParser(subscription.value.url).getOutbound();
          } catch (error) {
            if (!(error instanceof ApplyCheckError)) throw error;
            window.alert(t(`com.ApplyChecks.${error.key}`, error.params));
            subscription.value = protocols.value.find((p) => p.url === proxy.value.subPool?.active);
            return;
          }

          if (parsedProxy) {
            emit('apply-parsed', parsedProxy);
            if (proxy.value.subPool) {
              proxy.value.subPool.active = subscription.value.url;
              proxy.value.subPool.origin = undefined;
            } else {
              proxy.value.subPool = { enabled: false, active: subscription.value.url };
            }
          }
        }
      };

      watch(isLocked, toggle, { immediate: true });

      watch(isLocked, (locked) => {
        if (locked && proxy.value.subPool) proxy.value.subPool = undefined;
      });

      watch(
        protocols,
        (list) => {
          const active = proxy.value.subPool?.active;
          subscription.value = active ? list.find((p) => p.url === active) : undefined;
        },
        { immediate: true }
      );

      return {
        protocols,
        subscription,
        proxy,
        isLocked,
        rowRef,
        clear_url,
        apply_subscription,
        showSubPoolToggle,
        showSubPoolWarning,
        subPoolEnabled,
        skipCheckWarnings,
        globalFallbackOn
      };
    }
  });
</script>
<style scoped lang="scss">
  .subscription-list {
    select {
      max-width: 200px;
    }
  }
  .pool-warning {
    color: var(--x-accent);
    margin-left: 6px;
  }
</style>
