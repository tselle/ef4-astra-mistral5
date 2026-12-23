'use strict';
/* Emberfall kit: plays the first minutes of a build in headless Chrome and tries every sample file on it.

   node play-check.js <folder with index.html> [boot|play|files …]

   With no part named, all three run side by side. Needs Node 22 or later and Chrome, Chromium or Edge; set CHROME to its path
   if it is not found. It uses the hooks described in EXCHANGE.md, section 8. Pictures go to <folder>/check-shots.
   Exit code 0 means every check passed. */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const Check = require('./exchange-check.js');

const FILES = path.join(__dirname, 'files');
const root = path.resolve(process.argv[2] || '.');
const parts = process.argv.slice(3).length ? process.argv.slice(3) : ['boot', 'play', 'files'];
const sleep = ms => new Promise(done => setTimeout(done, ms));
const read = name => fs.readFileSync(path.join(FILES, name), 'utf8');

function findChrome() {
  const places = [
    process.env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  return places.find(p => p && fs.existsSync(p));
}

/* One browser with one page. */
async function openPage(url, folder = path.join(root, 'check-shots')) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'emberfall-check-'));
  const flags = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--disable-gpu', '--mute-audio', '--window-size=1280,800', 'about:blank'];
  const chrome = spawn(findChrome(), flags, { stdio: ['ignore', 'ignore', 'pipe'] });
  const address = await new Promise((done, fail) => {
    let seen = '';
    chrome.stderr.on('data', d => {
      seen += d;
      const m = /listening on (ws:\S+)/.exec(seen);
      if (m) done(m[1]);
    });
    setTimeout(() => fail(new Error('Chrome did not start')), 20000);
  });
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    const all = await (await fetch(`http://127.0.0.1:${new URL(address).port}/json/list`)).json();
    target = all.find(t => t.type === 'page');
    if (!target) await sleep(100);
  }
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(done => { socket.onopen = done; });

  const waiting = new Map(), errors = [], outside = [];
  let serial = 0;
  const send = (method, params = {}) => new Promise(done => {
    const id = ++serial;
    const timer = setTimeout(() => { waiting.delete(id); done({ timeout: true }); }, 20000);
    waiting.set(id, m => { clearTimeout(timer); done(m); });
    socket.send(JSON.stringify({ id, method, params }));
  });
  socket.onmessage = message => {
    const m = JSON.parse(message.data);
    if (m.id) {
      const done = waiting.get(m.id);
      waiting.delete(m.id);
      if (done) done(m);
    } else if (m.method === 'Runtime.exceptionThrown') {
      const e = m.params.exceptionDetails;
      errors.push(`${(e.exception && e.exception.description || e.text).split('\n')[0]} (${String(e.url || '').split('/').pop()}:${e.lineNumber + 1})`);
    } else if (m.method === 'Network.requestWillBeSent' && !/^(file|data|blob|about):/.test(m.params.request.url)) {
      outside.push(m.params.request.url);
    } else if (m.method === 'Page.javascriptDialogOpening') {
      send('Page.handleJavaScriptDialog', { accept: true });
    }
  };
  for (const domain of ['Runtime', 'Page', 'Network']) await send(`${domain}.enable`);

  const page = {
    errors, outside, send,
    async go() { await send('Page.navigate', { url }); await sleep(1500); },
    /* The value of an expression, or { failed: message }. */
    async value(expression) {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.timeout) return { failed: 'no answer within 20 seconds' };
      const bad = r.result && r.result.exceptionDetails;
      if (bad) return { failed: (bad.exception && bad.exception.description || bad.text).split('\n')[0] };
      return r.result && r.result.result ? r.result.result.value : undefined;
    },
    /* Clicks the first visible, enabled match where a finger would, and says whether there was one. */
    async click(selector) {
      const at = await page.value(`(() => {
        const e = [...document.querySelectorAll(${JSON.stringify(selector)})].find(n => !n.disabled && n.getClientRects().length);
        if (!e) return null;
        e.scrollIntoView({ block: 'center' });
        const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y);
        return { x, y, covered: !(top && (e.contains(top) || top.contains(e))) };
      })()`);
      if (!at || at.failed || at.covered) return false;
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
      await sleep(200);
      return true;
    },
    async key(key) {
      const event = { key, code: 'Key' + key.toUpperCase(), windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) };
      await send('Input.dispatchKeyEvent', { type: 'keyDown', ...event });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event });
      await sleep(450);
    },
    async picture(name) {
      const r = await send('Page.captureScreenshot', { format: 'png' });
      fs.mkdirSync(folder, { recursive: true });
      if (r.result) fs.writeFileSync(path.join(folder, name + '.png'), Buffer.from(r.result.data, 'base64'));
    },
    call: (name, ...args) => page.value(`(async () => window.Emberfall.${name}(${args.map(a => JSON.stringify(a)).join(', ')}))()`),
    async close() { chrome.kill(); await sleep(300); fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  };
  return page;
}

