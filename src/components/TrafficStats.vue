<template>
  <div class="formfontdesc">
    <div class="log-card">
      <header class="log-card-bar">
        <h3>{{ $t('com.TrafficStats.title') }}</h3>
        <div class="actions">
          <input class="button_gen button_gen_small" type="button" :value="$t('com.TrafficStats.display')" @click.prevent="display()" />
        </div>
      </header>

      <modal ref="statsModal" :title="$t('com.TrafficStats.title')">
        <div class="traffic">
          <div class="filters">
            <div role="group" :aria-label="$t('com.TrafficStats.grouping')">
              <button v-for="k in TRAFFIC_KINDS" :key="k" type="button" :class="{ active: kind === k }" :aria-pressed="kind === k" @click="showKind(k)">
                {{ $t(`com.TrafficStats.kind_${k}`) }}
              </button>
            </div>
            <div role="group" :aria-label="$t('com.TrafficStats.period')">
              <button v-for="p in TRAFFIC_PERIODS" :key="p" type="button" :class="{ active: period === p }" :aria-pressed="period === p" @click="period = p">
                {{ $t(`com.TrafficStats.period_${p}`) }}
              </button>
            </div>
          </div>

          <p v-if="!rows.length" class="empty">{{ $t('com.TrafficStats.empty') }}</p>
          <template v-else>
            <div class="summary" aria-live="polite">
              <span class="when">{{ heading }}</span>
              <span class="down">{{ $t('com.TrafficStats.download') }} <b>{{ formatBytes(summary.down) }}</b></span>
              <span class="up">{{ $t('com.TrafficStats.upload') }} <b>{{ formatBytes(summary.up) }}</b></span>
            </div>

            <div class="chart">
              <div class="scale" aria-hidden="true">
                <span>{{ formatBytes(scale) }}</span>
                <span>{{ formatBytes(scale / 2) }}</span>
                <span>0</span>
              </div>
              <div
                class="plot"
                tabindex="0"
                role="group"
                :aria-label="$t('com.TrafficStats.chart')"
                @keydown.left.prevent="step(-1)"
                @keydown.right.prevent="step(1)"
                @mouseleave="active = null"
                @blur="active = null"
              >
                <div v-for="(point, i) in points" :key="point.key" class="slot" :class="{ active: active === i }" @mouseenter="active = i">
                  <i v-if="point.up" class="up" :style="{ height: percent(point.up, scale) }"></i>
                  <i v-if="point.down" class="down" :style="{ height: percent(point.down, scale) }"></i>
                  <span v-if="i % labelEvery === 0" class="tick">{{ isHour(point.key) ? `${point.key.slice(11)}:00` : day(point.key) }}</span>
                </div>
              </div>
            </div>

            <div class="names">
              <table class="FormTable">
                <thead>
                  <tr>
                    <th colspan="2">{{ $t(`com.TrafficStats.kind_${kind}`) }}</th>
                    <th>{{ $t('com.TrafficStats.download') }}</th>
                    <th>{{ $t('com.TrafficStats.upload') }}</th>
                    <th>{{ $t('com.TrafficStats.total') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in rows" :key="row.name" :class="{ selected: row.name === shown }">
                    <td class="name">
                      <button type="button" :title="row.name" :aria-pressed="row.name === shown" @click="selected = row.name === shown ? undefined : row.name">{{ row.name }}</button>
                    </td>
                    <td class="share" aria-hidden="true">
                      <i v-if="row.down" class="down" :style="{ width: percent(row.down, largest) }"></i>
                      <i v-if="row.up" class="up" :style="{ width: percent(row.up, largest) }"></i>
                    </td>
                    <td>{{ formatBytes(row.down) }}</td>
                    <td>{{ formatBytes(row.up) }}</td>
                    <td>{{ formatBytes(row.down + row.up) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
          <p class="note">{{ $t('com.TrafficStats.note') }} <template v-if="kind === 'inbound'">{{ $t('com.TrafficStats.note_inbound') }}</template></p>
        </div>
      </modal>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, onBeforeUnmount, ref, watch } from 'vue';
  import { useI18n } from 'vue-i18n';
  import engine, { SubmitActions } from '@/modules/Engine';
  import { createPoller } from '@/modules/Polling';
  import { axisMax, formatBytes, TRAFFIC_KINDS, TRAFFIC_PERIODS, TrafficHistory, TrafficKind, TrafficPeriod, TrafficSum, trafficView } from '@/modules/Traffic';
  import Modal from '@main/Modal.vue';

  const { t, locale } = useI18n();

  const statsModal = ref();
  const history = ref<TrafficHistory>();
  const kind = ref<TrafficKind>('outbound');
  const period = ref<TrafficPeriod>('today');
  const selected = ref<string>();
  const active = ref<number | null>(null);

  const rows = computed(() => (history.value ? trafficView(history.value, kind.value, period.value).rows : []));
  const shown = computed(() => rows.value.find((row) => row.name === selected.value)?.name);
  const points = computed(() => (history.value ? trafficView(history.value, kind.value, period.value, shown.value).points : []));
  const total = (sum: TrafficSum) => sum.up + sum.down;
  const scale = computed(() => axisMax(Math.max(...points.value.map(total))));
  const largest = computed(() => Math.max(...rows.value.map(total)));
  const labelEvery = computed(() => Math.ceil(points.value.length / 7));
  const activePoint = computed(() => (active.value === null ? undefined : points.value[active.value]));
  const summary = computed(() => activePoint.value ?? points.value.reduce((sum, p) => ({ up: sum.up + p.up, down: sum.down + p.down }), { up: 0, down: 0 }));

  const percent = (value: number, of: number) => `${(value / of) * 100}%`;
  const isHour = (key: string) => key.length > 10;
  const day = (key: string) => new Date(`${key.slice(0, 10)}T00:00:00Z`).toLocaleDateString(locale.value, { timeZone: 'UTC', day: 'numeric', month: 'short' });
  const describe = (key: string) => (isHour(key) ? `${day(key)}, ${key.slice(11)}:00 - ${key.slice(11)}:59` : day(key));
  const heading = computed(() => [activePoint.value ? describe(activePoint.value.key) : t(`com.TrafficStats.period_${period.value}`), shown.value].filter(Boolean).join(', '));

  const step = (by: number) => {
    const last = points.value.length - 1;
    active.value = active.value === null ? (by < 0 ? last : 0) : Math.min(last, Math.max(0, active.value + by));
  };

  const showKind = (next: TrafficKind) => {
    if (next !== kind.value) selected.value = undefined;
    kind.value = next;
  };

  watch([kind, period], () => (active.value = null));

  const load = async () => {
    try {
      const { data } = await engine.getWebData<TrafficHistory>('traffic');
      if (data?.hour) history.value = data;
    } catch (error) {
      console.warn('Error fetching traffic statistics:', error);
    }
  };

  const poller = createPoller(async () => {
    await engine.submit(SubmitActions.trafficStats, null, 2000);
    await load();
  }, 10000);

  const display = () => {
    active.value = null;
    statsModal.value.show(() => poller.stop());
    load();
    poller.start();
  };

  onBeforeUnmount(() => poller.stop());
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
    h3 {
      margin: 0;
      font-weight: 600;
      color: var(--x-text);
    }
  }

  .traffic {
    padding: 5px;
    color: var(--x-text);
    text-align: left;
    font-size: 12px;
  }

  .filters {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 8px;
    button {
      min-height: 24px;
      padding: 5px 10px;
      margin-right: 2px;
      color: var(--x-tab-text);
      font-size: 12px;
      border: 1px solid var(--x-border);
      border-radius: 4px;
      background: var(--x-tab);
      cursor: pointer;
      &.active {
        background: var(--x-tab-on);
        color: var(--x-tab-on-text);
      }
      &:hover:not(.active) {
        filter: brightness(1.25);
      }
    }
  }

  .up {
    --series: var(--x-up);
  }
  .down {
    --series: var(--x-down);
  }

  .summary {
    display: flex;
    align-items: baseline;
    gap: 16px;
    margin: 14px 0 8px;
    color: var(--x-accent);
    .when {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--x-text);
    }
    b {
      font-size: 15px;
      color: var(--x-text);
    }
    .up::before,
    .down::before {
      content: '';
      display: inline-block;
      width: 10px;
      height: 10px;
      margin-right: 4px;
      border-radius: 2px;
      background: var(--series);
    }
  }

  .chart {
    display: flex;
    gap: 8px;
    margin-bottom: 10px;
    padding: 16px 14px 30px 6px;
    border-radius: 10px;
    background: var(--x-sunken);
  }

  .scale {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    width: 52px;
    margin: -7px 0;
    text-align: right;
    color: var(--x-muted);
  }

  .plot {
    flex: 1;
    display: flex;
    height: 180px;
    border-bottom: 1px solid var(--x-muted);
    background: linear-gradient(var(--x-border), var(--x-border)) 0 0 / 100% 1px no-repeat, linear-gradient(var(--x-border), var(--x-border)) 0 50% / 100% 1px no-repeat;
    &:focus-visible {
      outline: 1px solid var(--x-accent);
      outline-offset: 2px;
    }
  }

  .slot {
    position: relative;
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    min-width: 0;
    padding: 0 1px;
    &.active {
      background: color-mix(in srgb, var(--x-text) 10%, transparent);
    }
    i {
      flex-shrink: 0;
      width: 100%;
      max-width: 24px;
      min-height: 1px;
      box-sizing: border-box;
      background: var(--series);
      &:first-child {
        border-radius: 3px 3px 0 0;
      }
    }
    .up + .down {
      border-top: 2px solid var(--x-sunken);
    }
    .tick {
      position: absolute;
      top: 100%;
      margin-top: 5px;
      color: var(--x-muted);
      white-space: nowrap;
    }
  }

  .names {
    max-height: calc(var(--x-view-height, 100vh) * 0.4);
    overflow: auto;
    table {
      width: 100%;
      font-variant-numeric: tabular-nums;
    }
    th {
      position: sticky;
      top: 0;
      width: auto;
      padding: 0 10px;
      background: var(--x-bar);
      color: var(--x-bar-text);
      text-align: right;
      font-weight: bold;
      &:first-child {
        text-align: left;
      }
    }
    td {
      padding: 6px 10px;
      text-align: right;
      white-space: nowrap;
    }
    tr:hover td:not(.share) {
      background-color: var(--x-hover);
    }
    tr.selected td {
      background-color: var(--x-hover);
    }
    .name {
      max-width: 210px;
      text-align: left;
      button {
        max-width: 100%;
        padding: 0;
        border: 0;
        background: none;
        color: var(--x-accent);
        font: inherit;
        overflow: hidden;
        text-overflow: ellipsis;
        cursor: pointer;
      }
    }
    td.share {
      width: 35%;
      background-color: var(--x-sunken);
      i {
        display: inline-block;
        height: 8px;
        min-width: 1px;
        vertical-align: middle;
        box-sizing: border-box;
        background: var(--series);
      }
      .down + .up {
        border-left: 2px solid var(--x-sunken);
      }
      text-align: left;
      font-size: 0;
    }
  }

  .empty {
    margin: 60px 0;
    text-align: center;
  }

  .note {
    margin: 10px 0 0;
    color: var(--x-muted);
  }
</style>
