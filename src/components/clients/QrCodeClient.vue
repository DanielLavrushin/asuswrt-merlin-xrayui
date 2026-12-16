<template>
  <button @click.prevent="showQrCode" class="button_gen button_gen_small">QR</button>
  <modal ref="modalQr" title="QR Code">
    <div style="display: flex; flex-direction: column; align-items: center; gap: 15px">
      <qrcode-vue :value="link" :size="350" level="H" render-as="svg" />
      <table class="FormTable" style="width: 100%; margin-top: 10px">
        <tbody>
          <tr>
            <th>Server Address</th>
            <td style="text-align: left">
              <input v-model.trim="customAddress" type="text" class="input_20_table" />
            </td>
          </tr>
          <tr>
            <th>Connection Name</th>
            <td style="text-align: left">
              <input v-model="customName" type="text" class="input_20_table" />
            </td>
          </tr>
          <tr>
            <th>URL</th>
            <td style="text-align: left">
              <div class="textarea-wrapper">
                <textarea ref="urlTextarea" v-model="link" readonly rows="25" @focus="selectUrl"></textarea>
              </div>
              <span class="hint-color">{{ $t('com.QrCodeClient.hint_link') }}</span>
            </td>
          </tr>
          <tr>
            <th>{{ $t('com.QrCodeClient.label_client_config') }}</th>
            <td style="text-align: left">
              <button @click.prevent="downloadConfig" :disabled="!customAddress" class="button_gen button_gen_small">{{ $t('com.QrCodeClient.download') }}</button>
              <div class="hint-color">{{ $t('com.QrCodeClient.hint_client_config') }}</div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </modal>
</template>