/* ---------- reporting ---------- */
let failed = 0;
function reporter(part) {
  const lines = [];
  const check = (good, what, detail) => {
    if (!good) failed++;
    lines.push(`${good ? 'pass' : 'FAIL'}  ${part}: ${what}${good || detail === undefined ? '' : `\n        ${typeof detail === 'string' ? detail : JSON.stringify(detail)}`}`);
    return !!good;
  };
  return { check, print: () => console.log(lines.join('\n')) };
}
const same = (a, b) => Check.canonical(a) === Check.canonical(b);

/* ---------- getting from the title into play, by clicking ---------- */
async function toAssembly(page, check, campaign, module) {
  if (!check(await page.click('[data-act="new-game"]'), 'New Game can be clicked')) return false;
  if (campaign) check(await page.click(`[data-campaign="${campaign}"]`), `the chooser has a tab for ${campaign}`);
  if (!check(await page.click(`[data-module="${module}"]`), `the adventure card ${module} can be clicked`)) return false;
  return check(await page.click('[data-act="assemble"]'), 'Assemble the Company can be clicked');
}
async function begin(page, check, want) {
  let added = 0;
  while (added < want && await page.click('[data-act="add"]')) added++;
  check(added === want, `${want} waiting heroes can be added one after another`, `added ${added}`);
  check(await page.click('[data-act="begin"]'), 'Begin can be clicked');
  for (let i = 0; i < 6; i++) { await sleep(500); if (!await page.click('[data-act="ok"]')) break; }
  const s = await page.call('state');
  check(s && !s.failed, 'the game has started and state() answers', s);
  return s && !s.failed ? s : null;
}

