<template>
  <Teleport v-if="isVisible" to="#xrayui-modals">
    <div class="xray-modal-overlay" :inert="!isTop" @mousedown.self="close">
      <div ref="dialog" role="dialog" aria-modal="true" tabindex="-1" :aria-labelledby="titleId" :class="['xray-modal-content', { fill }]" @click.stop :style="{ width }">
        <header class="xray-modal-header">
          <h2 :id="titleId">
            <slot name="title">
              {{ title }}
            </slot>
          </h2>
          <button type="button" class="close-btn" @click="close" :aria-label="$t('labels.close')" :title="$t('labels.close')">×</button>
        </header>
        <div class="xray-modal-body">
          <slot></slot>
        </div>
        <footer class="xray-modal-footer">
          <span class="row-buttons">
            <slot name="footer">
              <button type="button" @click.prevent="close" class="button_gen button_gen_small">
                {{ $t('labels.close') }}
              </button>
            </slot>
          </span>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<script lang="ts">
  import { computed, defineComponent, nextTick, onBeforeUnmount, ref, shallowRef, useId } from 'vue';
  import { closeLayer, isTopLayer, Layer, openLayer } from '@modules/Layers';

  export default defineComponent({
    name: 'Modal',
    emits: ['close'],
    props: {
      title: {
        type: String,
        default: 'Modal Title'
      },
      width: {
        type: String,
        default: '755'
      },
      fill: {
        type: Boolean,
        default: false
      }
    },
    setup(props, { emit }) {
      const isVisible = ref(false);
      const dialog = ref<HTMLElement>();
      const titleId = useId();
      const layer = shallowRef<Layer>();
      const isTop = computed(() => isTopLayer(layer.value));
      let onCloseCallback: () => void = () => {};

      const leave = () => {
        document.removeEventListener('keydown', handleKeyDown);
        void closeLayer(layer.value);
        layer.value = undefined;
      };

      const show = (onClose?: () => void) => {
        if (onClose) onCloseCallback = onClose;
        if (isVisible.value) return;
        isVisible.value = true;
        layer.value = openLayer();
        document.addEventListener('keydown', handleKeyDown);
        void nextTick(() => {
          if (!dialog.value?.contains(document.activeElement)) dialog.value?.focus({ preventScroll: true });
        });
      };

      const close = () => {
        isVisible.value = false;
        leave();
        emit('close');
        if (typeof onCloseCallback === 'function') {
          onCloseCallback();
        }
      };

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key !== 'Escape' || !isTop.value) return;
        event.stopImmediatePropagation();
        close();
      };

      onBeforeUnmount(leave);

      return { isVisible, isTop, dialog, titleId, show, close, width: props.width.endsWith('%') ? props.width : `${props.width.replace('px', '')}px` };
    }
  });
</script>
<style scoped lang="scss">
  .xray-modal-overlay {
    position: fixed;
    top: var(--x-view-top, 0px);
    left: 0;
    width: 100%;
    height: var(--x-view-height, 100%);
    box-sizing: border-box;
    background-color: rgba(0, 0, 0, 0.5);
    backdrop-filter: blur(6px);
    z-index: 400;

    display: flex;
    justify-content: center;
    overflow-y: auto;
    padding: 2rem 1rem;
    align-items: center;

    &:not(:last-child) {
      background-color: rgba(0, 0, 0, 0) !important;
      backdrop-filter: initial !important;
    }

    .xray-modal-content {
      background-color: var(--x-surface);
      color: var(--x-text);
      border-radius: 5px;
      max-width: 100%;
      padding: 5px;
      position: relative;
      border: 1px solid var(--x-border);
      outline: none;

      width: clamp(320px, var(--modal-width, 755px), 90vw);
      max-height: calc(100% - 12px);
      display: flex;
      flex-direction: column;
      overflow: hidden;

      &.fill {
        height: calc(100% - 12px);

        .xray-modal-body {
          flex: 1 1 0;
        }
      }

      .xray-modal-header,
      .xray-modal-footer {
        flex: none;
      }

      .xray-modal-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding-left: 5px;
        font-weight: bold;
        line-height: 140%;
        color: var(--x-text);

        h2 {
          margin: 0;
          color: inherit;
        }
      }
    }

    .close-btn {
      background: none;
      border: none;
      min-width: 32px;
      min-height: 32px;
      color: inherit;
      font-size: 1.5rem;
      line-height: 1;
      cursor: pointer;
    }

    .xray-modal-body {
      min-height: 0;
      overflow-y: auto;
      text-align: center;
      margin-top: 10px;

      :deep(a) {
        color: var(--x-accent);
        text-decoration: underline;
      }

      :deep(.modal-form-table) {
        width: 100%;

        td {
          text-align: left;
        }
      }
    }

    .xray-modal-footer {
      margin-top: 6px;
      text-align: center;

      .row-buttons {
        width: 100%;
        text-align: right;
      }
    }
  }
</style>
