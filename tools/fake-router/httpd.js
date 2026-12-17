const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const WWW = '/www';
const NVRAM = '/tmp/nvram.txt';
const CUSTOM_SETTINGS = '/jffs/addons/custom_settings.txt';
const MENU_TREE = '/require/modules/menuTree.js';
const AMNG_CUSTOM_LIMIT = 8192;
const ENGINE_TYPES = new Set(['.asp', '.js', '.json', '.htm', '.html', '.xml']);
const TYPES = {
  '.asp': 'text/html',
  '.htm': 'text/html',
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.xml': 'text/xml',
  '.css': 'text/css',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.cab': 'text/txt'
};
const SIGNED_OUT = '/tmp/signed-out';
const SIGNED_OUT_PAGE = "<script>window.top.location.href='/Main_Login.asp';</script>";
const LOGIN_TYPES = new Set([...ENGINE_TYPES, '.cab', '.cgi']);
const FIRMWARE_ONLY_CGI = new Set(['/get_ASUS_privacy_policy.cgi']);

const CLIENTS = {
  '02:00:00:00:00:10': { name: 'laptop', ip: '192.168.50.10', vendor: '', online: '1', wireless: '0' },
  '02:00:00:00:00:11': { name: 'phone', ip: '192.168.50.11', vendor: '`${x}<!--<script>', online: '1', wireless: '2' },
  '02:00:00:00:00:12': { name: 'tv', ip: '192.168.50.12', vendor: ' ""', online: '0', wireless: '0' }
};

const SYSINFO = { 'nvram.total': '196608', 'nvram.used': '90000', 'jffs.free': '28.8' };

const STATEMENT = /^\s*(\w+)\(([^;]*)\)\s*$/;
const ARGUMENT = /"([^"]*)"|'([^']*)'|([^\s,]+)/g;

const read = (file) => {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
};

const firmwareJson = (value) => JSON.stringify(value).replaceAll('/', String.raw`\/`);

const nvramLine = (key) =>
  read(NVRAM)
    .split('\n')
    .find((entry) => entry.startsWith(`${key}=`));
const nvram = (key) => nvramLine(key)?.slice(key.length + 1) ?? '';

const parseCustomSettings = (text) =>
  Object.fromEntries(
    [...text.matchAll(/[^\n]{1,3039}/g)].map(([line]) => /^\s*(\S{1,29}) +(\S{1,2999})/.exec(line)?.slice(1)).filter(Boolean)
  );

const formatCustomSettings = (json) =>
  Object.entries(JSON.parse(json))
    .map(([key, value]) => Buffer.from(`${key} ${value}\n`).subarray(0, 3039))
    .join('');

const clientList = (state) => {
  const entries = Object.entries(CLIENTS).map(([mac, client]) => [
    mac,
    { mac, name: client.name, nickName: '', ip: client.ip, vendor: client.vendor, type: '0', ...state(client) }
  ]);
  const maclist = Object.keys(CLIENTS).filter((mac) => CLIENTS[mac].online === '1');
  return { ...Object.fromEntries(entries), maclist, ClientAPILevel: '6' };
};

const liveState = ({ online, wireless }) => ({ isOnline: online, isWL: wireless, ip6: '', ip6_prefix: '' });
const storedState = ({ online, wireless }) => ({ online, wireless });