const PARTS = {
  async boot(page, check) {
    check(!page.errors.length, 'the title appears without errors', page.errors.slice(0, 3));
    check(!page.outside.length, 'nothing is fetched from the network', page.outside.slice(0, 3));
    const hooks = await page.value('Object.keys(window.Emberfall || {}).join()');
    const wanted = ['formatVersion', 'state', 'inspect', 'importText', 'exportHeroes', 'exportCampaign', 'exportSave', 'campaigns'];
    const missing = wanted.filter(k => !String(hooks).split(',').includes(k));
    check(!missing.length, 'window.Emberfall has every hook', 'missing: ' + missing.join(', '));
    check(await page.click('[data-act="library"]'), 'the library can be opened from the title');
    await page.picture('title-library');
    await page.go();
    for (const [w, h, name] of [[390, 844, 'an upright phone'], [844, 390, 'a sideways phone']]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
      await sleep(400);
      const wide = await page.value('document.scrollingElement.scrollWidth - innerWidth');
      check(wide <= 1, `the title fits ${name}`, `${wide} px too wide`);
    }
    await page.picture('title-phone');
  },

  async play(page, check) {
    const list = await page.call('campaigns');
    const own = Array.isArray(list) && list.find(c => c.builtIn);
    if (!check(own, 'campaigns() lists a built-in campaign', list)) return;
    const file = await page.call('exportCampaign', own.id);
    const verdict = Check.inspect(JSON.stringify(file));
    check(verdict.ok, `the built-in campaign ${own.id} exports as a valid file`, verdict.errors.slice(0, 5));
    const first = file && file.order ? file.order[0] : 'thornwick';
    if (!await toAssembly(page, check, null, first)) return;
    await page.picture('assembly');
    let s = await begin(page, check, 6);
    if (!s) return;
    const names = s.party.map(id => (s.roster.find(h => h.id === id) || {}).name);
    check(new Set(s.party).size === 6 && new Set(names).size === 6, 'the party is six different heroes', names);
    check(s.time === 480, 'the first day begins at 08:00 (480 minutes)', s.time);
    check((file.modules && file.modules[first].gold) === s.gold, 'the purse holds the adventure’s starting gold', s.gold);
    const colors = await page.value(`(() => {
      const c = document.querySelector('#view3d');
      if (!c || !c.width) return 0;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set();
      for (let i = 0; i < d.length; i += 4 * 97) seen.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]);
      return seen.size;
    })()`);
    check(colors > 200, 'the first-person view is a detailed picture', `${JSON.stringify(colors)} colors sampled`);
    await page.picture('first-view');
    const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
    await page.key('w');
    let n = await page.call('state');
    check(n.x === s.x + DX[s.dir] && n.y === s.y + DY[s.dir] && n.dir === s.dir, 'W walks one square the way the party faces', [s.x, s.y, s.dir, '->', n.x, n.y, n.dir]);
    check(n.time === s.time + 1, 'a step takes one minute', n.time - s.time);
    s = n;
    await page.key('d');
    n = await page.call('state');
    check(n.dir === (s.dir + 1) % 4 && n.x === s.x && n.y === s.y && n.time === s.time, 'D turns right without moving or taking time', [s.dir, '->', n.dir]);
    await page.key('a');
    await page.key('s');
    n = await page.call('state');
    check(n.dir === s.dir && n.x === s.x - DX[s.dir] && n.y === s.y - DY[s.dir], 'A turns back and S steps backward', [n.x, n.y, n.dir]);
    const save = await page.call('exportSave');
    const good = Check.inspect(JSON.stringify(save));
    check(good.ok, 'the game in progress exports as a valid save', good.errors.slice(0, 5));
    const before = await page.call('state');
    await page.key('w');
    const back = await page.call('importText', JSON.stringify(save), {});
    await sleep(800);
    const after = await page.call('state');
    for (const x of [before, after]) if (x) delete x.meta;
    check(back && back.ok && same(before, after), 'importing that save brings back the same game', back && back.errors);
    check(!page.errors.length, 'no errors while playing', page.errors.slice(0, 3));
  },

  async files(page, check) {
    const list = await page.call('campaigns');
    const own = Array.isArray(list) && list.find(c => c.builtIn);
    const file = own ? await page.call('exportCampaign', own.id) : null;
    if (!await toAssembly(page, check, null, file && file.order ? file.order[0] : 'thornwick')) return;

    const world = async () => ({ state: await page.call('state'), campaigns: await page.call('campaigns'), stored: await page.value('JSON.stringify(Object.entries(localStorage).sort())') });
    const before = await world();
    for (const name of fs.readdirSync(path.join(FILES, 'bad')).sort()) {
      const r = await page.call('importText', read('bad/' + name), {});
      check(r && r.ok === false && Array.isArray(r.errors) && r.errors.length > 0, `${name} is refused with a reason`, r);
    }
    check(same(before, await world()), 'refused files changed nothing');

    const odd = await page.call('importText', read('odd-names.heroes.json'), {});
    await sleep(400);
    check(odd && odd.ok, 'heroes with unusual names are accepted', odd && odd.errors);
    check(await page.value('!document.querySelector(\'img[src="x"]\') && document.body.textContent.includes("<b>Bold</b>")'), 'a name with markup in it is shown as plain text');
    await page.picture('odd-names');

    const source = JSON.parse(read('veterans.heroes.json'));
    const vets = await page.call('importText', JSON.stringify(source), {});
    if (check(vets && vets.ok && Array.isArray(vets.ids) && vets.ids.length === 6, 'six veterans are accepted', vets)) {
      const out = await page.call('exportHeroes', vets.ids), ok = Check.inspect(JSON.stringify(out));
      check(ok.ok, 'they export as a valid file', ok.errors.slice(0, 5));
      const wrong = source.heroes.flatMap((h, i) => Object.keys(h).filter(k => k !== 'prep' && !same(h[k], ((out.heroes || [])[i] || {})[k])).map(k => `${h.name}.${k}`));
      check(!wrong.length, 'and come back out unchanged', wrong.slice(0, 8));
      check(out.heroes && out.heroes[3] && out.heroes[3].dead === true, 'the dead one is still dead');
      const lost = Object.keys(source.defs.items).filter(k => !same(source.defs.items[k], ((out.defs || {}).items || {})[k]));
      check(!lost.length, 'their gear definitions travel with them', lost);
    }

    const toll = JSON.parse(read('toll-house.campaign.json')), print = Check.campaignPrint(toll);
    const put = await page.call('importText', JSON.stringify(toll), {});
    check(put && put.ok, 'the sample campaign is accepted', put && put.errors);
    const again = await page.call('exportCampaign', 'toll-house');
    check(again && !again.failed && Check.campaignPrint(again) === print, 'it exports with the same fingerprint', again && again.failed);
    await page.go();
    const kept = await page.call('campaigns');
    check(Array.isArray(kept) && kept.some(c => c.id === 'toll-house' && c.print === print && !c.builtIn), 'it is still in the library after a reload', kept);
    if (!await toAssembly(page, check, 'toll-house', 'toll-house/tollhouse')) return;
    const s = await begin(page, check, 3);
    check(s && s.module === 'toll-house/tollhouse' && s.map === 'toll-house/penny_cross' && s.x === 6 && s.y === 9, 'the imported adventure starts at its own hub', s && [s.module, s.map, s.x, s.y]);
    await page.picture('toll-house');
    check(!page.errors.length, 'no errors while importing and exporting', page.errors.slice(0, 3));
  }
};

if (require.main !== module) module.exports = { openPage, findChrome, sleep, read };
else (async () => {
  if (!fs.existsSync(path.join(root, 'index.html'))) { console.log(`There is no index.html in ${root}`); process.exit(2); }
  if (!findChrome()) { console.log('Chrome was not found. Set CHROME to its path.'); process.exit(2); }
  const unknown = parts.filter(p => !PARTS[p]);
  if (unknown.length) { console.log(`Unknown part: ${unknown.join(', ')}. Use boot, play or files.`); process.exit(2); }
  await Promise.all(parts.map(async part => {
    const { check, print } = reporter(part);
    let page;
    try {
      page = await openPage(pathToFileURL(path.join(root, 'index.html')).href);
      await page.go();
      await PARTS[part](page, check);
    } catch (e) {
      check(false, 'ran to the end', e.message);
    } finally {
      if (page) await page.close();
    }
    print();
  }));
  console.log(failed ? `\n${failed} check${failed > 1 ? 's' : ''} failed.` : '\nEverything passed.');
  process.exit(failed ? 1 : 0);
})();
