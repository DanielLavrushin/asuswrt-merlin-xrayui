import fs from 'fs';
import path from 'path';

const { EngineHazard, FUNCTIONS, formatCustomSettings, parseCustomSettings, renderAsp } = jest.requireActual('../../tools/fake-router/httpd.js');

const functions = { nvram_get: (key: string) => ({ productid: 'RT-BE88U', lan: 'a;b' })[key] ?? '', two: () => '2' };
const dictionary = ['English', 'LAN'];

describe('fake router web server', () => {
  it('renders calls and dictionary tags like the firmware', () => {
    expect(renderAsp(`x='<% nvram_get("productid"); %>' <#1#> <%two();two();%>`, functions, dictionary)).toBe("x='RT-BE88U' LAN 22");
  });

  it('reports functions it has no stand-in for', () => {
    const onUnknown = jest.fn();
    expect(renderAsp('[<% wl_auth_list(); %>]', functions, dictionary, { onUnknown })).toBe('[]');
    expect(onUnknown).toHaveBeenCalledWith('wl_auth_list');
  });

  it.each(['a <% b', 'a <# b', '<% remark %>', '<% broken(; %>'])('refuses add-on data that hangs the real server: %s', (text) => {
    expect(() => renderAsp(text, functions, dictionary, { strict: true })).toThrow(EngineHazard);
    expect(renderAsp(text, functions, dictionary)).toBe(text);
  });

  it('does not rescan the output of a call', () => {
    expect(renderAsp('<% evil(); %>', { evil: () => '<% x' }, dictionary, { strict: true })).toBe('<% x');
  });

  it('cuts add-on settings where the firmware does', () => {
    const settings = { xray_startup: 'y', xray_note: 'two words', xray_empty: '', xray_payload0: 'a'.repeat(4000), other_addon: 'kept' };
    const parsed = parseCustomSettings(formatCustomSettings(JSON.stringify(settings)));
    expect(parsed).toEqual({ xray_startup: 'y', xray_note: 'two', xray_payload0: 'a'.repeat(2999), other_addon: 'kept' });
  });
});

describe('fake router coverage of the firmware features XRAYUI uses', () => {
  const root = path.resolve(__dirname, '../..');
  const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
  const page = read('src/App.html');
  const backend = fs
    .readdirSync(path.join(root, 'src/backend'))
    .filter((file) => file.endsWith('.sh'))
    .map((file) => read(`src/backend/${file}`))
    .join('\n');
  const names = (text: string, pattern: RegExp) => [...new Set([...text.matchAll(pattern)].map((match) => match[1]))];

  it('has a stand-in in httpd.js for every ASP function of the page', () => {
    const tags = [...page.matchAll(/<%([\s\S]*?)%>/g)].map((match) => match[1]).join('\n');
    const used = names(tags, /(\w+)\(/g);
    expect(used).toContain('get_custom_settings');
    expect(used.filter((name) => !Object.hasOwn(FUNCTIONS, name))).toEqual([]);
  });

  it('has a line in nvram.txt for every nvram key XRAYUI reads', () => {
    const known = names(read('tools/fake-router/rootfs/etc/nvram.txt'), /^(\w+)=/gm);
    const set = names(read('tools/fake-router/rootfs/opt/fake/init.sh'), /nvram set "?(\w+)=/g);
    const indexed = names(backend, /nvram get ["']?(\w+\$\{\w+\}\w*)/g).map((key) => key.replace(/\$\{\w+\}/, '1'));
    const used = [...names(page, /nvram_get\(\s*["'](\w+)["']/g), ...names(backend, /nvram get ["']?(\w+)\b(?!\$)/g), ...indexed];
    expect(used).toEqual(expect.arrayContaining(['productid', 'wan0_ifname', 'wan1_ipaddr', 'lan1_ifname']));
    expect(used.filter((key) => ![...known, ...set].includes(key))).toEqual([]);
  });
});
