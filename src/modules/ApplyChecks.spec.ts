import { balancersWithoutOutbounds } from './ApplyChecks';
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
