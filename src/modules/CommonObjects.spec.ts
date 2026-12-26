import { plainToInstance } from 'class-transformer';
import {
  XrayDnsObject,
  XrayDnsServerObject,
  XrayLogObject,
  XrayParsedUrlObject,
  XrayReverseItem,
  XrayReverseObject,
  XrayRoutingObject,
  XrayRoutingPolicy,
  XrayRoutingRuleObject,
  XraySniffingObject,
  XraySockoptObject,
  XrayStreamRealitySettingsObject,
  XrayStreamSettingsObject,
  XrayStreamTlsCertificateObject,
  XrayStreamTlsSettingsObject,
  XrayXmuxObject
} from './CommonObjects';
import { XrayStreamHttpSettingsObject, XrayStreamWsSettingsObject, XrayStreamTcpSettingsObject } from './TransportObjects';
import { setCoreVersion } from './CoreVersion';

describe('CommonObjects', () => {
  describe('XraySniffingObject', () => {
    it('normalizes defaults away', () => {
      const sniffing = new XraySniffingObject();
      const res = sniffing.normalize();
      expect(res).toBeUndefined();
    });

    it('retains custom props', () => {
      const sniffing = new XraySniffingObject();
      sniffing.enabled = true;
      sniffing.metadataOnly = true;
      sniffing.routeOnly = true;
      sniffing.destOverride = ['http'];
      const res = sniffing.normalize();
      expect(res?.enabled).toBe(true);
      expect(res?.destOverride).toEqual(['http']);
    });

    it('keeps excluded IPs and drops an empty list', () => {
      const sniffing = new XraySniffingObject();
      sniffing.enabled = true;
      sniffing.ipsExcluded = ['10.0.0.0/8', 'geoip:private'];
      expect(sniffing.normalize()?.ipsExcluded).toEqual(['10.0.0.0/8', 'geoip:private']);
      sniffing.ipsExcluded = [];
      expect(sniffing.normalize()?.ipsExcluded).toBeUndefined();
    });
  });

  describe('XrayRoutingRuleObject', () => {
    it('keeps a rule tag and drops an empty one', () => {
      const rule = new XrayRoutingRuleObject();
      rule.ruleTag = 'ads';
      rule.normalize();
      expect(rule.ruleTag).toBe('ads');
      rule.ruleTag = '';
      rule.normalize();
      expect(rule.ruleTag).toBeUndefined();
    });
  });

  describe('XrayXmuxObject', () => {
    it('normalizes defaults away', () => {
      const xmux = new XrayXmuxObject();
      const res = xmux.normalize();
      expect(res).toBeUndefined();
    });

    it('retains custom props', () => {
      const xmux = new XrayXmuxObject();
      xmux.maxConcurrency = '10-40';
      xmux.maxConnections = 10;
      const res = xmux.normalize();

      expect(res).toBeDefined();
      expect(res?.maxConcurrency).toBe('10-40');
      expect(res?.maxConnections).toBe(10);
    });
  });

  describe('XrayStreamTlsCertificateObject', () => {
    it('normalizes defaults away', () => {
      const cert = new XrayStreamTlsCertificateObject();
      const res = cert.normalize();
      expect(res).toBeUndefined();
    });

    it('retains custom props', () => {
      const cert = new XrayStreamTlsCertificateObject();
      cert.keyFile = 'key.pem';
      cert.certificateFile = 'cert.pem';
      cert.certificate = 'cert content';
      const res = cert.normalize();

      expect(res).toBeDefined();
      expect(res?.keyFile).toBe('key.pem');
      expect(res?.certificateFile).toBe('cert.pem');
      expect(res?.certificate).toBe('cert content');
    });
  });

  describe('XrayStreamTlsSettingsObject', () => {
    afterEach(() => setCoreVersion('0.0.0'));

    it('retains custom props', () => {
      setCoreVersion('26.3.26');
      const tls = new XrayStreamTlsSettingsObject();
      tls.serverName = 'example.com';
      tls.allowInsecure = true;

      tls.certificates = [new XrayStreamTlsCertificateObject(), new XrayStreamTlsCertificateObject()];
      tls.certificates[0].keyFile = 'key1.pem';

      const res = tls.normalize();

      expect(res).toBeDefined();
      expect(res?.serverName).toBe('example.com');
      expect(res?.allowInsecure).toBe(true);
      expect(res?.certificates).toHaveLength(1);
    });

    it('normalizes echConfigList empty string to undefined', () => {
      const tls = new XrayStreamTlsSettingsObject();
      tls.echConfigList = '';
      tls.normalize();
      expect(tls.echConfigList).toBeUndefined();
    });

    it('retains echConfigList when set to a DNS URL', () => {
      const tls = new XrayStreamTlsSettingsObject();
      tls.echConfigList = 'udp://1.1.1.1';
      tls.normalize();
      expect(tls.echConfigList).toBe('udp://1.1.1.1');
    });

    it('retains echConfigList when set to a fixed base64 string', () => {
      const tls = new XrayStreamTlsSettingsObject();
      tls.echConfigList = 'AF7+DQBaAAAgACA51i3Ssu4wUMV4FNCc8iRX5J';
      tls.normalize();
      expect(tls.echConfigList).toBe('AF7+DQBaAAAgACA51i3Ssu4wUMV4FNCc8iRX5J');
    });

    it('normalizes echForceQuery "none" to undefined', () => {
      const tls = new XrayStreamTlsSettingsObject();
      tls.echForceQuery = 'none';
      tls.normalize();
      expect(tls.echForceQuery).toBeUndefined();
    });

    it('constructor maps sni and fp from a parsed link', () => {
      const url = 'vless://00000000-0000-0000-0000-000000000000@xray.test:443?security=tls&fp=firefox&sni=my.domain.com#tag';
      const parsed = new XrayParsedUrlObject(url);
      const tls = new XrayStreamTlsSettingsObject(parsed);
      expect(tls.serverName).toBe('my.domain.com');
      expect(tls.fingerprint).toBe('firefox');
    });

    it('normalizes empty fingerprint to undefined', () => {
      const url = 'vless://00000000-0000-0000-0000-000000000000@xray.test:443?security=tls&fp=&sni=my.domain.com#tag';
      const parsed = new XrayParsedUrlObject(url);
      const tls = new XrayStreamTlsSettingsObject(parsed);
      expect(tls.fingerprint).toBe('');
      tls.normalize();
      expect(tls.fingerprint).toBeUndefined();
    });

    describe('pinned peer certificates', () => {
      afterEach(() => setCoreVersion('0.0.0'));

      it('serializes the array into a comma-separated pinnedPeerCertSha256 on core 26.3.27+', () => {
        setCoreVersion('26.3.27');
        const tls = new XrayStreamTlsSettingsObject();
        tls.pinnedPeerCertificateSha256 = ['AABB', 'CCDD'];
        tls.normalize();
        expect(tls.pinnedPeerCertSha256).toBe('AABB,CCDD');
        expect(tls.pinnedPeerCertificateSha256).toBeUndefined();
      });

      it('uses a tilde separator on cores older than 26.3.27', () => {
        setCoreVersion('26.3.26');
        const tls = new XrayStreamTlsSettingsObject();
        tls.pinnedPeerCertificateSha256 = ['AABB', 'CCDD'];
        tls.normalize();
        expect(tls.pinnedPeerCertSha256).toBe('AABB~CCDD');
      });

      it('clears pinnedPeerCertSha256 when there are no hashes', () => {
        const tls = new XrayStreamTlsSettingsObject();
        tls.pinnedPeerCertificateSha256 = undefined;
        tls.normalize();
        expect(tls.pinnedPeerCertSha256).toBeUndefined();
      });

      it('hydrates the editable array back from a stored string (either separator)', () => {
        const tls = new XrayStreamTlsSettingsObject();
        tls.pinnedPeerCertSha256 = 'aabb, ccdd ~ eeff';
        tls.hydratePinnedCertificates();
        expect(tls.pinnedPeerCertificateSha256).toEqual(['AABB', 'CCDD', 'EEFF']);
        expect(tls.pinnedPeerCertSha256).toBeUndefined();
      });

      it('is idempotent: repeated normalize keeps the serialized pins', () => {
        setCoreVersion('26.3.27');
        const tls = new XrayStreamTlsSettingsObject();
        tls.pinnedPeerCertificateSha256 = ['AABB', 'CCDD'];
        tls.normalize();
        tls.normalize();
        tls.normalize();
        expect(tls.pinnedPeerCertSha256).toBe('AABB,CCDD');
        expect(tls.pinnedPeerCertificateSha256).toBeUndefined();
      });

      it('pinnedCertificateList reads from either representation', () => {
        const fromArray = new XrayStreamTlsSettingsObject();
        fromArray.pinnedPeerCertificateSha256 = ['AABB'];
        expect(fromArray.pinnedCertificateList()).toEqual(['AABB']);

        const fromString = new XrayStreamTlsSettingsObject();
        fromString.pinnedPeerCertSha256 = 'aabb~ccdd';
        expect(fromString.pinnedCertificateList()).toEqual(['AABB', 'CCDD']);

        expect(new XrayStreamTlsSettingsObject().pinnedCertificateList()).toEqual([]);
      });
    });

    it('normalizes echForceQuery empty string to undefined', () => {
      const tls = new XrayStreamTlsSettingsObject();
      tls.echForceQuery = '';
      tls.normalize();
      expect(tls.echForceQuery).toBeUndefined();
    });

    it('retains echForceQuery "half"', () => {
      setCoreVersion('26.6.1');
      const tls = new XrayStreamTlsSettingsObject();
      tls.echForceQuery = 'half';
      tls.normalize();
      expect(tls.echForceQuery).toBe('half');
    });

    it('retains echForceQuery "full"', () => {
      setCoreVersion('26.6.1');
      const tls = new XrayStreamTlsSettingsObject();
      tls.echForceQuery = 'full';
      tls.normalize();
      expect(tls.echForceQuery).toBe('full');
    });

    it('normalizes echServerKeys empty string to undefined', () => {
      const tls = new XrayStreamTlsSettingsObject();
      tls.echServerKeys = '';
      tls.normalize();
      expect(tls.echServerKeys).toBeUndefined();
    });

    it('retains echServerKeys when set', () => {
      const tls = new XrayStreamTlsSettingsObject();
      tls.echServerKeys = 'my-server-key';
      tls.normalize();
      expect(tls.echServerKeys).toBe('my-server-key');
    });
  });

  describe('XrayRoutingObject', () => {
    let routing: XrayRoutingObject;

    beforeEach(() => {
      routing = new XrayRoutingObject();
    });

    it('normalizes default fields away', () => {
      routing.normalize();
      expect(routing.domainStrategy).toBeUndefined();
      expect(routing.rules).toBeUndefined();
    });

    it('create_rule populates expected properties', () => {
      const rule = routing.create_rule('rule‑one', 'proxy', 'tcp', ['domain:test.com'], ['1.1.1.1'], '80');
      expect(rule.name).toBe('rule‑one');
      expect(rule.outboundTag).toBe('proxy');
      expect(rule.network).toBe('tcp');
      expect(rule.domain).toEqual(['domain:test.com']);
      expect(rule.ip).toEqual(['1.1.1.1']);
      expect(rule.port).toBe('80');
    });

    it('default() without unblock items adds myip rule', () => {
      routing.default('proxy');
      expect(routing.rules?.[0].domain).toEqual(['domain:myip.com']);
    });

    it('default() with "discord" adds extra rules', () => {
      routing.default('proxy', ['discord']);
      const names = routing.rules?.map((r) => r.name);
      expect(names).toContain('discord to proxy');
      expect(routing.rules?.some((r) => r.port === '50000-50100,6463-6472')).toBe(true);
    });

    it('normalize filters empty system rules and sorts by idx', () => {
      const sysRule = routing.create_rule('sys:metrics', 'proxy');
      sysRule.domain = [];
      sysRule.idx = 5;
      const userRule = routing.create_rule('user', 'proxy');
      userRule.idx = 2;
      routing.rules = [sysRule, userRule];
      routing.normalize();
      expect(routing.rules).toEqual([userRule]);
    });

    it('normalize sorts disabled_rules by idx', () => {
      const dr1 = routing.create_rule('d1', 'proxy');
      dr1.idx = 3;
      const dr2 = routing.create_rule('d2', 'proxy');
      dr2.idx = 1;
      routing.disabled_rules = [dr1, dr2];
      routing.normalize();
      expect(routing.disabled_rules?.map((r) => r.idx)).toEqual([1, 3]);
    });

    it('normalize calls policy.normalize for each policy', () => {
      const policy = new XrayRoutingPolicy();
      const spy = jest.spyOn(policy, 'normalize');
      routing.policies = [policy];
      routing.normalize();
      expect(spy).toHaveBeenCalled();
    });
  });

  describe('XrayParsedUrlObject', () => {
    it('parses a vless URL', () => {
      const url = 'vless://11111111-1111-1111-1111-111111111111@host.example.com:443?type=ws&path=%2Fchat&host=host.example.com&security=tls#mytag';
      const p = new XrayParsedUrlObject(url);
      expect(p.protocol).toBe('vless');
      expect(p.server).toBe('host.example.com');
      expect(p.port).toBe(443);
      expect(p.uuid).toBe('11111111-1111-1111-1111-111111111111');
      expect(p.tag).toBe('mytag');
      expect(p.network).toBe('ws');
      expect(p.security).toBe('tls');
      expect(p.parsedParams.type).toBe('ws');
      expect(p.parsedParams.security).toBe('tls');
    });

    it('parses a vmess base64 URL', () => {
      const vmessJson = {
        add: 'example.com',
        port: '8443',
        id: '22222222-2222-2222-2222-222222222222',
        ps: 'cool-proxy',
        net: 'grpc',
        tls: 'tls'
      };
      const vmessUrl = 'vmess://' + Buffer.from(JSON.stringify(vmessJson)).toString('base64');
      const p = new XrayParsedUrlObject(vmessUrl);
      expect(p.protocol).toBe('vmess');
      expect(p.server).toBe('example.com');
      expect(p.port).toBe(8443);
      expect(p.uuid).toBe(vmessJson.id);
      expect(p.tag).toBe('cool-proxy');
      expect(p.network).toBe('grpc');
      expect(p.security).toBe('tls');
      expect(p.parsedParams).toEqual(expect.objectContaining(vmessJson));
    });

    it('parses an ss URL with embedded creds', () => {
      const method = 'aes-128-gcm';
      const pass = 'hunter2';
      const creds = Buffer.from(`${method}:${pass}`).toString('base64');
      const url = `ss://${creds}@shadow.example:8388?type=quic&security=none#mytag`;
      const p = new XrayParsedUrlObject(url);
      expect(p.protocol).toBe('ss');
      expect(p.server).toBe('shadow.example');
      expect(p.port).toBe(8388);
      expect(p.uuid).toBe(creds);
      expect(p.tag).toBe('mytag');
      expect(p.network).toBe('quic');
      expect(p.security).toBe('none');
      expect(p.parsedParams.method).toBe(method);
      expect(p.parsedParams.pass).toBe(pass);
    });

    it('parses a Shadowsocks 2022 URL with plain-text format', () => {
      const method = '2022-blake3-aes-256-gcm';
      const serverPsk = 'abc123serverkey==';
      const userPsk = 'xyz789userkey==';
      const combinedPass = `${serverPsk}:${userPsk}`;
      const encodedMethod = encodeURIComponent(method);
      const encodedPass = encodeURIComponent(combinedPass);
      const url = `ss://${encodedMethod}:${encodedPass}@shadow.example:8388#SS2022`;
      const p = new XrayParsedUrlObject(url);
      expect(p.protocol).toBe('ss');
      expect(p.server).toBe('shadow.example');
      expect(p.port).toBe(8388);
      expect(p.tag).toBe('SS2022');
      expect(p.parsedParams.method).toBe(method);
      expect(p.parsedParams.pass).toBe(combinedPass);
    });

    it('parses a Shadowsocks 2022 URL with single PSK', () => {
      const method = '2022-blake3-aes-128-gcm';
      const pass = 'singlePskKey123==';
      const url = `ss://${encodeURIComponent(method)}:${encodeURIComponent(pass)}@example.com:443#SinglePSK`;
      const p = new XrayParsedUrlObject(url);
      expect(p.protocol).toBe('ss');
      expect(p.server).toBe('example.com');
      expect(p.port).toBe(443);
      expect(p.parsedParams.method).toBe(method);
      expect(p.parsedParams.pass).toBe(pass);
    });
  });

  describe('XrayStreamSettingsObject', () => {
    it('returns undefined when only defaults present', () => {
      const s = new XrayStreamSettingsObject();
      expect(s.normalize()).toBeUndefined();
    });

    it('retains only ws‑related settings when network is ws', () => {
      const s = new XrayStreamSettingsObject();
      s.network = 'ws';
      s.wsSettings = new XrayStreamWsSettingsObject();
      s.wsSettings.path = '/chat';
      s.tcpSettings = new XrayStreamTcpSettingsObject();
      expect(s.normalize()).toBe(s);
      expect(s.network).toBe('ws');
      expect(s.wsSettings?.path).toBe('/chat');
      expect(s.tcpSettings).toBeUndefined();
    });

    it('retains only tls‑related settings when security is tls', () => {
      const s = new XrayStreamSettingsObject();
      s.security = 'tls';
      s.tlsSettings = new XrayStreamTlsSettingsObject();
      s.tlsSettings.serverName = 'example.com';
      s.wsSettings = new XrayStreamWsSettingsObject();
      expect(s.normalize()).toBe(s);
      expect(s.security).toBe('tls');
      expect(s.tlsSettings?.serverName).toBe('example.com');
      expect(s.wsSettings).toBeUndefined();
      expect(s.network).toBeUndefined();
    });

    it('drops sockopt when it normalizes to undefined', () => {
      const s = new XrayStreamSettingsObject();
      s.sockopt = new XraySockoptObject();
      s.sockopt.tproxy = 'off';
      expect(s.normalize()).toBeUndefined();
    });
  });

  describe('XraySockoptObject', () => {
    it('returnerer undefined when tproxy is "off"', () => {
      const so = new XraySockoptObject();
      so.tproxy = 'off';
      expect(so.normalize()).toBeUndefined();
    });

    it('strips standard (standard) and zero values', () => {
      const so = new XraySockoptObject();
      so.tproxy = 'redirect';
      so.domainStrategy = 'AsIs';
      so.mark = 0;
      so.interface = '';
      so.tcpMptcp = false;
      so.normalize();
      expect(so.tproxy).toBe('redirect');
      expect(so.domainStrategy).toBeUndefined();
      expect(so.mark).toBeUndefined();
      expect(so.interface).toBeUndefined();
      expect(so.tcpMptcp).toBeUndefined();
    });

    it('beholder non‑default values efter normalize', () => {
      const so = new XraySockoptObject();
      so.tproxy = 'tproxy';
      so.domainStrategy = 'UseIPv6';
      so.mark = 100;
      so.tcpMptcp = true;
      const res = so.normalize();
      expect(res).toBe(so);
      expect(so.tproxy).toBe('tproxy');
      expect(so.domainStrategy).toBe('UseIPv6');
      expect(so.mark).toBe(100);
      expect(so.tcpMptcp).toBe(true);
    });

    it('keeps v6only only when it is on', () => {
      const so = new XraySockoptObject();
      so.v6only = false;
      expect(so.normalize()).toBeUndefined();
      so.v6only = true;
      expect(so.normalize()?.v6only).toBe(true);
    });

    const happyEyeballs = (settings: unknown) => {
      const s = plainToInstance(XrayStreamSettingsObject, { network: 'tcp', sockopt: { happyEyeballs: settings } });
      s.sockopt = plainToInstance(XraySockoptObject, s.sockopt);
      return JSON.parse(JSON.stringify(s.normalize() ?? {})).sockopt?.happyEyeballs;
    };

    it('strips the Xray defaults of happyEyeballs', () => {
      expect(happyEyeballs({ tryDelayMs: 250, prioritizeIPv6: false, interleave: 1, maxConcurrentTry: 4 })).toEqual({ tryDelayMs: 250 });
      expect(happyEyeballs({ tryDelayMs: 250, interleave: '', maxConcurrentTry: null })).toEqual({ tryDelayMs: 250 });
    });

    it('keeps custom happyEyeballs values, zeros included', () => {
      const custom = { tryDelayMs: 100, prioritizeIPv6: true, interleave: 0, maxConcurrentTry: 0 };
      expect(happyEyeballs(custom)).toEqual(custom);
    });

    it('caps happyEyeballs values that Xray cannot read', () => {
      const max = 4294967295;
      const largest = { tryDelayMs: max, interleave: max, maxConcurrentTry: max };
      expect(happyEyeballs(largest)).toEqual(largest);
      expect(happyEyeballs({ tryDelayMs: 1e21, interleave: max + 1, maxConcurrentTry: max + 1 })).toEqual(largest);
    });

    it.each([undefined, 0, '', -5])('drops happyEyeballs without a delay (%p)', (tryDelayMs) => {
      expect(happyEyeballs({ tryDelayMs, prioritizeIPv6: true, interleave: 2 })).toBeUndefined();
    });

    const keepAlive = (idle?: unknown, interval?: unknown) => {
      const so = new XraySockoptObject();
      Object.assign(so, { tcpKeepAliveIdle: idle, tcpKeepAliveInterval: interval });
      so.normalize();
      return JSON.parse(JSON.stringify(so));
    };

    it('keeps TCP keepalive values, including -1 that turns the outbound default off', () => {
      expect(keepAlive(300, 30)).toEqual({ tcpKeepAliveIdle: 300, tcpKeepAliveInterval: 30 });
      expect(keepAlive(undefined, -1)).toEqual({ tcpKeepAliveInterval: -1 });
      expect(keepAlive(-1, -1)).toEqual({ tcpKeepAliveIdle: -1, tcpKeepAliveInterval: -1 });
    });

    it('never saves a TCP keepalive pair that Xray rejects', () => {
      // one negative and one positive value fail with "invalid TcpKeepAliveIdle or TcpKeepAliveInterval value"
      expect(keepAlive(300, -1)).toEqual({ tcpKeepAliveInterval: -1 });
      expect(keepAlive(-1, 30)).toEqual({ tcpKeepAliveIdle: -1 });
      expect(keepAlive(-5, 0)).toEqual({ tcpKeepAliveIdle: -1 });
      // Xray reads whole seconds only
      expect(keepAlive(300.7, '30')).toEqual({ tcpKeepAliveIdle: 300, tcpKeepAliveInterval: 30 });
    });

    it('clamps TCP keepalive values to the 32767 s Linux limit', () => {
      // Xray parses these into int32 and setsockopt rejects anything above 32767
      expect(keepAlive(86400, 1e10)).toEqual({ tcpKeepAliveIdle: 32767, tcpKeepAliveInterval: 32767 });
      expect(keepAlive(32767, 30)).toEqual({ tcpKeepAliveIdle: 32767, tcpKeepAliveInterval: 30 });
    });

    it('tells whether TCP keepalive values fit the Linux limit', () => {
      expect(XraySockoptObject.isKeepAliveInRange(undefined)).toBe(true);
      expect(XraySockoptObject.isKeepAliveInRange({ tcpKeepAliveIdle: 32767, tcpKeepAliveInterval: -1 })).toBe(true);
      expect(XraySockoptObject.isKeepAliveInRange({ tcpKeepAliveIdle: 32768 })).toBe(false);
      expect(XraySockoptObject.isKeepAliveInRange({ tcpKeepAliveInterval: 1e10 })).toBe(false);
    });

    it('drops empty and zero TCP keepalive values', () => {
      const so = new XraySockoptObject();
      so.tcpKeepAliveIdle = 0;
      (so as unknown as Record<string, unknown>).tcpKeepAliveInterval = '';
      expect(so.normalize()).toBeUndefined();
    });

    it('keeps TCP keepalive set in config.json through loading and saving', () => {
      const s = plainToInstance(XrayStreamSettingsObject, { network: 'tcp', sockopt: { tcpKeepAliveIdle: 300, tcpKeepAliveInterval: 30 } });
      s.sockopt = plainToInstance(XraySockoptObject, s.sockopt);
      const saved = JSON.parse(JSON.stringify(s.normalize()));
      expect(saved.sockopt).toEqual({ tcpKeepAliveIdle: 300, tcpKeepAliveInterval: 30 });
    });
  });

  describe('XrayRoutingPolicy', () => {
    it('normalize returns undefined when redirect without ports', () => {
      const p = new XrayRoutingPolicy();
      p.mode = 'redirect';
      p.tcp = '';
      p.udp = '';
      expect(p.normalize()).toBeUndefined();
    });

    it('normalizePorts cleans messy (rodet) strings', () => {
      const p = new XrayRoutingPolicy();
      const dirty = ' 80 \n443-444 , abc ,22 ';
      expect(p.normalizePorts(dirty)).toBe('80,443:444,22');
    });

    it('normalize keeps non‑default fields', () => {
      const p = new XrayRoutingPolicy();
      p.mode = 'bypass';
      p.tcp = '8080';
      p.udp = '53';
      const res = p.normalize();
      expect(res).toBe(p);
      expect(p.mode).toBe('bypass');
      expect(p.tcp).toBe('8080');
      expect(p.udp).toBe('53');
    });

    it('default sets sensible (fornuftige) values', () => {
      const p = new XrayRoutingPolicy();
      p.default();
      expect(p.mode).toBe('bypass');
      expect(p.name).toMatch(/bypass/i);
      expect(p.tcp).toBe('443,80,22');
      expect(p.udp).toBe('443,22');
    });
  });

  describe('XrayReverseObject', () => {
    it('returns undefined when both lists empty', () => {
      const rev = new XrayReverseObject();
      expect(rev.normalize()).toBeUndefined();
    });

    it('filters invalid entries and keeps good ones', () => {
      const rev = new XrayReverseObject();
      rev.bridges = [
        { tag: 'b1', domain: 'd1' },
        { tag: '', domain: 'd2' }
      ] as XrayReverseItem[];
      rev.portals = [{ tag: 'p1', domain: 'd3' }, { tag: 'p2' }] as XrayReverseItem[];
      const res = rev.normalize();
      expect(res).toBe(rev);
      expect(rev.bridges?.length).toBe(1);
      expect(rev.portals?.length).toBe(1);
    });
  });

  describe('XrayDnsServerObject', () => {
    it('cleans empty arrays and swaps rules for idx list', () => {
      const rule = new XrayRoutingRuleObject();
      rule.idx = 7;
      const ds = new XrayDnsServerObject();
      ds.address = '1.1.1.1';
      ds.rules = [rule];
      ds.domains = [];
      ds.expectIPs = [];
      ds.clientIP = '';
      ds.normalize?.();
      expect(ds.rules).toEqual([7]);
      expect(ds.domains).toBeUndefined();
      expect(ds.expectIPs).toBeUndefined();
      expect(ds.clientIP).toBeUndefined();
    });
  });

  describe('XrayDnsObject', () => {
    it('default() forces queryStrategy UseIP', () => {
      const dns = new XrayDnsObject();
      dns.queryStrategy = 'UseIPv4';
      dns.default();
      expect(dns.queryStrategy).toBe('UseIP');
    });

    it('normalize drops empty hosts and servers, toggles flags', () => {
      const dns = new XrayDnsObject();
      dns.hosts = {};
      dns.disableCache = true;
      dns.disableFallbackIfMatch = false;
      dns.normalize();
      expect(dns.hosts).toBeUndefined();
      expect(dns.disableCache).toBe(true);
    });

    it('normalize keeps servers and runs inner normalize', () => {
      const spyServer = new XrayDnsServerObject();
      spyServer.address = '8.8.8.8';
      const spy = jest.spyOn(spyServer, 'normalize');
      const dns = new XrayDnsObject();
      dns.servers = ['1.1.1.1', spyServer];
      dns.normalize();
      expect(spy).toHaveBeenCalled();
      expect(dns.servers?.length).toBe(2);
    });
  });

  describe('XrayStreamRealitySettingsObject', () => {
    it('normalize is pass‑through with defaults', () => {
      const r = new XrayStreamRealitySettingsObject();
      expect(r.normalize()).toBe(r);
      expect(r.show).toBeUndefined();
    });

    it('constructor maps parsed params correctly', () => {
      const url = 'vless://00000000-0000-0000-0000-000000000000@xray.test:443?' + 'sid=abc123&fp=fprint&pbk=pubKey&spx=spider&sni=my.domain.com#tag';
      const parsed = new XrayParsedUrlObject(url);
      const r = new XrayStreamRealitySettingsObject(parsed);
      expect(r.shortId).toBe('abc123');
      expect(r.fingerprint).toBe('fprint');
      expect(r.publicKey).toBe('pubKey');
      expect(r.spiderX).toBe('spider');
      expect(r.serverName).toBe('my.domain.com');
      expect(r.normalize()).toBe(r);
    });

    it('defaults fingerprint to firefox when fp is missing from the link', () => {
      const url = 'vless://00000000-0000-0000-0000-000000000000@xray.test:443?security=reality&sid=abc123&pbk=pubKey&sni=my.domain.com#tag';
      const parsed = new XrayParsedUrlObject(url);
      const r = new XrayStreamRealitySettingsObject(parsed);
      expect(r.fingerprint).toBe('firefox');
    });
  });

  describe('brutal congestion left over from a Hysteria transport', () => {
    afterEach(() => setCoreVersion('0.0.0'));

    it.each([
      ['26.12.22', 'xhttp', 'brutal', undefined],
      ['26.12.22', 'xhttp', 'Brutal', undefined],
      ['26.12.22', 'xhttp', 'force-brutal', 'force-brutal'],
      ['26.12.22', 'hysteria', 'brutal', 'brutal'],
      ['26.11.9', 'xhttp', 'brutal', 'brutal']
    ])('core %s, %s with %s', (core, network, congestion, expected) => {
      setCoreVersion(core);
      const stream = plainToInstance(XrayStreamSettingsObject, { network, finalmask: { quicParams: { congestion, brutalUp: '100 mbps' } } });

      expect(stream.normalize()?.finalmask?.quicParams).toMatchObject({ congestion: expected, brutalUp: '100 mbps' });
    });

    it.each([
      ['26.12.22', 'brutal', undefined],
      ['26.12.22', 'Brutal', undefined],
      ['26.12.22', 'force-brutal', 'force-brutal'],
      ['26.11.9', 'brutal', 'brutal']
    ])('core %s, download settings with %s', (core, congestion, expected) => {
      setCoreVersion(core);
      const downloadSettings = { address: 'down.example', finalmask: { quicParams: { congestion, brutalUp: '100 mbps' } } };
      const stream = plainToInstance(XrayStreamSettingsObject, { network: 'xhttp', xhttpSettings: XrayStreamHttpSettingsObject.fromPlain({ extra: { downloadSettings } }) });

      expect(stream.normalize()?.xhttpSettings?.extra?.downloadSettings?.finalmask?.quicParams).toMatchObject({ congestion: expected, brutalUp: '100 mbps' });
    });
  });

  describe('port hopping on save', () => {
    afterEach(() => setCoreVersion('0.0.0'));

    const hop = { type: 'udphop', settings: { mode: 'intervalLocal,intervalRemote', interval: 10, remotePorts: '20000-30000' } };
    const salamander = { type: 'salamander', settings: { password: 'secret' } };
    const place = (core: string, finalmask: object, sockopt?: object, sendThrough?: string) => {
      setCoreVersion(core);
      const stream = plainToInstance(XrayStreamSettingsObject, { network: 'hysteria', hysteriaSettings: { version: 2, auth: 'x' }, finalmask, sockopt });
      const saved = JSON.parse(JSON.stringify(stream.normalize(sendThrough)));
      const places = {
        mask: saved.finalmask?.udp?.find(({ type }: { type: string }) => type === 'udphop')?.settings.remotePorts,
        quic: saved.finalmask?.quicParams?.udpHop?.ports,
        hysteria: saved.hysteriaSettings.udphop?.port
      };
      expect((saved.finalmask?.udp ?? []).map(({ type }: { type: string }) => type).filter((type: string) => type !== 'udphop')).toEqual(
        ((finalmask as { udp: { type: string }[] }).udp ?? []).map(({ type }) => type).filter((type) => type !== 'udphop')
      );
      return Object.entries(places)
        .filter(([, ports]) => ports !== undefined)
        .map(([name, ports]) => `${name} ${ports}`);
    };

    it.each([
      ['26.2.6', {}, undefined, 'hysteria'],
      ['26.7.28', {}, undefined, 'quic'],
      ['26.7.28', { interface: 'wgc1', mark: 5 }, '192.0.2.1', 'quic'],
      ['26.3.23', { dialerProxy: 'proxy' }, undefined, 'hysteria'],
      ['26.7.28', { dialerProxy: 'proxy' }, undefined, 'hysteria'],
      ['26.9.9', {}, undefined, 'mask'],
      ['26.9.9', { mark: 0, interface: '' }, '0.0.0.0', 'mask'],
      ['26.9.9', {}, '::', 'mask'],
      ['26.9.9', { interface: 'wgc1' }, undefined, 'hysteria'],
      ['26.9.9', { mark: 5 }, undefined, 'hysteria'],
      ['26.9.9', {}, '192.0.2.1', 'hysteria'],
      ['26.9.9', { dialerProxy: 'proxy' }, undefined, 'hysteria'],
      ['26.9.30', { interface: 'wgc1', mark: 5 }, '192.0.2.1', 'mask'],
      ['26.9.30', { dialerProxy: 'proxy' }, undefined, 'hysteria'],
      ['26.12.22', { interface: 'wgc1', mark: 5 }, '192.0.2.1', 'mask'],
      ['26.12.22', { dialerProxy: '' }, undefined, 'mask'],
      ['26.12.22', { dialerProxy: 'proxy' }, undefined, 'hysteria'],
      ['0.0.0', { dialerProxy: 'proxy' }, undefined, 'hysteria']
    ])('core %s with %j and sendThrough %s writes it to %s', (core, sockopt, sendThrough, expected) => {
      expect(place(core, { udp: [salamander, hop] }, sockopt, sendThrough)).toEqual([`${expected} 20000-30000`]);
    });

    it.each([
      ['26.7.28', 'perConnRemote', 'hysteria'],
      ['26.9.9', 'perConnRemote', 'hysteria'],
      ['26.9.30', 'perConnRemote', 'mask'],
      ['26.12.22', 'intervalRemote', 'mask'],
      ['26.12.22', ['perConnRemote', 'intervalRemote'], 'mask'],
      ['26.12.22', 'IntervalLocal', 'hysteria'],
      ['26.12.22', undefined, 'hysteria']
    ])('core %s with Dealer Proxy and the mode %s writes it to %s', (core, mode, expected) => {
      const chained = { type: 'udphop', settings: { ...hop.settings, mode } };
      expect(place(core, { udp: [salamander, chained] }, { dialerProxy: 'proxy' })).toEqual([`${expected} 20000-30000`]);
    });

    it('writes a port list without blanks and empty entries, and one number as the interval of the oldest form', () => {
      const listed = { type: 'udphop', settings: { ...hop.settings, interval: '10-40', remotePorts: ' 443 ,, 20000-30000,' } };
      expect(place('26.7.28', { udp: [listed] })).toEqual(['quic 443,20000-30000']);
      setCoreVersion('26.1.23');
      const stream = plainToInstance(XrayStreamSettingsObject, { network: 'hysteria', hysteriaSettings: { version: 2, auth: 'x' }, finalmask: { udp: [listed] } });
      expect(JSON.parse(JSON.stringify(stream.normalize())).hysteriaSettings.udphop).toEqual({ port: '443,20000-30000', interval: 10 });
    });

    describe.each(['26.2.6', '26.7.28', '26.9.9', '26.12.22'])('core %s', (core) => {
      it.each(['xicmp', 'realm', 'turn'])('leaves it out next to %s', (type) => {
        expect(place(core, { udp: [{ type, settings: {} }, hop] })).toEqual([]);
        expect(place(core, { udp: [{ type, settings: {} }, hop] }, { dialerProxy: 'proxy' })).toEqual([]);
      });

      it.each(['20000:30000', '30000-20000', '20000-70000', 0])('leaves it out with the ports %s', (remotePorts) => {
        const invalid = { type: 'udphop', settings: { ...hop.settings, remotePorts } };
        expect(place(core, { udp: [salamander, invalid] })).toEqual([]);
        expect(place(core, { udp: [salamander, invalid] }, { dialerProxy: 'proxy' })).toEqual([]);
      });
    });

    it.each([
      ['26.2.6', undefined, false],
      ['26.7.28', undefined, false],
      ['26.12.22', undefined, true],
      ['26.12.22', { dialerProxy: 'proxy' }, false]
    ])('core %s with %j keeps a hop without ports: %s', (core, sockopt, kept) => {
      setCoreVersion(core);
      const stream = plainToInstance(XrayStreamSettingsObject, { network: 'hysteria', hysteriaSettings: { version: 2, auth: 'x' }, finalmask: { udp: [{ type: 'udphop', settings: { mode: 'intervalLocal' } }] }, sockopt });
      const saved = JSON.stringify(stream.normalize());
      expect(/hop/i.test(saved)).toBe(kept);
    });
  });

  describe('XrayLogObject', () => {
    it('normalize strips default and empty values', () => {
      const log = new XrayLogObject();
      log.access = '';
      log.error = '';
      log.loglevel = 'none';
      log.dnsLog = false;
      log.maskAddress = '';
      log.normalize();
      expect(log.access).toBeUndefined();
      expect(log.error).toBeUndefined();
      expect(log.loglevel).toBeUndefined();
      expect(log.dnsLog).toBeUndefined();
      expect(log.maskAddress).toBeUndefined();
    });

    it('normalize preserves non‑default values', () => {
      const log = new XrayLogObject();
      log.access = '/var/log/access.log';
      log.error = '/var/log/error.log';
      log.loglevel = 'info';
      log.dnsLog = true;
      log.maskAddress = 'ipv4';
      const res = log.normalize();
      expect(res).toBe(log);
      expect(log.access).toBe('/var/log/access.log');
      expect(log.error).toBe('/var/log/error.log');
      expect(log.loglevel).toBe('info');
      expect(log.dnsLog).toBe(true);
      expect(log.maskAddress).toBe('ipv4');
    });
  });
});
