<template>
  <div id="Loading" class="xray-firmware-loading" :style="{ visibility: loading.visible ? 'visible' : 'hidden', background: loading.visible ? 'none' : '' }"></div>
  <Teleport to="body">
    <div v-if="loading.visible" ref="overlay" class="xray-loading" role="dialog" aria-modal="true" tabindex="-1" :aria-label="$t('labels.please_wait')">
      <div class="xray-loading-box">
        <span class="xray-loading-spinner"></span>
        <span class="xray-loading-message" aria-live="polite">{{ loading.message || $t('labels.please_wait') }}</span>
        <progress v-if="loading.percent" max="100" :value="loading.percent" :aria-label="$t('labels.please_wait')"></progress>
      </div>
    </div>
  </Teleport>
</template>

<script lang="ts">
  import { defineComponent, nextTick, ref, watch } from 'vue';
  import { loading } from '@modules/Loading';
  import { closeLayer, Layer, openLayer } from '@modules/Layers';

  export default defineComponent({
    name: 'Loading',
    setup() {
      const overlay = ref<HTMLElement>();
      let layer: Layer | undefined;

      watch(
        () => loading.visible,
        async (visible) => {
          if (!visible) {
            void closeLayer(layer);
            return;
          }
          layer = openLayer();
          await nextTick();
          overlay.value?.focus({ preventScroll: true });
        }
      );

      return { loading, overlay };
    }
  });
</script>

<style lang="scss">
  .xray-firmware-loading {
    position: fixed;
    inset: 0;
    z-index: 89;
    background: rgb(0 0 0 / 60%);

    > * {
      display: none;
    }
  }

  .xray-loading {
    position: fixed;
    inset: 0;
    z-index: 9999;
    background: rgb(0 0 0 / 60%);
    outline: none;
  }

  .xray-loading-box {
    position: absolute;
    top: calc(var(--x-view-top, 0px) + var(--x-view-height, 100vh) / 2);
    left: 50%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px;
    box-sizing: border-box;
    width: min(420px, calc(100vw - 32px));
    padding: 20px 24px;
    border: 1px solid var(--x-border);
    border-radius: 6px;
    background: var(--x-surface);
    color: var(--x-text);
    font: 14px/1.4 Arial, Helvetica, sans-serif;
    transform: translate(-50%, -50%);

    progress {
      width: 100%;
      height: 6px;
      accent-color: var(--x-accent);
    }
  }

  .xray-loading-spinner {
    flex: none;
    width: 24px;
    height: 24px;
    border: 3px solid var(--x-border);
    border-top-color: var(--x-accent);
    border-radius: 50%;
    animation: xray-loading-spin 1s linear infinite;
  }

  .xray-loading-message {
    flex: 1;
    overflow-wrap: anywhere;
  }

  @keyframes xray-loading-spin {
    to {
      transform: rotate(360deg);
    }
  }
</style>
