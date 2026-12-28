import { openList, placeBeside } from './View';

describe('openList', () => {
  const select = document.createElement('select');
  const press = (key: string, init = {}) => select.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true, ...init }));
  const showPicker = jest.fn();

  beforeEach(() => {
    showPicker.mockClear();
    select.addEventListener('keydown', openList);
  });

  it('leaves the keys alone where the browser cannot open the list', () => {
    expect(press('ArrowDown')).toBe(true);
  });

  it('opens the list instead of changing the value of a closed one', () => {
    Object.assign(select, { showPicker });
    ['ArrowDown', 'ArrowLeft', 'End', 'PageUp', 't'].forEach((key) => expect(press(key)).toBe(false));
    expect(showPicker).toHaveBeenCalledTimes(5);
    ['Tab', 'Escape', 'Enter', 'Shift'].forEach((key) => expect(press(key)).toBe(true));
    expect(press('r', { ctrlKey: true })).toBe(true);
    expect(showPicker).toHaveBeenCalledTimes(5);
  });
});

describe('placeBeside', () => {
  const topOf = (anchorTop: number) => {
    const box = document.createElement('div');
    jest.spyOn(box, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 306));
    Object.defineProperty(box, 'offsetWidth', { value: 300 });
    placeBeside(box, new DOMRect(20, anchorTop, 80, 24));
    return Number.parseFloat(box.style.top);
  };

  beforeEach(() => jest.replaceProperty(window, 'innerHeight', 560));
  afterEach(() => jest.restoreAllMocks());

  it('opens below, above, or inside the view when neither side has room', () => {
    expect(topOf(100)).toBe(124);
    expect(topOf(500)).toBe(194);
    expect(topOf(254)).toBe(560 - 306);
    expect(topOf(700)).toBe(560 - 306);
  });
});
