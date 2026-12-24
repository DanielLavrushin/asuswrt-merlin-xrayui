<template>
  <div class="formfontdesc">
    <p>{{ $t('com.SockOpt.hint') }}</p>
    <table width="100%" class="FormTable modal-form-table">
      <thead>
        <tr>
          <td colspan="2">Settings</td>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th>
            {{ $t('com.SockOpt.label_tproxy_enable') }}
            <hint v-html="$t('com.SockOpt.hint_tproxy_enable')"></hint>
          </th>
          <td>
            <select class="input_option" v-model="sockopt.tproxy">
              <option v-for="(opt, index) in tproxyOptions" :key="index" :value="opt">{{ opt }}</option>
            </select>
            <span class="hint-color">default: off</span>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.SockOpt.label_tproxy_interface') }}
            <hint v-html="$t('com.SockOpt.hint_tproxy_interface')"></hint>
          </th>
          <td>
            <input
              type="text"
              maxlength="15"
              class="input_20_table"
              list="xrayui-interfaces"
              v-model.trim="sockopt.interface"
              autocorrect="off"
              autocapitalize="off"
              spellcheck="false"
            />
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.SockOpt.label_tproxy_domain_strategy') }}
            <hint v-html="$t('com.SockOpt.hint_tproxy_domain_strategy')"></hint>
          </th>
          <td>
            <select class="input_option" v-model="sockopt.domainStrategy">
              <option v-for="(opt, index) in domainStrategyOptions" :key="index" :value="opt">{{ opt }}</option>
            </select>
            <span class="hint-color">default: AsIs</span>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.SockOpt.label_tproxy_mark') }}
            <hint v-html="$t('com.SockOpt.hint_tproxy_mark')"></hint>
          </th>
          <td>
            <input type="number" maxlength="3" class="input_6_table" v-model="sockopt.mark" />
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.SockOpt.label_tcpmptcp') }}
            <hint v-html="$t('com.SockOpt.hint_tcpmptcp')"></hint>
          </th>
          <td>
            <input type="checkbox" v-model="sockopt.tcpMptcp" />
            <span class="hint-color">default: false</span>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.SockOpt.label_tcp_keepalive_idle') }}
            <hint v-html="$t('com.SockOpt.hint_tcp_keepalive_idle')"></hint>
          </th>
          <td>
            <input type="number" :min="keepAliveMin" :max="keepAliveMax" class="input_6_table" v-model.number="sockopt.tcpKeepAliveIdle" />
            <span class="hint-color">{{ keepAliveDefault }}</span>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.SockOpt.label_tcp_keepalive_interval') }}
            <hint v-html="$t('com.SockOpt.hint_tcp_keepalive_interval')"></hint>
          </th>
          <td>
            <input type="number" :min="keepAliveMin" :max="keepAliveMax" class="input_6_table" v-model.number="sockopt.tcpKeepAliveInterval" />
            <span class="hint-color">{{ keepAliveDefault }}</span>
          </td>
        </tr>
        <tr v-if="proxyType === 'inbound'">
          <th>
            {{ $t('com.SockOpt.label_v6only') }}
            <hint v-html="$t('com.SockOpt.hint_v6only')"></hint>
          </th>
          <td>
            <input type="checkbox" v-model="sockopt.v6only" />
            <span class="hint-color">default: false</span>
          </td>
        </tr>
        <tr v-if="supportsHappyEyeballs">
          <th>
            {{ $t('com.SockOpt.label_he_delay') }}
            <hint v-html="$t('com.SockOpt.hint_he_delay')"></hint>
          </th>
          <td>
            <input type="number" min="0" :max="happyEyeballsMax" class="input_6_table" v-model.number="tryDelayMs" />
            <span class="hint-color">default: 0 = off</span>
          </td>
        </tr>
        <tr v-if="happyEyeballs">
          <th>
            {{ $t('com.SockOpt.label_he_ipv6') }}
            <hint v-html="$t('com.SockOpt.hint_he_ipv6')"></hint>
          </th>
          <td>
            <input type="checkbox" v-model="happyEyeballs.prioritizeIPv6" />
            <span class="hint-color">default: false</span>
          </td>
        </tr>
        <tr v-if="happyEyeballs">
          <th>
            {{ $t('com.SockOpt.label_he_interleave') }}
            <hint v-html="$t('com.SockOpt.hint_he_interleave')"></hint>
          </th>
          <td>
            <input type="number" min="0" :max="happyEyeballsMax" class="input_6_table" v-model.number="happyEyeballs.interleave" />
            <span class="hint-color">default: 1</span>
          </td>
        </tr>
        <tr v-if="happyEyeballs">
          <th>
            {{ $t('com.SockOpt.label_he_concurrent') }}
            <hint v-html="$t('com.SockOpt.hint_he_concurrent')"></hint>
          </th>
          <td>
            <input type="number" min="1" :max="happyEyeballsMax" class="input_6_table" v-model.number="happyEyeballs.maxConcurrentTry" />
            <span class="hint-color">default: 4</span>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.SockOpt.label_dealer_proxy') }}
            <hint v-html="$t('com.SockOpt.hint_dealer_proxy')"></hint>
          </th>
          <td>
            <select class="input_option" v-model="sockopt.dialerProxy">
              <option value="">none</option>
              <option v-for="(opt, index) in outboundOptions" :key="index" :value="opt">{{ opt }}</option>
            </select>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script lang="ts">
  import { computed, defineComponent, ref, watch } from 'vue';
  import { XrayHappyEyeballsObject, XraySockoptObject, XrayStreamSettingsObject } from '@/modules/CommonObjects';
  import { coreSupports } from '@/modules/CoreVersion';
  import Hint from '@main/Hint.vue';
  import xrayConfig from '@modules/XrayConfig';
  export default defineComponent({
    name: 'Sockopt',
    components: {
      Hint
    },
    props: {
      transport: XrayStreamSettingsObject,
      proxyType: { type: String, default: '' }
    },
    setup(props) {
      const sockopt = ref<XraySockoptObject>(props.transport?.sockopt ?? new XraySockoptObject());

      const outboundOptions = computed(() => {
        return xrayConfig.outbounds.filter((outbound) => outbound.tag).map((outbound) => outbound.tag);
      });
      watch(
        () => props.transport,
        () => {
          if (props.transport && !props.transport?.sockopt) {
            props.transport.sockopt = sockopt.value;
          }
          sockopt.value = props.transport?.sockopt ?? new XraySockoptObject();
        },
        { immediate: true }
      );

      // Xray leaves keepalive off on inbound sockets and uses 45 s probes on outbound ones;
      // a negative value turns the outbound default off, but on an inbound Xray refuses to start with it.
      const keepAliveMin = computed(() => (props.proxyType === 'outbound' ? -1 : 0));
      const keepAliveDefault = computed(() => (props.proxyType === 'outbound' ? 'default: 45 s, -1 = off' : 'default: off'));

      const supportsHappyEyeballs = computed(() => props.proxyType === 'outbound' && coreSupports('happyEyeballs'));
      const happyEyeballs = computed(() => (supportsHappyEyeballs.value && Number(sockopt.value.happyEyeballs?.tryDelayMs) > 0 ? sockopt.value.happyEyeballs : undefined));
      const tryDelayMs = computed({
        get: () => sockopt.value.happyEyeballs?.tryDelayMs,
        set: (value) => {
          sockopt.value.happyEyeballs = { ...sockopt.value.happyEyeballs, tryDelayMs: value };
        }
      });

      return {
        sockopt,
        supportsHappyEyeballs,
        happyEyeballs,
        happyEyeballsMax: XrayHappyEyeballsObject.max,
        tryDelayMs,
        keepAliveMin,
        keepAliveMax: XraySockoptObject.keepAliveMax,
        keepAliveDefault,
        domainStrategyOptions: XraySockoptObject.domainStrategyOptions,
        tproxyOptions: XraySockoptObject.tproxyOptions,
        outboundOptions
      };
    }
  });
</script>
