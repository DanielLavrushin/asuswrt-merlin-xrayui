import { plainToInstance } from 'class-transformer';
import engine from './Engine';
import { XrayObject } from './XrayConfig';
import { XrayOutboundObject, XrayVlessOutboundObject, XrayFreedomOutboundObject, XrayDnsOutboundObject } from './OutboundObjects';
import { XrayInboundObject, XrayDokodemoDoorInboundObject } from './InboundObjects';
import { XrayDnsServerObject, XrayRoutingObject, XrayRoutingRuleObject } from './CommonObjects';
import { XrayProtocol } from './Options';
import * as DnsLeakProtection from './DnsLeakProtection';
import { dnsLeakTags } from './DnsLeakProtection';

const makeConfig = (withTproxy = false): XrayObject => {
  const config = new XrayObject();
  const proxy = new XrayOutboundObject<XrayVlessOutboundObject>(XrayProtocol.VLESS, new XrayVlessOutboundObject());
  proxy.tag = 'proxy';
  const direct = new XrayOutboundObject<XrayFreedomOutboundObject>(XrayProtocol.FREEDOM, new XrayFreedomOutboundObject());
  direct.tag = 'direct';
  config.outbounds.push(proxy, direct);

  if (withTproxy) {
    const main = new XrayInboundObject<XrayDokodemoDoorInboundObject>(XrayProtocol.DOKODEMODOOR, new XrayDokodemoDoorInboundObject());
    main.tag = 'all-in';
    main.streamSettings!.sockopt = { tproxy: 'tproxy' } as any;
    config.inbounds.push(main);
  }
  return config;
};

