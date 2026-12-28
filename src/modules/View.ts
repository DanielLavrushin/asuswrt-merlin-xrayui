export const measureView = () => {
  const frame = window.frameElement;
  if (!frame) return;
  const { top, bottom } = frame.getBoundingClientRect();
  let start = Math.max(top, 0);
  let end = Math.min(bottom, window.parent.innerHeight);
  for (let box = frame.parentElement; box && box !== box.ownerDocument.body; box = box.parentElement) {
    if (window.parent.getComputedStyle(box).overflowY === 'visible') continue;
    const area = box.getBoundingClientRect();
    start = Math.max(start, area.top);
    end = Math.min(end, area.bottom);
  }
  const zoom = Number.parseFloat(getComputedStyle(document.body).zoom) || 1;
  const { style } = document.documentElement;
  style.setProperty('--x-view-top', `${(start - top) / zoom}px`);
  style.setProperty('--x-view-height', `${Math.max(end - start, 0) / zoom}px`);
};

export const followFrame = () => {
  if (!window.frameElement) return;
  const { parent } = window;
  measureView();
  parent.document.addEventListener('scroll', measureView, { capture: true, passive: true });
  parent.addEventListener('resize', measureView);
  window.addEventListener('pagehide', () => {
    parent.document.removeEventListener('scroll', measureView, { capture: true });
    parent.removeEventListener('resize', measureView);
  });
};

export const openList = (event: KeyboardEvent) => {
  const list = event.currentTarget as HTMLSelectElement;
  if (event.ctrlKey || event.altKey || event.metaKey || !/^(Arrow.*|Home|End|Page.*|.)$/.test(event.key) || !('showPicker' in list)) return;
  event.preventDefault();
  list.showPicker();
};

export const placeBeside = (box: HTMLElement, anchor: DOMRect, x = anchor.left) => {
  measureView();
  box.style.left = '0px';
  box.style.top = '0px';
  const area = box.getBoundingClientRect();
  const scale = area.width / box.offsetWidth || 1;
  const view = getComputedStyle(document.documentElement);
  const start = scale * Number.parseFloat(view.getPropertyValue('--x-view-top')) || 0;
  const end = start + (scale * Number.parseFloat(view.getPropertyValue('--x-view-height')) || window.innerHeight);
  const left = Math.max(8, Math.min(x, window.innerWidth - area.width - 8));
  const isAbove = anchor.bottom + area.height > end && anchor.top - start > end - anchor.bottom;
  const top = Math.max(start, Math.min(isAbove ? anchor.top - area.height : anchor.bottom, end - area.height));
  box.style.left = `${(left - area.left) / scale}px`;
  box.style.top = `${(top - area.top) / scale}px`;
};
