import { balancersCheckingOutbound, balancersWithoutOutbounds } from './ApplyChecks';
import { setCoreVersion } from './CoreVersion';

describe('balancersWithoutOutbounds', () => {
  const config = {
    outbounds: [{ tag: 'direct' }],
    routing: { balancers: [{ tag: 'bal', selector: ['portal'] }] },
    reverse: { portals: [{ tag: 'portal', domain: 'reverse.example' }] }
  };

  afterEach(() => setCoreVersion('0.0.0'));

  it.each([
    ['26.4.17', []],
    ['26.4.25', ['bal']],
    ['0.0.0', ['bal']]
  ])('counts reverse portals only while the core has them: %s', (core, expected) => {
    setCoreVersion(core);
    expect(balancersWithoutOutbounds(config)).toEqual(expected);
  });
});

describe('balancersCheckingOutbound', () => {
  const balancers = [
    { tag: 'ping', selector: ['p-'], strategy: { type: 'LeastPing' } },
    { tag: 'load', selector: 'q-,p-', strategy: { type: 'leastLoad' } },
    { tag: 'spare', selector: ['p-a'], fallbackTag: 'direct' },
    { tag: 'random', selector: ['p-', 'direct'] }
  ];

  it('names the balancers that select the outbound and rely on the check', () => {
    expect(balancersCheckingOutbound(balancers, 'p-a')).toEqual(['ping', 'load', 'spare']);
    expect(balancersCheckingOutbound(balancers, 'p-b')).toEqual(['ping', 'load']);
    expect(balancersCheckingOutbound(balancers, 'direct')).toEqual([]);
    expect(balancersCheckingOutbound(balancers, undefined)).toEqual([]);
    expect(balancersCheckingOutbound(undefined, 'p-a')).toEqual([]);
  });
});
