<template>
  <div class="formfontdesc">
    <p>Shadowsocks protocol is compatible with most other implementations.</p>
    <table width="100%" class="FormTable modal-form-table">
      <thead>
        <tr>
          <td colspan="2">Shadowsocks</td>
        </tr>
      </thead>
      <tbody v-if="proxy.settings">
        <outbound-common v-model:proxy="proxy" @apply-parsed="applyParsed"></outbound-common>
        <tr>
          <th>
            Shadowsocks server
            <hint> The address of the Shadowsocks server. **Required**. </hint>
          </th>
          <td>
            <input type="text" class="input_20_table" v-model="proxy.settings.servers[0].address" autocomplete="off" autocorrect="off" autocapitalize="off" />
            <span class="xray-note">required</span>
          </td>
        </tr>
        <tr>
          <th>
            Proxy port
            <hint> The port of the Shadowsocks server. **Required**. </hint>
          </th>
          <td>
            <input
              type="number"
              maxlength="5"
              class="input_6_table"
              v-model="proxy.settings.servers[0].port"
              autocorrect="off"
              autocapitalize="off"
              onkeypress="return validator.isNumber(this,event);"
            />
            <span class="xray-note">required</span>
          </td>
        </tr>
        <tr>
          <th>
            Email address
            <hint> The email address, optional, used to identify the user. </hint>
          </th>
          <td>
            <input type="text" class="input_20_table" v-model="proxy.settings.servers[0].email" autocomplete="off" autocorrect="off" autocapitalize="off" />
            <span class="xray-note">optional</span>
          </td>
        </tr>
        <tr>
          <th>
            Encryption method
            <hint> The encryption method used by the Shadowsocks server. **Required**. </hint>
          </th>
          <td>
            <select class="input_option" v-model="proxy.settings.servers[0].method">
              <option v-for="(opt, index) in encryptions" :key="index" :value="opt">
                {{ opt }}
              </option>
            </select>
            <span class="xray-note">required</span>
            <div v-if="plainCipherRemoved" style="color: var(--x-accent)">{{ $t('com.ApplyChecks.warn_ss_plain_cipher') }}</div>
          </td>
        </tr>
        <tr v-show="!['none', 'plain'].includes(proxy.settings.servers[0].method)">
          <th>
            Password
            <hint> The password for authentication. **Required**. </hint>
          </th>
          <td>
            <input type="text" class="input_20_table" v-model="proxy.settings.servers[0].password" autocomplete="off" autocorrect="off" autocapitalize="off" />
            <button type="button" @click.prevent="generate_password()" class="button_gen button_gen_small">generate</button>
            <span class="xray-note">required</span>
          </td>
        </tr>
        <tr v-if="uotSupported">
          <th>
            UDP over TCP
            <hint> When enabled, UDP over TCP (UOT) will be used. </hint>
          </th>
          <td>
            <input type="checkbox" v-model="proxy.settings.servers[0].uot" />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
<script lang="ts">
  import engine from '@/modules/Engine';
  import { computed, defineComponent, ref } from 'vue';
  import OutboundCommon from './OutboundCommon.vue';
  import { XrayOutboundObject } from '@/modules/OutboundObjects';
  import { XrayShadowsocksOutboundObject } from '@/modules/OutboundObjects';
  import { isShadowsocksPlainCipher, XrayProtocol } from '@/modules/Options';
  import { coreSupports } from '@/modules/CoreVersion';
  import { ss2022KeyBytes } from '@/modules/Shadowsocks2022';
  import Hint from '@main/Hint.vue';

  export default defineComponent({
    name: 'ShadowsocksOutbound',
    components: {
      OutboundCommon,
      Hint
    },
    props: {
      proxy: XrayOutboundObject<XrayShadowsocksOutboundObject>
    },
    setup(props, { emit }) {
      const proxy = ref<XrayOutboundObject<XrayShadowsocksOutboundObject>>(
        props.proxy ?? new XrayOutboundObject<XrayShadowsocksOutboundObject>(XrayProtocol.SHADOWSOCKS, new XrayShadowsocksOutboundObject())
      );
      const ciphers = [
        '2022-blake3-aes-128-gcm',
        '2022-blake3-aes-256-gcm',
        '2022-blake3-chacha20-poly1305',
        'aes-256-gcm',
        'aes-128-gcm',
        'chacha20-ietf-poly1305',
        'none',
        'plain'
      ];
      const plainCipherRemoved = computed(() => !coreSupports('ssPlainCipher') && isShadowsocksPlainCipher(proxy.value.settings?.servers[0].method));
      // A removed cipher the outbound already uses stays listed, so the select shows it next to the warning instead of going blank.
      const encryptions = computed(() =>
        ciphers.filter((c) => !isShadowsocksPlainCipher(c) || coreSupports('ssPlainCipher') || c === proxy.value.settings?.servers[0].method)
      );
      const uotSupported = computed(() => coreSupports('ssUot'));

      const generate_password = () => {
        if (proxy.value.settings) {
          const server = proxy.value.settings.servers[0];
          server.password = engine.generateRandomBase64(ss2022KeyBytes(server.method));
        }
      };

      const applyParsed = (parsed: XrayOutboundObject<XrayShadowsocksOutboundObject>) => {
        proxy.value.tag = proxy.value.tag || parsed.tag;
        proxy.value.surl = undefined;

        const src = parsed.settings?.servers[0];
        const dst = proxy.value.settings?.servers[0];
        if (src && dst) {
          dst.address = src.address;
          dst.port = src.port;
          dst.method = src.method;
          dst.password = src.password;
          dst.email = src.email;
          dst.uot = src.uot;
        }

        if (parsed.streamSettings) {
          proxy.value.streamSettings = parsed.streamSettings;
        }

        emit('update:proxy', proxy.value);
      };

      return {
        proxy,
        encryptions,
        plainCipherRemoved,
        uotSupported,
        generate_password,
        applyParsed
      };
    }
  });
</script>
