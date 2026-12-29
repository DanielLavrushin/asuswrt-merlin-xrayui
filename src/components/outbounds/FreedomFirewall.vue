<template>
  <tr>
    <th>
      {{ $t('com.FreedomOutbound.label_firewall') }}
      <hint v-html="$t('com.FreedomOutbound.hint_firewall')"></hint>
    </th>
    <td>
      {{ $t('labels.items', [rules.length]) }}
      <input class="button_gen button_gen_small" type="button" :value="$t('labels.manage')" @click.prevent="modalList.show()" />
      <modal width="600" ref="modalList" :title="$t('com.FreedomOutbound.modal_firewall_title')">
        <div class="formfontdesc">
          <p>{{ $t('com.FreedomOutbound.modal_firewall_desc') }}</p>
          <table class="FormTable modal-form-table">
            <draggable v-if="rules.length" tag="tbody" v-model="rules" handle=".drag-handle" :item-key="rowKey">
              <template #item="{ element: rule, index }">
                <tr>
                  <th class="drag-handle">
                    <span class="grip drag-handle" aria-hidden="true"></span>
                    {{ $t('com.RulesModal.rule_no', [index + 1]) }}
                  </th>
                  <td>{{ rule.action }}</td>
                  <td style="color: var(--x-accent)">{{ targetOf(rule) }}</td>
                  <td>
                    <span class="row-buttons">
                      <input
                        v-if="index > 0"
                        class="button_gen button_gen_small"
                        type="button"
                        value="&#8593;"
                        :aria-label="$t('labels.reorder')"
                        :title="$t('labels.reorder')"
                        @click.prevent="moveUp(index, $event)"
                      />
                      <input class="button_gen button_gen_small" type="button" :value="$t('labels.edit')" @click.prevent="edit(rule)" />
                      <input
                        class="button_gen button_gen_small"
                        type="button"
                        value="&#10005;"
                        :aria-label="$t('labels.delete')"
                        :title="$t('labels.delete')"
                        @click.prevent="rules = rules.filter((other) => other !== rule)"
                      />
                    </span>
                  </td>
                </tr>
              </template>
            </draggable>
            <tbody v-else>
              <tr class="data_tr">
                <td style="color: var(--x-accent)">{{ $t('com.RulesModal.no_rules_defined') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <template v-slot:footer>
          <input class="button_gen button_gen_small" type="button" :value="$t('labels.add')" @click.prevent="edit()" />
          <input class="button_gen button_gen_small" type="button" :value="$t('labels.close')" @click.prevent="modalList.close()" />
        </template>
      </modal>
      <modal width="600" ref="modalRule" :title="$t('com.FreedomOutbound.modal_firewall_rule_title')">
        <table class="FormTable modal-form-table">
          <tbody>
            <tr>
              <th>
                {{ $t('com.FreedomOutbound.label_firewall_action') }}
                <hint v-html="$t('com.FreedomOutbound.hint_firewall_action')"></hint>
              </th>
              <td>
                <select class="input_option" v-model="draft.action">
                  <option v-for="opt in actionOptions" :key="opt" :value="opt">{{ opt }}</option>
                </select>
              </td>
            </tr>
            <tr>
              <th>
                {{ $t('com.FreedomOutbound.label_firewall_ips') }}
                <hint v-html="$t('com.FreedomOutbound.hint_firewall_ips')"></hint>
              </th>
              <td>
                <div class="textarea-wrapper">
                  <textarea v-model="draft.ip" rows="4" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></textarea>
                </div>
                <span class="xray-note">{{ $t('com.FreedomOutbound.note_firewall_ips') }}</span>
              </td>
            </tr>
            <tr>
              <th>
                {{ $t('com.FreedomOutbound.label_firewall_ports') }}
                <hint v-html="$t('com.FreedomOutbound.hint_firewall_ports')"></hint>
              </th>
              <td>
                <input type="text" class="input_20_table" v-model="draft.port" autocomplete="off" autocorrect="off" autocapitalize="off" />
                <span class="xray-note">{{ $t('com.FreedomOutbound.note_firewall_ports') }}</span>
              </td>
            </tr>
            <tr>
              <th>
                {{ $t('com.RulesModal.label_network') }}
                <hint v-html="$t('com.RulesModal.hint_network')"></hint>
              </th>
              <td>
                <select class="input_option" v-model="draft.network">
                  <option v-for="opt in networkOptions" :key="opt" :value="opt">{{ opt || 'tcp,udp' }}</option>
                </select>
              </td>
            </tr>
            <template v-if="draft.action === 'block'">
              <tr v-if="supportsDelay">
                <th>
                  {{ $t('com.FreedomOutbound.label_udp_noise_delay') }}
                  <hint v-html="$t('com.FreedomOutbound.hint_firewall_delay')"></hint>
                </th>
                <td>
                  <input type="text" class="input_6_table" v-model="draft.delay" autocomplete="off" autocorrect="off" autocapitalize="off" />
                  <span class="xray-note">default: 30-90</span>
                </td>
              </tr>
              <tr v-if="supportsDelay">
                <th>
                  {{ $t('com.GeneralOptionsModal.label_logs_level') }}
                  <hint v-html="$t('com.FreedomOutbound.hint_firewall_log_level')"></hint>
                </th>
                <td>
                  <select class="input_option" v-model="draft.logLevel">
                    <option v-for="opt in logLevelOptions" :key="opt" :value="opt">{{ opt }}</option>
                  </select>
                  <span class="xray-note">default: info</span>
                </td>
              </tr>
              <template v-if="supportsReply">
                <tr>
                  <th>
                    {{ $t('com.BlackholeOutbound.label_response') }}
                    <hint v-html="$t('com.FreedomOutbound.hint_firewall_reply')"></hint>
                  </th>
                  <td>
                    <select class="input_option" v-model="draft.replyType">
                      <option v-for="opt in replyOptions" :key="opt" :value="opt">{{ opt }}</option>
                    </select>
                    <span class="xray-note">default: none</span>
                  </td>
                </tr>
                <tr v-if="draft.replyType === 'custom'">
                  <th>
                    {{ $t('com.FreedomOutbound.label_firewall_reply_data') }}
                    <hint v-html="$t('com.FreedomOutbound.hint_firewall_reply_data')"></hint>
                  </th>
                  <td>
                    <input type="text" class="input_32_table" v-model="draft.replyData" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
                  </td>
                </tr>
              </template>
            </template>
          </tbody>
        </table>
        <template v-slot:footer>
          <input class="button_gen button_gen_small" type="button" :value="$t('labels.save')" @click.prevent="save" />
        </template>
      </modal>
    </td>
  </tr>
</template>
<script lang="ts">
  import { computed, defineComponent, nextTick, PropType, ref } from 'vue';
  import { useI18n } from 'vue-i18n';
  import draggable from 'vuedraggable';
  import { XrayFreedomOutboundObject, XrayFreedomRuleObject } from '@/modules/OutboundObjects';
  import { coreSupports } from '@/modules/CoreVersion';
  import { isIPRule, isPortList } from '@/modules/validators';
  import { rowKey } from '@/modules/RowKey';
  import Modal from '@main/Modal.vue';
  import Hint from '@main/Hint.vue';

  const draftOf = (source: XrayFreedomRuleObject) => {
    const rule = XrayFreedomRuleObject.normalize(source);
    return {
      action: rule.action,
      ip: [rule.ip ?? []].flat().join('\n'),
      port: String(rule.port ?? ''),
      network: String(rule.network ?? ''),
      delay: String(rule.delay ?? ''),
      logLevel: rule.logLevel ?? 'info',
      replyType: rule.reply?.type ?? 'none',
      replyData: rule.reply?.customResponseData ?? ''
    };
  };

  export default defineComponent({
    name: 'FreedomFirewall',
    components: { Modal, Hint, draggable },
    props: {
      settings: { type: Object as PropType<XrayFreedomOutboundObject>, required: true }
    },
    setup(props) {
      const { t } = useI18n();
      const modalList = ref();
      const modalRule = ref();
      const edited = ref<XrayFreedomRuleObject>();
      const draft = ref(draftOf(new XrayFreedomRuleObject()));
      const rules = computed({
        get: () => XrayFreedomOutboundObject.rulesOf(props.settings),
        set: (value: XrayFreedomRuleObject[]) => XrayFreedomOutboundObject.setRules(props.settings, value)
      });

      const targetOf = (rule: XrayFreedomRuleObject) => {
        const { ip, port, network } = XrayFreedomRuleObject.normalize(rule);
        const list = [ip ?? []].flat();
        const addresses = list.length > 3 ? `${list.slice(0, 3).join(', ')} …` : list.join(', ');
        return [addresses || t('com.FreedomOutbound.firewall_all_addresses'), network, port].filter(Boolean).join(' | ');
      };

      const edit = (rule?: XrayFreedomRuleObject) => {
        edited.value = rule;
        draft.value = draftOf(rule ?? new XrayFreedomRuleObject());
        modalRule.value.show();
      };

      const moveUp = async (index: number, event: Event) => {
        const row = (event.target as HTMLElement).closest('tr');
        const list = [...rules.value];
        [list[index - 1], list[index]] = [list[index], list[index - 1]];
        rules.value = list;
        await nextTick();
        row?.querySelector('input')?.focus();
      };

      const problemOf = (rule: XrayFreedomRuleObject) => {
        const addresses = [rule.ip ?? []].flat().filter((ip) => !isIPRule(ip));
        if (addresses.length > 0) return t('com.FreedomOutbound.alert_firewall_ips', [addresses.join(', ')]);
        if (!isPortList(String(rule.port ?? ''))) return t('com.FreedomOutbound.alert_firewall_ports', [rule.port]);
        if (rule.delay && !/^\d{1,9}(-\d{1,9})?$/.test(String(rule.delay))) return t('com.FreedomOutbound.alert_firewall_delay', [rule.delay]);
        if (!/^(?:[a-z\d+/]{4})*(?:[a-z\d+/]{2}==|[a-z\d+/]{3}=)?$/i.test(rule.reply?.customResponseData ?? '')) return t('com.FreedomOutbound.alert_firewall_reply');
        return undefined;
      };

      const save = () => {
        const { replyType, replyData, ip, ...fields } = draft.value;
        const rule = XrayFreedomRuleObject.normalize({
          ...edited.value,
          ...fields,
          blockDelay: coreSupports('freedomRuleDelay') ? undefined : edited.value?.blockDelay,
          ip: ip.split(/[\s,]+/),
          reply: { type: replyType, customResponseData: replyData.trim() }
        });
        const problem = problemOf(rule);
        if (problem) {
          alert(problem);
          return;
        }
        if (rule.action === 'allow' && !rule.ip && !confirm(t('com.FreedomOutbound.confirm_firewall_allow_all'))) return;
        rules.value = edited.value ? rules.value.map((other) => (other === edited.value ? rule : other)) : [...rules.value, rule];
        modalRule.value.close();
      };

      return {
        rules,
        draft,
        modalList,
        modalRule,
        targetOf,
        edit,
        moveUp,
        save,
        rowKey,
        supportsDelay: computed(() => coreSupports('freedomRuleDelay')),
        supportsReply: computed(() => coreSupports('freedomFirewall')),
        actionOptions: XrayFreedomRuleObject.actionOptions,
        networkOptions: XrayFreedomRuleObject.networkOptions,
        logLevelOptions: XrayFreedomRuleObject.logLevelOptions,
        replyOptions: XrayFreedomRuleObject.replyOptions
      };
    }
  });
</script>
