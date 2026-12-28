import { followSkin, readableOn } from './Skin';

describe('followSkin', () => {
  const root = document.documentElement;
  const style = document.createElement('style');
  const firmware = (css: string) => {
    style.textContent = css;
    document.head.append(style);
  };

  afterEach(() => {
    style.remove();
    delete root.dataset.xrayuiSkin;
    delete root.dataset.webuiTheme;
    root.removeAttribute('style');
    window.isSupport = undefined;
  });

  it('recognises the shell of ASUSWRT 6 before anything else, and stays classic outside it', () => {
    root.dataset.webuiTheme = 'modern';
    window.isSupport = (feature: string) => feature === 'UI4';
    followSkin();
    expect(root.dataset.xrayuiSkin).toBe('classic');

    const frame = jest.spyOn(window, 'frameElement', 'get').mockReturnValue(document.createElement('iframe'));
    followSkin();
    frame.mockRestore();
    expect(root.dataset.xrayuiSkin).toBe('ui4');
  });

  it('recognises the modern theme of Gnuton builds', () => {
    window.isSupport = () => false;
    root.dataset.webuiTheme = 'modern';
    followSkin();
    expect(root.dataset.xrayuiSkin).toBe('modern');
  });

  it('keeps the classic look when the section bar is a gradient or cannot be read', () => {
    followSkin();
    expect(root.dataset.xrayuiSkin).toBe('classic');

    firmware('.FormTable thead td { background-color: rgb(77, 89, 93); background-image: linear-gradient(rgb(146, 160, 165), rgb(102, 117, 124)); }');
    followSkin();
    expect(root.dataset.xrayuiSkin).toBe('classic');
    expect(root.style.getPropertyValue('--x-bar')).toBe('');
  });

  it('takes the colours of a flat design from the firmware stylesheet and leaves no probe behind', () => {
    firmware('.FormTable thead td { background-color: rgb(255, 165, 35); } .input_option { background-color: rgb(20, 20, 20); border: 1px solid rgb(90, 90, 90); }');
    followSkin();
    expect(root.dataset.xrayuiSkin).toBe('flat');
    expect(root.style.getPropertyValue('--x-bar')).toBe('rgb(255, 165, 35)');
    expect(root.style.getPropertyValue('--x-bar-text')).toBe('#000');
    expect(root.style.getPropertyValue('--x-field')).toBe('rgb(20, 20, 20)');
    expect(root.style.getPropertyValue('--x-field-border')).toBe('rgb(90, 90, 90)');
    expect(document.querySelector('.FormTable')).toBeNull();
  });
});

describe('readableOn', () => {
  it.each([
    ['rgb(145, 7, 31)', '#fff'],
    ['rgb(255, 165, 35)', '#000'],
    ['rgb(255, 255, 255)', '#000'],
    ['rgb(0, 0, 0)', '#fff']
  ])('picks the readable text colour on %s', (bar, text) => expect(readableOn(bar)).toBe(text));
});
