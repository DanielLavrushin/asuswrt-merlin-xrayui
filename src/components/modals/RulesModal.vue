<template>
  <modal width="755" ref="modalList" :title="$t('com.RulesModal.modal_title')">
    <table class="FormTable modal-form-table">
      <thead>
        <tr>
          <td colspan="4">{{ $t('com.RulesModal.modal_title2') }}</td>
        </tr>
      </thead>
      <draggable
        v-if="allRules.length"
        tag="tbody"
        :list="allRules"
        handle=".drag-handle"
        @end="reindexRules"
        :item-key="(r:XrayRoutingRuleObject) => r.idx"
        :filter="'input,select,textarea,label,.row-buttons'"
        :delay="150"
        :preventOnFilter="false"
      >
        <template #item="{ element: r, index }">
          <tr v-show="(r.filtered && filterText) || !filterText" v-if="!r.isSystem()">
            <th class="drag-handle">
              <span class="grip drag-handle" aria-hidden="true"></span>
              <label>
                <input type="checkbox" v-model="r.enabled" @change.prevent="on_off_rule(r, index)" />
                {{ $t('com.RulesModal.rule_no', [index + 1]) }}
              </label>
            </th>

            <td style="color: var(--x-accent)">
              {{ !r.name ? getRuleName(r) : r.name }}
            </td>
            <td>
              <select
                class="input_option rule-target"
                :aria-label="`${r.name || getRuleName(r)}: ${$t('com.RulesModal.reassign_field_outbound')}`"
                :value="targetKey(r)"
                @change="retarget([r], ($event.target as HTMLSelectElement).value)"
              >
                <option v-if="!targetOptions.some((o) => o.key === targetKey(r))" :value="targetKey(r)">{{ $t('com.RulesModal.target_missing', [targetLabel(targetKey(r))]) }}</option>
                <option v-for="opt in targetOptions" :key="opt.key" :value="opt.key">{{ opt.label }}</option>
              </select>
              <span v-if="balancerNowText(r)" class="balancer-now" :title="balancerNowText(r) + '\n' + $t('com.BalancerModal.hint_now')">&rarr; {{ balancerNowText(r) }}</span>
            </td>
            <td>
              <text v-show="r.isSystem()">system rule</text>
              <span class="row-buttons">
                <input class="button_gen button_gen_small" type="button" :value="$t('labels.edit')" @click.prevent="editRule(r)" />
                <input :aria-label="$t('labels.delete')" class="button_gen button_gen_small" type="button" value="&#10005;" :title="$t('labels.delete')" @click.prevent="deleteRule(r)" />
              </span>
            </td>
          </tr>
        </template>
      </draggable>
      <tbody v-else>
        <tr>
          <td colspan="4" style="color: var(--x-accent)">{{ $t('com.RulesModal.no_rules_defined') }}</td>
        </tr>
      </tbody>
    </table>
    <template v-slot:footer>
      <label class="rule-filter">
        <input type="text" :placeholder="$t('com.RulesModal.filter')" :aria-label="$t('com.RulesModal.filter')" v-model="filterText" @input="filter_rules" />
      </label>
      <input class="button_gen button_gen_small" type="button" :value="$t('com.RulesModal.reassign')" :disabled="!usedTargets.length" @click.prevent="openReassign" />
      <input class="button_gen button_gen_small" type="button" :value="$t('com.RulesModal.add_new_rule')" @click.prevent="addRule" />
    </template>
  </modal>
  <modal width="500" ref="modalReassign" :title="$t('com.RulesModal.reassign_title')">
    <table class="FormTable modal-form-table">
      <tbody>
        <tr>
          <th>
            {{ $t('com.RulesModal.label_reassign_field') }}
            <hint v-html="$t('com.RulesModal.hint_reassign_field')"></hint>
          </th>
          <td>
            <select class="input_option" v-model="reassignField" :aria-label="$t('com.RulesModal.label_reassign_field')">
              <option value="outbound">{{ $t('com.RulesModal.reassign_field_outbound') }}</option>
              <option value="inbound">{{ $t('com.RulesModal.reassign_field_inbound') }}</option>
            </select>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.RulesModal.label_reassign_from') }}
            <hint v-html="$t('com.RulesModal.hint_reassign_from')"></hint>
          </th>
          <td>
            <select class="input_option" v-model="reassignFrom" v-if="reassignFromOptions.length" :aria-label="$t('com.RulesModal.label_reassign_from')">
              <option v-for="opt in reassignFromOptions" :key="opt.key" :value="opt.key">{{ opt.label }} ({{ opt.count }})</option>
            </select>
            <span class="xray-note" v-else>{{ $t('com.RulesModal.reassign_nothing') }}</span>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.RulesModal.label_reassign_to') }}
            <hint v-html="$t('com.RulesModal.hint_reassign_to')"></hint>
          </th>
          <td>
            <select class="input_option" v-model="reassignTo" :aria-label="$t('com.RulesModal.label_reassign_to')">
              <option v-for="opt in reassignToOptions" :key="opt.key" :value="opt.key" :disabled="opt.key === reassignFrom">{{ opt.label }}</option>
            </select>
          </td>
        </tr>
        <tr v-if="reassignReady && reassignPlan.skip.length">
          <td colspan="2" class="xray-note">{{ $t('com.RulesModal.reassign_skipped', [reassignPlan.skip.length]) }}</td>
        </tr>
      </tbody>
    </table>
    <template v-slot:footer>
      <span class="xray-note reassign-summary" v-if="reassignReady">{{ $t('com.RulesModal.reassign_summary', [reassignPlan.change.length]) }}</span>
      <input class="button_gen button_gen_small" type="button" :value="$t('com.RulesModal.reassign_apply')" :disabled="!reassignReady || !reassignPlan.change.length" @click.prevent="reassign" />
    </template>
  </modal>
  <modal width="755" ref="modalAdd" title="Rule">
    <table class="FormTable modal-form-table">
      <tbody>
        <tr>
          <th>
            {{ $t('com.RulesModal.label_friendly_name') }}
            <hint v-html="$t('com.RulesModal.hint_friendly_name')"></hint>
          </th>
          <td>
            <input v-model="currentRule.name" type="text" class="input_25_table" :readonly="currentRule.isSystem()" />
            <span class="xray-note"></span>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.RulesModal.label_rule_tag') }}
            <hint v-html="$t('com.RulesModal.hint_rule_tag')"></hint>
          </th>
          <td>
            <input v-model.trim="ruleTag" type="text" class="input_25_table" />
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.RulesModal.label_target_type') }}
            <hint v-html="$t('com.RulesModal.hint_target_type')"></hint>
          </th>
          <td>
            <select class="input_option" v-model="targetType" @change="onTargetTypeChange">
              <option value="outbound">{{ $t('com.RulesModal.target_outbound') }}</option>
              <option value="balancer">{{ $t('com.RulesModal.target_balancer') }}</option>
            </select>
          </td>
        </tr>
        <tr v-if="targetType === 'outbound'">
          <th>
            {{ $t('com.RulesModal.label_outbound_tag') }}
            <hint v-html="$t('com.RulesModal.hint_outbound_tag')"></hint>
          </th>
          <td>
            <select class="input_option" v-model="currentRule.outboundTag">
              <option v-for="opt in outbounds" :key="opt" :value="opt">
                {{ opt }}
              </option>
            </select>
          </td>
        </tr>
        <tr v-if="targetType === 'balancer'">
          <th>
            {{ $t('com.RulesModal.label_balancer_tag') }}
            <hint v-html="$t('com.RulesModal.hint_balancer_tag')"></hint>
          </th>
          <td>
            <select class="input_option" v-model="currentRule.balancerTag">
              <option v-for="opt in balancerTags" :key="opt" :value="opt">
                {{ opt }}
              </option>
            </select>
            <span class="xray-note" v-if="!balancerTags.length">{{ $t('com.RulesModal.no_balancers') }}</span>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.RulesModal.label_inbound_tags') }}
            <hint v-html="$t('com.RulesModal.hint_inbound_tags')"></hint>
          </th>
          <td>
            <div v-for="(opt, index) in inbounds" :key="index">
              <label :for="'inbound-' + index" class="settingvalue">
                <input v-model="currentRule.inboundTag" type="checkbox" class="input" :value="opt" :id="'inbound-' + index" />
                {{ opt.toUpperCase() }}
              </label>
            </div>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.RulesModal.label_users') }}
            <hint v-html="$t('com.RulesModal.hint_users')"></hint>
          </th>
          <td>
            <div class="flex-checkbox">
              <div v-for="(opt, index) in users" :key="index">
                <label :for="'user-' + index" class="settingvalueclass">
                  <input v-model="currentRule.user" type="checkbox" class="input" :value="opt" :id="'user-' + index" />
                  {{ opt }}
                </label>
              </div>
            </div>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.RulesModal.label_network') }}
            <hint v-html="$t('com.RulesModal.hint_network')"></hint>
          </th>
          <td>
            <select class="input_option" v-model="currentRule.network">
              <option v-for="opt in networkOptions" :key="opt" :value="opt">
                {{ opt }}
              </option>
            </select>
            <span class="xray-note"></span>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.RulesModal.label_protocols') }}
            <hint v-html="$t('com.RulesModal.hint_protocols')"></hint>
          </th>
          <td>
            <div v-for="(opt, index) in protocolOptions" :key="index">
              <input type="checkbox" v-model="currentRule.protocol" class="input" :value="opt" :id="'protoopt-' + index" />
              <label :for="'protoopt-' + index" class="settingvalue">
                {{ opt }}
              </label>
            </div>
          </td>
        </tr>
        <tr>
          <th class="tags-cell">
            {{ $t('com.RulesModal.label_domains') }}
            <div class="prefix-tags">
              <button type="button" class="proxy-label tag geo-tag-prefix" @click="setPrefix('geosite:', domainsRef)">geosite:</button>
              <button type="button" class="proxy-label tag geo-tag-prefix" @click="setPrefix('ext:xrayui:', domainsRef)">ext:xrayui:</button>
            </div>
            <hint v-html="$t('com.RulesModal.hint_domains')"></hint>
          </th>
          <td>
            <div class="textarea-wrapper autocomplete">
              <textarea ref="domainsRef" v-model="domains" rows="10" @input="onInput" @keydown="onKeydown"></textarea>
              <ul v-if="showSuggestionList && activeField === 'domains'" class="suggestion-list">
                <li v-for="(opt, idx) in suggestionList" :key="opt" :class="{ active: idx === suggestionIndex }" @mousedown.prevent="chooseSuggestion(idx, domainsRef)">
                  {{ currentPrefix + opt }}
                </li>
              </ul>
            </div>
          </td>
        </tr>
        <tr>
          <th class="tags-cell">
            {{ $t('com.RulesModal.label_target_ips') }}
            <div class="prefix-tags">
              <button type="button" class="proxy-label tag geo-tag-prefix" @click="setPrefix('geoip:', ipsRef)">geoip:</button>
            </div>
            <hint v-html="$t('com.RulesModal.hint_target_ips')"></hint>
          </th>
          <td>
            <div class="textarea-wrapper autocomplete">
              <textarea ref="ipsRef" v-model="ips" rows="10" @input="onInput" @keydown="onKeydown"></textarea>
              <ul v-if="showSuggestionList && activeField === 'ips'" class="suggestion-list">
                <li v-for="(opt, idx) in suggestionList" :key="opt" :class="{ active: idx === suggestionIndex }" @mousedown.prevent="chooseSuggestion(idx, ipsRef)">
                  {{ currentPrefix + opt }}
                </li>
              </ul>
            </div>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.RulesModal.label_target_ports') }}
            <hint v-html="$t('com.RulesModal.hint_target_ports')"></hint>
          </th>
          <td>
            <input v-model="currentRule.port" type="text" class="input_25_table" />
            <span class="xray-note"></span>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.RulesModal.label_source_ips') }}
            <hint v-html="$t('com.RulesModal.hint_source_ips')"></hint>
          </th>
          <td>
            <div class="textarea-wrapper">
              <textarea v-model="source" rows="3"></textarea>
            </div>
            <span class="xray-note"></span>
          </td>
        </tr>
        <tr>
          <th>
            {{ $t('com.RulesModal.label_source_ports') }}
            <hint v-html="$t('com.RulesModal.hint_source_ports')"></hint>
          </th>
          <td>
            <input v-model="currentRule.sourcePort" type="text" class="input_25_table" />
            <span class="xray-note"></span>
          </td>
        </tr>
      </tbody>
    </table>
    <template v-slot:footer>
      <input class="button_gen button_gen_small" type="button" :value="$t('labels.save')" @click.prevent="saveRule" />
    </template>
  </modal>
