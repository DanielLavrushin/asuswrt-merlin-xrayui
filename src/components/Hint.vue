<template>
  <span class="xrayui-hint" ref="source" :id="id" v-bind="$attrs"><slot></slot></span>
  <div v-if="content" ref="tip" class="xray-tooltip" aria-hidden="true" @click.stop.prevent>
    <strong v-if="title">{{ title }}</strong>
    <div v-html="content"></div>
  </div>
</template>

<script lang="ts">
  import { defineComponent, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue';
  import markdownit from 'markdown-it';
  import { placeBeside } from '@modules/View';

  const md = markdownit({ html: true, breaks: true });
  const HOVER_DELAY = 300;
  const SCROLL_KEYS: Record<string, number> = { ArrowDown: 40, ArrowUp: -40, PageDown: 200, PageUp: -200 };

  export default defineComponent({
    name: 'Hint',
    inheritAttrs: false,
    props: {
      title: String
    },
    setup() {
      const id = useId();
      const source = ref<HTMLElement>();
      const tip = ref<HTMLElement>();
      const content = ref('');
      let label: HTMLElement | null = null;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const hide = () => {
        clearTimeout(timer);
        content.value = '';
        document.removeEventListener('keydown', press, true);
        document.removeEventListener('scroll', scrolled, true);
      };

      const place = (pointerX?: number) => tip.value && placeBeside(tip.value, label!.getBoundingClientRect(), pointerX);

      const press = (event: KeyboardEvent) => {
        const step = SCROLL_KEYS[event.key];
        if (event.key === 'Tab') hide();
        if (event.key === 'Escape') {
          event.stopPropagation();
          hide();
        } else if (step && event.target === label && tip.value && tip.value.scrollHeight > tip.value.clientHeight) {
          event.preventDefault();
          tip.value.scrollTop += step;
        }
      };

      const scrolled = (event: Event) => {
        const box = event.target as Node;
        if (tip.value?.contains(box)) return;
        const area = box instanceof Element && box.contains(label) ? box.getBoundingClientRect() : null;
        const { top, bottom } = label!.getBoundingClientRect();
        const gone = area && (bottom <= area.top || top >= area.bottom);
        if (document.activeElement === label && !gone) place();
        else hide();
      };

      const show = async (pointerX?: number) => {
        if (content.value || !label || !source.value) return;
        content.value = md.render(source.value.innerHTML);
        document.addEventListener('keydown', press, true);
        document.addEventListener('scroll', scrolled, true);
        await nextTick();
        place(pointerX);
      };

      const enter = (event: MouseEvent) => {
        clearTimeout(timer);
        timer = setTimeout(() => void show(event.clientX), HOVER_DELAY);
      };

      const focus = () => void show();

      onMounted(() => {
        label = source.value?.parentElement ?? null;
        if (!label) return;
        label.classList.add('xray-hinted');
        label.setAttribute('aria-describedby', id);
        label.addEventListener('mouseenter', enter);
        label.addEventListener('mouseleave', hide);
        if (label.matches('a[href], button, label')) return;
        label.tabIndex = 0;
        label.addEventListener('focus', focus);
        label.addEventListener('blur', hide);
      });

      onBeforeUnmount(hide);

      return { id, source, tip, content };
    }
  });
</script>

<style lang="scss">
  .xrayui-hint {
    display: none;
  }

  .xray-hinted {
    cursor: help;
    text-decoration: underline dotted color-mix(in srgb, currentColor 55%, transparent);
    text-underline-offset: 3px;
  }

  .FormTable .xray-tooltip,
  .xray-tooltip {
    position: fixed;
    z-index: 1000;
    box-sizing: border-box;
    width: max-content;
    max-width: min(400px, calc(100vw - 16px));
    max-height: calc(var(--x-view-height, 100vh) / 2);
    overflow-y: auto;
    padding: 10px 12px;
    border: 1px solid var(--x-border);
    border-radius: 6px;
    background: var(--x-sunken);
    box-shadow: 0 4px 16px rgb(0 0 0 / 40%);
    color: var(--x-text);
    font: 13px/1.45 Arial, Helvetica, sans-serif;
    text-align: left;
    text-decoration: none;
    text-shadow: none;
    text-transform: none;
    white-space: normal;
    overflow-wrap: anywhere;
    cursor: auto;

    p {
      margin: 0 0 8px;

      &:last-child {
        margin-bottom: 0;
      }
    }

    code {
      padding: 0 3px;
      border-radius: 3px;
      background: var(--x-field);
      color: var(--x-text);
    }

    ul,
    ol {
      margin: 6px 0;
      padding-left: 20px;
    }

    hr {
      margin: 8px 0;
      border: 0;
      border-top: 1px solid var(--x-border);
    }

    blockquote {
      margin: 8px 0;
      padding: 0 0 0 10px;
      border-left: 3px solid var(--x-accent);
    }
  }
</style>