describe('DnsLeakProtection', () => {
  it('starts disabled on a fresh config', () => {
    expect(DnsLeakProtection.isEnabled(makeConfig())).toBe(false);
  });

  it('enable() provisions the inbound, outbound and intercept rule (no proxy picker)', () => {
    const config = makeConfig();
    DnsLeakProtection.enable(config);

    expect(DnsLeakProtection.isEnabled(config)).toBe(true);
    expect(config.inbounds.find((i) => i.tag === dnsLeakTags.DNS_IN_TAG)).toBeDefined();
    expect(config.outbounds.find((o) => o.tag === dnsLeakTags.DNS_OUT_TAG)).toBeDefined();

    const intercept = config.routing!.rules!.find((r) => r.name === dnsLeakTags.RULE_INTERCEPT);
    expect(intercept?.inboundTag).toEqual([dnsLeakTags.DNS_IN_TAG]);
    expect(intercept?.outboundTag).toBe(dnsLeakTags.DNS_OUT_TAG);
  });

  it('adds an upstream fallback rule auto-targeting the first proxy', () => {
    const config = makeConfig();
    DnsLeakProtection.enable(config);
    const upstream = config.routing!.rules!.find((r) => r.name === dnsLeakTags.RULE_UPSTREAM);
    expect(upstream?.inboundTag).toEqual([config.dns!.tag]);
    expect(upstream?.outboundTag).toBe('proxy');
  });

  it('pins the system DNS rules ahead of user rules after normalize(), even when a user rule has idx 0', () => {
    const config = makeConfig(true);
    config.routing = new XrayRoutingObject();
    const userRule = new XrayRoutingRuleObject();
    userRule.name = 'user';
    userRule.idx = 0;
    userRule.domain = ['x.com'];
    userRule.outboundTag = 'proxy';
    config.routing.rules = [userRule];
    DnsLeakProtection.enable(config);
    config.routing.normalize();

    const names = (config.routing.rules ?? []).map((r) => r.name);
    expect(names.indexOf(dnsLeakTags.RULE_INTERCEPT)).toBeLessThan(names.indexOf('user'));
    expect(names.indexOf(dnsLeakTags.RULE_UPSTREAM)).toBeLessThan(names.indexOf('user'));
    expect(names.indexOf(dnsLeakTags.RULE_HIJACK)).toBeLessThan(names.indexOf('user'));
    expect(names.indexOf(dnsLeakTags.RULE_INTERCEPT)).toBeLessThan(names.indexOf(dnsLeakTags.RULE_UPSTREAM));
    expect(names.indexOf(dnsLeakTags.RULE_UPSTREAM)).toBeLessThan(names.indexOf(dnsLeakTags.RULE_HIJACK));
  });

  describe('user rules for the lookups of Xray', () => {
    const addRule = (config: XrayObject, idx: number, fields: Partial<XrayRoutingRuleObject>) => {
      const rule = Object.assign(new XrayRoutingRuleObject(), { idx, name: `user ${idx}`, ...fields });
      config.routing ??= new XrayRoutingObject();
      config.routing.rules!.push(rule);
      return rule;
    };
    const saved = (config: XrayObject) => JSON.parse(JSON.stringify(engine.prepareServerConfig(config))) as XrayObject;
    const lookupTarget = (config: XrayObject, ip: string) =>
      config.routing!.rules!.find((r) => (!r.inboundTag || r.inboundTag.includes('dnsQuery')) && !r.domain && (!r.ip || r.ip.includes(ip)))?.outboundTag;

    it('lets a rule that names the DNS tag choose the outbound', () => {
      const config = makeConfig(true);
      addRule(config, 0, { outboundTag: 'direct', network: 'tcp,udp' });
      addRule(config, 1, { inboundTag: ['dnsQuery'], ip: ['77.88.8.8'], outboundTag: 'direct' });
      DnsLeakProtection.enable(config);

      const result = saved(config);
      expect(lookupTarget(result, '77.88.8.8')).toBe('direct');
      expect(lookupTarget(result, '8.8.8.8')).toBe('proxy');
    });

    it('ignores rules that do not name the DNS tag, so a catch-all direct rule leaks nothing', () => {
      const config = makeConfig();
      addRule(config, 0, { outboundTag: 'direct', network: 'tcp,udp' });
      addRule(config, 1, { inboundTag: ['all-in'], ip: ['8.8.8.8'], outboundTag: 'direct' });
      DnsLeakProtection.enable(config);

      const result = saved(config);
      expect(lookupTarget(result, '8.8.8.8')).toBe('proxy');
      expect(result.routing!.rules!.map((r) => r.name)).toEqual([dnsLeakTags.RULE_INTERCEPT, dnsLeakTags.RULE_UPSTREAM, 'user 0', 'user 1']);
    });

    it('ignores a rule that hands the lookups to a DNS outbound, which would send them past the proxy', () => {
      const config = makeConfig(true);
      const dnsOut = new XrayOutboundObject<XrayDnsOutboundObject>(XrayProtocol.DNS, new XrayDnsOutboundObject());
      dnsOut.tag = 'my-dns-out';
      config.outbounds.push(dnsOut);
      addRule(config, 0, { inboundTag: ['all-in', 'dnsQuery'], port: '53', outboundTag: 'my-dns-out' });
      DnsLeakProtection.enable(config);

      expect(lookupTarget(saved(config), '8.8.8.8')).toBe('proxy');
    });

    it('keeps the order of the user and leaves the rules themselves untouched', () => {
      const config = makeConfig(true);
      addRule(config, 2, { inboundTag: ['all-in', 'dnsQuery'], balancerTag: 'pool', ruleTag: 'mine' });
      addRule(config, 1, { inboundTag: ['dnsQuery'], ip: ['77.88.8.8'], outboundTag: 'direct' });
      DnsLeakProtection.enable(config);

      const rules = saved(config).routing!.rules!;
      expect(rules.map((r) => r.name)).toEqual([
        dnsLeakTags.RULE_INTERCEPT,
        dnsLeakTags.RULE_LOOKUP,
        dnsLeakTags.RULE_LOOKUP,
        dnsLeakTags.RULE_UPSTREAM,
        dnsLeakTags.RULE_HIJACK,
        'user 1',
        'user 2'
      ]);
      expect(rules[1]).toMatchObject({ inboundTag: ['dnsQuery'], ip: ['77.88.8.8'], outboundTag: 'direct' });
      expect(rules[2]).toMatchObject({ inboundTag: ['dnsQuery'], balancerTag: 'pool' });
      expect(rules[2].ruleTag).toBeUndefined();
      expect(rules[6]).toMatchObject({ idx: 2, inboundTag: ['all-in', 'dnsQuery'], balancerTag: 'pool', ruleTag: 'mine' });
      expect(new Set(rules.map((r) => r.idx)).size).toBe(rules.length);
    });

    it('follows edits and does not pile up over repeated saves', () => {
      let config = makeConfig();
      addRule(config, 0, { inboundTag: ['dnsQuery'], outboundTag: 'direct' });
      DnsLeakProtection.enable(config);
      for (let i = 0; i < 3; i++) config = engine.hydrateConfig(plainToInstance(XrayObject, saved(config)));
      expect(config.routing!.rules!.filter((r) => r.name === dnsLeakTags.RULE_LOOKUP)).toHaveLength(1);

      config.routing!.rules!.find((r) => r.name === 'user 0')!.inboundTag = ['all-in'];
      expect(saved(config).routing!.rules!.some((r) => r.name === dnsLeakTags.RULE_LOOKUP)).toBe(false);
    });

    it('is removed together with the protection', () => {
      const config = makeConfig();
      addRule(config, 0, { inboundTag: ['dnsQuery'], outboundTag: 'direct' });
      DnsLeakProtection.enable(config);
      DnsLeakProtection.disable(config);
      expect(config.routing!.rules!.map((r) => r.name)).toEqual(['user 0']);
    });
  });

  it('skips the upstream rule when there is no proxy outbound', () => {
    const config = new XrayObject();
    DnsLeakProtection.enable(config);
    expect(config.routing!.rules!.find((r) => r.name === dnsLeakTags.RULE_UPSTREAM)).toBeUndefined();
  });

  it('does not invent DNS servers — the servers list is user-controlled', () => {
    const config = makeConfig();
    DnsLeakProtection.enable(config);
    expect(config.dns!.servers ?? []).toEqual([]);
  });

  it('detects whether a catch-all fallback server exists', () => {
    const config = makeConfig();
    config.dns!.servers = [{ address: 'https://xbox-dns.ru/dns-query', domains: ['browserleaks.com'] } as any];
    expect(DnsLeakProtection.hasFallbackServer(config)).toBe(false);
    config.dns!.servers.push('8.8.8.8');
    expect(DnsLeakProtection.hasFallbackServer(config)).toBe(false);
    (config.dns!.servers[0] as XrayDnsServerObject).skipFallback = true;
    expect(DnsLeakProtection.hasFallbackServer(config)).toBe(true);
    config.dns!.disableFallback = true;
    expect(DnsLeakProtection.hasFallbackServer(config)).toBe(false);
    config.dns!.servers.reverse();
    expect(DnsLeakProtection.hasFallbackServer(config)).toBe(true);
  });

  it('finds the DNS inbound that dnsmasq can use', () => {
    const config = makeConfig(true);
    expect(DnsLeakProtection.hasDnsInbound(config)).toBe(false);
    const own = new XrayInboundObject<XrayDokodemoDoorInboundObject>(XrayProtocol.DOKODEMODOOR, new XrayDokodemoDoorInboundObject());
    own.settings!.port = 53;
    config.inbounds.push(own);
    expect(DnsLeakProtection.hasDnsInbound(config)).toBe(true);
    own.settings!.followRedirect = true;
    expect(DnsLeakProtection.hasDnsInbound(config)).toBe(false);
  });

  it('hijacks DNS on existing tproxy inbounds (port 53 -> dns-out)', () => {
    const config = makeConfig(true);
    DnsLeakProtection.enable(config);

    const hijack = config.routing!.rules!.find((r) => r.name === dnsLeakTags.RULE_HIJACK);
    expect(hijack?.inboundTag).toEqual(['all-in']);
    expect(hijack?.port).toBe('53');
    expect(hijack?.outboundTag).toBe(dnsLeakTags.DNS_OUT_TAG);
  });

  it('does not create a hijack rule when there is no tproxy inbound', () => {
    const config = makeConfig(false);
    DnsLeakProtection.enable(config);
    expect(config.routing!.rules!.find((r) => r.name === dnsLeakTags.RULE_HIJACK)).toBeUndefined();
  });

  it('is idempotent: repeated enable/repair does not duplicate objects', () => {
    const config = makeConfig(true);
    DnsLeakProtection.enable(config);
    DnsLeakProtection.enable(config);
    DnsLeakProtection.repair(config);

    expect(config.inbounds.filter((i) => i.tag === dnsLeakTags.DNS_IN_TAG).length).toBe(1);
    expect(config.outbounds.filter((o) => o.tag === dnsLeakTags.DNS_OUT_TAG).length).toBe(1);
    expect(config.routing!.rules!.filter((r) => r.name === dnsLeakTags.RULE_INTERCEPT).length).toBe(1);
    expect(config.routing!.rules!.filter((r) => r.name === dnsLeakTags.RULE_HIJACK).length).toBe(1);
  });

  it('repair() is a no-op when protection is disabled', () => {
    const config = makeConfig();
    DnsLeakProtection.repair(config);
    expect(DnsLeakProtection.isEnabled(config)).toBe(false);
    expect(config.inbounds.length).toBe(0);
  });

  it('keeps the domain-less DNS system rules through routing normalize()', () => {
    const config = makeConfig(true);
    DnsLeakProtection.enable(config);
    config.routing!.normalize();

    const names = (config.routing!.rules ?? []).map((r) => r.name);
    expect(names).toContain(dnsLeakTags.RULE_INTERCEPT);
    expect(names).toContain(dnsLeakTags.RULE_HIJACK);

    const intercept = config.routing!.rules!.find((r) => r.name === dnsLeakTags.RULE_INTERCEPT);
    expect(intercept?.outboundTag).toBe(dnsLeakTags.DNS_OUT_TAG);
  });

  it('disable() removes all provisioned wiring', () => {
    const config = makeConfig();
    DnsLeakProtection.enable(config);
    DnsLeakProtection.disable(config);

    expect(DnsLeakProtection.isEnabled(config)).toBe(false);
    expect(config.inbounds.find((i) => i.tag === dnsLeakTags.DNS_IN_TAG)).toBeUndefined();
    expect(config.outbounds.find((o) => o.tag === dnsLeakTags.DNS_OUT_TAG)).toBeUndefined();
    expect(config.routing!.rules!.find((r) => r.name === dnsLeakTags.RULE_INTERCEPT)).toBeUndefined();
    expect(config.routing!.rules!.find((r) => r.name === 'sys:dns.upstream')).toBeUndefined();
  });
});
