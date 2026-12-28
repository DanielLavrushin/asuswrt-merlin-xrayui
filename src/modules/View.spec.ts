import { openList } from './View';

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
