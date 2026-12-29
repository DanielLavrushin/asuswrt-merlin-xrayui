/* eslint-disable @typescript-eslint/no-unsafe-call */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable security/detect-object-injection */
import { IProtocolType } from './Interfaces';
import {
  XrayTrojanServerObject,
  XrayHttpServerObject,
  XrayStreamSettingsObject,
  XraySocksServerObject,
  XrayVmessServerObject,
  XrayNoiseObject,
  XrayShadowsocksServerObject,
  XrayPeerObject,
  XraySockoptObject,
  XrayVlessServerObject,
  isObjectEmpty
} from './CommonObjects';
import { plainToInstance } from 'class-transformer';
import { omit, pick } from 'lodash-es';
import { XrayVlessClientObject, XrayVmessClientObject } from './ClientsObjects';
import { coreSupports } from './CoreVersion';
import { XrayProtocol } from './Options';
import { shortenSs2022Key } from './Shadowsocks2022';
import { splitList } from './TransportObjects';
import { isIPAddress } from './validators';

export interface SubPoolMetadata {
  enabled: boolean;
  active?: string;
  origin?: string;
}

export class XrayOutboundObject<TProxy extends IProtocolType> {
  static readonly targetStrategyOptions = ['AsIs', 'UseIP', 'UseIPv4', 'UseIPv6', 'UseIPv4v6', 'UseIPv6v4', 'ForceIP', 'ForceIPv4', 'ForceIPv6', 'ForceIPv4v6', 'ForceIPv6v4'];
  public protocol!: string;
  public sendThrough? = '0.0.0.0';
  public targetStrategy? = 'AsIs';
  public tag?: string;
  public surl?: string;
  public subPool?: SubPoolMetadata;
  public skipCheck?: boolean;
  public settings?: TProxy;

  public streamSettings?: XrayStreamSettingsObject = new XrayStreamSettingsObject();

  constructor(protocol: string | undefined = undefined, settings: TProxy | undefined = undefined) {
    if (protocol && settings) {
      this.settings = settings;
      this.protocol = protocol;
      this.tag = 'obd-' + this.protocol;
    }
  }

  public isSystem = (): boolean => {
    return this.tag?.startsWith('sys:') ?? false;
  };

  normalize = (): this | undefined => {
    migrateWireguardStrategy(this);
    this.targetStrategy = !this.targetStrategy || this.targetStrategy === 'AsIs' ? undefined : this.targetStrategy;
    this.sendThrough = this.sendThrough === '0.0.0.0' ? undefined : this.sendThrough;
    this.tag = this.tag === '' ? undefined : this.tag;
    if (this.subPool && !this.subPool.enabled) {
      this.subPool = undefined;
    }
    this.skipCheck = this.skipCheck || undefined;

    this.streamSettings = plainToInstance(XrayStreamSettingsObject, this.streamSettings);
    this.streamSettings = this.streamSettings ? this.streamSettings.normalize(this.sendThrough) : undefined;
    if (this.surl && this.streamSettings) {
      this.streamSettings.realitySettings = undefined;
      this.streamSettings.tlsSettings = undefined;
      this.settings = undefined;
    } else {
      if (this.settings && typeof (this.settings as any).normalize === 'function') {
        this.settings = (this.settings as any).normalize();
      }
      const { reverse } = (this.settings ?? {}) as { reverse?: { tag?: string } };
      if ((this.protocol === XrayProtocol.VLESS && reverse?.tag) || coreSupports('flatOutbound')) flattenOutboundSettings(this);
      else moveAccountFieldsToUser(this);
    }

    return isObjectEmpty(this) ? undefined : this;
  };
}

const NESTED_OUTBOUND_KEYS: Record<string, 'vnext' | 'servers' | undefined> = {
  [XrayProtocol.VLESS]: 'vnext',
  [XrayProtocol.VMESS]: 'vnext',
  [XrayProtocol.TROJAN]: 'servers',
  [XrayProtocol.SHADOWSOCKS]: 'servers',
  [XrayProtocol.SOCKS]: 'servers',
  [XrayProtocol.HTTP]: 'servers'
};
const OUTBOUND_USER_FIELDS = ['id', 'encryption', 'flow', 'security', 'user', 'pass', 'email', 'level'];
const OUTBOUND_SERVER_FIELDS = ['address', 'port', 'method', 'password', 'uot', 'uotVersion', 'ivCheck'];
const OUTBOUND_ACCOUNT_FIELDS = ['testpre', 'testseed', 'experiments'];

