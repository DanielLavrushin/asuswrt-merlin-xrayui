<template>
  <div class="formfontdesc">
    <div class="log-card">
      <header class="log-card-bar">
        <h3>{{ $t('com.Logs.title') }}</h3>
        <div class="actions">
          <span v-if="isCapturing" class="log-state live">{{ $t('com.SniLogs.running') }}</span>
          <input class="button_gen button_gen_small" type="button" :value="$t('com.Logs.display')" @click.prevent="display()" />
        </div>
      </header>

      <modal ref="logsModal" width="85%" fill :title="$t('com.Logs.title')">
        <div class="logs-shell">
          <div class="log-head">
            <div class="log-tabs" role="group" :aria-label="$t('com.Logs.type')">
              <button v-for="tab in tabs" :key="tab.name" type="button" :class="{ active: current === tab }" :aria-pressed="current === tab" @click="select(tab.name)">
                {{ $t('com.Logs.' + tab.name) }}
              </button>
            </div>
            <div v-if="isUpdating" class="log-follow">
              <span :class="['log-state', { live: follow }]">{{ $t(follow ? 'com.Logs.live' : 'com.Logs.paused') }}</span>
              <input
                class="button_gen button_gen_small toggle-follow"
                type="button"
                :value="$t(follow ? 'com.Logs.pause' : 'com.Logs.resume')"
                :disabled="state === 'loading'"
                @click.prevent="follow = !follow"
              />
            </div>
          </div>

          <div v-if="state === 'failed'" class="log-failed" role="alert">{{ $t('com.Logs.failed') }}</div>

          <keep-alive>
            <sni-logs
              v-if="isSni"
              v-model:search="filters.search"
              v-model:running="isCapturing"
              :content="logsContent"
              :state="state"
              :device-name="deviceName"
              @reload="load()"
            ></sni-logs>
          </keep-alive>

          <p v-if="!current.isOn" class="log-empty">{{ $t('com.Logs.off') }}</p>

          <div v-if="isXrayLog" class="log-filters">
            <input type="search" v-model="filters.search" :placeholder="$t('com.Logs.search')" :aria-label="$t('com.Logs.search')" />
            <template v-if="isAccess">
              <select v-for="facet in facets" :key="facet.name" :class="['input_option', facet.name]" v-model="filters[facet.name]" :aria-label="$t('com.Logs.' + facet.name)">
                <option value="">{{ $t('com.Logs.all_' + facet.name) }}</option>
                <option v-for="value in facet.values" :key="value" :value="value">{{ value }}</option>
              </select>
            </template>
            <div v-else class="log-switch" role="group" :aria-label="$t('com.Logs.level')">
              <button
                v-for="(level, idx) in LEVELS"
                :key="level"
                type="button"
                :class="[level.toLowerCase(), { active: filters.level === idx, found: levelCounts[idx] }]"
                :aria-pressed="filters.level === idx"
                @click="filters.level = idx"
              >
                {{ idx === 0 ? $t('com.Logs.all_level') : idx === LEVELS.length - 1 ? level : $t('com.Logs.level_from', [level]) }} <b>{{ levelCounts[idx] }}</b>
              </button>
            </div>
            <span class="log-count">{{ $t('com.Logs.shown', [filteredLogs.length, parsedLogs.length]) }}</span>
            <input v-if="isFiltered" class="button_gen button_gen_small clear-filters" type="button" :value="$t('com.Logs.clear_filters')" @click.prevent="clearFilters()" />
          </div>

          <div v-if="isXrayLog" class="table-wrapper" tabindex="0">
            <table v-if="filteredLogs.length" class="log-table">
              <thead>
                <tr>
                  <th v-for="column in columns" :key="column" scope="col">{{ $t('com.Logs.' + column) }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="log in filteredLogs" :key="log.key" :class="log.level?.toLowerCase()">
                  <template v-if="log.kind === 'access'">
                    <td class="time">{{ log.time }}</td>
                    <td>
                      {{ log.source }}
                      <span v-if="log.source_ip !== log.source" class="detail">{{ log.source_ip }}</span>{{ ' ' }}
                      <span v-if="log.user" class="badge user">{{ log.user }}</span>
                    </td>
                    <td>
                      <span v-if="log.type" :class="['badge', log.type]">{{ log.type }}</span>
                      {{ log.target }}<span class="detail">:{{ log.target_port }}</span>{{ ' ' }}
                      <span v-if="log.target_ip !== log.target" class="detail">{{ log.target_ip }}</span>
                    </td>
                    <td>{{ log.inbound }}</td>
                    <td>
                      <span :class="['outbound-tag', outboundKinds.get(log.outbound)]">{{ log.outbound }}</span>{{ ' ' }}
                      <span class="detail" :title="$t(log.by_rule ? 'com.Logs.rule_hint' : 'com.Logs.default_hint')">{{ $t(log.by_rule ? 'com.Logs.rule' : 'com.Logs.default') }}</span>
                    </td>
                  </template>

                  <template v-else-if="log.kind === 'dns'">
                    <td class="time">{{ log.time }}</td>
                    <td><span class="badge dns">DNS</span></td>
                    <td colspan="2">
                      {{ log.target }}
                      <span class="detail">{{ log.answers }}</span>
                    </td>
                    <td class="detail">{{ log.cached ? $t('com.Logs.cached') : log.latency }}</td>
                  </template>

                  <template v-else-if="log.kind === 'message'">
                    <td class="time">{{ log.time }}</td>
                    <td class="message" :colspan="columns.length - 1">{{ log.message }}</td>
                  </template>

                  <template v-else-if="log.kind === 'error'">
                    <td class="time">{{ log.time }}</td>
                    <td class="tight">
                      <span v-if="log.level" :class="['badge', log.level.toLowerCase()]">{{ log.level }}</span>
                    </td>
                    <td class="tight">
                      <template v-if="log.connection">
                        <button
                          type="button"
                          class="connection"
                          :style="{ color: `hsl(${Number(log.connection) % 360} 70% var(--x-hue-light))` }"
                          :title="$t('com.Logs.connection_hint')"
                          @click="showConnection(log.connection)"
                        >
                          {{ log.connection }}
                        </button>
                        {{ ' ' }}
                        <span class="detail">{{ log.source }}</span>
                      </template>
                    </td>
                    <td class="tight detail">{{ log.component }}</td>
                    <td class="message">
                      <div v-for="(part, idx) in log.message?.split(' > ')" :key="idx" :class="{ cause: idx }">
                        {{ part }}
                        <span v-if="!idx && log.count" class="badge" :title="$t('com.Logs.repeated', [log.count, log.since])">×{{ log.count }}</span>
                      </div>
                    </td>
                  </template>

                  <td v-else class="message" :colspan="columns.length">{{ log.line }}</td>
                </tr>
              </tbody>
            </table>
            <p v-else-if="state === 'loading'" class="log-empty">{{ $t('com.Logs.loading') }}</p>
            <p v-else-if="parsedLogs.length" class="log-empty">{{ $t('com.Logs.no_match') }}</p>
            <p v-else-if="state === 'ready'" class="log-empty">{{ $t('com.Logs.empty') }}</p>
          </div>
        </div>
        <template v-slot:footer>
          <input v-if="current.isOn" class="button_gen button_gen_small raw" type="button" :value="$t('com.SniLogs.raw')" @click.prevent="engine.openText(logsContent)" />
          <input class="button_gen button_gen_small" type="button" :value="$t('labels.close')" @click.prevent="logsModal.close" />
        </template>
      </modal>
    </div>
  </div>
</template>

<script lang="ts" setup>
  import { ref, computed, reactive, onUnmounted } from 'vue';
  import axios, { AxiosError } from 'axios';
  import engine, { SubmitActions } from '@/modules/Engine';
  import { XrayLogObject } from '@/modules/CommonObjects';
  import { XrayProtocol } from '@/modules/Options';
  import { createPoller, Poller } from '@/modules/Polling';
  import xrayConfig from '@/modules/XrayConfig';
  import Modal from '@main/Modal.vue';
  import SniLogs from '@main/SniLogs.vue';

  interface LogEntry {
    kind: 'access' | 'dns' | 'message' | 'error' | 'other';
    key: string;
    line: string;
    text: string;
    time?: string;
    source?: string;
    source_ip?: string;
    user?: string;
    type?: string;
    target?: string;
    target_ip?: string;
    target_port?: string;
    inbound?: string;
    outbound?: string;
    by_rule?: boolean;
    answers?: string;
    latency?: string;
    cached?: boolean;
    level?: string;
    connection?: string;
    component?: string;
    message?: string;
    count?: number;
    since?: string;
  }

  const props = defineProps<{ logs?: XrayLogObject }>();

  const follow = ref(false);
  const logsModal = ref();
  let logsPoller: Poller | undefined;
  let isPublished = false;

  const isCapturing = ref(!!window.xray.server?.b4sni_isRunning);
  const name = ref('access');
  const logsContent = ref('');
  const state = ref<'loading' | 'ready' | 'failed'>('loading');

  const isWritten = (path?: string) => !!path && path !== 'none';
  const tabs = computed(() => [
    { name: 'access', isOn: isWritten(props.logs?.access) },
    { name: 'error', isOn: isWritten(props.logs?.error) },
    { name: 'sni', isOn: true }
  ]);
  const current = computed(() => tabs.value.find((tab) => tab.name === name.value)!);
  const isAccess = computed(() => name.value === 'access');
  const isSni = computed(() => name.value === 'sni');
  const isXrayLog = computed(() => current.value.isOn && !isSni.value);
  const isUpdating = computed(() => isXrayLog.value || (isSni.value && isCapturing.value));
  const columns = computed(() => (isAccess.value ? ['time', 'source', 'target', 'inbound', 'outbound'] : ['time', 'level', 'connection', 'component', 'message']));

  const ACCESS_RE =
    /^(?<time>.+)\.\d+\s+from\s+(?:tcp:|udp:)*(?:\[*)(?<source>.+?)(?:%.+)*(?:\]*\:)*(?<source_port>\d+)*\s+accepted\s+(?<type>tcp|udp)*(?:\:*)(?:\[*)(?<target>.+?)(?:\]*\:)(?<target_port>\d+)\s+\[(?<inbound>.+)\s+(?<routing>(?:>>|->))\s+(?<outbound>.+)?\](?:\semail:\s(?<user>.+))*$/;

  const DNS_RE =
    /^(?<time>.+)\.\d+\s+(?:UDP|DOH|DOHL|localhost)(?:\:)*(?<dns>.+)\s.*(?<type>answer|cache).*:\s(?<host>.+)\s->\s\[(?<answers>.*)\](?:\s(?<latency>[\d\.]+)ms)*(?:\s\<)*(?<code>.*?)>*$/;

  const MESSAGE_RE = /^(?<time>\d{4}\/\d\d\/\d\d \d\d:\d\d:\d\d)(?:\.\d+)? (?<message>.*)$/;

  const ERROR_RE = /^(?:\[(?<level>Debug|Info|Warning|Error)\] )?(?:\[(?<connection>\d+)\] )?(?:(?<component>[a-z][\w/.-]*): )?(?<message>.*)$/;

  const CLIENT_RE = / \[?([^\]%\s]+)\S*:\d+$/;

  const RESOLVED_RE = /^(.+?)\{\{(.+)\}\}$/;

  const LEVELS = ['Debug', 'Info', 'Warning', 'Error'];
  const FACETS = ['source', 'inbound', 'outbound'] as const;
  const IDENTITY = ['level', 'connection', 'component', 'message'] as const;

  const noFilters = { search: '', source: '', inbound: '', outbound: '', level: 0 };
  const filters = reactive({ ...noFilters });
  const clearFilters = () => Object.assign(filters, noFilters);

  const devices = computed(() => {
    const pairs = Object.values(window.xray.router.devices_online).flatMap((device: any) => [
      ...(device.ip ? [[device.ip, device]] : []),
      ...(device.ip6 ? [[device.ip6, device]] : []),
      ...(device.ip6_prefix ? [[device.ip6_prefix, device]] : [])
    ]);
    return Object.fromEntries(pairs);
  });

  const deviceName = (ip: string): string | undefined => devices.value[ip]?.nickName?.trim() || devices.value[ip]?.name;

  const outboundKinds = computed(
    () =>
      new Map<string | undefined, string>(
        xrayConfig.outbounds.map((o) => [o.tag, o.protocol === XrayProtocol.FREEDOM ? 'direct' : o.protocol === XrayProtocol.BLACKHOLE ? 'blocked' : 'proxy'])
      )
  );

  const localTime = (time: string) => {
    const date = new Date(time.replace(/\//g, '-').replace(' ', 'T') + 'Z');
    const isToday = date.toDateString() === new Date().toDateString();
    return date.toLocaleString([], {
      ...(isToday ? {} : { month: '2-digit', day: '2-digit' }),
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    });
  };

  const splitResolved = (value: string) => {
    const [, name = value, ip = value] = value.match(RESOLVED_RE) ?? [];
    return { name, ip };
  };

  const parseMessage = (line: string): Partial<LogEntry> => {
    const entry = line.match(MESSAGE_RE)?.groups;
    return entry ? { kind: 'message', time: localTime(entry.time), message: entry.message } : {};
  };

  const parseError = (line: string): Partial<LogEntry> => {
    const entry = parseMessage(line);
    return entry.message ? { ...entry, ...entry.message.match(ERROR_RE)?.groups, kind: 'error' } : entry;
  };

  const parseAccess = (line: string): Partial<LogEntry> => {
    const access = line.match(ACCESS_RE)?.groups;
    if (access) {
      const { type, user, inbound, outbound, target_port } = access;
      const source = splitResolved(access.source);
      const target = splitResolved(access.target);
      const name = deviceName(source.ip.trim()) || source.name;
      return {
        kind: 'access',
        time: localTime(access.time),
        source: name,
        source_ip: source.ip,
        user,
        type,
        target: target.name,
        target_ip: target.ip,
        target_port,
        inbound,
        outbound,
        by_rule: access.routing === '->',
        text: `${name} ${target.name}:${target_port} ${target.ip}:${target_port}`
      };
    }

    const dns = line.match(DNS_RE)?.groups;
    if (dns) {
      return {
        kind: 'dns',
        time: localTime(dns.time),
        target: dns.host,
        answers: dns.answers || dns.code,
        latency: dns.latency && `${dns.latency} ms`,
        cached: dns.type === 'cache',
        text: 'dns'
      };
    }
    return parseMessage(line);
  };

  const condenseErrors = (entries: LogEntry[]): LogEntry[] => {
    const internal = new Set<string | undefined>();
    const sources = new Map<string | undefined, string | undefined>();
    for (const { connection, component, message = '' } of entries) {
      if (!connection) continue;
      if (message.includes('[sys:metrics_out]')) internal.add(connection);
      if (component === 'proxy/dokodemo') {
        const name = deviceName(message.match(CLIENT_RE)?.[1] ?? '');
        if (name) sources.set(connection, name);
      }
    }

    const condensed = new Map<string, LogEntry>();
    for (const entry of entries) {
      if (internal.has(entry.connection)) continue;
      const key = entry.kind === 'error' ? IDENTITY.map((field) => entry[field]).join(' ') : entry.key;
      const earlier = condensed.get(key);
      const source = sources.get(entry.connection);
      condensed.delete(key);
      condensed.set(key, {
        ...entry,
        key,
        source,
        text: `${entry.text} ${source ?? ''} ${earlier?.text ?? ''}`.toLowerCase(),
        ...(earlier && { count: (earlier.count ?? 1) + 1, since: earlier.since ?? earlier.time })
      });
    }
    return Array.from(condensed.values());
  };

  const parsedLogs = computed<LogEntry[]>(() => {
    const parse = isAccess.value ? parseAccess : parseError;
    const repeats = new Map<string, number>();
    const entries = logsContent.value
      .split('\n')
      .filter((line) => line.trim())
      .map((line) => {
        const repeat = repeats.get(line) ?? 0;
        repeats.set(line, repeat + 1);
        const entry = parse(line);
        return { kind: 'other' as const, ...entry, line, key: `${line}#${repeat}`, text: `${line} ${entry.time ?? ''} ${entry.text ?? ''}`.toLowerCase() };
      });
    return (isAccess.value ? entries : condenseErrors(entries)).reverse();
  });

  const facets = computed(() =>
    FACETS.map((name) => ({
      name,
      values: Array.from(new Set([filters[name], ...parsedLogs.value.map((log) => log[name])]))
        .filter(Boolean)
        .sort()
    }))
  );

  const severity = (log: LogEntry) => (log.level ? LEVELS.indexOf(log.level) : LEVELS.length - 1);
  const levelCounts = computed(() => LEVELS.map((_, level) => parsedLogs.value.filter((log) => severity(log) >= level).length));

  const showConnection = (connection: string) => {
    filters.search = connection;
    filters.level = 0;
  };

  const filteredLogs = computed(() => {
    const terms = filters.search.toLowerCase().split(/\s+/).filter(Boolean);
    return parsedLogs.value.filter(
      (log) =>
        terms.every((term) => log.text.includes(term)) &&
        (isAccess.value ? FACETS.every((name) => !filters[name] || log[name] === filters[name]) : severity(log) >= filters.level)
    );
  });
  const isFiltered = computed(() => !!filters.search || (isAccess.value ? FACETS.some((name) => filters[name]) : filters.level > 0));

  const readSniLog = async () => {
    try {
      return await engine.getWebData<string>('b4sni', { responseType: 'text', timeout: 10000 });
    } catch (error) {
      if ((error as AxiosError).response?.status === 404) return { data: '' };
      throw error;
    }
  };

  const readXrayLog = () =>
    axios.get<string>(`/ext/xrayui/xray_${name.value}_partial.cab`, {
      responseType: 'text',
      timeout: 10000,
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' }
    });

  const load = async (isPoll = false) => {
    const requested = name.value;
    const isWanted = () => !!logsPoller && requested === name.value && (follow.value || !isPoll);
    try {
      const response = await (isSni.value ? readSniLog() : readXrayLog());
      if (!isWanted()) return;
      logsContent.value = response.data ?? '';
      state.value = 'ready';
    } catch (error) {
      console.error('Error fetching logs:', error);
      if (isWanted()) state.value = 'failed';
    }
  };

  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const isPollNeeded = () => current.value.isOn && (state.value === 'loading' || (follow.value && (isUpdating.value || state.value === 'failed')));

  const fetchLogs = async () => {
    if (!isPollNeeded()) return;
    if (isXrayLog.value) {
      await engine.submit(SubmitActions.fetchXrayLogs);
      await wait(2000);
      isPublished = true;
    }
    if (isPollNeeded()) await load(state.value !== 'loading');
    if (isSni.value) await wait(2000);
  };

  const select = (next: string) => {
    if (next === name.value) return;
    name.value = next;
    logsContent.value = '';
    state.value = 'loading';
    if (isSni.value || (isPublished && current.value.isOn)) load();
  };

  const display = () => {
    if (!current.value.isOn) name.value = tabs.value.find((tab) => tab.isOn)!.name;
    follow.value = true;
    isPublished = false;
    state.value = 'loading';
    logsModal.value.show(() => {
      follow.value = false;
      logsContent.value = '';
      logsPoller?.stop();
      logsPoller = undefined;
    });
    logsPoller?.stop();
    logsPoller = createPoller(fetchLogs, 1000);
    logsPoller.start();
  };

  onUnmounted(() => logsPoller?.stop());
</script>

<style scoped lang="scss">
  .log-card {
    background: var(--x-surface);
    border-radius: 10px;
    box-shadow: 0 0 10px rgba(0, 0, 0, 0.45);
    overflow: hidden;
  }

  .log-card-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem 1rem;
    background: var(--x-surface);
    h3 {
      margin: 0;
      font-weight: 600;
      color: var(--x-text);
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      color: var(--x-text);
    }
  }
</style>

<style lang="scss">
  $error: #ff6b6b;

  .log-state::before {
    content: '';
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-right: 0.4rem;
    border-radius: 50%;
    background: var(--x-accent);
  }
  .log-state.live::before {
    background: var(--x-success);
  }

  .logs-shell {
    display: flex;
    flex-direction: column;
    height: 100%;
    text-align: left;
    color: var(--x-text);
    font-size: 13px;

    .log-head,
    .log-filters,
    .log-follow {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }

    .log-head {
      justify-content: space-between;
    }

    .log-tabs button {
      min-width: 90px;
      padding: 6px 14px;
      margin-right: 2px;
      border: 1px solid var(--x-border);
      border-bottom: none;
      border-radius: 4px 4px 0 0;
      background: var(--x-tab);
      color: var(--x-tab-text);
      font-size: 13px;
      cursor: pointer;
      &.active {
        background: var(--x-tab-on);
        color: var(--x-tab-on-text);
      }
      &:hover:not(.active) {
        filter: brightness(1.15);
      }
    }

    .log-filters {
      padding: 0.5rem;
      background: var(--x-sunken);
      input[type='search'] {
        flex: 1 1 220px;
        max-width: 480px;
        box-sizing: border-box;
        height: 28px;
        padding: 0 0.5rem;
        border: 1px solid var(--x-border);
        border-radius: 4px;
        background: var(--x-sunken);
        color: var(--x-text);
        font-size: 13px;
        &::placeholder {
          color: var(--x-muted);
        }
      }
      select {
        min-width: 120px;
        max-width: 200px;
        height: 28px;
        margin: 0;
        padding-block: 0;
        font-family: inherit;
        font-size: 13px;
      }
    }

    .log-switch {
      display: flex;
      flex-wrap: wrap;
      button {
        height: 28px;
        padding: 0 0.6rem;
        margin-left: -1px;
        border: 1px solid var(--x-border);
        background: var(--x-sunken);
        color: var(--x-text);
        font-size: 13px;
        cursor: pointer;
        &:first-child {
          border-radius: 4px 0 0 4px;
        }
        &:last-child {
          border-radius: 0 4px 4px 0;
        }
        &:hover {
          background: var(--x-hover);
        }
        &.active {
          background: var(--x-tab-on);
          color: var(--x-tab-on-text);
        }
        &.warning.found b {
          color: var(--x-accent);
        }
        &.error.found b {
          color: var(--x-danger);
        }
        &.active b {
          color: inherit !important;
        }
      }
    }

    .log-count {
      margin-left: auto;
      color: var(--x-muted);
    }

    .log-failed {
      padding: 0.5rem;
      background: color-mix(in srgb, var(--x-danger) 18%, var(--x-surface));
      color: var(--x-text);
    }

    .table-wrapper {
      flex: 1 0 0;
      min-height: 120px;
      overflow: auto;
      scroll-padding-top: 2.2rem;
      background: var(--x-sunken);
    }

    .log-tabs button.active,
    .log-switch button.active {
      --x-ring: var(--x-tab-on-text);
    }

    .log-tabs button:focus-visible,
    .log-filters input:focus-visible,
    .log-filters select:focus-visible,
    .log-switch button:focus-visible,
    .connection:focus-visible,
    .table-wrapper:focus-visible {
      outline: 2.25px solid var(--x-ring, var(--x-accent));
      outline-offset: -2px;
    }

    .log-tabs button.active:focus-visible,
    .log-switch button.active:focus-visible {
      outline-offset: -5px;
    }

    .log-empty {
      margin: 0;
      padding: 3rem 1rem;
      text-align: center;
      color: var(--x-muted);
    }

    .log-table {
      width: 100%;
      min-width: 650px;
      border-collapse: collapse;
      font-family: 'JetBrains Mono', monospace;
      font-size: 13px;
      color: var(--x-text);
      th {
        position: sticky;
        top: 0;
        padding: 0.4rem 0.75rem;
        background: var(--x-sunken);
        color: var(--x-muted);
        text-align: left;
        font-weight: 600;
        white-space: nowrap;
        &::first-letter {
          text-transform: uppercase;
        }
      }
      td {
        padding: 0.35rem 0.75rem;
        border-bottom: 1px solid var(--x-border);
        text-align: left;
        vertical-align: baseline;
      }
      .time,
      .tight,
      td:last-child:not(.message) {
        white-space: nowrap;
      }
      tr.warning {
        background: color-mix(in srgb, var(--x-accent) 7%, transparent);
        td:first-child {
          box-shadow: inset 3px 0 var(--x-accent);
        }
      }
      tr.error {
        background: color-mix(in srgb, $error 14%, transparent);
        td:first-child {
          box-shadow: inset 3px 0 $error;
        }
      }
      tr.debug .message {
        color: var(--x-muted);
      }
      .cause {
        padding-left: 1.2rem;
        text-indent: -1.2rem;
        color: var(--x-text);
        &::before {
          content: '↳ ';
          color: var(--x-muted);
        }
      }
      tbody tr:hover {
        outline: 1px solid var(--x-muted);
        outline-offset: -1px;
      }
      .time {
        color: var(--x-muted);
      }
      .message {
        width: 100%;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      .detail {
        color: var(--x-muted);
        font-size: 12px;
      }
    }

    .connection {
      padding: 0;
      border: none;
      background: none;
      font: inherit;
      cursor: pointer;
      &:hover {
        text-decoration: underline;
      }
    }

    .outbound-tag {
      font-weight: 600;
      &.direct {
        color: var(--x-success);
      }
      &.blocked {
        color: var(--x-danger);
      }
      &.proxy {
        color: var(--x-purple);
      }
    }

    .badge {
      display: inline-block;
      padding: 0 0.4rem;
      border-radius: 4px;
      background: color-mix(in srgb, var(--x-text) 10%, transparent);
      color: var(--x-text);
      font-size: 12px;
      line-height: 1rem;
      white-space: nowrap;
      &.tcp,
      &.udp {
        text-transform: uppercase;
      }
      &.tcp,
      &.info {
        background: color-mix(in srgb, var(--x-info) 12%, transparent);
        color: var(--x-info);
      }
      &.udp,
      &.warning {
        background: color-mix(in srgb, var(--x-accent) 12%, transparent);
        color: var(--x-accent);
      }
      &.error {
        background: color-mix(in srgb, $error 12%, transparent);
        color: var(--x-danger);
      }
      &.dns {
        background: color-mix(in srgb, var(--x-purple) 12%, transparent);
        color: var(--x-purple);
      }
      &.user {
        color: var(--x-accent);
      }
    }

    .table-wrapper::-webkit-scrollbar {
      height: 8px;
      width: 8px;
    }
    .table-wrapper::-webkit-scrollbar-thumb {
      background: var(--x-muted);
      border-radius: 4px;
    }
  }
</style>
