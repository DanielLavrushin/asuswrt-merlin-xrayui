import { DOMWrapper, mount } from '@vue/test-utils';
import { nextTick } from 'vue';
import Modal from './Modal.vue';

describe('Modal.vue', () => {
  const add = (title: string) =>
    mount(Modal, { props: { title }, slots: { default: `<input name="${title}" />` }, global: { mocks: { $t: (key: string) => key } }, attachTo: document.body });
  type Dialog = ReturnType<typeof add>;
  const open = async (dialog: Dialog, onClose?: () => void) => {
    dialog.vm.show(onClose);
    await nextTick();
    await nextTick();
  };
  const settle = async () => {
    await nextTick();
    await nextTick();
  };
  const escape = async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle();
  };
  const app = () => document.getElementById('xrayui-app')!;
  const dialogs = () => Array.from(document.querySelectorAll('[role=dialog]')).map((element) => new DOMWrapper(element));
  let mounted: Dialog[];

  beforeEach(() => {
    document.body.innerHTML = '<div id="xrayui-app"><button id="opener"></button></div><div id="xrayui-modals"></div>';
    document.getElementById('opener')!.focus();
    mounted = [];
  });
  afterEach(() => mounted.forEach((dialog) => dialog.unmount()));

  it('is named by its title, takes the focus, blocks the page and gives the focus back', async () => {
    mounted = [add('Routing')];
    await open(mounted[0]);
    const [dialog] = dialogs();
    expect(document.getElementById(dialog.attributes('aria-labelledby')!)!.textContent!.trim()).toBe('Routing');
    expect(document.activeElement).toBe(dialog.element);
    expect(app().hasAttribute('inert')).toBe(true);

    await dialog.find('.close-btn').trigger('click');
    await settle();
    expect(dialogs()).toHaveLength(0);
    expect(app().hasAttribute('inert')).toBe(false);
    expect(document.activeElement!.id).toBe('opener');
  });

  it('closes only the top dialog on Escape and leaves the lower one blocked until then', async () => {
    mounted = [add('Lower'), add('Upper')];
    await open(mounted[0]);
    document.querySelector<HTMLInputElement>('[name=Lower]')!.focus();
    await open(mounted[1]);
    expect(Array.from(document.querySelectorAll('.xray-modal-overlay')).map((overlay) => overlay.getAttribute('inert'))).toEqual(['true', 'false']);

    await escape();
    expect(dialogs()).toHaveLength(1);
    expect((document.activeElement as HTMLInputElement).name).toBe('Lower');
    expect(app().hasAttribute('inert')).toBe(true);

    await escape();
    expect(dialogs()).toHaveLength(0);
    expect(app().hasAttribute('inert')).toBe(false);
  });

  it('puts the dialog opened last on top, whatever the order they were created in', async () => {
    mounted = [add('First'), add('Second')];
    await open(mounted[1]);
    await open(mounted[0]);
    expect(Array.from(document.querySelectorAll('h2')).map((title) => title.textContent!.trim())).toEqual(['Second', 'First']);
    expect(dialogs()[1].element.closest('.xray-modal-overlay')!.getAttribute('inert')).toBe('false');
  });

  it('gives the focus to what is left when the opener is gone', async () => {
    mounted = [add('Lower'), add('Middle'), add('Upper')];
    await open(mounted[0]);
    const field = document.querySelector<HTMLInputElement>('[name=Lower]')!;
    field.focus();
    await open(mounted[1]);
    document.querySelector<HTMLInputElement>('[name=Middle]')!.focus();
    await open(mounted[2]);
    mounted[1].vm.close();
    await settle();
    await escape();
    expect(document.activeElement).toBe(field);

    await open(mounted[1]);
    field.remove();
    await escape();
    expect(document.activeElement).toBe(dialogs()[0].element);
  });

  it('runs the callback given to show and emits close', async () => {
    mounted = [add('Rules')];
    const onClose = jest.fn();
    await open(mounted[0], onClose);
    await escape();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(mounted[0].emitted('close')).toHaveLength(1);
  });

  it('releases the page when it is removed while open', async () => {
    const dialog = add('Gone');
    await open(dialog);
    dialog.unmount();
    expect(app().hasAttribute('inert')).toBe(false);
  });
});
