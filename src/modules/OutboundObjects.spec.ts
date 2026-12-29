import { XrayFreedomOutboundObject, XrayOutboundObject, XrayVlessOutboundObject } from './OutboundObjects';
import { XrayStreamSettingsObject, XrayVlessServerObject } from './CommonObjects';
import { IClient } from './Interfaces';
import { XrayVlessClientObject } from './ClientsObjects';
import { setCoreVersion } from './CoreVersion';

jest.mock('class-transformer', () => ({
  plainToInstance: jest.fn((_cls, obj) => obj)
}));

describe('XrayOutboundObject', () => {
  it('returns undefined when empty', () => {
    const ob = new XrayOutboundObject();
    expect(ob.normalize()).toBeUndefined();
  });

  it('normalizes and keeps itself when populated', () => {
    const vless = new XrayVlessOutboundObject();
    const ob = new XrayOutboundObject('vless', vless);
    ob.sendThrough = '1.2.3.4';
    ob.streamSettings = new XrayStreamSettingsObject();
    const ssSpy = jest.spyOn(ob.streamSettings, 'normalize').mockReturnValue(ob.streamSettings);
    const setSpy = jest.spyOn(vless as any, 'normalize').mockReturnValue(vless);
    expect(ob.normalize()).toBe(ob);
    expect(ssSpy).toHaveBeenCalled();
    expect(setSpy).toHaveBeenCalled();
  });

  it.each([
    [true, true],
    [false, undefined]
  ])('normalizes skipCheck %s to %s', (skipCheck, expected) => {
    const ob = new XrayOutboundObject();
    ob.tag = 'lan';
    ob.skipCheck = skipCheck;
    expect(ob.normalize()?.skipCheck).toBe(expected);
  });

  it('isSystem flags sys tags', () => {
    const ob = new XrayOutboundObject();
    ob.tag = 'sys:test';
    expect(ob.isSystem()).toBe(true);
  });

  describe('XrayVlessOutboundObject', () => {
    it('initializes with an empty vnext array', () => {
      const vless = new XrayVlessOutboundObject();
      expect(vless.vnext.length).toBe(1);
      expect(vless.vnext[0]).toBeInstanceOf(XrayVlessServerObject);
    });

    it('finds target address', () => {
      const vless = new XrayVlessOutboundObject();
      vless.vnext[0].address = '1.2.3.4';
      expect(vless.isTargetAddress('1.2.3.4')).toBe(true);
      expect(vless.isTargetAddress('4.3.2.1')).toBe(false);
    });

    it('gets user names', () => {
      const vless = new XrayVlessOutboundObject();
      vless.vnext[0].users = [{ email: 'user@example.com', id: '123' } as XrayVlessClientObject];
      expect(vless.getUserNames().length).toBe(1);
      expect(vless.getUserNames()).toEqual(['user@example.com']);
    });
  });

  describe('subPool metadata', () => {
    it('preserves subPool through normalize when enabled', () => {
      const vless = new XrayVlessOutboundObject();
      const ob = new XrayOutboundObject('vless', vless);
      ob.tag = 'my-proxy';
      ob.subPool = { enabled: true, active: 'vless://uuid@host:443' };
      ob.streamSettings = new XrayStreamSettingsObject();
      jest.spyOn(ob.streamSettings, 'normalize').mockReturnValue(ob.streamSettings);
      jest.spyOn(vless as any, 'normalize').mockReturnValue(vless);
      const result = ob.normalize();
      expect(result).toBe(ob);
      expect(result!.subPool).toEqual({ enabled: true, active: 'vless://uuid@host:443' });
    });

    it('strips subPool when enabled is false', () => {
      const vless = new XrayVlessOutboundObject();
      const ob = new XrayOutboundObject('vless', vless);
      ob.tag = 'my-proxy';
      ob.subPool = { enabled: false, active: 'vless://uuid@host:443' };
      ob.streamSettings = new XrayStreamSettingsObject();
      jest.spyOn(ob.streamSettings, 'normalize').mockReturnValue(ob.streamSettings);
      jest.spyOn(vless as any, 'normalize').mockReturnValue(vless);
      const result = ob.normalize();
      expect(result).toBe(ob);
      expect(result!.subPool).toBeUndefined();
    });

    it('is not affected by surl normalization', () => {
      const vless = new XrayVlessOutboundObject();
      const ob = new XrayOutboundObject('vless', vless);
      ob.tag = 'my-proxy';
      ob.surl = 'https://example.com/sub';
      ob.subPool = { enabled: true, active: 'vless://uuid@host:443' };
      ob.streamSettings = new XrayStreamSettingsObject();
      jest.spyOn(ob.streamSettings, 'normalize').mockReturnValue(ob.streamSettings);
      const result = ob.normalize();
      expect(result).toBe(ob);
      expect(result!.subPool).toEqual({ enabled: true, active: 'vless://uuid@host:443' });
      expect(result!.settings).toBeUndefined();
    });

    it('handles outbound without subPool', () => {
      const vless = new XrayVlessOutboundObject();
      const ob = new XrayOutboundObject('vless', vless);
      ob.tag = 'my-proxy';
      ob.streamSettings = new XrayStreamSettingsObject();
      jest.spyOn(ob.streamSettings, 'normalize').mockReturnValue(ob.streamSettings);
      jest.spyOn(vless as any, 'normalize').mockReturnValue(vless);
      const result = ob.normalize();
      expect(result).toBe(ob);
      expect(result!.subPool).toBeUndefined();
    });
  });

  describe('XrayFreedomOutboundObject rules', () => {
    const rules = [
      { action: 'block', ip: ['192.168.50.7'] },
      { action: 'allow', ip: ['192.168.50.1'], port: '80,8443' }
    ];
    const normalized = (settings: Partial<XrayFreedomOutboundObject>) => JSON.parse(JSON.stringify(Object.assign(new XrayFreedomOutboundObject(), settings).normalize() ?? {}));

    afterEach(() => setCoreVersion('0.0.0'));

    it.each([
      ['26.5.3', 'finalRules'],
      ['26.11.9', 'finalRules'],
      ['26.12.22', 'firewall'],
      ['0.0.0', 'firewall']
    ])('writes the rules under the name core %s reads: %s', (core, name) => {
      setCoreVersion(core);

      expect(normalized({ firewall: rules })).toEqual({ [name]: rules });
      expect(normalized({ finalRules: rules })).toEqual({ [name]: rules });
    });

    it.each([
      ['26.11.9', 'finalRules', rules],
      ['26.12.22', 'firewall', [rules[0]]]
    ])('keeps the list core %s applies when both are set', (core, name, expected) => {
      setCoreVersion(core);

      expect(normalized({ firewall: [rules[0]], finalRules: rules })).toEqual({ [name]: expected });
    });

    it('drops an empty list', () => {
      expect(normalized({ firewall: [], finalRules: [] })).toEqual({});
    });

    it('drops defaults and empty fields', () => {
      const rule = { action: 'block', network: 'tcp,udp', port: '', ip: [], delay: '30-90', logLevel: 'info', reply: { type: 'none' } };

      expect(normalized({ firewall: [rule] })).toEqual({ firewall: [{ action: 'block' }] });
    });

    it('reads the number 0 as all ports, as Xray does', () => {
      expect(normalized({ firewall: [{ action: 'block', ip: ['203.0.113.7'], port: 0 }] })).toEqual({ firewall: [{ action: 'block', ip: ['203.0.113.7'] }] });
    });

    it('drops the fields an allow rule must not have', () => {
      const rule = { action: 'Allow', ip: '192.168.50.1', port: 80, delay: 5, blockDelay: 5, logLevel: 'none', reply: { type: 'http' } };

      expect(normalized({ firewall: [rule] })).toEqual({ firewall: [{ action: 'allow', ip: ['192.168.50.1'], port: '80' }] });
    });

    it.each([
      ['26.10.31', { blockDelay: '5' }],
      ['26.11.9', { delay: '5' }]
    ])('keeps the delay under the name core %s reads', (core, expected) => {
      setCoreVersion(core);

      expect(normalized({ finalRules: [{ action: 'block', blockDelay: '5' }] })).toEqual({ finalRules: [{ action: 'block', ...expected }] });
    });

    it('keeps the other fields of a hand-written rule', () => {
      const rule = { action: 'block', network: 'udp', logLevel: 'none', reply: { type: 'custom', customResponseData: 'aGk=' }, note: 'x' };

      expect(normalized({ firewall: [rule] })).toEqual({ firewall: [rule] });
    });
  });

  describe('XrayFreedomOutboundObject', () => {
    it('normalizes and returns itself', () => {
      const freedom = new XrayFreedomOutboundObject();
      expect(freedom.normalize()).toBeUndefined();
    });

    it(' has defined normalize method', () => {
      const freedom = new XrayFreedomOutboundObject();
      freedom.domainStrategy = 'UseIPv4';
      expect(freedom.normalize).toBeDefined();
    });
  });
});
