import { nextTick, shallowReactive } from 'vue';
import { measureView } from './View';

export interface Layer {
  opener: Element | null;
}

const layers = shallowReactive<Layer[]>([]);

const blockPage = () => document.getElementById('xrayui-app')?.toggleAttribute('inert', layers.length > 0);

export const isTopLayer = (layer?: Layer) => layers.at(-1) === layer;

export const openLayer = (): Layer => {
  const layer = { opener: document.activeElement };
  measureView();
  layers.push(layer);
  blockPage();
  return layer;
};

export const closeLayer = async (layer?: Layer) => {
  const index = layers.indexOf(layer!);
  if (index < 0) return;
  const [{ opener }, ...above] = layers.splice(index);
  layers.push(...above);
  blockPage();
  await nextTick();
  above.forEach((next) => {
    if (!next.opener?.isConnected) next.opener = opener;
  });
  if (above.length) return;
  const target = opener?.isConnected ? opener : Array.from(document.querySelectorAll('#xrayui-modals [role=dialog]')).at(-1);
  (target as HTMLElement | undefined)?.focus({ preventScroll: true });
};
