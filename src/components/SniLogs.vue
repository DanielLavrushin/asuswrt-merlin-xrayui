<template>
  <div class="sni-logs">
    <div class="log-filters">
      <span :class="['log-state', { live: running }]">{{ $t(running ? 'com.SniLogs.running' : 'com.SniLogs.stopped') }}</span>
      <input
        class="button_gen button_gen_small toggle-capture"
        type="button"
        :value="$t(running ? 'labels.stop' : 'labels.start')"
        :disabled="isSwitching"
        @click.prevent="toggleCapture()"
      />
      <span class="sni-note">{{ $t(!running && entries.length ? 'com.SniLogs.earlier' : 'com.SniLogs.about') }}</span>
      <div class="sni-actions">
        <input class="button_gen button_gen_small" type="button" :value="$t('com.SniLogs.export_csv')" :disabled="!filteredEntries.length" @click.prevent="exportCsv()" />
        <input class="button_gen button_gen_small clear-log" type="button" :value="$t('com.SniLogs.clear_logs')" :disabled="!entries.length" @click.prevent="clearLog()" />
      </div>
    </div>

    <div v-if="hasSwitchFailed" class="log-failed" role="alert">{{ $t('com.SniLogs.switch_failed') }}</div>

    <div class="log-filters">
      <input type="search" v-model="search" :placeholder="$t('com.Logs.search')" :aria-label="$t('com.Logs.search')" />
      <div class="log-switch">
        <button v-for="name in VIEWS" :key="name" type="button" :class="{ active: view === name }" :aria-pressed="view === name" @click="view = name">
          {{ $t('com.SniLogs.tab_' + name) }}
        </button>
      </div>
      <span class="log-count">{{ $t('com.Logs.shown', [filteredEntries.length, entries.length]) }}</span>
      <input v-if="search" class="button_gen button_gen_small clear-filters" type="button" :value="$t('com.Logs.clear_filters')" @click.prevent="search = ''" />
    </div>

    <div v-if="filteredEntries.length" class="log-filters sni-stats">
      <span>TCP: <b>{{ filteredEntries.filter((entry) => entry.type === 'TCP').length }}</b></span>
      <span>UDP: <b>{{ filteredEntries.filter((entry) => entry.type === 'UDP').length }}</b></span>
      <span>{{ $t('com.SniLogs.unique_sni') }}: <b>{{ domains.length }}</b></span>
      <span>{{ $t('com.SniLogs.top_domain') }}: <b>{{ domains[0].domain }} ({{ domains[0].hits }})</b></span>
      <span>{{ $t('com.SniLogs.most_active') }}: <b>{{ deviceGroups[0].name }}</b></span>
    </div>

    <div v-if="selected.size" class="log-filters sni-selected">
      <span>{{ $t('com.SniLogs.selected', [selected.size]) }}</span>
      <input class="button_gen button_gen_small" type="button" :value="$t('com.SniLogs.add_selected_to_rule')" @click.stop="openPopover(Array.from(selected), $event)" />
    </div>

    <div class="table-wrapper" tabindex="0">
      <table v-if="filteredEntries.length && view === 'live'" class="log-table">
        <thead>
          <tr>
            <th scope="col">{{ $t('com.Logs.time') }}</th>
            <th scope="col">{{ $t('com.Logs.source') }}</th>
            <th scope="col">{{ $t('com.Logs.target') }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="entry in filteredEntries" :key="entry.key">
            <td class="time">{{ entry.time }}</td>
            <td>
              {{ entry.source }}
              <span v-if="entry.source !== entry.source_ip" class="detail">{{ entry.source_ip }}</span>
            </td>
            <td>
              <span :class="['badge', entry.type.toLowerCase()]">{{ entry.type }}</span>
              {{ entry.domain }}<span class="detail">:{{ entry.target_port }}</span>{{ ' ' }}
              <span class="detail">{{ entry.target_ip }}</span>
            </td>
            <td><input class="button_gen button_gen_small add-rule" type="button" :value="$t('com.SniLogs.add_to_rule')" @click.stop="openPopover([entry.domain], $event)" /></td>
          </tr>
        </tbody>
      </table>

      <table v-else-if="filteredEntries.length" class="log-table">
        <thead>
          <tr>
            <th class="check">
              <input type="checkbox" :aria-label="$t('com.SniLogs.select_all')" :checked="areSelected(domains)" @change="setSelected(domains, $event)" />
            </th>
            <th scope="col" class="domain">{{ $t('com.SniLogs.domain') }}</th>
            <th scope="col">{{ $t('com.SniLogs.hits') }}</th>
            <th scope="col">{{ $t('com.SniLogs.protocols') }}</th>
            <th v-if="view === 'by_domain'" scope="col">{{ $t('com.SniLogs.devices') }}</th>
            <th scope="col">{{ $t('com.SniLogs.last_seen') }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody v-for="group in view === 'by_domain' ? [{ ip: '', name: '', hits: 0, domains }] : deviceGroups" :key="group.ip">
          <tr v-if="group.ip" class="group">
            <td class="check"><input type="checkbox" :aria-label="group.name" :checked="areSelected(group.domains)" @change="setSelected(group.domains, $event)" /></td>
            <td colspan="5">
              <button type="button" class="toggle-device" :aria-expanded="expanded.has(group.ip)" @click="expanded.delete(group.ip) || expanded.add(group.ip)">
                {{ expanded.has(group.ip) ? '▼' : '▶' }} {{ group.name }}
              </button>
              {{ ' ' }}
              <span v-if="group.name !== group.ip" class="detail">{{ group.ip }}</span>
              <span class="detail group-total">{{ $t('com.SniLogs.domains_count') }}: {{ group.domains.length }} · {{ $t('com.SniLogs.hits') }}: {{ group.hits }}</span>
            </td>
          </tr>
          <template v-if="!group.ip || expanded.has(group.ip)">
            <tr v-for="item in group.domains" :key="item.domain">
              <td class="check"><input type="checkbox" :aria-label="item.domain" :checked="selected.has(item.domain)" @change="setSelected([item], $event)" /></td>
              <td class="domain">{{ item.domain }}</td>
              <td>{{ item.hits }}</td>
              <td class="tight"><span v-for="type in item.protocols" :key="type" :class="['badge', type.toLowerCase()]">{{ type }}</span></td>
              <td v-if="view === 'by_domain'">
                <span v-for="[ip, device] in item.devices" :key="ip" class="badge device" :title="ip">{{ device.name }} ({{ device.hits }})</span>
              </td>
              <td class="time">{{ item.last_seen }}</td>
              <td><input class="button_gen button_gen_small add-rule" type="button" :value="$t('com.SniLogs.add_to_rule')" @click.stop="openPopover([item.domain], $event)" /></td>
            </tr>
          </template>
        </tbody>
      </table>

      <p v-else-if="state === 'loading'" class="log-empty">{{ $t('com.Logs.loading') }}</p>
      <p v-else-if="entries.length" class="log-empty">{{ $t('com.Logs.no_match') }}</p>
      <p v-else-if="state === 'ready'" class="log-empty">{{ $t(running ? 'com.SniLogs.empty' : 'com.SniLogs.empty_stopped') }}</p>
    </div>

    <Teleport to="body">
      <div v-if="popoverDomains.length" ref="popover" class="rule-popover" role="dialog" aria-modal="true" tabindex="-1" :aria-label="$t('com.SniLogs.add_to_rule')" @click.stop @keydown.esc.stop="closePopover">
        <div class="popover-header">
          <span class="popover-domain" :title="popoverDomains.join('\n')">{{ popoverDomains.length > 1 ? $t('com.SniLogs.selected', [popoverDomains.length]) : popoverDomains[0] }}</span>
          <button class="close-btn-small" type="button" :aria-label="$t('labels.close')" @click="closePopover">&times;</button>
        </div>

        <div v-if="ruleAddedMessage" class="popover-success" role="alert">{{ ruleAddedMessage }}</div>

        <div v-else class="popover-body">
          <div v-if="availableRules.length" class="existing-rules">
            <label v-for="r in availableRules" :key="r.idx" class="rule-option" :class="{ selected: selectedRuleIdx === r.idx }">
              <input type="radio" :value="r.idx" v-model="selectedRuleIdx" />
              <span class="rule-name">{{ r.name }}</span>
              <span class="rule-outbound">{{ r.outboundTag }}</span>
            </label>
          </div>
          <div v-else class="no-rules-hint">{{ $t('com.SniLogs.no_rules_available') }}</div>

          <div class="new-rule-section">
            <label class="rule-option" :class="{ selected: selectedRuleIdx === -1 }">
              <input type="radio" :value="-1" v-model="selectedRuleIdx" />
              {{ $t('com.SniLogs.create_new_rule') }}
            </label>
            <div v-if="selectedRuleIdx === -1" class="new-rule-fields">
              <input type="text" v-model="newRuleName" :placeholder="$t('com.SniLogs.rule_name')" :aria-label="$t('com.SniLogs.rule_name')" class="input-small" />
              <select v-model="selectedOutbound" :aria-label="$t('com.RulesModal.label_outbound_tag')" class="input_option input-small">
                <option v-for="tag in outboundTags" :key="tag" :value="tag">{{ tag }}</option>
              </select>
            </div>
          </div>

          <div class="popover-actions">
            <input class="button_gen button_gen_small confirm-rule" type="button" :value="$t('labels.add')" @click.prevent="confirmAddToRule" :disabled="!canAdd" />
            <input class="button_gen button_gen_small" type="button" :value="$t('labels.cancel')" @click.prevent="closePopover" />
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<script lang="ts" setup>
  import { ref, computed, reactive, onDeactivated, onUnmounted, nextTick } from 'vue';
  import axios from 'axios';
  import engine, { SubmitActions } from '@/modules/Engine';
  import xrayConfig from '@/modules/XrayConfig';
  import { listedRules, XrayRoutingRuleObject, XrayRoutingObject } from '@/modules/CommonObjects';
  import { closeLayer, Layer, openLayer } from '@/modules/Layers';
  import { placeBeside } from '@/modules/View';
  import { useI18n } from 'vue-i18n';

  interface SniEntry {
    key: number;
    time: string;
    type: string;
    source: string;
    source_ip: string;
    source_port: string;
    target_ip: string;
    target_port: string;
    domain: string;
    text: string;
  }

  interface SniDomain {
    domain: string;
    hits: number;
    protocols: Set<string>;
    devices: Map<string, { name: string; hits: number }>;
    first_seen: string;
    last_seen: string;
  }

  const props = defineProps<{ content: string; state: 'loading' | 'ready' | 'failed'; deviceName: (ip: string) => string | undefined }>();
  const search = defineModel<string>('search', { required: true });
  const running = defineModel<boolean>('running', { required: true });
  const emit = defineEmits<{ reload: [] }>();

  const { t } = useI18n();

  const VIEWS = ['by_device', 'by_domain', 'live'] as const;
  const view = ref<(typeof VIEWS)[number]>('by_device');
  const expanded = reactive(new Set<string>());
  const selected = reactive(new Set<string>());

  const LINE_RE =
    /^(?<time>\d\d:\d\d:\d\d)\.\d+,(?<type>TCP|UDP),(?<source_ip>[^,]+):(?<source_port>\d+),(?<target_ip>[^,]+):(?<target_port>\d+),(?<domain>.*\S)\s*$/;

  const entries = computed<SniEntry[]>(() => {
    const today = new Date().toISOString().slice(0, 10);
    return props.content
      .split('\n')
      .flatMap((line, key) => {
        const groups = line.match(LINE_RE)?.groups as Omit<SniEntry, 'key' | 'source' | 'text'> | undefined;
        if (!groups) return [];
        const time = new Date(`${today}T${groups.time}Z`).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
        const source = props.deviceName(groups.source_ip) || groups.source_ip;
        const { type, source_ip, source_port, target_ip, target_port, domain } = groups;
        return [{ ...groups, key, time, source, text: `${time} ${type} ${source} ${source_ip}:${source_port} ${domain}:${target_port} ${target_ip}:${target_port}`.toLowerCase() }];
      })
      .reverse();
  });

  const filteredEntries = computed(() => {
    const terms = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    return entries.value.filter((entry) => terms.every((term) => entry.text.includes(term)));
  });

  const summarize = (list: SniEntry[]): SniDomain[] => {
    const summary = new Map<string, SniDomain>();
    for (const { domain, time, type, source, source_ip } of list) {
      const item = summary.get(domain) ?? { domain, hits: 0, protocols: new Set<string>(), devices: new Map(), first_seen: time, last_seen: time };
      item.hits++;
      item.protocols.add(type);
      item.devices.set(source_ip, { name: source, hits: (item.devices.get(source_ip)?.hits ?? 0) + 1 });
      item.first_seen = time;
      summary.set(domain, item);
    }
    return Array.from(summary.values()).sort((a, b) => b.hits - a.hits);
  };

  const domains = computed(() => summarize(filteredEntries.value));

  const deviceGroups = computed(() => {
    const devices = new Map<string, SniEntry[]>();
    for (const entry of filteredEntries.value) {
      const list = devices.get(entry.source_ip);
      if (list) list.push(entry);
      else devices.set(entry.source_ip, [entry]);
    }
    return Array.from(devices, ([ip, list]) => ({ ip, name: list[0].source, hits: list.length, domains: summarize(list) })).sort((a, b) => b.hits - a.hits);
  });

  const areSelected = (items: SniDomain[]) => items.every((item) => selected.has(item.domain));
  const setSelected = (items: SniDomain[], event: Event) => {
    const isChecked = (event.target as HTMLInputElement).checked;
    items.forEach((item) => (isChecked ? selected.add(item.domain) : selected.delete(item.domain)));
  };

  const isSwitching = ref(false);
  const hasSwitchFailed = ref(false);

  const readCaptureState = async () => {
    const page = await axios.get<string>(window.location.pathname, { responseType: 'text', timeout: 10000, headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } });
    return /b4sni_isRunning: parseInt\('[1-9]/.test(page.data);
  };

  const toggleCapture = async () => {
    const wanted = !running.value;
    let isRunning = running.value;
    isSwitching.value = true;
    hasSwitchFailed.value = false;
    try {
      await engine.submit(wanted ? SubmitActions.b4sniStart : SubmitActions.b4sniStop);
      for (let attempt = 0; attempt < 10 && isRunning !== wanted; attempt++) {
        if (attempt) await new Promise((resolve) => setTimeout(resolve, 1000));
        isRunning = await readCaptureState();
      }
    } catch (error) {
      console.error('Error switching the SNI capture:', error);
    }
    running.value = isRunning;
    window.xray.server.b4sni_isRunning = isRunning;
    hasSwitchFailed.value = isRunning !== wanted;
    isSwitching.value = false;
    emit('reload');
  };

  const clearLog = async () => {
    selected.clear();
    await engine.submit(SubmitActions.b4sniClearLogs);
    emit('reload');
  };

  const popoverDomains = ref<string[]>([]);
  const popover = ref<HTMLElement>();
  let layer: Layer | undefined;
  const newRuleName = ref('');
  const selectedOutbound = ref('');
  const selectedRuleIdx = ref(-1);
  const ruleAddedMessage = ref('');
  let closeTimer: ReturnType<typeof setTimeout> | undefined;

  const availableRules = computed(() =>
    listedRules(xrayConfig.routing?.rules, xrayConfig.routing?.disabled_rules)
      .map((r, index) => ({ idx: r.idx, name: r.name || `Rule #${index + 1}`, outboundTag: r.outboundTag || '', rule: r }))
      .filter(({ rule }) => rule.enabled !== false && xrayConfig.routing?.rules?.includes(rule))
  );

  const outboundTags = computed(() =>
    xrayConfig.outbounds
      .filter((o) => !o.isSystem())
      .map((o) => o.tag)
      .filter((tag): tag is string => !!tag)
  );

  const canAdd = computed(() => selectedRuleIdx.value >= 0 || !!(newRuleName.value && selectedOutbound.value));

  const closePopover = () => {
    clearTimeout(closeTimer);
    popoverDomains.value = [];
    void closeLayer(layer);
    document.removeEventListener('click', closePopover);
  };

  const openPopover = async (names: string[], event: MouseEvent) => {
    const rect = (event.target as HTMLElement).getBoundingClientRect();
    clearTimeout(closeTimer);
    if (!popoverDomains.value.length) layer = openLayer();
    popoverDomains.value = names;
    selectedRuleIdx.value = availableRules.value[0]?.idx ?? -1;
    newRuleName.value = '';
    selectedOutbound.value = outboundTags.value[0] || '';
    ruleAddedMessage.value = '';
    document.addEventListener('click', closePopover);
    await nextTick();
    if (!popover.value) return;
    placeBeside(popover.value, rect);
    popover.value.focus({ preventScroll: true });
  };

  const createRule = () => {
    const rule = new XrayRoutingRuleObject();
    rule.name = newRuleName.value;
    rule.outboundTag = selectedOutbound.value;
    rule.network = 'tcp,udp';
    rule.enabled = true;
    rule.type = 'field';
    xrayConfig.routing ??= new XrayRoutingObject();
    xrayConfig.routing.rules ??= [];
    rule.idx = xrayConfig.routing.rules.length;
    xrayConfig.routing.rules.push(rule);
    return rule;
  };

  const confirmAddToRule = () => {
    const existing = availableRules.value.find((r) => r.idx === selectedRuleIdx.value);
    const rule = selectedRuleIdx.value === -1 ? createRule() : existing?.rule;
    if (!rule) return;
    rule.domain = Array.from(new Set([...(rule.domain ?? []), ...popoverDomains.value.map((domain) => `domain:${domain}`)]));
    popoverDomains.value.forEach((domain) => selected.delete(domain));
    ruleAddedMessage.value = t('com.SniLogs.added_to_rule', [existing?.name ?? rule.name]);
    popover.value?.focus({ preventScroll: true });
    closeTimer = setTimeout(closePopover, 1200);
  };

  const CSV = {
    by_device: () => [
      ['Device', 'IP', 'Domain', 'Hits', 'Protocols'],
      ...deviceGroups.value.flatMap((group) => group.domains.map((item) => [group.name, group.ip, item.domain, item.hits, Array.from(item.protocols).join('/')]))
    ],
    by_domain: () => [
      ['Domain', 'Hits', 'Protocols', 'Devices', 'First Seen', 'Last Seen'],
      ...domains.value.map((item) => [
        item.domain,
        item.hits,
        Array.from(item.protocols).join('/'),
        Array.from(item.devices.values(), (device) => device.name).join('; '),
        item.first_seen,
        item.last_seen
      ])
    ],
    live: () => [
      ['Time', 'Protocol', 'Source IP', 'Source Port', 'Device', 'Dest IP', 'Dest Port', 'SNI'],
      ...filteredEntries.value.map((entry) => [
        entry.time,
        entry.type,
        entry.source_ip,
        entry.source_port,
        entry.source === entry.source_ip ? '' : entry.source,
        entry.target_ip,
        entry.target_port,
        entry.domain
      ])
    ]
  };

  const exportCsv = () => {
    const csv = CSV[view.value]().map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','));
    const url = URL.createObjectURL(new Blob([csv.join('\n')], { type: 'text/csv' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `sni-logs-${view.value.replace('_', '-')}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  onDeactivated(closePopover);
  onUnmounted(closePopover);
</script>

<style scoped lang="scss">
  .sni-logs {
    display: flex;
    flex-direction: column;
    flex: 1 0 auto;
    .sni-note,
    .sni-stats {
      color: var(--x-muted);
    }
    .sni-actions {
      display: flex;
      gap: 0.5rem;
      margin-left: auto;
    }
    .sni-stats {
      column-gap: 1.5rem;
      padding-top: 0;
      b {
        color: var(--x-text);
      }
    }
    .sni-selected {
      background: color-mix(in srgb, var(--x-accent) 14%, var(--x-surface));
    }
    .check {
      width: 1.5rem;
      padding-right: 0;
    }
    .group {
      background: var(--x-hover);
      td {
        border-bottom-color: var(--x-border);
      }
    }
    .group-total {
      float: right;
    }
    .toggle-device {
      padding: 0;
      border: none;
      background: none;
      color: var(--x-text);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .add-rule {
      white-space: nowrap;
    }
    .domain {
      width: 100%;
      overflow-wrap: anywhere;
    }
    td > .badge {
      margin-right: 0.25rem;
    }
    .badge.device {
      color: var(--x-text);
    }
  }
</style>

<style lang="scss">
  .rule-popover {
    position: fixed;
    z-index: 500;
    background: var(--x-sunken);
    border: 1px solid var(--x-border);
    border-radius: 6px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.5);
    width: 280px;
    color: var(--x-text);
    font-size: 0.85rem;

    .popover-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 0.5rem 0.6rem;
      border-bottom: 1px solid var(--x-border);

      .popover-domain {
        font-weight: 600;
        color: var(--x-accent);
        max-width: 220px;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }

      .close-btn-small {
        background: none;
        border: none;
        color: var(--x-muted);
        font-size: 1.1rem;
        cursor: pointer;
        padding: 0 0.25rem;

        &:hover {
          color: var(--x-text);
        }
      }
    }

    .popover-success {
      padding: 0.75rem;
      color: var(--x-success);
      text-align: center;
      font-weight: 600;
    }

    .popover-body {
      padding: 0.5rem;
      max-height: 250px;
      overflow-y: auto;
    }

    .existing-rules {
      margin-bottom: 0.5rem;
      border-bottom: 1px solid var(--x-border);
      padding-bottom: 0.5rem;
    }

    .no-rules-hint {
      color: var(--x-muted);
      font-size: 0.8rem;
      padding: 0.3rem 0.4rem;
      margin-bottom: 0.5rem;
    }

    .rule-option {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.35rem 0.4rem;
      cursor: pointer;
      border-radius: 3px;

      &:hover,
      &.selected {
        background: var(--x-hover);
      }

      .rule-name {
        color: var(--x-accent);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 130px;
      }

      .rule-outbound {
        color: var(--x-muted);
        font-size: 0.75rem;
        margin-left: auto;
      }

      input[type='radio'] {
        margin: 0;
        flex-shrink: 0;
      }
    }

    .new-rule-section {
      padding-top: 0.25rem;
    }

    .new-rule-fields {
      display: flex;
      flex-direction: column;
      gap: 0.3rem;
      padding: 0.3rem 0.4rem 0.3rem 1.5rem;

      .input-small {
        padding: 0.3rem;
        background: var(--x-field);
        border: 1px solid var(--x-field-border);
        border-radius: 3px;
        color: var(--x-text);
        font-family: inherit;
        font-size: 0.8rem;
        width: 100%;
        box-sizing: border-box;
      }
    }

    .popover-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.4rem;
      padding: 0.5rem;
      border-top: 1px solid var(--x-border);
      margin-top: 0.25rem;
    }
  }
</style>