interface OutboundLike {
  protocol: string;
  settings?: unknown;
}

export function nestOutboundSettings(outbound: OutboundLike): void {
  const key = NESTED_OUTBOUND_KEYS[outbound.protocol];
  const settings = outbound.settings as Record<string, unknown> | undefined;
  if (!key || settings?.address == null) return;

  const server = pick(settings, OUTBOUND_SERVER_FIELDS);
  const user = pick(settings, OUTBOUND_USER_FIELDS);
  const hasUser = key === 'vnext' ? !isObjectEmpty(user) : !!settings.user;
  const usersInServer = outbound.protocol === XrayProtocol.TROJAN || outbound.protocol === XrayProtocol.SHADOWSOCKS;
  outbound.settings = {
    ...omit(settings, 'vnext', 'servers', OUTBOUND_SERVER_FIELDS, OUTBOUND_USER_FIELDS),
    [key]: [usersInServer ? { ...server, ...user } : { ...server, users: hasUser ? [user] : [] }]
  };
}

function moveAccountFieldsToUser(outbound: OutboundLike): void {
  const settings = outbound.settings as Record<string, any> | undefined;
  const user = settings?.vnext?.[0]?.users?.[0];
  if (!settings || !user) return;

  OUTBOUND_ACCOUNT_FIELDS.forEach((field) => {
    user[field] ??= settings[field];
    delete settings[field];
  });
}

export function flattenOutboundSettings(outbound: OutboundLike): void {
  const key = NESTED_OUTBOUND_KEYS[outbound.protocol];
  const settings = outbound.settings as Record<string, any> | undefined;
  if (!key || !settings) return;

  const server = settings.address == null ? settings[key]?.[0] : undefined;
  outbound.settings = JSON.parse(JSON.stringify({ ...omit(settings, 'vnext', 'servers'), ...omit(server, 'users'), ...server?.users?.[0] }));
}

export class XrayVlessOutboundObject implements IProtocolType {
  public vnext: XrayVlessServerObject[] = [];

  constructor() {
    if (this.vnext.length === 0) this.vnext.push(new XrayVlessServerObject());
  }

  isTargetAddress = (address: string) => {
    return this.vnext.find((server) => server.address === address) !== undefined;
  };
  getUserNames = (): string[] => {
    return this.vnext.flatMap((c) => c.users?.map((u) => u.email).filter((email): email is string => !!email) ?? []);
  };

  normalize = (): this | undefined => {
    this.vnext.forEach((server) => {
      server.users?.forEach((u, i) => {
        const normalized = plainToInstance(XrayVlessClientObject, u).normalize();
        server.users![i] = normalized;
      });
    });

    return isObjectEmpty(this) ? undefined : this;
  };
}

export class XrayVmessOutboundObject implements IProtocolType {
  public vnext: XrayVmessServerObject[] = [];
  constructor() {
    if (this.vnext.length === 0) this.vnext.push(new XrayVmessServerObject());
  }

  isTargetAddress = (address: string) => {
    return this.vnext.find((server) => server.address === address) !== undefined;
  };
  getUserNames = (): string[] => {
    return this.vnext.flatMap((c) => c.users?.map((u) => u.email).filter((email): email is string => !!email) ?? []);
  };

  normalize = (): this | undefined => {
    this.vnext.forEach((server) => {
      server.users?.forEach((u, i) => {
        const normalized = plainToInstance(XrayVmessClientObject, u).normalize();
        server.users![i] = normalized;
      });
    });

    return isObjectEmpty(this) ? undefined : this;
  };
}

export class XrayBlackholeOutboundObject implements IProtocolType {
  public response?: { type: string } = { type: 'none' }; // none, http
  normalize = (): this | undefined => {
    this.response = this.response?.type === 'none' ? undefined : this.response;

    return isObjectEmpty(this) ? undefined : this;
  };
}

export class XrayHttpOutboundObject implements IProtocolType {
  public servers: XrayHttpServerObject[] = [];
  constructor() {
    if (this.servers.length === 0) this.servers.push(new XrayHttpServerObject());
  }

  isTargetAddress = (address: string) => {
    return this.servers.find((server) => server.address === address) !== undefined;
  };
  getUserNames = (): string[] => {
    return this.servers.flatMap((c) => c.users?.map((u) => u.user).filter((email): email is string => !!email) ?? []);
  };
}
export class XrayShadowsocksOutboundObject implements IProtocolType {
  public servers: XrayShadowsocksServerObject[] = [];
  constructor() {
    if (this.servers.length === 0) this.servers.push(new XrayShadowsocksServerObject());
  }