const FUNCTIONS = {
  nvram_get: nvram,
  nvram_char_to_ascii: (_, key) => encodeURIComponent(nvram(key)),
  sysinfo: (what) => (what.startsWith('pid.') ? spawnSync('/bin/pidof', [what.slice(4)], { encoding: 'utf8' }).stdout.trim() : (SYSINFO[what] ?? '')),
  get_custom_settings: () => (fs.existsSync(CUSTOM_SETTINGS) ? firmwareJson(parseCustomSettings(read(CUSTOM_SETTINGS))) : ' new Object()'),
  cpu_core_num: () => '4',
  get_clientlist: () => firmwareJson(clientList(liveState)),
  get_clientlist_from_json_database: () => firmwareJson(clientList(storedState)),
  get_ui_support: () => JSON.stringify(Object.fromEntries(nvram('rc_support').split(' ').map((feature) => [feature, 1]))),
  get_operation_mode: () => '"rt"',
  get_rwd_mapping_table: () => '[]',
  get_header_info: () => '{"current_page":"user1.asp","host":"192.168.50.1"}',
  radio_status: () => 'radio_2 = 1;\nradio_5 = 1;\n',
  networkmap_page: () => 'index.asp',
  shown_language_css: () => '<li><span id="selected_lang"></span></li>',
  ajax_wanstate: () => '<wan>2</wan><wan>0</wan><wan>0</wan>',
  ajax_dualwanstate: () => '<first_wan>2</first_wan><first_wan>0</first_wan><first_wan>0</first_wan><second_wan>0</second_wan><second_wan>0</second_wan><second_wan>0</second_wan>',
  rel_index_page: () => 'index.asp',
  abs_index_page: () => '/index.asp',
  uptime: () => `${new Date().toUTCString().replace(',', '')} +0000(${Math.floor(process.uptime())} secs since boot)`,
  wl_get_guestnetwork: () => '[]',
  wl_nband_info: () => '[]',
  wl_control_channel: () => '[]',
  wl_extent_channel: () => '[]',
  show_usb_path: () => '[]',
  bwdpi_engine_status: () => '{}',
  wan_ipv6_network: () => '{}',
  check_pw: () => '0',
  get_wan_unit: () => '0',
  login_state_hook: () =>
    "function login_ip_str() { return '192.168.50.10'; }\nfunction login_mac_str() { return '02:00:00:00:00:10'; }\nfunction login_ip_dec() { return '0'; }\n"
};

const callFunction = (statement, functions, onUnknown) => {
  const [, name, rawArguments] = STATEMENT.exec(statement);
  const values = [...rawArguments.matchAll(ARGUMENT)].map((match) => match[1] ?? match[2] ?? match[3]);
  if (Object.hasOwn(functions, name)) return functions[name](...values);
  if (name.startsWith('channel_list') || name.startsWith('get_wl_channel_list')) return '[]';
  onUnknown(name);
  return '';
};

class EngineHazard extends Error {}

const renderAsp = (text, functions, dictionary, { strict = false, onUnknown = () => {} } = {}) => {
  let output = '';
  let position = 0;
  while (position < text.length) {
    const start = text.slice(position).search(/<[%#]/);
    if (start < 0) break;
    const open = position + start;
    const isCall = text[open + 1] === '%';
    const close = text.indexOf(isCall ? '%>' : '#>', open + 2);
    const body = close < 0 ? '' : text.slice(open + 2, close);
    const statements = body.split(';').slice(0, -1);
    const valid = isCall ? statements.length > 0 && statements.every((statement) => STATEMENT.test(statement)) : /^\d+$/.test(body);
    output += text.slice(position, open);
    if (valid) {
      output += isCall
        ? statements.map((statement) => callFunction(statement, functions, onUnknown)).join('')
        : (dictionary[Number(body)] ?? '');
      position = close + 2;
    } else {
      if (strict) throw new EngineHazard(`"${text.slice(open, open + 40)}" at offset ${open}`);
      output += text.slice(open, open + 2);
      position = open + 2;
    }
  }
  return output + text.slice(position);
};

const syslog = (message) => {
  console.log(message);
  spawnSync('/bin/logger', ['-t', 'httpd', message]);
};

const reportedGaps = new Set();
const reportGap = (what) => {
  if (reportedGaps.has(what)) return;
  reportedGaps.add(what);
  spawnSync('/opt/fake/gap', [what]);
};
const onUnknown = (name) => reportGap(`the ASP function ${name}()`);
const ADDON_FUNCTIONS = {
  ...FUNCTIONS,
  nvram_get: (key) => {
    if (nvramLine(key) === undefined) reportGap(`the nvram key ${key}`);
    return nvram(key);
  }
};

const loadDictionary = () => read(path.join(WWW, `${nvram('preferred_lang') || 'EN'}.dict`)).split(/\r?\n/);

const resolveFile = (pathname) => {
  const clean = path.normalize(pathname);
  return clean === MENU_TREE && fs.existsSync('/tmp/menuTree.js') ? '/tmp/menuTree.js' : path.join(WWW, clean);
};

const serveFile = (pathname, hasQuery, response) => {
  const extension = path.extname(pathname);
  const file = resolveFile(pathname);
  if (!TYPES[extension] || !fs.existsSync(file) || fs.statSync(file).isDirectory() || (extension === '.cab' && hasQuery)) {
    response.writeHead(404, { 'Content-Type': 'text/html' }).end('404 Not Found');
    return;
  }
  const headers = { 'Content-Type': TYPES[extension], 'Cache-Control': 'no-store' };
  if (!ENGINE_TYPES.has(extension)) {
    response.writeHead(200, headers).end(fs.readFileSync(file));
    return;
  }
  try {
    const strict = /^\/(ext|user)\b|^\/user\d+\.asp$/.test(pathname);
    const body = strict
      ? renderAsp(read(file), ADDON_FUNCTIONS, loadDictionary(), { strict, onUnknown })
      : renderAsp(read(file), FUNCTIONS, loadDictionary());
    response.writeHead(200, headers).end(body);
  } catch (error) {
    if (!(error instanceof EngineHazard)) throw error;
    syslog(`HAZARD: ${pathname} contains ${error.message}; the real httpd would truncate the file or hang`);
    response.writeHead(500, { 'Content-Type': 'text/plain' }).end(`The real httpd would truncate this file or hang: ${error.message}`);
  }
};

const appGet = (query, response) => {
  const result = {};
  for (const call of (query.get('hook') ?? '').split(')').slice(0, -1)) {
    const [name, argument = ''] = call.replace(/^\W+/, '').split('(');
    if (!Object.hasOwn(FUNCTIONS, name)) onUnknown(name);
    const value = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name](...argument.split(',')) : '';
    try {
      result[name === 'nvram_get' ? argument : name] = name === 'nvram_get' ? value : JSON.parse(value);
    } catch {
      result[name] = value;
    }
  }
  response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result));
};