<script lang="ts">
  import { defineComponent, ref, computed, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import Modal from '@main/Modal.vue';
  import QrcodeVue from 'qrcode.vue';
  import { visionAllowed } from '@/modules/ClientsObjects';
  import { buildClientConfig, shadowsocksUser, SharedClient, SharedInbound, usesVlessEncryption } from '@/modules/ClientConfig';
  import engine from '@/modules/Engine';
  import { XhttpConfigError } from '@/modules/TransportObjects';

  const ADDRESS_COOKIE = 'xrayui_share_address';

  export default defineComponent({
    name: 'QrCodeClient',
    components: {
      Modal,
      QrcodeVue
    },
    props: {
      client: {
        type: Object as () => SharedClient,
        required: true
      },
      proxy: {
        type: Object as () => SharedInbound,
        required: true
      }
    },
    setup(props) {
      const { t } = useI18n();
      const modalQr = ref<InstanceType<typeof Modal> | null>(null);
      const urlTextarea = ref<HTMLTextAreaElement | null>(null);
      const customAddress = ref('');
      const customName = ref('');

      const selectUrl = () => {
        urlTextarea.value?.select();
      };

      const buildQrLink = () => {
        const p = props.proxy;
        const address = customAddress.value;
        const remark = customName.value;

        // Handle Shadowsocks protocol
        if (p.protocol === 'shadowsocks') {
          const { method, password } = shadowsocksUser(p, props.client);
          const is2022Method = method.startsWith('2022-blake3-');

          //  https://shadowsocks.org/doc/sip002.html
          if (is2022Method) {
            const encodedMethod = encodeURIComponent(method);
            const encodedPassword = encodeURIComponent(password);
            return `ss://${encodedMethod}:${encodedPassword}@${address}:${p.port}#${encodeURIComponent(remark)}`;
          }

          // Legacy Shadowsocks URI format: ss://base64(method:password)@server:port#remark
          const userInfo = `${method}:${password}`;
          const base64UserInfo = btoa(userInfo);

          return `ss://${base64UserInfo}@${address}:${p.port}#${encodeURIComponent(remark)}`;
        }

        // Handle Hysteria2 protocol
        if (p.protocol === 'hysteria') {
          const auth = props.client.auth || '';
          const queryParams = Array<{ key: string; value: string }>();
          const addParam = (key: string, value: string | undefined) => {
            if (value) queryParams.push({ key, value });
          };

          if (p.streamSettings?.tlsSettings?.serverName) {
            addParam('sni', p.streamSettings.tlsSettings.serverName);
          }
          if (p.streamSettings?.tlsSettings?.allowInsecure) {
            addParam('insecure', '1');
          }
          if (p.streamSettings?.tlsSettings?.alpn?.length) {
            addParam('alpn', p.streamSettings.tlsSettings.alpn.join(','));
          }
          const pinnedCerts = p.streamSettings?.tlsSettings?.pinnedCertificateList() ?? [];
          if (pinnedCerts.length) {
            addParam('pinSHA256', pinnedCerts.join(','));
          }

          const obfsMask = p.streamSettings?.finalmask?.udp?.[0];
          if (obfsMask?.type === 'salamander' && obfsMask.settings && 'password' in obfsMask.settings && obfsMask.settings.password) {
            addParam('obfs', 'salamander');
            addParam('obfs-password', obfsMask.settings.password as string);
          }

          const queryString = queryParams.map((param) => `${encodeURIComponent(param.key)}=${encodeURIComponent(param.value)}`).join('&');
          const qs = queryString ? `?${queryString}` : '';
          return `hy2://${encodeURIComponent(auth)}@${address}:${p.port}${qs}#${encodeURIComponent(remark)}`;
        }

        // Handle VLESS/VMESS protocols
        const serverAddress = `${address}:${p.port}`;
        const security = p.streamSettings?.realitySettings ? 'reality' : p.streamSettings?.tlsSettings ? 'tls' : 'none';
        const queryParams = Array<{ key: string; value: string }>();

        const addQueryParam = (key: string, value: string) => {
          queryParams.push({ key, value });
        };

        addQueryParam('security', security);
        if (props.client.flow && props.client.flow !== 'none' && visionAllowed(p)) addQueryParam('flow', props.client.flow);
        addQueryParam('type', p.streamSettings?.network || 'tcp');

        if (security === 'reality' && p.streamSettings?.realitySettings) {
          addQueryParam('sni', p.streamSettings.realitySettings.serverNames?.[0]!);
          addQueryParam('pbk', p.streamSettings.realitySettings.publicKey!);
          addQueryParam('sid', p.streamSettings.realitySettings.shortIds?.[0]!);
          addQueryParam('fp', p.streamSettings.realitySettings.fingerprint || 'firefox');
          addQueryParam('spx', p.streamSettings.realitySettings.spiderX ?? '');
        } else if (security === 'tls' && p.streamSettings?.tlsSettings) {
          addQueryParam('sni', p.streamSettings.tlsSettings.serverName!);
          addQueryParam('fp', p.streamSettings.tlsSettings.fingerprint || 'firefox');
          addQueryParam('alpn', p.streamSettings.tlsSettings.alpn?.join(',')!);
        }

        const queryString = queryParams
          .filter((param) => param.value !== '')
          .map((param) => `${encodeURIComponent(param.key)}=${encodeURIComponent(param.value)}`)
          .join('&');

        return `${p.protocol}://${props.client.id}@${serverAddress}?${queryString}#${encodeURIComponent(remark)}`;
      };

      // Computed property that updates when customAddress or customName changes
      const link = computed(() => buildQrLink());

      const wanAddress = () => window.xray?.router?.wan_ip || '';

      watch(customAddress, (address) => {
        if (address && address !== wanAddress()) engine.setCookie(ADDRESS_COOKIE, encodeURIComponent(address));
        else engine.deleteCookie(ADDRESS_COOKIE);
      });

      const downloadConfig = () => {
        if (usesVlessEncryption(props.proxy)) {
          alert(t('com.QrCodeClient.alert_vless_encryption'));
          return;
        }
        let config: object;
        try {
          config = buildClientConfig(props.proxy, props.client, customAddress.value);
        } catch (error) {
          if (!(error instanceof XhttpConfigError)) throw error;
          alert(t(`com.Xhttp.${error.key}`, { tag: props.proxy.tag ?? '' }));
          return;
        }
        const url = URL.createObjectURL(new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `${customName.value || 'xray-client'}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      };

      const showQrCode = () => {
        const p = props.proxy;

        // For VLESS/VMESS, ensure that security is set properly
        if (p.protocol !== 'shadowsocks' && p.protocol !== 'hysteria') {
          if (!p.streamSettings?.security || p.streamSettings.security === 'none') {
            alert('Please set security to tls or reality before generating QR code');
            return;
          }
        }

        // Set defaults when opening modal
        customAddress.value = decodeURIComponent(engine.getCookie(ADDRESS_COOKIE) || '') || wanAddress();

        // For Shadowsocks, prefer client email; for others, use proxy tag
        if (p.protocol === 'shadowsocks' && props.client.email) {
          customName.value = props.client.email;
        } else {
          customName.value = p.tag || 'XRay';
        }

        modalQr.value?.show();
      };

      return {
        showQrCode,
        link,
        modalQr,
        urlTextarea,
        customAddress,
        customName,
        selectUrl,
        downloadConfig
      };
    }
  });
</script>
