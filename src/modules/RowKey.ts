import { toRaw } from 'vue';

const keys = new WeakMap<object, number>();
let lastKey = 0;

export const rowKey = (item: object) => {
  const raw = toRaw(item);
  if (!keys.has(raw)) keys.set(raw, ++lastKey);
  return keys.get(raw)!;
};
