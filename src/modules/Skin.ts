const styleOf = (markup: string, selector: string) => {
  const box = document.createElement('div');
  box.style.cssText = 'position:absolute;visibility:hidden';
  box.innerHTML = markup;
  document.body.append(box);
  const { backgroundColor, backgroundImage, borderTopColor } = getComputedStyle(box.querySelector(selector)!);
  box.remove();
  return { backgroundColor, backgroundImage, borderTopColor };
};

export const readableOn = (color: string) => {
  const [r, g, b] = (color.match(/[\d.]+/g) ?? []).map((part) => {
    const value = Number(part) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#000' : '#fff';
};

export const followSkin = () => {
  const root = document.documentElement;
  if (window.isSupport?.('UI4')) {
    root.dataset.xrayuiSkin = window.frameElement ? 'ui4' : 'classic';
    return;
  }
  if (root.dataset.webuiTheme === 'modern') {
    root.dataset.xrayuiSkin = 'modern';
    return;
  }

  const bar = styleOf('<table class="FormTable"><thead><tr><td>x</td></tr></thead></table>', 'td');
  const isTransparent = /^(transparent|rgba\(.*, 0\))?$/.test(bar.backgroundColor);
  if (bar.backgroundImage.includes('gradient') || isTransparent) {
    root.dataset.xrayuiSkin = 'classic';
    return;
  }

  const field = styleOf('<select class="input_option"></select>', 'select');
  root.dataset.xrayuiSkin = 'flat';
  root.style.setProperty('--x-bar', bar.backgroundColor);
  root.style.setProperty('--x-bar-text', readableOn(bar.backgroundColor));
  root.style.setProperty('--x-field', field.backgroundColor);
  root.style.setProperty('--x-field-border', field.borderTopColor);
};
