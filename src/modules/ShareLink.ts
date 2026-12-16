import { SharedClient, SharedInbound } from './ClientConfig';
import { visionAllowed } from './ClientsObjects';
import { XrayStreamSettingsObject } from './CommonObjects';
import { splitList, XhttpConfigError, XrayStreamHttpSettingsObject } from './TransportObjects';

type LinkParams = Record<string, string | undefined>;

function xhttpExtra(xhttp?: XrayStreamHttpSettingsObject): string | undefined {
  const copy = JSON.parse(JSON.stringify(xhttp ?? {})) as object;
  try {
    const extra = XrayStreamHttpSettingsObject.fromPlain(copy).extra?.normalize();
    return extra && JSON.stringify(extra);
  } catch (error) {
    if (!(error instanceof XhttpConfigError)) throw error;
    return undefined;
  }
}

function transportParams(stream: XrayStreamSettingsObject): LinkParams {
  switch (stream.network) {
    case 'ws':
      return { path: stream.wsSettings?.path, host: stream.wsSettings?.host };
    case 'httpupgrade':
      return { path: stream.httpupgradeSettings?.path, host: stream.httpupgradeSettings?.host };
    case 'xhttp':
      return { path: stream.xhttpSettings?.path, host: stream.xhttpSettings?.host, mode: stream.xhttpSettings?.mode, extra: xhttpExtra(stream.xhttpSettings) };
    case 'grpc':
      return { serviceName: stream.grpcSettings?.serviceName, authority: stream.grpcSettings?.authority, mode: stream.grpcSettings?.multiMode ? 'multi' : 'gun' };
    case 'kcp':
      return { headerType: stream.kcpSettings?.header?.type, seed: stream.kcpSettings?.seed };
    default: {
      const header = stream.tcpSettings?.header;
      if (header?.type !== 'http') return {};
      return { headerType: 'http', path: splitList(header.request?.path).join(','), host: splitList(header.request?.headers?.Host).join(',') };
    }
  }
}

function securityParams({ security, realitySettings: reality, tlsSettings: tls }: XrayStreamSettingsObject): LinkParams {
  if (security === 'reality') {
    return { sni: reality?.serverNames?.[0], pbk: reality?.publicKey, sid: reality?.shortIds?.[0], fp: reality?.fingerprint || 'firefox', spx: reality?.spiderX };
  }
  return security === 'tls' ? { sni: tls?.serverName, fp: tls?.fingerprint || 'firefox', alpn: tls?.alpn?.join(',') } : {};
}

function vmessJsonLink(params: LinkParams, id: string | undefined, address: string, port: number, remark: string): string {
  const { security, type: net, path, host, serviceName, authority, seed, headerType, mode, sni, fp, alpn } = params;
  const json = JSON.stringify({
    v: 2,
    ps: remark,
    add: address,
    port,
    id,
    aid: 0,
    scy: 'auto',
    net,
    type: headerType ?? mode ?? 'none',
    host: host ?? authority,
    path: path ?? serviceName ?? seed,
    tls: security === 'tls' ? 'tls' : '',
    sni,
    fp,
    alpn,
    seed
  });
  return `vmess://${btoa(json.replace(/[^ -~]/g, (char) => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0')))}`;
}

export function buildShareLink(inbound: SharedInbound, client: SharedClient, address: string, remark: string): string {
  const stream = inbound.streamSettings ?? new XrayStreamSettingsObject();
  const port = Number.parseInt(String(inbound.port), 10);
  const params: LinkParams = {
    security: stream.security || 'none',
    flow: client.flow !== 'none' && visionAllowed(inbound) ? client.flow : undefined,
    type: stream.network || 'tcp',
    ...securityParams(stream),
    ...transportParams(stream)
  };

  const fitsVmessJson = stream.security !== 'reality' && stream.network !== 'xhttp';
  if (inbound.protocol === 'vmess' && fitsVmessJson) return vmessJsonLink(params, client.id, address, port, remark);

  const query = Object.entries(params)
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}=${encodeURIComponent(value!)}`)
    .join('&');
  return `${inbound.protocol}://${client.id}@${address}:${port}?${query}#${encodeURIComponent(remark)}`;
}
