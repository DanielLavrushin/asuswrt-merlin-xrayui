import { coreSupports } from './CoreVersion';

const KEY_BYTES: Record<string, number> = {
  '2022-blake3-aes-128-gcm': 16,
  '2022-blake3-aes-256-gcm': 32,
  '2022-blake3-chacha20-poly1305': 32
};

const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

const SHA256_INIT = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
const SHA256_ROUNDS = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74,
  0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d,
  0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e,
  0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5,
  0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
];

const rotr = (x: number, n: number): number => (x >>> n) | (x << (32 - n));
const toBytes = (word: number): number[] => [word >>> 24, (word >>> 16) & 255, (word >>> 8) & 255, word & 255];

const sha256 = (message: number[]): number[] => {
  const data = [...message, 0x80];
  while (data.length % 64 !== 56) data.push(0);
  data.push(0, 0, 0, 0, ...toBytes(message.length * 8));

  const hash = [...SHA256_INIT];
  for (let offset = 0; offset < data.length; offset += 64) {
    const w: number[] = [];
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i++) {
      if (i < 16) {
        const at = offset + i * 4;
        w[i] = (data[at] << 24) | (data[at + 1] << 16) | (data[at + 2] << 8) | data[at + 3];
      } else {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + SHA256_ROUNDS[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [a, b, c, d, e, f, g, h] = [(t1 + t2) | 0, a, b, c, (d + t1) | 0, e, f, g];
    }
    [a, b, c, d, e, f, g, h].forEach((word, i) => (hash[i] = (hash[i] + word) | 0));
  }
  return hash.flatMap(toBytes);
};

export const ss2022KeyBytes = (method?: string): number | undefined => KEY_BYTES[String(method ?? '').toLowerCase()];

const decodeKey = (key: string): string | undefined => {
  const text = key.replace(/[\r\n]/g, '');
  return BASE64.test(text) ? atob(text) : undefined;
};

export const shortenSs2022Key = <T extends string | undefined>(method: string | undefined, key: T): T | string => {
  const size = ss2022KeyBytes(method);
  if (!size || !key) return key;
  const raw = Array.from(decodeKey(key) ?? '', (char) => char.charCodeAt(0));
  return raw.length > size ? btoa(String.fromCharCode(...sha256(raw).slice(0, size))) : key;
};

export const isSs2022KeyValid = (method: string | undefined, key = ''): boolean => {
  const size = ss2022KeyBytes(method);
  return !size || (decodeKey(key)?.length ?? new Blob([key]).size) === size;
};

export const duplicateSs2022Client = <T extends { email?: string; address?: unknown }>(clients: T[]): T | undefined => {
  if (clients[0]?.address || coreSupports('ss2022DuplicateEmails')) return undefined;
  const emails = clients.map((client) => client.email?.toLowerCase());
  return clients.find((client, i) => client.email && emails.indexOf(emails[i]) < i);
};

interface KeyHolder {
  method?: string;
  password?: string;
}

interface ProxyLike {
  protocol?: string;
  settings?: (KeyHolder & { clients?: KeyHolder[]; servers?: KeyHolder[] }) | null;
}

export const hasLongSs2022Key = (config: { inbounds?: ProxyLike[]; outbounds?: ProxyLike[] }): boolean =>
  [...(config.inbounds ?? []), ...(config.outbounds ?? [])].some(({ protocol, settings }) => {
    if (protocol !== 'shadowsocks' || !settings) return false;
    const clients = (settings.clients ?? []).map(({ password }) => ({ method: settings.method, password }));
    return [settings, ...clients, ...(settings.servers ?? [])].some(({ method, password }) =>
      password?.split(':').some((key) => shortenSs2022Key(method, key) !== key)
    );
  });
