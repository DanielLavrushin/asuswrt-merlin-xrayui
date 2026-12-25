import { balancersCheckingOutbound } from './ApplyChecks';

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
