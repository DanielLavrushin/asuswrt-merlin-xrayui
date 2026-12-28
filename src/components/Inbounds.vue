<template>
  <table width="100%" class="FormTable">
    <thead>
      <tr>
        <td colspan="2">{{ $t('com.Inbounds.title') }}</td>
      </tr>
    </thead>
    <tbody>
      <tr>
        <th>{{ $t('com.Inbounds.label_create_new') }}</th>
        <td>
          <select class="input_option" v-model="selectedInboundType" @keydown="openList" @change="edit_proxy()">
            <option :value="undefined" disabled hidden></option>
            <option v-for="(opt, index) in availableProxies" :key="index" :value="opt.protocol">
              {{ opt.protocol }}
            </option>
          </select>
        </td>
      </tr>
      <draggable
        v-if="config.inbounds.length"
        tag="slot"
        :list="config.inbounds"
        handle=".drag-handle"
        :item-key="rowKey"
        :filter="'input,select,textarea,label,.row-buttons'"
        :delay="100"
        :delayOnTouchOnly="true"
        :preventOnFilter="false"
      >
        <template #item="{ element: proxy, index }">
          <tr v-show="!proxy.isSystem()" class="proxy-row">
            <th class="drag-handle">
              <span class="grip drag-handle" aria-hidden="true"></span>
              {{ proxy.tag == '' ? 'no tag' : proxy.tag! }}
            </th>
            <td>
              <button type="button" class="hint tag" @click="edit_proxy(proxy)">
                <span v-show="proxy.streamSettings?.network" :class="['proxy-label', 'tag']">
                  {{ proxy.protocol }}
                </span>
              </button>
              <span v-show="proxy.streamSettings?.network && proxy.streamSettings?.network != 'tcp'" :class="['proxy-label', proxy.streamSettings?.network]">
                {{ proxy.streamSettings?.network }}
              </span>
              <span v-show="proxy.streamSettings?.security && proxy.streamSettings?.security != 'none'" :class="['proxy-label', proxy.streamSettings?.security]">
                {{ proxy.streamSettings?.security }}
              </span>
              <span v-show="proxy.streamSettings?.sockopt?.tproxy === 'tproxy'" :class="['proxy-label', proxy.streamSettings?.sockopt?.tproxy]">{{
                proxy.streamSettings?.sockopt?.tproxy
              }}</span>
              <span class="row-buttons">
                <button type="button" class="button_gen button_gen_small" @click="show_transport(proxy)">
                  {{ $t('labels.transport') }}
                </button>
                <button type="button" class="button_gen button_gen_small" @click="show_sniffing(proxy)">
                  {{ $t('labels.sniffing') }}
                </button>
                <button type="button" :aria-label="$t('labels.edit')" class="button_gen button_gen_small" @click="edit_proxy(proxy)" :title="$t('labels.edit')">&#8494;</button>
                <button type="button" :aria-label="$t('labels.delete')" class="button_gen button_gen_small" @click="remove_proxy(proxy)" :title="$t('labels.delete')">&#10005;</button>
              </span>
            </td>
          </tr>
        </template>
      </draggable>
    </tbody>
  </table>

  <modal ref="inboundModal" :title="$t('com.Inbounds.modal_title_inbound_settings')">
    <component ref="inboundComponentRef" :is="inboundComponent" :inbound="selectedInbound" />
    <template v-slot:footer>
      <input class="button_gen button_gen_small" type="button" :value="$t('labels.save')" @click.prevent="save_inbound" />
    </template>
  </modal>
</template>