</template>

<script lang="ts">
  import { defineComponent, ref, computed, nextTick, watch, toRaw, Ref } from 'vue';
  import Modal from '@main/Modal.vue';
  import xrayConfig from '@/modules/XrayConfig';
  import { XrayRoutingRuleObject } from '@/modules/CommonObjects';
  import { coreSupports } from '@/modules/CoreVersion';
  import Hint from '@main/Hint.vue';
  import draggable from 'vuedraggable';
  import { useI18n } from 'vue-i18n';
  import { EngineGeoTags } from '@modules/Engine';
  import { balancerNow } from '@/modules/LiveStatus';
  import { describeViewShort } from '@/modules/BalancerStatus';

  export default defineComponent({
    name: 'RulesModal',
    components: {
      Hint,
      Modal,
      draggable
    },
    props: {
      rules: {
        type: Array as () => XrayRoutingRuleObject[],
        default: () => [] as XrayRoutingRuleObject[]
      },
      disabled_rules: {
        type: Array as () => XrayRoutingRuleObject[],
        default: () => [] as XrayRoutingRuleObject[]
      }
    },
    setup(props, { emit }) {
      const { t } = useI18n();
      const rules = ref<XrayRoutingRuleObject[]>([...props.rules.filter((r) => !r.isSystem())]);
      const disabledRules = ref<XrayRoutingRuleObject[]>([...props.disabled_rules]);

      const allRules = computed(() => {
        return [...rules.value, ...disabledRules.value].sort((a, b) => (a.idx || 0) - (b.idx || 0));
      });

      const currentRule = ref<XrayRoutingRuleObject>(new XrayRoutingRuleObject());
      const modalList = ref<InstanceType<typeof Modal> | null>(null);
      const modalAdd = ref<InstanceType<typeof Modal> | null>(null);

      const ips = ref<string>('');
      const domains = ref<string>('');
      const source = ref<string>('');
      const ruleTag = ref<string>('');

      const outbounds = ref<string[]>([]);
      const inbounds = ref<string[]>([]);
      const users = ref<string[]>([]);
      const balancerTags = ref<string[]>([]);
      const targetType = ref<'outbound' | 'balancer'>('outbound');
      const filterText = ref<string>('');

      const balancerNowText = (r: XrayRoutingRuleObject) => {
        if (!r.balancerTag || r.outboundTag || r.enabled === false) return '';
        const edited = (xrayConfig.routing?.balancers || []).find((b) => b.tag === r.balancerTag);
        const now = balancerNow(edited);
        return now.state === 'view' ? describeViewShort(now.view, (key, args) => t(key, args)) : '';
      };

      const modalReassign = ref<InstanceType<typeof Modal> | null>(null);
      const reassignField = ref<'outbound' | 'inbound'>('outbound');
      const reassignFrom = ref('');
      const reassignTo = ref('');
      const REMOVE_INBOUND = 'remove'; // no "x:" prefix, so it can't collide with an inbound key

      // one list for both target kinds; a rule routes to exactly one of them
      const targetOptions = computed(() => [
        ...outbounds.value.map((tag) => ({ key: `o:${tag}`, label: tag })),
        ...balancerTags.value.map((tag) => ({ key: `b:${tag}`, label: `⚖ ${tag}` }))
      ]);
      const targetKey = (r: XrayRoutingRuleObject) => (r.balancerTag ? `b:${r.balancerTag}` : `o:${r.outboundTag ?? ''}`);
      const targetLabel = (key: string) => (key.startsWith('b:') ? `⚖ ${key.slice(2)}` : key.slice(2));

      // edits the shared rule objects in place, as the rule editor's v-model does
      const retarget = (targets: XrayRoutingRuleObject[], key: string) => {
        targets.forEach((r) => {
          r.outboundTag = key.startsWith('o:') ? key.slice(2) : undefined;
          r.balancerTag = key.startsWith('b:') ? key.slice(2) : undefined;
        });
        reindexRules();
      };

      // disabled rules are included, so enabling one later doesn't bring back the old target
      const userRules = computed(() => allRules.value.filter((r) => !r.isSystem()));

      const usedTargets = computed(() => {
        const counts = new Map<string, number>();
        userRules.value.forEach((r) => counts.set(targetKey(r), (counts.get(targetKey(r)) ?? 0) + 1));
        return Array.from(counts, ([key, count]) => ({ key, count, label: targetLabel(key) }));
      });
      const usedInbounds = computed(() => {
        const counts = new Map<string, number>();
        userRules.value.forEach((r) => Array.from(new Set(r.inboundTag ?? [])).forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1)));
        return Array.from(counts, ([tag, count]) => ({ key: `i:${tag}`, count, label: tag }));
      });

      const reassignFromOptions = computed(() => (reassignField.value === 'outbound' ? usedTargets.value : usedInbounds.value));
      const reassignToOptions = computed(() =>
        reassignField.value === 'outbound'
          ? targetOptions.value
          : [...inbounds.value.map((tag) => ({ key: `i:${tag}`, label: tag })), { key: REMOVE_INBOUND, label: t('com.RulesModal.reassign_remove') }]
      );
      const reassignReady = computed(() => !!reassignFrom.value && !!reassignTo.value && reassignFrom.value !== reassignTo.value);

      // which rules the current From/To would change, and which are left alone
      const reassignPlan = computed(() => {
        if (reassignField.value === 'outbound') {
          return { change: userRules.value.filter((r) => targetKey(r) === reassignFrom.value), skip: [] as XrayRoutingRuleObject[] };
        }
        const fromTag = reassignFrom.value.slice(2);
        const withFrom = userRules.value.filter((r) => r.inboundTag?.includes(fromTag));
        // a rule left with no inbound would match traffic from every inbound, so removing its only inbound is not allowed
        const onlyFrom = (r: XrayRoutingRuleObject) => reassignTo.value === REMOVE_INBOUND && (r.inboundTag ?? []).every((tag) => tag === fromTag);
        return { change: withFrom.filter((r) => !onlyFrom(r)), skip: withFrom.filter(onlyFrom) };
      });

      watch(reassignField, () => {
        reassignFrom.value = reassignFromOptions.value[0]?.key ?? '';
        reassignTo.value = '';
      });
      // From took the value To had: make the user choose To again instead of leaving both the same
      watch(reassignFrom, (from) => {
        if (reassignTo.value === from) reassignTo.value = '';
      });

      const openReassign = () => {
        reassignFrom.value = reassignFromOptions.value[0]?.key ?? '';
        reassignTo.value = '';
        modalReassign.value?.show(() => {});
      };

      const reassign = () => {
        if (!reassignReady.value) return;
        const { change } = reassignPlan.value;
        if (reassignField.value === 'outbound') {
          retarget(change, reassignTo.value);
        } else {
          const fromTag = reassignFrom.value.slice(2);
          const toTag = reassignTo.value.slice(2);
          change.forEach((r) => {
            const tags = r.inboundTag ?? [];
            r.inboundTag = reassignTo.value === REMOVE_INBOUND ? tags.filter((tag) => tag !== fromTag) : Array.from(new Set(tags.map((tag) => (tag === fromTag ? toTag : tag))));
          });
          reindexRules();
        }
        modalReassign.value?.close();
      };

      const currentPrefix = ref<'geosite:' | 'ext:xrayui:' | 'geoip:'>('geosite:');
      const activeField = ref<'domains' | 'ips' | null>(null);
      const domainsRef = ref<HTMLTextAreaElement | null>(null);
      const ipsRef = ref<HTMLTextAreaElement | null>(null);
      const suggestionList = ref<string[]>([]);
      const suggestionIndex = ref(0);
      const showSuggestionList = computed(() => suggestionList.value.length > 0);

      const geotags = computed(() => window.xray.geotags ?? ({ geosite: [], xrayui: [], geoip: [] } as EngineGeoTags));
      const tagSources = computed(() => ({
        'geosite:': geotags.value.geosite,
        'ext:xrayui:': geotags.value.xrayui,
        'geoip:': geotags.value.geoip
      }));

      // Methods
      const deleteRule = (rule: XrayRoutingRuleObject) => {
        const arr = rule.enabled ? rules : disabledRules;
        const index = arr.value.indexOf(rule);

        if (!confirm(t('com.RulesModal.alert_delete_rule_confirm'))) return;

        arr.value.splice(index, 1);
        reindexRules();
      };

      const onTargetTypeChange = () => {
        if (targetType.value === 'outbound') {
          currentRule.value.balancerTag = undefined;
        } else {
          currentRule.value.outboundTag = undefined;
        }
      };

      const addRule = () => {
        currentRule.value = new XrayRoutingRuleObject();
        domains.value = '';
        ips.value = '';
        source.value = '';
        ruleTag.value = '';
        currentRule.value.inboundTag = [];
        currentRule.value.protocol = [];
        currentRule.value.user = [];
        targetType.value = 'outbound';
        modalAdd.value?.show(() => {});
      };

      const editRule = (rule: XrayRoutingRuleObject) => {
        currentRule.value = rule;
        domains.value = rule.domain ? rule.domain.join('\n') : '';
        ips.value = rule.ip ? rule.ip.join('\n') : '';
        source.value = rule.source ? rule.source.join('\n') : '';
        ruleTag.value = rule.ruleTag ?? '';
        targetType.value = rule.balancerTag ? 'balancer' : 'outbound';
        modalAdd.value?.show(() => {});
      };

      const saveRule = () => {
        const newRule = new XrayRoutingRuleObject();
        newRule.enabled = currentRule.value.enabled;
        newRule.idx = currentRule.value.idx;
        newRule.name = currentRule.value.name;
        newRule.outboundTag = targetType.value === 'outbound' ? currentRule.value.outboundTag : undefined;
        newRule.balancerTag = targetType.value === 'balancer' ? currentRule.value.balancerTag : undefined;
        newRule.inboundTag = [...(currentRule.value.inboundTag || [])];
        newRule.network = currentRule.value.network;
        newRule.protocol = [...(currentRule.value.protocol || [])];
        newRule.user = [...(currentRule.value.user || [])];
        newRule.domain = domains.value
          ? domains.value
              .split('\n')
              .map((d) => d.trim())
              .filter((d) => d)
          : [];
        newRule.ip = ips.value
          ? ips.value
              .split('\n')
              .map((ip) => ip.trim())
              .filter((ip) => ip)
          : [];
        newRule.source = source.value
          ? source.value
              .split('\n')
              .map((s) => s.trim())
              .filter((s) => s)
          : [];

        const customListsInIps = [...newRule.ip, ...newRule.source].filter((v) => /^ext:xrayui:/i.test(v));
        if (customListsInIps.length) {
          alert(t('com.RulesModal.alert_ext_xrayui_in_ips', { entries: customListsInIps.join(', ') }));
          return;
        }

        if (ruleTag.value && allRules.value.some((r) => r !== currentRule.value && r.ruleTag === ruleTag.value)) {
          alert(t('com.RulesModal.alert_duplicate_rule_tag', { tag: ruleTag.value }));
          return;
        }
        newRule.ruleTag = ruleTag.value || undefined;

        newRule.sourcePort = currentRule.value.sourcePort;
        newRule.port = currentRule.value.port;

        const rulesArr = newRule.enabled ? rules : disabledRules;
        const indexOfRule = rulesArr.value.indexOf(currentRule.value);
        if (indexOfRule >= 0) {
          rulesArr.value[indexOfRule] = newRule;
          const edited = toRaw(currentRule.value);
          (xrayConfig.dns?.servers ?? []).forEach((server) => {
            if (typeof server !== 'string' && Array.isArray(server.rules)) {
              server.rules = (server.rules as (number | XrayRoutingRuleObject)[]).map((ref) => (toRaw(ref) === edited ? newRule : ref)) as number[] | XrayRoutingRuleObject[];
            }
          });
        } else {
          rulesArr.value.push(newRule);
        }

        reindexRules();

        modalAdd.value?.close();
      };

      const getRuleName = (rule: XrayRoutingRuleObject): string => {
        const summarize = (arr?: string[]): string => {
          if (!arr || arr.length === 0) return 'n/a';
          return arr.length > 3 ? arr.slice(0, 3).join(', ') + ' …' : arr.join(', ');
        };

        const outbound = rule.balancerTag ? `⚖ ${rule.balancerTag}` : rule.outboundTag || 'n/a';
        const domains = summarize(rule.domain);
        const ips = summarize(rule.ip);

        return `to ${outbound} | dmns: ${domains} | ips: ${ips}`;
      };

      const show = (onCloseAction: (rules: XrayRoutingRuleObject[], disabledRules: XrayRoutingRuleObject[]) => void) => {
        currentRule.value = new XrayRoutingRuleObject();

        const reverse = coreSupports('legacyReverse') ? xrayConfig.reverse : undefined;
        const reverse_bridges = reverse?.bridges?.map((o) => o.tag!).filter(Boolean) ?? [];
        const reverse_portals = reverse?.portals?.map((o) => o.tag!).filter(Boolean) ?? [];

        inbounds.value = [
          ...xrayConfig.inbounds
            .filter((o) => !o.isSystem())
            .map((o) => o.tag)
            .filter((tag): tag is string => tag !== undefined),
          ...reverse_bridges
        ];

        if (xrayConfig.dns?.tag?.length) {
          inbounds.value.push(xrayConfig.dns.tag);
        }

        outbounds.value = [
          ...xrayConfig.outbounds
            .filter((o) => !o.isSystem())
            .map((o) => o.tag)
            .filter((tag): tag is string => tag !== undefined),
          ...reverse_portals
        ];

        balancerTags.value = (xrayConfig.routing?.balancers || [])
          .map((b) => b.tag)
          .filter((tag): tag is string => !!tag);

        domains.value = currentRule.value.domain ? currentRule.value.domain.join('\n') : '';
        ips.value = currentRule.value.ip ? currentRule.value.ip.join('\n') : '';
        source.value = currentRule.value.source ? currentRule.value.source.join('\n') : '';
        users.value = [];

        xrayConfig.inbounds.forEach((proxy) => {
          const userNames = proxy?.settings?.getUserNames?.() ?? [];
          users.value = users.value.concat(userNames);
        });
        xrayConfig.outbounds.forEach((proxy) => {
          const userNames = proxy?.settings?.getUserNames?.() ?? [];
          users.value = users.value.concat(userNames);
        });
        users.value = [...new Set(users.value)];
        disabledRules.value = [...props.disabled_rules];
        rules.value = [...props.rules];

        disabledRules.value.forEach((r, idx) => {
          r.enabled = false;
        });

        modalList.value?.show(() => {
          onCloseAction(rules.value, disabledRules.value);
        });
      };

      const on_off_rule = (rule: XrayRoutingRuleObject, index: number) => {
        const stillEnabled: XrayRoutingRuleObject[] = [];
        const nowDisabled: XrayRoutingRuleObject[] = [];
        for (const r of allRules.value) {
          if (r.enabled) stillEnabled.push(r);
          else nowDisabled.push(r);
        }
        rules.value = stillEnabled;
        disabledRules.value = nowDisabled;

        reindexRules();
      };

      const reindexRules = () => {
        const oldToNew = new Map<number, number>();
        allRules.value.forEach((r, idx) => {
          oldToNew.set(r.idx, idx);
        });

        allRules.value.forEach((r, idx) => {
          r.idx = idx;
        });

        (xrayConfig.dns?.servers ?? []).forEach((server) => {
          if (server && typeof server !== 'string' && Array.isArray(server.rules)) {
            server.rules = (server.rules as (number | XrayRoutingRuleObject)[]).map((ref) =>
              typeof ref === 'number' ? oldToNew.get(ref) ?? ref : ref
            ) as number[] | XrayRoutingRuleObject[];
          }
        });

        rules.value = rules.value.sort((a, b) => (a.idx || 0) - (b.idx || 0));
        disabledRules.value = disabledRules.value.sort((a, b) => (a.idx || 0) - (b.idx || 0));

        emit('update:rules', rules.value);
        emit('update:disabled_rules', disabledRules.value);
      };

      const filter_rules = (event: Event) => {
        const pattern = filterText.value.toLowerCase();
        allRules.value.forEach((rule) => {
          rule.filtered = false;
          rule.filtered =
            rule.name?.toLowerCase().includes(pattern) ||
            rule.outboundTag?.toLowerCase().includes(pattern) ||
            rule.domain?.some((d) => d.toLowerCase().includes(pattern)) ||
            rule.ip?.some((ip) => ip.toLowerCase().includes(pattern)) ||
            rule.source?.some((s) => s.toLowerCase().includes(pattern)) ||
            rule.inboundTag?.some((tag) => tag.toLowerCase().includes(pattern));
        });
      };

      const onInput = (e: Event) => {
        const el = e.target as HTMLTextAreaElement;
        const val = el.value;
        activeField.value = el === domainsRef.value ? 'domains' : el === ipsRef.value ? 'ips' : null;
        const pos = el.selectionStart || 0;
        const ls = val.lastIndexOf('\n', pos - 1) + 1;
        const le = val.indexOf('\n', pos);
        const line = val.slice(ls, le === -1 ? val.length : le);

        const allowedregex = activeField.value === 'domains' ? /^(geosite:|ext:xrayui:)(.*)$/i : /^(geoip:)(.*)$/i;
        const m = line.match(allowedregex);
        if (!m) {
          suggestionList.value = [];
          return;
        }
        currentPrefix.value = m[1] as 'geosite:' | 'ext:xrayui:' | 'geoip:';
        const prefix = m[2].trim();

        const src = (tagSources.value[currentPrefix.value] ?? []) as string[];
        suggestionList.value = (prefix ? src.filter((s) => s.startsWith(prefix)) : src).slice(0, 10);
        suggestionIndex.value = -1;
      };

      const chooseSuggestion = (idx: number, ref: HTMLTextAreaElement | null) => {
        if (!ref) return;
        const val = ref.value;
        const pos = ref.selectionStart || 0;
        const ls = val.lastIndexOf('\n', pos - 1) + 1;
        const le = val.indexOf('\n', pos);
        const before = val.slice(0, ls);
        const after = val.slice(le === -1 ? val.length : le);
        const chosen = suggestionList.value[idx];
        ref.value = before + currentPrefix.value + chosen + after;
        if (ref === domainsRef.value) domains.value = ref.value;
        else if (ref === ipsRef.value) ips.value = ref.value;
        suggestionList.value = [];
        activeField.value = null;
        nextTick(() => {
          const p = ls + currentPrefix.value.length + chosen.length;
          ref.selectionStart = ref.selectionEnd = p;
        });
      };

      const onKeydown = (e: KeyboardEvent) => {
        if (!showSuggestionList.value) return;
        if (e.key === 'ArrowDown') {
          suggestionIndex.value = (suggestionIndex.value + 1) % suggestionList.value.length;
          e.preventDefault();
        } else if (e.key === 'ArrowUp') {
          suggestionIndex.value = (suggestionIndex.value - 1 + suggestionList.value.length) % suggestionList.value.length;
          e.preventDefault();
        } else if (e.key === 'Enter' || e.key === 'Tab') {
          if (suggestionIndex.value < 0) {
            suggestionList.value = [];
            return;
          }
          chooseSuggestion(suggestionIndex.value, e.target as HTMLTextAreaElement);
          e.preventDefault();
        } else if (e.key === 'Escape') {
          suggestionList.value = [];
          e.preventDefault();
          e.stopPropagation();
        }
      };

      const setPrefix = (p: string, ref: HTMLTextAreaElement | null) => {
        if (!ref) return;
        ref.value = ref.value ? `${ref.value}\n${p}` : p;
        if (ref === domainsRef.value) domains.value = ref.value;
        else if (ref === ipsRef.value) ips.value = ref.value;
        ref.focus();
      };

      return {
        rules,
        allRules,
        currentRule,
        modalList,
        modalAdd,
        modalReassign,
        reassignField,
        reassignFrom,
        reassignTo,
        reassignFromOptions,
        reassignToOptions,
        reassignReady,
        reassignPlan,
        targetOptions,
        targetKey,
        targetLabel,
        retarget,
        usedTargets,
        openReassign,
        reassign,
        ips,
        domains,
        source,
        ruleTag,
        outbounds,
        inbounds,
        users,
        balancerTags,
        targetType,
        filterText,
        showSuggestionList,
        suggestionList,
        suggestionIndex,
        domainsRef,
        ipsRef,
        currentPrefix,
        activeField,
        deleteRule,
        addRule,
        editRule,
        saveRule,
        show,
        getRuleName,
        balancerNowText,
        onTargetTypeChange,
        on_off_rule,
        reindexRules,
        filter_rules,
        onKeydown,
        onInput,
        chooseSuggestion,
        setPrefix,
        networkOptions: XrayRoutingRuleObject.networkOptions,
        protocolOptions: XrayRoutingRuleObject.protocolOptions
      };
    }
  });