const startApply = (form) => {
  const settings = form.get('amng_custom');
  if (settings && Buffer.byteLength(settings) > AMNG_CUSTOM_LIMIT) {
    syslog(`nvram_check fail: nvram amng_custom over length (${Buffer.byteLength(settings)} > ${AMNG_CUSTOM_LIMIT})`);
  } else if (settings) {
    fs.writeFileSync(CUSTOM_SETTINGS, formatCustomSettings(settings));
  }
  const action = form.get('action_script');
  if (action) spawn('/sbin/service', [action], { stdio: 'ignore' });
};

const handle = (request, response, body) => {
  const url = new URL(request.url, 'http://router');
  const pathname = decodeURIComponent(url.pathname);
  if (fs.existsSync(SIGNED_OUT) && LOGIN_TYPES.has(path.extname(pathname)) && pathname !== '/Main_Login.asp') {
    response.writeHead(200, { 'Content-Type': 'text/html' }).end(SIGNED_OUT_PAGE);
  } else if (pathname === '/') {
    response.writeHead(302, { Location: '/user1.asp' }).end();
  } else if (pathname === '/appGet.cgi') {
    appGet(request.method === 'POST' ? new URLSearchParams(body) : url.searchParams, response);
  } else if (pathname.endsWith('.cgi')) {
    if (!FIRMWARE_ONLY_CGI.has(pathname)) reportGap(`the page ${pathname}`);
    response.writeHead(200, { 'Content-Type': 'application/json' }).end('{}');
  } else {
    if (pathname === '/start_apply.htm' && request.method === 'POST') startApply(new URLSearchParams(body));
    serveFile(pathname, url.search !== '', response);
  }
};

if (require.main === module) {
  http
    .createServer((request, response) => {
      const chunks = [];
      request.on('data', (chunk) => chunks.push(chunk));
      request.on('end', () => {
        try {
          handle(request, response, Buffer.concat(chunks).toString());
        } catch (error) {
          console.error(request.method, request.url, error);
          if (!response.headersSent) response.writeHead(500);
          response.end();
        }
      });
    })
    .listen(80, () => console.log('httpd ready'));
}

module.exports = { EngineHazard, FUNCTIONS, formatCustomSettings, parseCustomSettings, renderAsp };
