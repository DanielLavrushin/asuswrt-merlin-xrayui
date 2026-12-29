import { filterIPAddressKey, isIPRule, isPortList, normalizeIPAddress } from './validators';

const press = (key: string, modifiers: Partial<KeyboardEventInit> = {}) => {
  const event = {
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...modifiers,
    prevented: false
  } as unknown as KeyboardEvent & { prevented: boolean };
  (event as unknown as { preventDefault: () => void }).preventDefault = () => {
    (event as unknown as { prevented: boolean }).prevented = true;
  };
  filterIPAddressKey(event);
  return (event as unknown as { prevented: boolean }).prevented;
};

describe('filterIPAddressKey', () => {
  it.each(['0', '9', '.', ':', '[', ']', 'a', 'f', 'A', 'F'])('allows %s', (key) => {
    expect(press(key)).toBe(false);
  });

  it.each(['g', 'z', 'Z', '/', '%', ' ', '-', '_'])('blocks %s', (key) => {
    expect(press(key)).toBe(true);
  });

  it.each(['Enter', 'Backspace', 'ArrowLeft', 'Tab', 'Delete'])('passes through %s', (key) => {
    expect(press(key)).toBe(false);
  });

  it('allows ctrl/cmd shortcuts', () => {
    expect(press('v', { ctrlKey: true })).toBe(false);
    expect(press('v', { metaKey: true })).toBe(false);
  });

  it('still validates ctrl+alt (AltGr) combinations', () => {
    expect(press('z', { ctrlKey: true, altKey: true })).toBe(true);
    expect(press('a', { ctrlKey: true, altKey: true })).toBe(false);
  });

  it('blocks astral characters counted by code point', () => {
    expect(press('😀')).toBe(true);
  });
});

describe('isIPRule', () => {
  it.each(['192.168.50.1', '10.0.0.0/8', '0.0.0.0/0', '::1', 'fd00::/8', '64:ff9b::1.2.3.4/96', '::ffff:0:1:2/96', '::ffff:1/128', '::ffff:10.0.0.1', '::ffff:10.0.0.0/24', '!10.0.0.0/8', 'geoip:private', '!geoip:cn', 'geoip:!cn', 'ext:geoip_custom.dat:viber', 'ext-ip:custom.dat:tag'])(
    'accepts "%s"',
    (rule) => {
      expect(isIPRule(rule)).toBe(true);
    }
  );

  it.each(['', '!', '192.168.50', '192.168.50.1-192.168.50.9', 'router.lan', '10.0.0.0/33', 'fd00::/129', '::ffff:10.0.0.0/104', '::FFFF:a00:0/104', '0:0:0:0:0:ffff:10.0.0.0/33', '10.0.0.0/', '10.0.0.0/8/8', 'geoip:', 'geoip:!', 'ext:tag', 'ext:xrayui:viber'])(
    'refuses "%s"',
    (rule) => {
      expect(isIPRule(rule)).toBe(false);
    }
  );
});

describe('isPortList', () => {
  it.each(['', '443', '20000-30000', '443, 20000-30000', '20000-30000,', '5-5', '1-65535', '020000-030000', 'env:HOP_PORTS'])('accepts "%s"', (ports) => {
    expect(isPortList(ports)).toBe(true);
  });

  it.each(['20000:30000', '20000 - 30000', '30000-20000', '20000-70000', '65536', '0', '0-10', '00-10', '0443', '-5', '5-', '1-2-3', 'abc', '443;444', '443 444'])('refuses "%s"', (ports) => {
    expect(isPortList(ports)).toBe(false);
  });
});

describe('normalizeIPAddress', () => {
  it('unwraps bracketed IPv6 addresses', () => {
    expect(normalizeIPAddress('[::]')).toBe('::');
    expect(normalizeIPAddress('[2001:db8::1]')).toBe('2001:db8::1');
    expect(normalizeIPAddress(' [ ::1 ] ')).toBe('::1');
  });

  it('leaves unbracketed addresses untouched', () => {
    expect(normalizeIPAddress('::')).toBe('::');
    expect(normalizeIPAddress('0.0.0.0')).toBe('0.0.0.0');
    expect(normalizeIPAddress('127.0.0.1')).toBe('127.0.0.1');
  });

  it('trims surrounding whitespace', () => {
    expect(normalizeIPAddress('  192.168.1.1  ')).toBe('192.168.1.1');
  });

  it('passes undefined through', () => {
    expect(normalizeIPAddress(undefined)).toBeUndefined();
  });
});
