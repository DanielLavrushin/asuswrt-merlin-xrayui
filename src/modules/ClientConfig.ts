import engine from './Engine';
import { visionAllowed } from './ClientsObjects';
import { XrayStreamSettingsObject } from './CommonObjects';
import { flattenOutboundSettings } from './OutboundObjects';
import { XrayFinalMaskObject, XrayStreamHttpSettingsObject } from './TransportObjects';
import { isIPAddress } from './validators';
import { XrayObject } from './XrayConfig';

export interface SharedClient {
  id?: string;
  flow?: string;
  password?: string;
  method?: string;
  email?: string;
  auth?: string;
}

export interface SharedInbound {
  protocol: string;
  port: number | string;
  tag?: string;
  settings?: {
    method?: string;
    password?: string;
    decryption?: string;
  };
  streamSettings?: XrayStreamSettingsObject;
}

const localInbounds = [
  { tag: 'socks', listen: '127.0.0.1', port: 10808, protocol: 'socks', settings: { udp: true } },
  { tag: 'http', listen: '127.0.0.1', port: 10809, protocol: 'http' }
];

export const usesVlessEncryption = (inbound: SharedInbound): boolean => (inbound.settings?.decryption || 'none') !== 'none';

const isXicmp = (mask: XrayFinalMaskObject): boolean => mask.type === 'xicmp';

export const xicmpLacksAddress = (inbound: SharedInbound, address: string): boolean =>
  !isIPAddress(address) && (inbound.streamSettings?.finalmask?.udp ?? []).some(isXicmp);

export const shadowsocksUser = (inbound: SharedInbound, client: SharedClient): { method: string; password: string } => {
  const method = client.method || inbound.settings?.method || 'aes-256-gcm';
  const password = client.password || '';
  const serverPassword = method.startsWith('2022-blake3-') ? inbound.settings?.password : undefined;
  return { method, password: serverPassword ? `${serverPassword}:${password}` : password };
};

export function clientXhttpSettings(xhttp: XrayStreamHttpSettingsObject): XrayStreamHttpSettingsObject {
  const settings = XrayStreamHttpSettingsObject.fromPlain(JSON.parse(JSON.stringify(xhttp)) as object);
  delete settings.extra?.downloadSettings;
  return settings;
}

function clientSettings(inbound: SharedInbound, client: SharedClient, address: string): object {
  const server = { address, port: Number.parseInt(String(inbound.port), 10) };
  switch (inbound.protocol) {
    case 'shadowsocks':
      return { servers: [{ ...server, ...shadowsocksUser(inbound, client) }] };
    case 'hysteria':
      return { version: 2, ...server };
    case 'vmess':
      return { vnext: [{ ...server, users: [{ id: client.id }] }] };
    default:
      return { vnext: [{ ...server, users: [{ id: client.id, encryption: 'none', flow: visionAllowed(inbound) ? client.flow : undefined }] }] };
  }
}

function clientStreamSettings(stream: XrayStreamSettingsObject, client: SharedClient): object {
  const { network, security, tcpSettings, kcpSettings, wsSettings, xhttpSettings, grpcSettings, httpupgradeSettings } = stream;
  const { tlsSettings: tls, realitySettings: reality, finalmask } = stream;
  return {
    network,
    security,
    tcpSettings,
    kcpSettings,
    wsSettings,
    xhttpSettings: xhttpSettings && clientXhttpSettings(xhttpSettings),
    grpcSettings,
    httpupgradeSettings,
    hysteriaSettings: { version: 2, auth: client.auth },
    finalmask: finalmask && {
      tcp: finalmask.tcp,
      udp: finalmask.udp?.map((mask) => (isXicmp(mask) ? { type: mask.type, settings: { ...mask.settings, ips: undefined } } : mask))
    },
    tlsSettings: tls && {
      serverName: tls.serverName,
      alpn: tls.alpn,
      fingerprint: tls.fingerprint || 'firefox',
      allowInsecure: tls.allowInsecure,
      pinnedPeerCertificateSha256: tls.pinnedCertificateList()
    },
    realitySettings: reality && {
      serverName: reality.serverNames?.[0],
      publicKey: reality.publicKey,
      shortId: reality.shortIds?.[0],
      fingerprint: reality.fingerprint || 'firefox',
      spiderX: reality.spiderX
    }
  };
}

export function buildClientConfig(inbound: SharedInbound, client: SharedClient, address: string): object {
  const outbound = {
    tag: 'proxy',
    protocol: inbound.protocol,
    settings: clientSettings(inbound, client, address),
    streamSettings: inbound.streamSettings && clientStreamSettings(inbound.streamSettings, client)
  };
  const { outbounds } = engine.prepareServerConfig({ inbounds: [], outbounds: [outbound] } as unknown as XrayObject);
  outbounds.forEach(flattenOutboundSettings);
  return { inbounds: localInbounds, outbounds };
}
