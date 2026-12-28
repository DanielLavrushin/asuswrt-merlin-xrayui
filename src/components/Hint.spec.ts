import { mount } from '@vue/test-utils';
import { defineComponent, nextTick } from 'vue';
import Hint from './Hint.vue';

describe('Hint.vue', () => {
  const Row = defineComponent({ components: { Hint }, template: '<table><tbody><tr><th>Port <hint title="Port">The **port** to listen on.</hint></th></tr></tbody></table>' });
  const add = () => mount(Row, { attachTo: document.body });
  let row: ReturnType<typeof add>;

  beforeEach(() => {
    jest.useFakeTimers();
    row = add();
  });
  afterEach(() => {
    row.unmount();
    jest.useRealTimers();
  });

  const tip = () => row.find('.xray-tooltip');
  const press = async (key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true });
    const reached = jest.fn();
    window.addEventListener('keydown', reached);
    row.find('th').element.dispatchEvent(event);
    window.removeEventListener('keydown', reached);
    await nextTick();
    return reached.mock.calls.length > 0;
  };

  it('describes its label and opens on keyboard focus', async () => {
    const label = row.find('th');
    expect(label.attributes('tabindex')).toBe('0');
    expect(document.getElementById(label.attributes('aria-describedby')!)!.textContent).toContain('to listen on');
    expect(tip().exists()).toBe(false);

    await label.trigger('focus');
    expect(tip().html()).toContain('<strong>port</strong>');
    await label.trigger('blur');
    expect(tip().exists()).toBe(false);
  });

  it('stays with a focused label when the page scrolls, and closes under the pointer', async () => {
    await row.find('th').trigger('mouseenter');
    jest.advanceTimersByTime(300);
    await nextTick();
    document.dispatchEvent(new Event('scroll'));
    await nextTick();
    expect(tip().exists()).toBe(false);

    row.find('th').element.focus();
    await nextTick();
    document.dispatchEvent(new Event('scroll'));
    await nextTick();
    expect(tip().exists()).toBe(true);
  });

  it('closes when its label scrolls out of the box around it, and on Tab', async () => {
    const label = row.find('th').element;
    const box = row.find('table').element;
    jest.spyOn(box, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 300, 200));
    const at = jest.spyOn(label, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 150, 100, 20));
    label.focus();
    await nextTick();
    box.dispatchEvent(new Event('scroll'));
    await nextTick();
    expect(tip().exists()).toBe(true);
    at.mockReturnValue(new DOMRect(0, 60, 100, 20));
    box.dispatchEvent(new Event('scroll'));
    await nextTick();
    expect(tip().exists()).toBe(false);

    await row.find('th').trigger('blur');
    await row.find('th').trigger('focus');
    expect(tip().exists()).toBe(true);
    await press('Tab');
    expect(tip().exists()).toBe(false);
  });

  it('scrolls a long hint with the arrow keys of its label', async () => {
    row.find('th').element.focus();
    await nextTick();
    const event = () => new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    expect(row.find('th').element.dispatchEvent(event())).toBe(true);
    Object.defineProperty(tip().element, 'scrollHeight', { value: 500 });
    expect(row.find('th').element.dispatchEvent(event())).toBe(false);
    expect(tip().element.scrollTop).toBe(40);
  });

  it('waits before opening under the pointer', async () => {
    await row.find('th').trigger('mouseenter');
    jest.advanceTimersByTime(299);
    await nextTick();
    expect(tip().exists()).toBe(false);
    jest.advanceTimersByTime(1);
    await nextTick();
    expect(tip().exists()).toBe(true);
    await row.find('th').trigger('mouseleave');
    expect(tip().exists()).toBe(false);
  });

  it('keeps Escape to itself while it is open, so the dialog behind stays', async () => {
    await row.find('th').trigger('focus');
    expect(await press('a')).toBe(true);
    expect(await press('Escape')).toBe(false);
    expect(tip().exists()).toBe(false);
    expect(await press('Escape')).toBe(true);
  });
});
