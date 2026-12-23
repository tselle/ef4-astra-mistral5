'use strict';
/* Emberfall kit: checks generated adventures. Run it in the project folder:   node spec/kit/content-check.js [bands] [only]

   It expects js/generate.js with   Generate.bands()   returning five campaign files, band-1 to band-5, in the shapes of
   EXCHANGE.md. Parts of it may be in files such as js/generate-creatures-1.js, which are loaded after it. The file may use the kit (CORE, ExchangeCheck, SAGA_FILE) and must not touch the page.
   It looks for real differences, not only for numbers: a copy under another name does not count.
   Name a number, such as 1, to check only the first bands while you are building. "3 only" checks just the third.
   Exit code 0 means every check passed. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = process.cwd(), single = process.argv[3] === 'only' ? Number(process.argv[2]) : 0, wanted = single ? 1 : Number(process.argv[2] || 5);
const LEVELS = [[1, 4], [5, 8], [9, 12], [13, 16], [17, 20]], FLOORS = [1, 1, 1, 1, 2, 2, 2, 3, 3, 5];
let failed = 0;
function check(good, what, got) {
  if (!good) failed++;
  console.log(`${good ? 'pass' : 'FAIL'}  ${what}${good || got === undefined ? '' : `\n      ${typeof got === 'string' ? got : JSON.stringify(got).slice(0, 400)}`}`);
}
function make() {
  const context = vm.createContext({ console, structuredClone, performance });
  for (const file of ['js/kit/core-data.js', 'js/kit/spell-data.js', 'js/kit/exchange-check.js', 'js/kit/saga.js', 'js/generate.js', ...fs.readdirSync(path.join(root, 'js')).filter(f => /^generate-.*\.js$/.test(f)).sort().map(f => `js/${f}`)]) {
    const full = path.join(root, file);
    if (!fs.existsSync(full)) { console.log(`${file} is missing.`); process.exit(2); }
    vm.runInContext(fs.readFileSync(full, 'utf8'), context, { filename: file });
  }
  const run = code => vm.runInContext(code, context);
  return { run, text: run('JSON.stringify(Generate.bands())') };
}

const started = Date.now(), first = make(), took = Date.now() - started;
check(took < 5000, 'all bands are made in less than 5 seconds', `${took} ms`);
check(make().text === first.text, 'two runs give exactly the same adventures');
const bands = single ? JSON.parse(first.text).filter(f => f.id === `band-${single}`) : JSON.parse(first.text).slice(0, wanted);
check(bands.length === wanted, single ? `there is a band-${single}` : `there are ${wanted} bands`, bands.length);

const maps = new Map(), towns = new Map(), leaders = new Map(), monsters = new Map(), names = new Map(), texts = new Map(), count = { modules: 0, maps: 0, floors: 0, fights: 0, chests: 0, events: 0 };
const canonical = first.run('ExchangeCheck.canonical'), owners = new Map(), clashes = [];
const saga = first.run('SAGA_FILE');
for (const [kind, list] of [['monsters', saga.defs.monsters], ['items', saga.defs.items], ['maps', saga.maps], ['quests', saga.quests], ['modules', saga.modules]]) for (const id in list) owners.set(kind + ' ' + id, canonical(list[id]));
const add = (map, key, who) => map.set(key, (map.get(key) || []).concat(who));
bands.forEach((file, i) => {
  const b = single ? single - 1 : i;
  const seen = first.run(`ExchangeCheck.inspect(${JSON.stringify(JSON.stringify(file))})`), label = `band ${b + 1}`;
  check(seen.ok, `${label} passes the file check`, seen.errors.slice(0, 5).join('\n      '));
  if (!seen.ok) return;
  check(file.id === `band-${b + 1}`, `${label} is called band-${b + 1}`, file.id);
  const all = file.order.map(id => file.modules[id]);
  check(all.length === 10, `${label} has ten adventures`, all.length);
  check(all.every(m => m.lvl === LEVELS[b][0] && m.levels[1] <= LEVELS[b][1]), `${label} is for levels ${LEVELS[b].join(' to ')}`, all.map(m => m.levels));
  const floors = all.map(m => m.maps.filter(id => file.maps[id].lvl).length);
  check(JSON.stringify(floors) === JSON.stringify(FLOORS), `${label} has four small, three medium, two large and one huge adventure (dungeon floors ${FLOORS.join(' ')})`, floors);
  for (const [kind, list] of [['monsters', (file.defs || {}).monsters], ['items', (file.defs || {}).items], ['maps', file.maps], ['quests', file.quests], ['modules', file.modules]]) {
    for (const id in list || {}) {
      const key = kind + ' ' + id, body = canonical(list[id]);
      if (owners.has(key) && owners.get(key) !== body) clashes.push(`${label}: ${key}`);
      owners.set(key, body);
    }
  }
  file.order.forEach(id => {
    const m = file.modules[id];
    count.modules++;
    add(names, m.name, id);
    add(names, m.names.place, id);
    if (!m.maps.some(i => file.maps[i].overland)) check(false, `${id} has a wilderness region`);
    if (!m.side.length) check(false, `${id} has a side commission`);
  });
  for (const id in file.maps) {
    const map = file.maps[id];
    count.maps++;
    if (map.lvl) count.floors++;
    add(map.safe ? towns : maps, map.grid.join('\n'), `${file.id}/${id}`);
    for (const letter in map.ev || {}) {
      const e = map.ev[letter];
      count.events++;
      if (e.t === 'enc') count.fights++;
      if (e.t === 'chest') count.chests++;
      add(texts, e.text, `${id}.${letter}`);
    }
  }
  for (const id in (file.defs || {}).monsters) {
    const { name, lore, fig, xp, gold, leader, ...body } = file.defs.monsters[id];
    if (leader) add(leaders, name, `${file.id}/${id}`);
    else add(monsters, canonical(body), name);
  }
});

const repeats = map => [...map.values()].filter(v => new Set(v).size > 1).sort((a, b) => b.length - a.length);
const copies = repeats(maps), twins = repeats(monsters), sameName = repeats(names);
const often = [...texts.values()].sort((a, b) => b.length - a.length)[0] || [], town = [...towns.values()].sort((a, b) => b.length - a.length)[0] || [];
check(!clashes.length, 'no ID stands for two different things in the saga and the bands', clashes.slice(0, 5));
check(!copies.length, 'every dungeon floor and wilderness is different', copies.slice(0, 3));
check(town.length <= 3, 'no town layout is used more than three times', town);
check(monsters.size >= 20 * wanted, `at least ${20 * wanted} ordinary monsters differ in their numbers, not only in their names`, monsters.size);
check(twins.length <= monsters.size * 0.02, 'monsters with different names also have different numbers', twins.slice(0, 6));
check(leaders.size >= 10 * wanted && !repeats(leaders).length, `at least ${10 * wanted} leaders, each with a name of their own`, repeats(leaders).length ? repeats(leaders).slice(0, 4) : leaders.size);
check(!sameName.length, 'no two adventures share a title or a town', sameName.slice(0, 5));
check(texts.size >= 30 * wanted, `at least ${30 * wanted} different texts for fights and finds`, texts.size);
check(often.length <= Math.max(4, count.events * 0.08), 'no single text is used for more than 8% of them', `${often.length} times: ${often[0]}`);
check(count.fights >= 4 * count.floors, 'there are at least four set fights to a dungeon floor on average', count);
check(count.chests >= 2 * count.floors, 'and at least two chests', count);
console.log(`\n${count.modules} adventures, ${count.maps} maps, ${count.floors} dungeon floors, ${count.fights} set fights, ${count.chests} chests, ${monsters.size} different monsters`);
console.log(failed ? `${failed} checks failed.` : 'Everything passed.');
process.exit(failed ? 1 : 0);
