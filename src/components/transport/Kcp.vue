<template>
  <tbody v-if="transport.kcpSettings">
    <tr>
      <th>
        {{ $t('com.Kcp.label_mtu') }}
        <hint v-html="$t('com.Kcp.hint_mtu')"></hint>
      </th>
      <td>
        <input type="number" maxlength="4" class="input_6_table" onkeypress="return validator.isNumber(this,event);" v-model="transport.kcpSettings.mtu" />
        <span class="xray-note">default: 1350</span>
      </td>
    </tr>
    <tr>
      <th>
        {{ $t('com.Kcp.label_tti') }}
        <hint v-html="$t('com.Kcp.hint_tti')"></hint>
      </th>
      <td>
        <input type="number" maxlength="4" class="input_6_table" onkeypress="return validator.isNumber(this,event);" v-model="transport.kcpSettings.tti" />
        <span class="xray-note">default: 50</span>
      </td>
    </tr>
    <tr>
      <th>
        {{ $t('com.Kcp.label_uplink_capacity') }}
        <hint v-html="$t('com.Kcp.hint_uplink_capacity')"></hint>
      </th>
      <td>
        <input type="number" maxlength="3" class="input_6_table" onkeypress="return validator.isNumber(this,event);" v-model="transport.kcpSettings.uplinkCapacity" />
        <span class="xray-note">default: 5</span>
      </td>
    </tr>
    <tr>
      <th>
        {{ $t('com.Kcp.label_downlink_capacity') }}
        <hint v-html="$t('com.Kcp.hint_downlink_capacity')"></hint>
      </th>
      <td>
        <input type="number" maxlength="3" class="input_6_table" onkeypress="return validator.isNumber(this,event);" v-model="transport.kcpSettings.downlinkCapacity" />
        <span class="xray-note">default: 20</span>
      </td>
    </tr>
    <tr v-if="legacyTuningSupported">
      <th>
        {{ $t('com.Kcp.label_congestion') }}
        <hint v-html="$t('com.Kcp.hint_congestion')"></hint>
      </th>
      <td>
        <input type="checkbox" class="input" v-model="transport.kcpSettings.congestion" />
        <span class="xray-note">default: false</span>
      </td>
    </tr>
    <tr v-if="legacyTuningSupported">
      <th>
        {{ $t('com.Kcp.label_read_buffer') }}
        <hint v-html="$t('com.Kcp.hint_read_buffer')"></hint>
      </th>
      <td>
        <input type="number" maxlength="3" class="input_6_table" onkeypress="return validator.isNumber(this,event);" v-model="transport.kcpSettings.readBufferSize" />
        <span class="xray-note">default: 2</span>
      </td>
    </tr>
    <tr v-if="legacyTuningSupported">
      <th>
        {{ $t('com.Kcp.label_write_buffer') }}
        <hint v-html="$t('com.Kcp.hint_write_buffer')"></hint>
      </th>
      <td>
        <input type="number" maxlength="3" class="input_6_table" onkeypress="return validator.isNumber(this,event);" v-model="transport.kcpSettings.writeBufferSize" />
        <span class="xray-note">default: 2</span>
      </td>
    </tr>
    <tr v-if="cwndSupported">
      <th>
        {{ $t('com.Kcp.label_cwnd_multiplier') }}
        <hint v-html="$t('com.Kcp.hint_cwnd_multiplier')"></hint>
      </th>
      <td>
        <input type="number" min="1" maxlength="4" class="input_6_table" onkeypress="return validator.isNumber(this,event);" v-model="transport.kcpSettings.cwndMultiplier" />
        <span class="xray-note">default: 1</span>
      </td>
    </tr>
    <tr v-if="cwndSupported">
      <th>
        {{ $t('com.Kcp.label_max_sending_window') }}
        <hint v-html="$t('com.Kcp.hint_max_sending_window')"></hint>
      </th>
      <td>
        <input type="number" maxlength="10" class="input_12_table" onkeypress="return validator.isNumber(this,event);" v-model="transport.kcpSettings.maxSendingWindow" />
        <span class="xray-note">default: 2097152</span>
      </td>
    </tr>
    <tr>
      <th>
        {{ $t('com.Kcp.label_seed') }}
        <hint v-html="$t('com.Kcp.hint_seed')"></hint>
      </th>
      <td>
        <input type="text" class="input_25_table" v-model="transport.kcpSettings.seed" />
        <span class="xray-note"></span>
        <span class="row-buttons">
          <button type="button" class="button_gen button_gen_small" @click="regenerate_seed()">{{ $t('labels.regenerate') }}</button>
        </span>
      </td>
    </tr>
    <tr v-if="transport.kcpSettings.header">
      <th>
        {{ $t('com.Kcp.label_header') }}
        <hint v-html="$t('com.Kcp.hint_header')"></hint>
      </th>
      <td>
        <select class="input_option" v-model="transport.kcpSettings.header.type">
          <option v-for="(opt, index) in headerTypes" :key="index" :value="opt">{{ opt }}</option>
        </select>
        <span class="xray-note">default: none</span>
      </td>
    </tr>
  </tbody>
</template>

<script lang="ts">
  import { computed, defineComponent, ref } from 'vue';
  import { XrayStreamSettingsObject } from '@/modules/CommonObjects';
  import Hint from '@main/Hint.vue';
  import { XrayStreamKcpSettingsObject } from '@/modules/TransportObjects';
  import { coreSupports } from '@/modules/CoreVersion';

  export default defineComponent({
    name: 'Kcp',
    components: {
      Hint
    },
    props: {
      transport: XrayStreamSettingsObject,
      proxyType: String
    },
    setup(props) {
      const transport = ref<XrayStreamSettingsObject>(props.transport ?? new XrayStreamSettingsObject());

      const regenerate_seed = () => {
        if (!transport.value.kcpSettings) return;
        const randomBytes = crypto.getRandomValues(new Uint8Array(16));
        transport.value.kcpSettings.seed = Array.from(randomBytes)
          .map((byte) => byte.toString(16).padStart(2, '0'))
          .join('');
      };

      const legacyTuningSupported = computed(() => coreSupports('kcpLegacyTuning'));
      const cwndSupported = computed(() => coreSupports('kcpCwnd'));

      return {
        transport,
        legacyTuningSupported,
        cwndSupported,
        regenerate_seed,
        headerTypes: XrayStreamKcpSettingsObject.headerTypes
      };
    }
  });
</script>