  getUserNames = (): string[] => {
    return this.servers.flatMap((c) => c.users?.map((u) => u.email).filter((email): email is string => !!email) ?? []);
  };

  normalize = (): this | undefined => {
    // Xray-core 26.6.22 removed `uot`: from each server, and from settings itself in the short form (`address`, `port`, … without `servers`).
    [this as { uot?: boolean; method?: string; password?: string }, ...this.servers].forEach((target) => {
      target.uot = target.uot && coreSupports('ssUot') ? true : undefined;
      target.password = target.password
        ?.split(':')
        .map((key) => shortenSs2022Key(target.method, key))
        .join(':');
    });
    return this;
  };
}

export class XrayTrojanOutboundObject implements IProtocolType {
  public servers: XrayTrojanServerObject[] = [];
  constructor() {
    if (this.servers.length === 0) this.servers.push(new XrayTrojanServerObject());
  }

  isTargetAddress = (address: string) => {
    return this.servers.find((server) => server.address === address) !== undefined;
  };
  getUserNames = (): string[] => {
    return this.servers.flatMap((c) => c.users?.map((u) => u.user).filter((email): email is string => !!email) ?? []);
  };
}

export class XrayWireguardOutboundObject implements IProtocolType {
  static readonly strategyOptions = ['ForceIPv6v4', 'ForceIPv6', 'ForceIPv4v6', 'ForceIPv4', 'ForceIP'];
  public secretKey!: string;
  public address: string[] = [];
  public peers: XrayPeerObject[] = [];
  public mtu = 1420;
  public reserved?: number[];
  public noKernelTun?: boolean;
  public domainStrategy?: string;
  public remoteDNS?: string[];

  normalize = (): this | undefined => {
    this.noKernelTun = this.noKernelTun ? true : undefined;
    const remoteDNS = splitList(this.remoteDNS).filter(isIPAddress);
    this.remoteDNS = remoteDNS.length > 0 ? remoteDNS : undefined;
    // Xray-core 26.6.22 removed `workers`; configs saved by older XRAYUI versions still carry it.
    delete (this as { workers?: number }).workers;
    return this;
  };
}

export function migrateWireguardStrategy(outbound: XrayOutboundObject<IProtocolType>): void {
  if (outbound.protocol !== XrayProtocol.WIREGUARD || !outbound.settings) return;

  const settings = outbound.settings as XrayWireguardOutboundObject;
  if (coreSupports('wgDomainStrategy')) {
    settings.domainStrategy ??= 'ForceIP';
    return;
  }
  const strategy = settings.domainStrategy;
  settings.domainStrategy = undefined;
  if (!strategy) return;

  if ((outbound.targetStrategy || 'AsIs') === 'AsIs') outbound.targetStrategy = strategy;
  if (strategy === 'ForceIP') return;

  outbound.streamSettings ??= new XrayStreamSettingsObject();
  const sockopt = (outbound.streamSettings.sockopt ??= new XraySockoptObject());
  if ((sockopt.domainStrategy || 'AsIs') === 'AsIs') sockopt.domainStrategy = strategy.replace('Force', 'Use');
}

export class XrayLoopbackOutboundObject implements IProtocolType {
  public inboundTag!: string;
  normalize = (): this | undefined => {
    return this;
  };
}

export interface XrayFreedomReplyObject {
  type?: string;
  customResponseData?: string;
}

export class XrayFreedomRuleObject {
  static readonly actionOptions = ['allow', 'block'];
  static readonly networkOptions = ['', 'tcp', 'udp'];
  static readonly logLevelOptions = ['debug', 'info', 'warning', 'error', 'none'];
  static readonly replyOptions = ['none', 'http', 'custom'];

  public action = 'allow';
  public network?: string | string[];
  public port?: string | number;
  public ip?: string | string[];
  public delay?: string | number;
  public blockDelay?: string | number;
  public logLevel?: string;
  public reply?: XrayFreedomReplyObject;

