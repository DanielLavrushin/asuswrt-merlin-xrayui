import { createHash } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import engine from '@modules/Engine';
import { checkBeforeApply } from './ApplyChecks';
import { setCoreVersion } from './CoreVersion';
import { XrayObject } from './XrayConfig';
import { isSs2022KeyValid, shortenSs2022Key } from './Shadowsocks2022';

const AES128 = '2022-blake3-aes-128-gcm';
const AES256 = '2022-blake3-aes-256-gcm';
const key = (bytes: number, fill = 7) => Buffer.alloc(bytes, fill).toString('base64');
const wrapped = (text: string) => `${text.slice(0, 10)}\r\n${text.slice(10)}\n`;
const derived = (original: string, bytes: number) => createHash('sha256').update(Buffer.from(original, 'base64')).digest().subarray(0, bytes).toString('base64');

const prepare = (config: object) => {
  const loaded = engine.hydrateConfig(plainToInstance(XrayObject, { inbounds: [], outbounds: [], ...config }));
  return JSON.parse(JSON.stringify(engine.prepareServerConfig(loaded)));
};
const inbound = (method: string, password: string, clients: object[] = []) => ({ inbounds: [{ tag: 'ss-in', port: 8388, protocol: 'shadowsocks', settings: { method, password, clients } }] });
const outbound = (method: string, password: string) => ({
  outbounds: [{ tag: 'ss-out', protocol: 'shadowsocks', settings: { servers: [{ address: '203.0.113.1', port: 8388, method, password }] } }]
});
const verdict = (config: object) => {
  try {
    checkBeforeApply(prepare(config));
    return 'ok';
  } catch (error) {
    return (error as { key: string }).key;
  }
};

afterEach(() => setCoreVersion('0.0.0'));

describe('shortenSs2022Key', () => {
  it('derives the key that Xray before 26.9.30 took from a longer one', () => {
    for (let bytes = 17; bytes <= 130; bytes++) {
      const original = key(bytes, bytes);
      expect(shortenSs2022Key(AES128, original)).toBe(derived(original, 16));
    }
    expect(shortenSs2022Key(AES256, key(48))).toBe(derived(key(48), 32));
    expect(shortenSs2022Key(AES128, wrapped(key(32)))).toBe(derived(key(32), 16));
  });

  it.each([
    [AES128, key(16)],
    [AES128, wrapped(key(16))],
    [AES128, key(8)],
    [AES256, key(32)],
    [AES128, 'not a base64 key, longer than 16 bytes'],
    [AES128, ''],
    ['aes-128-gcm', key(32)]
  ])('leaves a %s key alone: %s', (method, original) => {
    expect(shortenSs2022Key(method, original)).toBe(original);
  });
});

describe('isSs2022KeyValid', () => {
  it.each([
    [AES128, key(16), true],
    [AES128, wrapped(key(16)), true],
    [AES128, key(32), false],
    [AES128, key(8), false],
    [AES128, 'sixteen-byte-key', true],
    [AES128, undefined, false],
    [AES256, key(32), true],
    ['2022-blake3-chacha20-poly1305', key(16), false],
    ['aes-256-gcm', 'any password', true]
  ])('%s with %s: %s', (method, password, valid) => {
    expect(isSs2022KeyValid(method, password)).toBe(valid);
  });
});

describe('Shadowsocks 2022 on Apply', () => {
  it.each(['26.9.9', '26.11.9'])('converts longer keys of an inbound and its clients on core %s', (core) => {
    setCoreVersion(core);
    const config = inbound(AES128, key(32, 1), [{ email: 'phone', password: key(32, 2) }]);
    const { settings } = prepare(config).inbounds[0];

    expect(settings.password).toBe(derived(key(32, 1), 16));
    expect(settings.clients[0].password).toBe(derived(key(32, 2), 16));
    expect(verdict(config)).toBe('ok');
  });

  it('converts each key of an outbound password', () => {
    const config = outbound(AES128, `${key(32, 1)}:${key(16, 2)}:${key(32, 3)}`);

    expect(prepare(config).outbounds[0].settings.servers[0].password).toBe([derived(key(32, 1), 16), key(16, 2), derived(key(32, 3), 16)].join(':'));
    expect(verdict(config)).toBe('ok');
  });

  it.each([
    ['an inbound key that is too short', inbound(AES256, key(16)), 'error_ss2022_key'],
    ['an inbound without a key', inbound(AES256, ''), 'error_ss2022_key'],
    ['a client key that is too short', inbound(AES256, key(32), [{ email: 'phone', password: key(16) }]), 'error_ss2022_key_client'],
    ['an outbound key that is too short', outbound(AES256, `${key(32)}:${key(16)}`), 'error_ss2022_key']
  ])('refuses %s', (_name, config, expected) => {
    expect(verdict(config)).toBe(expected);
  });

  const twoClients = (method: string, first: string, second: string) =>
    inbound(method, key(32), [
      { email: first, password: key(32, 1) },
      { email: second, password: key(32, 2) }
    ]);

  it.each([
    ['26.10.31', AES256, 'Phone', 'phone', 'error_ss2022_duplicate_email'],
    ['26.9.9', AES256, 'Phone', 'phone', 'ok'],
    ['26.10.31', AES256, 'phone', 'tablet', 'ok'],
    ['26.10.31', AES256, '', '', 'ok'],
    ['26.10.31', 'aes-256-gcm', 'phone', 'phone', 'ok']
  ])('on core %s with %s, clients "%s" and "%s": %s', (core, method, first, second, expected) => {
    setCoreVersion(core);

    expect(verdict(twoClients(method, first, second))).toBe(expected);
  });

  it('lets relay destinations share an email, but still checks their keys', () => {
    setCoreVersion('26.11.9');
    const relay = (lastKey: string) =>
      inbound(AES128, key(16), [
        { email: 'relay', password: key(16, 1), address: '192.0.2.1', port: 1000 },
        { email: 'relay', password: lastKey, address: '192.0.2.2', port: 1000 }
      ]);

    expect(verdict(relay(key(16, 2)))).toBe('ok');
    expect(verdict(relay(key(8)))).toBe('error_ss2022_key_client');
  });
});
