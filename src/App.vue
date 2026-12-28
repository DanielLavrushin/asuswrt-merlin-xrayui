<template>
  <top-banner />
  <loading />
  <main-form />
  <asus-footer />
  <datalist id="xrayui-interfaces">
    <option v-for="name in interfaces" :key="name" :value="name"></option>
  </datalist>
</template>

<script lang="ts">
  import { computed, defineComponent, ref, onMounted, provide } from 'vue';
  import TopBanner from './components/asus/TopBanner.vue';
  import Loading from './components/asus/Loading.vue';
  import AsusFooter from './components/asus/Footer.vue';
  import MainForm from './components/MainForm.vue';

  import engine, { EngineResponseConfig, SubmitActions } from '@modules/Engine';
  import { setCoreVersion } from '@modules/CoreVersion';
  import { XrayProtocol } from '@modules/CommonObjects';
  import { XrayTunInboundObject } from '@modules/InboundObjects';
  import xrayConfig from '@modules/XrayConfig';

  export default defineComponent({
    name: 'App',
    components: {
      TopBanner,
      Loading,
      MainForm,
      AsusFooter
    },
    setup() {
      const uiResponse = ref(new EngineResponseConfig());
      const interfaces = computed(() => {
        const ownTuns = xrayConfig.inbounds.filter((i) => i.protocol === XrayProtocol.TUN).map((i) => (i.settings as XrayTunInboundObject | undefined)?.name || 'xray0');
        return uiResponse.value.xray?.interfaces?.filter((name) => !ownTuns.includes(name));
      });
      window.scrollTo = () => {};

      onMounted(async () => {
        try {
          if (typeof window.show_menu === 'function') {
            window.show_menu();
          }
          await engine.loadXrayConfig();
          await engine.submit(SubmitActions.initResponse, null, 0);

          const maxRetries = 10;
          for (let i = 0; i < maxRetries; i++) {
            await engine.delay(1000);
            try {
              const response = await engine.getXrayResponse();
              if (response?.xray?.core_version) {
                setCoreVersion(response.xray.core_version);
                uiResponse.value = response;
                break;
              }
              if (i === maxRetries - 1) {
                uiResponse.value = response;
              }
            } catch {
              if (i === maxRetries - 1) {
                console.error('Failed to load initial response after retries');
              }
            }
          }
        } catch (error) {
          console.error('Error during initialization:', error);
        }
      });

      provide('uiResponse', uiResponse);

      return {
        engine,
        interfaces
      };
    }
  });
</script>