</script>

<style scoped lang="scss">
  .balancer-now {
    display: inline-block;
    max-width: 160px;
    margin-left: 4px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: bottom;
    color: var(--x-purple);
    cursor: help;
  }
  .FormTable {
    tr th {
      width: auto;
    }

    tr:hover th {
      text-shadow: 2px 2px 25px var(--x-accent);
    }

    tr:hover > * {
      border-left-color: var(--x-accent);
    }

    tr:hover > :last-child {
      border-right-color: var(--x-accent);
    }

    tbody tr.rule-system td text {
      float: left;
      padding-left: 5px;
    }

    tbody tr.rule-system td {
      color: var(--x-purple);
    }
  }
  .rule-target {
    max-width: 160px;
  }
  @media (max-width: 600px) {
    .rule-target {
      min-width: 104px !important;
    }
    th.drag-handle,
    th.drag-handle ~ td {
      padding-inline: 4px !important;
    }
  }
  .reassign-summary {
    margin-right: 8px;
  }
  .rule-filter {
    float: left;
    input {
      text-align: center;
      width: 100px;
    }
  }

  .autocomplete {
    position: relative;
  }
  .suggestion-list {
    position: absolute;
    left: 0;
    right: 0;
    max-height: 150px;
    overflow-y: auto;
    background: var(--x-sunken);
    border: 1px solid var(--x-border);
    z-index: 10;
    list-style: none;
    padding: 10px;
    cursor: pointer;
    margin-top: -4px;
    right: -8px;
  }
  .suggestion-list li {
    padding: 5px;
    cursor: pointer;
  }
  .suggestion-list li.active,
  .suggestion-list li:hover {
    background: var(--x-hover);
    cursor: pointer;
    color: var(--x-accent);
  }

  .tags-cell {
    position: relative;

    .prefix-tags {
      display: flex;
      gap: 5px;
      position: absolute;
      bottom: 4px;
      left: 0;
      button {
        font: inherit;
        cursor: pointer;
      }
      @media (max-width: 600px) {
        display: inline-flex;
        position: static;
        flex-wrap: wrap;
        margin-top: 4px;
      }
    }
  }
</style>