<script lang="ts">
  import { defineComponent, ref, computed, nextTick } from 'vue';
  import engine from '@/modules/Engine';
  import Modal from '@main/Modal.vue';

  import { IProtocolType } from '@/modules/Interfaces';
  import { XrayProtocol } from '@/modules/CommonObjects';
  import { XrayInboundObject } from '@/modules/InboundObjects';
  import { XrayProtocolOption } from '@/modules/CommonObjects';

  import { xrayProtocols } from '@/modules/XrayConfig';
  import { XrayProtocolMode } from '@/modules/Options';

  import DocodemoDoorInbound from '@ibd/DocodemoDoorInbound.vue';
  import VmessInbound from '@ibd/VmessInbound.vue';
  import VlessInbound from '@ibd/VlessInbound.vue';
  import HttpInbound from '@ibd/HttpInbound.vue';
  import ShadowsocksInbound from '@ibd/ShadowsocksInbound.vue';
  import SocksInbound from '@ibd/SocksInbound.vue';
  import TrojanInbound from '@ibd/TrojanInbound.vue';
  import WireguardInbound from '@ibd/WireguardInbound.vue';
  import TunInbound from '@ibd/TunInbound.vue';
  import HysteriaInbound from '@ibd/HysteriaInbound.vue';
  import draggable from 'vuedraggable';
  import { rowKey } from '@/modules/RowKey';
  import { openList } from '@/modules/View';

  import { useI18n } from 'vue-i18n';

  export default defineComponent({
    name: 'Inbounds',
    emits: ['show-transport', 'show-sniffing'],
    components: {
      Modal,
      draggable
    },
    setup(props, { emit }) {
      const { t } = useI18n();
      const config = ref(engine.xrayConfig);
      const availableProxies = ref<XrayProtocolOption[]>(xrayProtocols.filter((p) => p.modes & XrayProtocolMode.Inbound));
      const selectedInboundType = ref<string>();
      const selectedInbound = ref<any>();
      const inboundModal = ref();
      const inboundComponentRef = ref();

      const inboundComponent = computed(() => {
        switch (selectedInboundType.value) {
          case XrayProtocol.DOKODEMODOOR:
            return DocodemoDoorInbound;
          case XrayProtocol.VMESS:
            return VmessInbound;
          case XrayProtocol.VLESS:
            return VlessInbound;
          case XrayProtocol.HTTP:
            return HttpInbound;
          case XrayProtocol.SHADOWSOCKS:
            return ShadowsocksInbound;
          case XrayProtocol.SOCKS:
            return SocksInbound;
          case XrayProtocol.TROJAN:
            return TrojanInbound;
          case XrayProtocol.WIREGUARD:
            return WireguardInbound;
          case XrayProtocol.TUN:
            return TunInbound;
          case XrayProtocol.HYSTERIA:
            return HysteriaInbound;
          default:
            return null;
        }
      });

      const show_transport = async (inbound: XrayInboundObject<IProtocolType>) => {
        emit('show-transport', inbound, 'inbound');
      };
      const show_sniffing = async (inbound: XrayInboundObject<IProtocolType>) => {
        emit('show-sniffing', inbound);
      };

      const edit_proxy = async (proxy: XrayInboundObject<IProtocolType> | undefined = undefined) => {
        if (proxy) {
          selectedInbound.value = proxy;
          selectedInboundType.value = proxy.protocol;
        }
        // the tag input edits the live object, so references are renamed once on close, not on every keystroke
        const originalTag = proxy?.tag;

        await nextTick();

        inboundModal.value.show(() => {
          if (proxy && originalTag) renameTagRefs(proxy, originalTag);
          selectedInbound.value = selectedInboundType.value = undefined;
        });
      };

      const renameTagRefs = (inbound: XrayInboundObject<IProtocolType>, originalTag: string) => {
        const newTag = inbound.tag;
        if (!newTag || newTag === originalTag) return;
        // the tag belongs to another inbound: renaming would merge its rules irreversibly, so keep the old tag
        if (config.value.inbounds.some((i) => i !== inbound && i.tag === newTag)) {
          inbound.tag = originalTag;
          return;
        }
        [...(config.value.routing?.rules ?? []), ...(config.value.routing?.disabled_rules ?? [])].forEach((r) => {
          if (r.inboundTag?.includes(originalTag)) r.inboundTag = r.inboundTag.map((tag) => (tag === originalTag ? newTag : tag));
        });
      };
      const remove_proxy = async (proxy: XrayInboundObject<IProtocolType>) => {
        if (!window.confirm(t('com.Inbounds.alert_delete_confirm'))) return;

        if (proxy.tag) {
          const allRules = [...(config.value.routing?.rules || []), ...(config.value.routing?.disabled_rules || [])].filter((rule) => rule.inboundTag);
          const rulesWithTag = allRules.filter((rule) => rule.inboundTag && proxy.tag && rule.inboundTag.includes(proxy.tag));
          if (rulesWithTag && rulesWithTag.length > 0) {
            alert(t('com.Inbounds.alert_delete_tag_in_rules_use', [rulesWithTag.map((rule) => rule.name).join(', '), proxy.tag]));
            return;
          }
        }

        let index = config.value.inbounds.indexOf(proxy);
        config.value.inbounds.splice(index, 1);
      };

      const save_inbound = async () => {
        let inbound = inboundComponentRef.value.inbound;
        if (config.value.inbounds.filter((i) => i != inbound && i.tag == inbound.tag).length > 0) {
          alert(t('com.Inbounds.alert_tag_exists'));
          return;
        }

        let index = config.value.inbounds.indexOf(inbound);
        if (index >= 0) {
          config.value.inbounds[index] = inbound;
        } else {
          config.value.inbounds.push(inbound);
        }

        inboundModal.value.close();
      };

      return {
        config,
        inboundComponent,
        inboundComponentRef,
        inboundModal,
        selectedInbound,
        availableProxies,
        selectedInboundType,
        openList,
        rowKey,
        edit_proxy,
        remove_proxy,
        save_inbound,
        show_transport,
        show_sniffing
      };
    }
  });
</script>