<style lang="scss">
  :root {
    --x-surface: #4d595d;
    --x-sunken: #2f3a3e;
    --x-border: #6b7f86;
    --x-text: #fff;
    --x-muted: #cfd8da;
    --x-accent: #fc0;
    --x-on-accent: #1c242a;
    --x-hover: color-mix(in srgb, var(--x-text) 8%, var(--x-sunken));
    --x-purple: #dfc4ff;
    --x-success: #6fe8a6;
    --x-danger: #fcc;
    --x-info: #4cc2ff;
    --x-down: #4c8fc0;
    --x-up: #4cc08f;
    --x-hue-light: 85%;
    --x-field: #596e74;
    --x-field-border: #929ea1;
    --x-placeholder: #ffeb99;
    --x-bar: linear-gradient(#92a0a5 0%, #66757c 100%);
    --x-bar-text: #fff;
    --x-tab: linear-gradient(#2b393f 0%, #1c242a 100%);
    --x-tab-text: #fff;
    --x-tab-on: linear-gradient(#3477aa 0%, #215c9f 100%);
    --x-tab-on-text: #fff;
    --x-mode: linear-gradient(to bottom, #758084 0%, #546166 36%, #394245 100%);
    --x-mode-on: #353d40;
  }

  :root[data-xrayui-skin='flat'] {
    --x-surface: #181818;
    --x-sunken: #262626;
    --x-border: #4c4c4c;
    --x-muted: #b4b4b4;
    --x-tab: #262626;
    --x-tab-on: var(--x-bar);
    --x-tab-on-text: var(--x-bar-text);
  }

  :root:is([data-xrayui-skin='ui4'], [data-xrayui-skin='modern']) {
    --x-surface: var(--surface-card);
    --x-sunken: var(--surface-body);
    --x-border: var(--border-default);
    --x-text: var(--text-primary);
    --x-muted: color-mix(in srgb, var(--text-secondary) 80%, var(--text-primary));
    --x-field: var(--wrt-input-bg);
    --x-field-border: var(--border-default);
    --x-placeholder: var(--text-secondary);
    --x-bar: var(--surface-banner);
    --x-bar-text: var(--text-primary);
    --x-tab: var(--surface-body);
    --x-tab-text: var(--text-primary);
    --x-tab-on: color-mix(in srgb, var(--brand-primary) 80%, #000);
  }

  :root:not([data-xrayui-skin='classic']) {
    --x-mode: var(--x-tab);
    --x-mode-on: var(--x-tab-on);
  }

  :root[data-xrayui-skin='modern'] {
    --x-tab-on: var(--wm-accent);
    --x-tab-on-text: var(--wm-on-accent);
  }

  :root:is([data-xrayui-skin='ui4'][data-asuswrt-color='light'], [data-xrayui-skin='modern'][data-webui-variant='light']) {
    --x-accent: #7a4f00;
    --x-on-accent: #fff;
    --x-purple: #7a2fd6;
    --x-success: #14652b;
    --x-danger: #a31f18;
    --x-info: #0b63a5;
    --x-down: #1f6fb2;
    --x-up: #1a7f53;
    --x-hue-light: 26%;
  }

  :root[data-xrayui-skin='ui4'][data-asuswrt-theme='tuf'][data-asuswrt-color='light'] {
    --x-tab-on: color-mix(in srgb, var(--brand-primary) 55%, #000);
  }

  :root[data-xrayui-skin='ui4']:is([data-asuswrt-theme='tuf'], [data-asuswrt-theme='proart']):not([data-asuswrt-color='light']) {
    --x-tab-on-text: #000;
  }

  :root[data-xrayui-skin='ui4'] body {
    --wrt-btn-outline-primary-hover-color: color-mix(in srgb, var(--brand-primary) 85%, #fff);
  }

  :root[data-xrayui-skin='ui4'][data-asuswrt-color='light'] body {
    --wrt-btn-outline-primary-color: var(--x-tab-on);
    --wrt-btn-outline-primary-border: var(--x-tab-on);
    --wrt-btn-outline-primary-hover-color: var(--x-tab-on);
    --wrt-btn-outline-primary-hover-border: var(--x-tab-on);
    --wrt-link-color: var(--x-tab-on);
    --wrt-table-link-color: var(--x-tab-on);
  }

  :is(#FormTitle, #xrayui-modals, .rule-popover) :focus-visible:where(:not([tabindex='-1'])) {
    outline: 2.25px solid var(--x-ring, var(--x-accent)) !important;
  }

  .FormTable thead :is(a, button, input, select) {
    --x-ring: var(--x-bar-text);
  }

  :where(#FormTitle, #xrayui-modals, .rule-popover) :focus-visible {
    outline-offset: 2px;
  }

  .rule-popover {
    outline: none;
  }

  button.hint {
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
  }

  .hint {
    color: var(--x-accent) !important;
    text-decoration: underline;
    cursor: pointer;

    &.tag {
      text-decoration: none;
    }
  }
  input[type='checkbox'],
  input[type='radio'] {
    vertical-align: bottom;
  }

  input[type='text'] {
    background: var(--x-field);
    border: 1px solid var(--x-field-border);
    color: var(--x-text);
  }
  input[list]::-webkit-calendar-picker-indicator {
    opacity: 1;
  }

  input::placeholder,
  textarea::placeholder {
    color: var(--x-placeholder);
    opacity: 1;
    font-style: italic;
  }

  .xray-note {
    color: var(--x-accent);
    float: right;
    margin-right: 5px;

    a {
      text-decoration: underline;
      color: var(--x-accent);
    }
  }

  .hint-small {
    font-size: 8pt;
  }

  .FormTable {
    margin-bottom: 14px;

    .proxy-label {
      color: white;
      padding: 2px 10px;
      border-radius: 4px;
      margin-left: 4px;
      font-weight: bold;
      background-color: #5f6d71;
      box-shadow: 0 0 2px #000;

      &.tag {
        border: 1px solid var(--x-accent);
        text-decoration: none;
        background: transparent;
        color: var(--x-accent);

        &:hover {
          box-shadow: 0 0 5px var(--x-accent);
        }
      }
      &.reality {
        background-color: rgb(95, 1, 95);
      }
      &.tls {
        background-color: rgb(136, 5, 5);
      }
      &.tcp {
        background-color: rgb(35, 46, 46);
      }
      &.kcp {
        background-color: rgb(0, 114, 0);
      }
      &.ws {
        background-color: rgb(2, 0, 150);
      }
      &.xhttp {
        background-color: rgb(133, 112, 0);
      }
      &.grpc {
        background-color: rgb(196, 72, 0);
      }
      &.httpupgrade {
        background-color: rgb(2, 82, 119);
      }

      &.tproxy {
        background: rgb(196, 72, 0);
      }
    }

    td,
    th {
      vertical-align: middle;
    }

    td {
      span.label {
        color: white;
        padding: 3px 5px;
        border-radius: 4px;
        margin: 4px 0 0 0;
        font-weight: bold;
      }

      span {
        &.label-error {
          background-color: #c62828;
        }
        &.label-success {
          background-color: green;
        }
        &.label-warning {
          background-color: #fc0;
          color: #1c242a;
        }
      }

      .height-overflow {
        max-height: 140px;
        overflow: hidden;
        overflow-y: scroll;
        scrollbar-width: thin;
        scrollbar-color: var(--x-muted) var(--x-sunken);
      }

      .xray-note {
        margin-left: 5px;
        color: var(--x-accent);
        vertical-align: middle;
      }
    }

    .drag-handle {
      cursor: grab;
      user-select: none;
      padding-left: 0.25rem;

      .grip {
        display: inline-block;
        width: 0.8rem;
        height: 1rem;
        background-image: radial-gradient(var(--x-text) 1px, transparent 1px);
        background-size: 4px 4px;
        background-repeat: repeat-y;
        opacity: 0.55;
        transition: opacity 0.15s ease-in-out;
        vertical-align: text-top;
      }

      &:hover .grip {
        opacity: 0.85;
      }
      &:active,
      &.dragging {
        cursor: grabbing;
      }
    }
    .sortable-chosen {
      td,
      th {
        background: var(--x-sunken);
        color: var(--x-accent);
      }
    }

    .vuedraggable-ghost {
      opacity: 0.4 !important;
    }
  }

  .row-buttons {
    float: right;

    label {
      margin-right: 10px;
      vertical-align: middle;
    }
  }

  :where([data-xrayui-skin='ui4'], [data-xrayui-skin='modern']) .FormTable td span {
    background-color: transparent;
    color: inherit;
  }

  :root[data-xrayui-skin='modern'] .input_6_table {
    width: 80px;
  }

  :root[data-xrayui-skin='modern'] .tableApi_table td span.label {
    color: #fff;
  }

  :root:is([data-xrayui-skin='ui4'], [data-xrayui-skin='modern']) {
    textarea {
      box-sizing: border-box;
    }

    .xray-note a {
      display: inline-block;
      min-width: 28px;
      line-height: 28px;
      text-align: center;
    }
  }

  [data-xrayui-skin='flat'] .FormTable thead td {
    &,
    span:not(.xray-tooltip *) {
      color: var(--x-bar-text);
    }
  }

  :root[data-xrayui-skin='flat'] input[type='checkbox'] + label {
    border: 0;
    background: none;
  }

  :root[data-xrayui-skin='ui4'] select.input_12_table {
    appearance: auto;
    width: auto !important;
  }

  :root[data-xrayui-skin='ui4'] .input_option:has(+ .button_gen_small) {
    width: 60% !important;
  }

  :root[data-xrayui-skin] .button_gen.button_gen_small {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: auto;
    min-width: 24px;
    max-width: none;
    height: auto;
    min-height: 24px;
    margin: 2px;
    padding: 3px 7px;
    border-radius: 4px;
    font-weight: normal;
    font-size: 12px !important;
    line-height: 1.2;
    white-space: nowrap;
    text-decoration: none;
  }

  :root[data-xrayui-skin='ui4'] .button_gen.button_gen_small {
    font-size: 14px !important;
  }

  .input_100_table {
    width: 70%;
  }

  .textarea-wrapper {
    margin: 0 10px 0 2px;
  }

  textarea {
    color: var(--x-text);
    background: var(--x-field);
    border: 1px solid var(--x-field-border);
    font-family:
      Courier New,
      Courier,
      monospace;
    font-size: 13px;
    width: 100%;
    padding: 3px;
    box-sizing: content-box;
    height: 100px;
  }

  .formfontdesc {
    margin-left: 0;
    p {
      text-align: left;
      margin-bottom: 10px;
    }
  }

  .button_info {
    background: initial;
    background-color: var(--x-accent);
    color: var(--x-on-accent);
    font-weight: bold;
    border-radius: 10px;
    padding: 3px 8px 5px 8px;
  }

  select {
    vertical-align: middle;

    > option[disabled] {
      color: var(--x-accent);
    }
  }

  .flex-checkbox {
    border: none !important;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;

    > * {
      flex: 0 1 calc(25%);
      box-sizing: border-box;
      padding-right: 8px;
    }

    &.flex-checkbox-25 {
      > * {
        flex: 0 1 calc(25%);
      }
    }

    &.flex-checkbox-50 {
      > * {
        flex: 0 1 calc(50%);
      }
    }
  }

  blockquote {
    margin: 10px 0;
    padding: 5px;
    border-left: 3px solid var(--x-accent);
  }

  .locked {
    pointer-events: none;
    position: relative;
    &::after {
      content: '';
      position: absolute;
      inset: 0;
      background-image: repeating-linear-gradient(45deg, rgba(255, 165, 35, 0.2) 0 10px, rgba(0, 0, 0, 0) 10px 20px);
      z-index: 2;
      pointer-events: auto;
    }

    .unlocked :where(:not(.xray-tooltip, .xray-tooltip *)) {
      position: relative;
      z-index: 4;
      pointer-events: auto;
    }

    .unlocked :has(.xray-tooltip) {
      z-index: 5;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    #xrayui-app *,
    #xrayui-modals *,
    .xray-loading *,
    .rule-popover * {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
    }
  }
</style>
