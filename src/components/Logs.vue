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
                          :style="{ color: `hsl(${Number(log.connection) % 360} 70% 78%)` }"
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
    background: #475a5f;
    border-radius: 10px;
    box-shadow: 0 0 10px rgba(0, 0, 0, 0.45);
    overflow: hidden;
  }

  .log-card-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.75rem 1rem;
    background: #475a5f;
    h3 {
      margin: 0;
      font-weight: 600;
      color: #fff;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      color: #fff;
    }
  }
</style>

<style lang="scss">
  .log-state::before {
    content: '';
    display: inline-block;
    width: 8px;
    height: 8px;
    margin-right: 0.4rem;
    border-radius: 50%;
    background: #ffd166;
  }
  .log-state.live::before {
    background: #5fe39a;
  }

  .logs-shell {
    display: flex;
    flex-direction: column;
    height: 100%;
    text-align: left;
    color: #fff;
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
      border: 1px solid #000;
      border-bottom: none;
      border-radius: 4px 4px 0 0;
      background: linear-gradient(#2b393f 0%, #1c242a 100%);
      color: #e0e0e0;
      font-size: 13px;
      cursor: pointer;
      &.active {
        background: linear-gradient(#3477aa 0%, #215c9f 100%);
        color: #fff;
      }
      &:hover:not(.active) {
        filter: brightness(1.15);
      }
    }

    .log-filters {
      padding: 0.5rem;
      background: #21333e;
      input[type='search'] {
        flex: 1 1 220px;
        max-width: 480px;
        box-sizing: border-box;
        height: 28px;
        padding: 0 0.5rem;
        border: 1px solid #6b7f86;
        border-radius: 4px;
        background: #2f3a3e;
        color: #fff;
        font-size: 13px;
        &::placeholder {
          color: #b8c4c7;
        }
      }
      select {
        min-width: 120px;
        max-width: 200px;
        height: 28px;
        margin: 0;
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
        border: 1px solid #6b7f86;
        background: #2f3a3e;
        color: #fff;
        font-size: 13px;
        cursor: pointer;
        &:first-child {
          border-radius: 4px 0 0 4px;
        }
        &:last-child {
          border-radius: 0 4px 4px 0;
        }
        &:hover {
          background: #3c494e;
        }
        &.active {
          background: #215c9f;
        }
        &.warning.found b {
          color: #ffd166;
        }
        &.error.found b {
          color: #ff9a9a;
        }
        &.active b {
          color: inherit !important;
        }
      }
    }

    .log-count {
      margin-left: auto;
      color: #b8c4c7;
    }

    .log-failed {
      padding: 0.5rem;
      background: #5c2b2b;
      color: #fff;
    }

    .table-wrapper {
      flex: 1 0 0;
      min-height: 120px;
      overflow: auto;
      background: #2f3a3e;
    }

    .log-tabs button:focus-visible,
    .log-filters input:focus-visible,
    .log-filters select:focus-visible,
    .log-switch button:focus-visible,
    .connection:focus-visible,
    .table-wrapper:focus-visible {
      outline: 2px solid $c_yellow;
      outline-offset: -2px;
    }

    .log-empty {
      margin: 0;
      padding: 3rem 1rem;
      text-align: center;
      color: #b8c4c7;
    }

    .log-table {
      width: 100%;
      min-width: 650px;
      border-collapse: collapse;
      font-family: 'JetBrains Mono', monospace;
      font-size: 13px;
      color: #fff;
      th {
        position: sticky;
        top: 0;
        padding: 0.4rem 0.75rem;
        background: #21333e;
        color: #b8c4c7;
        text-align: left;
        font-weight: 600;
        white-space: nowrap;
        &::first-letter {
          text-transform: uppercase;
        }
      }
      td {
        padding: 0.35rem 0.75rem;
        border-bottom: 1px solid #3c494e;
        text-align: left;
        vertical-align: baseline;
      }
      .time,
      .tight,
      td:last-child:not(.message) {
        white-space: nowrap;
      }
      tr.warning {
        background: rgba(255, 209, 102, 0.07);
        td:first-child {
          box-shadow: inset 3px 0 #ffd166;
        }
      }
      tr.error {
        background: rgba(255, 107, 107, 0.14);
        td:first-child {
          box-shadow: inset 3px 0 #ff9a9a;
        }
      }
      tr.debug .message {
        color: #b8c4c7;
      }
      .cause {
        padding-left: 1.2rem;
        text-indent: -1.2rem;
        color: #d6dfe1;
        &::before {
          content: '↳ ';
          color: #b8c4c7;
        }
      }
      tbody tr:hover {
        background: #21333e;
      }
      .time {
        color: #b8c4c7;
      }
      .message {
        width: 100%;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }
      .detail {
        color: #b8c4c7;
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
        color: #5fe39a;
      }
      &.blocked {
        color: #ff9a9a;
      }
      &.proxy {
        color: #d3b3ff;
      }
    }

    .badge {
      display: inline-block;
      padding: 0 0.4rem;
      border-radius: 4px;
      background: rgba(255, 255, 255, 0.1);
      color: #b8c4c7;
      font-size: 12px;
      line-height: 1rem;
      white-space: nowrap;
      &.tcp,
      &.udp {
        text-transform: uppercase;
      }
      &.tcp,
      &.info {
        background: rgba(76, 194, 255, 0.15);
        color: #4cc2ff;
      }
      &.udp,
      &.warning {
        background: rgba(255, 209, 102, 0.15);
        color: #ffd166;
      }
      &.error {
        background: rgba(255, 107, 107, 0.2);
        color: #ff9a9a;
      }
      &.dns {
        background: rgba(176, 108, 255, 0.2);
        color: #d3b3ff;
      }
      &.user {
        color: #ffe600;
      }
    }

    .table-wrapper::-webkit-scrollbar {
      height: 8px;
      width: 8px;
    }
    .table-wrapper::-webkit-scrollbar-thumb {
      background: #6b7f86;
      border-radius: 4px;
    }
  }
</style>