  static normalize(rule: XrayFreedomRuleObject): XrayFreedomRuleObject {
    const action = rule.action?.toLowerCase();
    const blocks = action === 'block';
    const network = splitList(rule.network).map((name) => name.toLowerCase());
    const ip = splitList(rule.ip);
    const renamed = coreSupports('freedomRuleDelay');
    const delay = String((renamed ? rule.blockDelay ?? rule.delay : rule.delay) ?? '').trim();
    const logLevel = rule.logLevel?.toLowerCase();
    const type = rule.reply?.type?.toLowerCase();
    return {
      ...rule,
      action,
      network: network.includes('tcp') && network.includes('udp') ? undefined : network.join(',') || undefined,
      port: rule.port === 0 ? undefined : splitList(rule.port).join(',') || undefined,
      ip: ip.length > 0 ? ip : undefined,
      delay: blocks && delay !== '30-90' ? delay || undefined : undefined,
      blockDelay: blocks && !renamed ? rule.blockDelay : undefined,
      logLevel: blocks && logLevel !== 'info' ? logLevel || undefined : undefined,
      reply: blocks && type && type !== 'none' ? { type, customResponseData: type === 'custom' ? rule.reply?.customResponseData : undefined } : undefined
    };
  }
}

export class XrayFreedomOutboundObject implements IProtocolType {
  static readonly strategyOptions = ['AsIs', 'UseIP', 'UseIPv4', 'UseIPv6'];
  static readonly fragmentOptions = ['1-3', 'tlshello'];
  public domainStrategy? = 'AsIs';
  public redirect? = '';
  public fragment?: { packets: string; length: string; interval: string } | null = { packets: '', length: '100-200', interval: '10-20' };
  public noises?: XrayNoiseObject[] = [];
  public proxyProtocol? = 0; // 0: off, 1, 2
  public firewall?: XrayFreedomRuleObject[];
  public finalRules?: XrayFreedomRuleObject[];

  static readonly rulesOf = (settings: XrayFreedomOutboundObject): XrayFreedomRuleObject[] =>
    (coreSupports('freedomFirewall') ? settings.firewall ?? settings.finalRules : settings.finalRules ?? settings.firewall) ?? [];

  static readonly setRules = (settings: XrayFreedomOutboundObject, rules: XrayFreedomRuleObject[]): void => {
    const written = rules.length > 0 ? rules : undefined;
    const renamed = coreSupports('freedomFirewall');
    settings.firewall = renamed ? written : undefined;
    settings.finalRules = renamed ? undefined : written;
  };

  normalize = (): this | undefined => {
    XrayFreedomOutboundObject.setRules(this, XrayFreedomOutboundObject.rulesOf(this).map(XrayFreedomRuleObject.normalize));
    this.domainStrategy = this.domainStrategy === 'AsIs' ? undefined : this.domainStrategy;
    this.fragment = this.fragment?.packets === '' ? undefined : this.fragment;
    this.redirect = this.redirect === '' ? undefined : this.redirect;
    this.noises = !this.noises || this.noises.length === 0 ? undefined : this.noises;
    this.proxyProtocol = this.proxyProtocol === 0 ? undefined : this.proxyProtocol;

    return isObjectEmpty(this) ? undefined : this;
  };
}

export class XrayDnsOutboundObject implements IProtocolType {
  public address?: string;
  public port?: number;
  public network?: string = 'tcp';
  public nonIPQuery? = 'drop';

  normalize = (): this | undefined => {
    this.address = !this.address || this.address === '' ? undefined : this.address;
    this.network = this.network && this.network !== 'tcp' ? this.network : undefined;
    this.port = !this.port || this.port === 0 ? undefined : this.port;
    this.nonIPQuery = this.nonIPQuery === 'drop' ? undefined : this.nonIPQuery;
    return isObjectEmpty(this) ? undefined : this;
  };
}

export class XraySocksOutboundObject implements IProtocolType {
  public servers: XraySocksServerObject[] = [];
  constructor() {
    if (this.servers.length === 0) this.servers.push(new XraySocksServerObject());
  }

  isTargetAddress = (address: string) => {
    return this.servers.find((server) => server.address === address) !== undefined;
  };
  getUserNames = (): string[] => {
    return this.servers.flatMap((c) => c.users?.map((u) => u.user).filter((email): email is string => !!email) ?? []);
  };

  normalize = (): this | undefined => {
    return this;
  };
}

export class XrayHysteriaOutboundObject implements IProtocolType {
  public version? = 2;
  public address!: string;
  public port!: number;

  constructor() {
    this.version = 2;
    this.address = '';
    this.port = 443;
  }

  normalize = (): this | undefined => {
    return isObjectEmpty(this) ? undefined : this;
  };
}
