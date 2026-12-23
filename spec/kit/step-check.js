'use strict';
/* Emberfall kit: checks the files that hold no drawing, one step at a time, without a browser.

   Run it in the project folder:   node spec/kit/step-check.js rules
   Parts: rules  game  world  adventure  battle  spells  magic  wild  story
   Some parts can be narrowed:  magic:M3 checks wizard spells of level 3, magic:C1 priest spells of level 1,
   story:thornwick walks only that adventure and needs no wilderness.
   A long file may be split: js/battle-traits.js is loaded after js/battle.js. Files with "view" in the name draw and are left out.
   magic is for builds with all 74 spells; without being named it runs only when Spells.TABLE has more than 40.
   With no part named it runs every part whose file exists.

   It reads js/kit/*.js and the game files named in CONTRACT.md, and replaces Rules.random with dice it controls.
   Exit code 0 means every check passed. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = process.cwd();
const KIT = ['core-data', 'spell-data', 'exchange-check', 'exchange', 'saga'].map(n => `js/kit/${n}.js`);
const GAME = ['rules', 'game', 'world', 'adventure', 'battle', 'spells', 'wild'];
const WALK = ['rules', 'game', 'world'];
const NEEDS = { rules: ['rules'], game: ['rules', 'game'], world: WALK, adventure: [...WALK, 'adventure'], battle: [...WALK, 'battle'], spells: [...WALK, 'battle', 'spells'], magic: [...WALK, 'battle', 'spells'], wild: [...WALK, 'adventure', 'wild'], story: GAME };
const NAMES = { rules: 'Rules', game: 'Game', world: 'World', adventure: 'Adventure', battle: 'Battle', spells: 'Spells', wild: 'Wild' };

let failed = 0, passed = 0;
const text = v => { try { return typeof v === 'string' ? v : JSON.stringify(v); } catch (e) { return String(v); } };
const same = (a, b) => text(a) === text(b);
function check(good, what, got) {
  if (good) { passed++; return true; }
  failed++;
  console.log(`FAIL  ${what}${got === undefined ? '' : `\n      got ${String(text(got)).slice(0, 300)}`}`);
  return false;
}
const equal = (got, want, what) => check(same(got, want), `${what} is ${text(want)}`, got);

/* js/battle.js and its parts, such as js/battle-traits.js. A part called -common comes first. */
const first = file => file.replace('-common', '-');
function partsOf(name) {
  const more = fs.existsSync(path.join(root, 'js')) ? fs.readdirSync(path.join(root, 'js')).filter(f => f.startsWith(name + '-') && f.endsWith('.js') && !f.includes('view')).sort((a, b) => first(a) < first(b) ? -1 : 1) : [];
  return [`js/${name}.js`, ...more.map(f => `js/${f}`)];
}
/* A fresh copy of the game with an empty browser store. */
function boot() {
  const store = {};
  const localStorage = new Proxy({
    getItem: k => Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  }, { ownKeys: () => Object.keys(store), getOwnPropertyDescriptor: (t, k) => k in store ? { value: store[k], enumerable: true, configurable: true } : undefined, get: (t, k) => t[k] || store[k] });
  const context = vm.createContext({ console, localStorage, structuredClone, setTimeout, clearTimeout });
  const run = code => vm.runInContext(code, context);
  for (const file of KIT.concat(GAME.flatMap(partsOf))) {
    const full = path.join(root, file);
    if (!fs.existsSync(full)) {
      if (file.startsWith('js/kit/')) throw new Error(`${file} is missing. Copy it from spec/kit.`);
      continue;
    }
    vm.runInContext(fs.readFileSync(full, 'utf8'), context, { filename: file });
  }
  run('Exchange.install(SAGA_FILE, true)');
  const g = { run, store };
  for (const name of ['CORE', 'WORLD', 'Exchange', 'item', 'ExchangeCheck']) g[name] = run(name);
  for (const name of Object.values(NAMES)) g[name] = run(`typeof ${name} === 'undefined' ? undefined : ${name}`);
  Object.defineProperty(g, 'G', { get: () => run('G') });
  g.luck = v => { g.Rules.random = typeof v === 'function' ? v : () => v; };
  g.seed = n => { let a = n >>> 0; g.Rules.random = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  return g;
}
const LOW = 0, HIGH = 0.999999;
const kitFile = name => fs.readFileSync(path.join(__dirname, 'files', name), 'utf8');
/* A started game with the first `size` ready-made heroes. */
function started(module = 'thornwick', size = 6) {
  const g = boot();
  g.seed(7);
  g.Game.create(module);
  for (const h of g.G.roster.slice(0, size)) g.Game.join(h.id);
  if (g.World) g.World.look();
  return g;
}

/* ---------- walking and fighting through an adventure ---------- */
const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
/* The first step of a shortest way on this map to a square where goal(x, y) is true, or null. */
function way(g, goal, wild) {
  const start = [g.G.x, g.G.y], from = new Map([[start.join(), null]]), queue = [start];
  const dirs = wild ? [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]] : [[0, -1], [1, 0], [0, 1], [-1, 0]];
  while (queue.length) {
    const [x, y] = queue.shift();
    if (goal(x, y) && from.get([x, y].join())) {
      let at = [x, y];
      while (from.get(at.join()).join() !== start.join()) at = from.get(at.join());
      return [at[0] - start[0], at[1] - start[1]];
    }
    if (from.get([x, y].join()) && goal.stop && goal.stop(x, y)) continue;
    for (const [dx, dy] of dirs) {
      const n = [x + dx, y + dy];
      if (from.has(n.join())) continue;
      const open = wild ? !'^~'.includes(g.Wild.at(...n)) : !'#HBTF123456789G'.includes(g.World.at(...n)) || goal(...n);
      if (open) { from.set(n.join(), [x, y]); queue.push(n); }
    }
  }
  return null;
}
function fight(g, mons, options) {
  g.Battle.begin(mons, options || {});
  for (let i = 0; i < 6000 && !g.Battle.b.result; i++) { const f = g.Battle.now(); if (!f) break; g.Battle.auto(f); if (!g.Battle.b.result) g.Battle.next(); }
  return g.Battle.finish();
}
/* Walks to a square on this map, dealing with whatever happens on the way. Returns the last thing that happened. */
function walkTo(g, goal, wild) {
  const map = g.G.map;
  for (let i = 0; i < 900; i++) {
    const step = way(g, goal, wild);
    if (!step) return null;
    for (const h of g.G.roster) if (!h.dead) h.hp = h.maxhp;
    let r;
    if (wild) r = g.Wild.move(...step);
    else {
      const d = [0, 1, 2, 3].find(n => DX[n] === step[0] && DY[n] === step[1]);
      while (g.G.dir !== d) g.World.turn(1);
      const before = [g.G.x, g.G.y];
      r = g.World.move('forward');
      if (r.type === 'locked') {
        if (!g.World.unlock(r.x, r.y, 'key').ok) for (let n = 0; n < 200 && g.World.at(r.x, r.y) === 'L'; n++) g.World.unlock(r.x, r.y, 'force');
      } else if (r.type === 'wall' && g.World.at(before[0] + step[0], before[1] + step[1]) === 'S') for (let n = 0; n < 200 && g.World.at(before[0] + step[0], before[1] + step[1]) === 'S'; n++) g.World.search();
      else if (r.type === 'fight') {
        const e = g.World.map().ev[r.letter], end = fight(g, e.mons, { arena: e.arena });
        if (end.result !== 'win') return { type: 'lost', to: e.mons };
        g.Adventure.won(r.letter, end.slain);
      } else if (r.type === 'chest') g.Adventure.open(r.letter);
      else if (r.type === 'text') g.Adventure.collect(r.letter);
      else if (r.type === 'wall') return { type: 'stuck', at: before, to: step };
    }
    if (r.type === 'meet' && !r.pass) { const end = fight(g, r.mons, { arena: r.arena }); if (end.result !== 'win') return { type: 'lost', to: r.mons }; g.Adventure.won(null, end.slain); }
    if (g.G.map !== map || goal(g.G.x, g.G.y) || ['service', 'gate'].includes(r.type)) return r;
  }
  return { type: 'tired' };
}
/* Every way out of a map: [key, goal on this map, how to take it, map it leads to]. */
function exits(g, id) {
  const m = g.WORLD.maps[id], out = [];
  if (m.overland) {
    for (const c in m.sites) {
      const s = m.sites[c], to = s.home ? g.WORLD.modules[g.G.module].hub : s.enter && s.enter[0];
      if (to) out.push([c, (x, y) => g.Wild.at(x, y) === c, () => g.Wild.enter(c), to]);
    }
    return out;
  }
  for (const c in m.stairs || {}) out.push([c, (x, y) => g.World.at(x, y) === c, null, m.stairs[c][0]]);
  if (m.exit) out.push(['G', (x, y) => g.World.at(x, y) === 'G', () => g.World.leave(), m.exit[0]]);
  return out;
}
/* The next exit to take from this map toward a map, or null. barred: exits that turned us away. */
function route(g, target, barred) {
  const seen = new Set([g.G.map]), queue = [[g.G.map, null]];
  while (queue.length) {
    const [id, first] = queue.shift();
    if (id === target) return first;
    for (const e of exits(g, id)) if (!seen.has(e[3]) && !(barred || []).includes(id + e[0])) { seen.add(e[3]); queue.push([e[3], first || e]); }
  }
  return null;
}
function travelTo(g, target) {
  for (let i = 0; i < 12 && g.G.map !== target; i++) {
    const e = route(g, target);
    if (!e) return `no way from ${g.G.map} to ${target}`;
    const wild = !!g.World.map().overland, r = walkTo(g, e[1], wild), here = g.G.map;
    if (!r) return `cannot reach ${e[0]} on ${here}`;
    if (r.type === 'lost' || r.type === 'stuck' || r.type === 'tired') return `${r.type} on ${here}: ${text(r)}`;
    if (e[2] && g.G.map !== e[3]) { const went = e[2](); if (went && went.ok === false) return went.why; }
  }
  return g.G.map === target ? '' : `did not arrive at ${target}`;
}
/* Does every main commission of an adventure through the game's own functions. Returns '' or what went wrong. */
function playAdventure(g, module) {
  const m = g.WORLD.modules[module], hub = m.hub;
  const hall = () => {
    const doors = g.WORLD.maps[hub].locs, n = Object.keys(doors).find(k => doors[k] === 'hall');
    const way = travelTo(g, hub);
    if (way) return way;
    const r = walkTo(g, (x, y) => g.World.at(x, y) === n);
    return r && r.type === 'service' && r.service === 'hall' ? '' : `could not walk into the hall: ${text(r)}`;
  };
  let bad = hall();
  if (bad) return bad;
  g.Adventure.hall();
  for (const quest of m.quests) {
    if (g.G.quests[quest] !== 'taken') return `${quest} was not offered in the hall`;
    let done = false;
    for (const map of m.maps) {
      const def = g.WORLD.maps[map], q = g.WORLD.quests[quest];
      const holds = e => e && (e.quest === quest || q.needItem && (e.items || []).includes(q.needItem));
      const letter = def.overland ? Object.keys(def.sites).find(c => holds(def.sites[c].fight) || holds(def.sites[c].cache)) : Object.keys(def.ev || {}).find(c => holds(def.ev[c]));
      if (!letter) continue;
      bad = travelTo(g, map);
      if (bad) return `${quest}: ${bad}`;
      const spot = c => def.overland ? (x, y) => g.Wild.at(x, y) === c : (x, y) => g.World.at(x, y) === c;
      const guard = !def.overland && def.ev[letter].guard;
      if (guard) walkTo(g, spot(guard));
      const r = walkTo(g, spot(letter), def.overland);
      if (!r || r.type === 'lost' || r.type === 'stuck') return `${quest}: ${text(r)} on ${map}`;
      if (def.overland && !g.G.flags[g.Wild.key(letter)]) {
        const s = def.sites[letter];
        if (s.fight) { const end = fight(g, s.fight.mons, { arena: s.fight.arena }); if (end.result !== 'win') return `${quest}: lost at ${letter}`; g.Adventure.won(null, end.slain); }
        g.Wild.collect(letter);
      }
      done = true;
      break;
    }
    if (!done) return `${quest}: found nothing that completes it`;
    if (g.Adventure.state(quest) !== 'ready') return `${quest}: is "${g.Adventure.state(quest)}" after its deed, not "ready"`;
    bad = hall();
    if (bad) return bad;
    const pay = g.Adventure.hall();
    if (!pay.paid.includes(quest)) return `${quest}: the hall did not pay for it`;
  }
  return g.G.done.includes(module) ? '' : 'the adventure is not in G.done after its last commission';
}
/* A company strong enough that dice cannot spoil a walk-through. */
function giants(g) {
  g.G.roster.forEach(h => { h.lvl = 12; h.maxhp = h.hp = 390; h.str = 18; h.eq.melee = null; h.eq.shield = null; h.inv = []; });
  const blade = Object.keys(g.WORLD.items).find(k => /longsword1$/.test(k)) || 'silver_longsword';
  g.WORLD.items.test_blade = Object.assign({}, g.item(blade), { bonus: 5, silver: true, blunt: true });
  g.G.roster.forEach(h => { h.eq.melee = 'test_blade'; });
}

const PARTS = {
  rules(g) {
    const R = g.Rules, near = (a, b) => a.every((v, i) => v === b[i]);
    g.luck(LOW);
    equal([R.roll('2d4+1'), R.roll('1d6-1'), R.roll('5'), R.roll(7)], [3, 0, 5, 7], 'the lowest roll of 2d4+1, 1d6-1, "5" and 7');
    g.luck(HIGH);
    equal([R.roll('2d4+1'), R.roll('1d20'), R.d(6)], [9, 20, 6], 'the highest roll of 2d4+1, 1d20 and one d6');
    g.seed(1);
    const heroes = g.CORE.HEROES.map(g.Exchange.readyHero);
    /* name: ac, thac0, hit, dmg, attacks in two rounds, saves, move, slots */
    const want = {
      Aldric: [4, 20, 2, 3, 3, [14, 16, 15, 17, 17], 12, []], Seraphine: [4, 20, 0, 1, 2, [12, 14, 13, 15, 15], 12, []], Borin: [4, 20, 0, 0, 2, [10, 10, 13, 16, 11], 10, [3]],
      Lyra: [5, 20, 0, 1, 2, [14, 16, 15, 17, 17], 12, []], Pip: [4, 20, 0, 0, 2, [13, 10, 12, 16, 11], 10, []], Elowen: [7, 20, 0, 0, 2, [14, 11, 13, 15, 12], 12, [1]]
    };
    const compare = (h, w) => { const s = R.sheet(h), keys = ['ac', 'thac0', 'hit', 'dmg', 'attacks', 'saves', 'move', 'slots']; keys.forEach((k, i) => { if (w[i] !== null) equal(s[k], w[i], `${h.name}, level ${h.lvl}: ${k}`); }); };
    for (const h of heroes) compare(h, want[h.name.split(' ')[0]]);
    const shots = { Lyra: [1, 0, 4], Pip: [3, 0, 2], Elowen: [2, 0, 6], Borin: [0, 0, 2] };
    for (const h of heroes) { const w = shots[h.name.split(' ')[0]], m = R.sheet(h).missile; equal(m && [m.hit, m.dmg, m.attacks], w || null, `${h.name}: missile hit, dmg and attacks`); }
    const lyra = R.sheet(heroes[3]).missile;
    equal(lyra && lyra.range, [21, 42, 63], 'the long bow’s ranges in squares');
    equal(R.sheet(heroes[4]).skills, { ol: 45, ft: 32, ms: 44, hs: 43, hn: 23 }, 'Pip’s thief skills');
    check(R.sheet(heroes[0]).skills === null, 'a fighter has no thief skills (skills is null)');
    const vets = { roster: [] };
    g.Exchange.heroesIn(JSON.parse(kitFile('veterans.heroes.json')), vets, 'skip');
    const old = { Aldric: [-1, 12, 4, 5, 4, [7, 9, 8, 8, 10], 10, []], Seraphine: [1, 12, 1, 2, 3, [5, 7, 6, 6, 8], 10, [1]], Borin: [1, 16, 1, 1, 2, [7, 7, 10, 13, 8], 8, [6, 6, 4, 2, 1]], Lyra: [5, 12, 1, 2, 3, [8, 10, 9, 9, 11], 12, []], Pip: [3, 16, 1, 1, 2, [11, 6, 10, 14, 7], 10, []], Elowen: [2, 18, 0, 0, 2, [12, 8, 10, 12, 9], 12, [4, 3, 3, 2, 1]] };
    for (const h of vets.roster) compare(h, old[h.name.split(' ')[0]]);
    equal([R.hits(20, 0, 5, 14), R.hits(20, 0, 5, 15), R.hits(20, 9, 9, 1), R.hits(20, 0, -9, 20)], [false, true, false, true], 'Rules.hits for 14 and 15 against AC 5, a natural 1 and a natural 20');
    const [aldric, , borin, , pip, elowen] = heroes;
    const uses = [[elowen, 'longsword', false], [elowen, 'dagger', true], [elowen, 'chain', false], [borin, 'longsword', false], [borin, 'mace', true], [borin, 'halberd', false], [pip, 'longbow', false], [pip, 'leather', true], [pip, 'chain', false], [pip, 'shield', false], [aldric, 'halberd', true]];
    for (const [h, ref, yes] of uses) { const r = R.canUse(h, ref); check(r && r.ok === yes && (yes || !!r.why), `${h.name} ${yes ? 'can' : 'cannot'} use ${ref}${yes ? '' : ', with a reason in why'}`, r); }
    aldric.inv = ['halberd'];
    check(R.equip(aldric, 0).ok && aldric.eq.melee === 'halberd' && aldric.eq.shield === null && aldric.inv.includes('longsword') && aldric.inv.includes('shield'), 'taking a two-handed weapon puts the old weapon and the shield in the pack', [aldric.eq, aldric.inv]);
    check(R.equip(aldric, aldric.inv.indexOf('shield')).ok === false && aldric.inv.includes('shield'), 'a shield is refused while both hands hold a weapon');
    check(R.unequip(aldric, 'melee').ok && aldric.eq.melee === null && aldric.inv.includes('halberd'), 'unequip puts the item in the pack');
    equal([R.award(elowen, 100), R.award(borin, 101), R.award(aldric, 99999)], [110, 111, 3999], 'experience kept by Elowen (100 +10%), Borin (101 +10%, rounded down) and Aldric (99999, stopped one short of level 3)');
    check(R.canTrain(aldric) && !R.canTrain(elowen), 'Aldric can train now and Elowen cannot');
    g.luck(LOW);
    const before = aldric.maxhp;
    R.raise(aldric);
    equal([aldric.lvl, aldric.maxhp - before], [2, 3], 'Aldric’s new level and hit points gained on the lowest roll');
    aldric.lvl = 9;
    const nine = aldric.maxhp;
    R.raise(aldric);
    equal(aldric.maxhp - nine, 3, 'hit points a fighter gains at level 10');
    R.raise(elowen); R.raise(elowen);
    check(elowen.book.some(id => g.CORE.SPELLS[id].l === 2), 'a mage who reaches level 3 knows a level 2 spell', elowen.book);
    for (const h of vets.roster.concat(heroes)) {
      R.fillPrep(h);
      const slots = R.slots(h).map((n, i) => R.known(h).some(id => g.CORE.SPELLS[id].l === i + 1) ? n : 0), used = slots.map((n, i) => Object.keys(h.prep).filter(id => g.CORE.SPELLS[id].l === i + 1).reduce((a, id) => a + h.prep[id], 0));
      check(near(used, slots) && Object.keys(h.prep).every(id => R.known(h).includes(id)), `${h.name}, level ${h.lvl}: fillPrep fills every slot with known spells`, h.prep);
    }
  },

  game(g) {
    const M = g.Game;
    M.create('thornwick');
    equal([g.G.module, g.G.map, g.G.x, g.G.y, g.G.dir, g.G.time, g.G.gold, g.G.party.length, g.G.roster.length], ['thornwick', 'thornwick', 9, 13, 0, 480, 40, 0, 6], 'a new game: module, map, x, y, dir, time, gold, party and roster size');
    const ids = g.G.roster.map(h => h.id);
    check(M.join(ids[0]).ok && M.join(ids[0]).ok === false && g.G.party.length === 1, 'nobody can join twice', g.G.party);
    for (const id of ids.slice(1)) M.join(id);
    g.G.roster.push(Object.assign(JSON.parse(JSON.stringify(g.G.roster[0])), { id: 'seventh' }));
    check(M.join('seventh').ok === false && g.G.party.length === 6, 'a seventh hero is refused');
    M.leave('seventh');
    check(M.party().length === 6 && M.party()[0] === g.G.roster[0], 'party() gives the heroes themselves, in marching order');
    M.party()[1].hp = 0; M.party()[2].dead = true;
    equal(M.able().length, 4, 'heroes able to act when one is down and one is dead');
    equal([M.clock(480), M.clock(1440 + 65)], ['Day 1, 08:00', 'Day 2, 01:05'], 'clock(480) and clock(1505)');
    const who = M.give('p_heal');
    check(who === M.able()[0].name && M.has('p_heal'), 'give() puts an item in the first able hero’s pack and returns the name', who);
    g.G.flags['thorn_cellar:a'] = true;
    check(M.save('1').ok, 'saving works');
    const was = JSON.stringify(g.G);
    g.G.gold = 1; g.G.party.pop();
    check(M.load('1').ok && JSON.stringify(g.G) === was, 'loading brings back exactly the same journey');
    check(M.load('2').ok === false && JSON.stringify(g.G) === was, 'an empty slot is refused and changes nothing');
    g.store['emberfall.save.3'] = '{"broken":';
    check(M.load('3').ok === false, 'a damaged slot is refused');
    const slots = M.slots();
    check(slots.length === 4 && slots[0].slot === 'auto' && slots[0].meta === null && slots[1].meta && slots[1].meta.leader === 'Aldric Thorne' && slots[1].meta.ts > 0, 'slots() lists auto, 1, 2 and 3 with their meta, or null', slots);
    g.store['emberfall.save.2'] = JSON.stringify(Object.assign(JSON.parse(was), { map: 'gone/away', module: 'gone/away' }));
    const lost = M.load('2');
    check(lost.ok === false && !!lost.why && g.G.map === 'thornwick', 'a journey whose campaign is gone is refused with a reason', lost);
    M.create('coldharrow');
    check(g.G.roster.every(h => h.lvl === 3 && h.hp === h.maxhp), 'heroes are trained up to the adventure’s starting level', g.G.roster.map(h => h.lvl));
    M.create('thornwick', JSON.parse(kitFile('aldric.heroes.json')).heroes);
    equal(g.G.roster.map(h => h.name), ['Aldric Thorne'], 'the roster of a game created with given heroes');
  },

  world(g0) {
    const g = started(), W = g.World, base = g.run('JSON.stringify(WORLD.maps)');
    const at = () => [g.G.map, g.G.x, g.G.y, g.G.dir], put = (map, x, y, dir) => W.go(map, x, y, dir);
    equal(W.move('forward').type, 'step', 'the first step');
    equal(at().concat(g.G.time), ['thornwick', 9, 12, 0, 481], 'the place and time after one step north');
    W.turn(1);
    equal(at().concat(g.G.time), ['thornwick', 9, 12, 1, 481], 'the place and time after a right turn');
    W.move('back'); W.turn(-1);
    equal(at(), ['thornwick', 8, 12, 0], 'the place after a step back and a left turn');
    W.move('right');
    equal(at(), ['thornwick', 9, 12, 0], 'the place after a sidestep to the right');
    put('thornwick', 14, 6, 0);
    let r = W.move('forward');
    equal([r.type, r.service, g.G.y], ['service', 'hall', 6], 'walking into door 4');
    put('thornwick', 9, 13, 2);
    r = W.move('forward');
    check(r.type === 'gate' && g.G.map === 'thornwick' && g.G.y === 13, 'walking into the gate reports it and does not move', r);
    W.turn(2);
    equal(W.move('back').type, 'wall', 'backing into the gate');
    put('thornwick', 1, 1, 3);
    const t = g.G.time;
    check(W.move('forward').type === 'wall' && g.G.time === t && g.G.x === 1, 'a wall stops the party and takes no time');
    put('thornwick', 9, 2, 0);
    equal(W.move('forward').type, 'stairs', 'stepping on the stairs down');
    equal(at(), ['thorn_cellar', 10, 2, 2], 'the arrival in the cellar');
    W.turn(2);
    W.move('forward');
    equal(at(), ['thornwick', 9, 2, 2], 'the way back up');
    put('thorn_cellar', 10, 4, 2);
    r = W.move('forward');
    equal([r.type, r.trap], ['trap', 'pit'], 'the pit in the passage');
    W.move('back');
    equal(W.move('forward').type, 'step', 'the same pit a second time');
    put('thorn_cellar', 9, 8, 1);
    r = W.move('forward');
    check(r.type === 'fight' && r.letter === 'a' && g.G.x === 9, 'a band on its square is met without moving onto it', r);
    g.G.flags['thorn_cellar:a'] = true;
    equal(W.move('forward').type, 'step', 'the square of a beaten band');
    put('thorn_cellar', 13, 12, 1);
    r = W.move('forward');
    check(r.type === 'locked' && r.x === 14 && r.y === 12, 'the strongroom door is locked', r);
    check(W.unlock(14, 12, 'key').ok === false, 'there is no key yet');
    g.luck(HIGH);
    check(W.unlock(14, 12, 'pick').ok === false && W.unlock(14, 12, 'pick').ok === false && W.at(14, 12) === 'L', 'a bad roll does not pick the lock');
    g.luck(LOW);
    check(W.unlock(14, 12, 'pick').ok === false, 'the same thief cannot try again at the same level');
    g.Game.give('cellarKey');
    check(W.unlock(14, 12, 'key').ok && W.at(14, 12) === 'D', 'the key opens it, and the square becomes D');
    equal(W.move('forward').type, 'step', 'walking through the opened door');
    put('thorn_cellar', 6, 8, 1);
    equal(W.move('forward').type, 'wall', 'a secret door before it is found');
    const found = W.search();
    check(found.length === 1 && W.at(7, 8) === 'D', 'a good search finds it', found);
    check(g.run('JSON.stringify(WORLD.maps)') === base, 'the maps in WORLD never change; changes go to G.mods');
    check(W.seen(6, 8) && W.seen(7, 8) && !W.seen(19, 1), 'nearby squares are marked as seen and distant ones are not');
    check(Object.keys(JSON.parse(JSON.stringify(g.G)).seen).length >= 2, 'G.seen has an entry for each visited map');
  },

  adventure(g0) {
    const g = started(), A = g.Adventure, W = g.World;
    let h = A.hall();
    equal([h.paid, h.offered, h.finished], [[], ['thorn_kobolds', 'thorn_ring'], false], 'the first visit to the hall');
    equal([A.state('thorn_kobolds'), A.state('thorn_ring')], ['taken', 'taken'], 'the two commissions');
    W.go('thorn_cellar', 17, 4, 1);
    let r = A.open('h');
    check(r.ok === false && r.guard === 'e' && !g.G.flags['thorn_cellar:h'], 'a guarded chest cannot be opened', r);
    g.G.flags['thorn_cellar:e'] = true;
    const gold = g.G.gold;
    r = A.open('h');
    check(r.ok && r.gold === 22 && g.G.gold === gold + 22 && r.items.length === 1 && r.items[0].name === 'Antivenom' && !!r.items[0].to && !!r.text, 'a chest gives its gold and items and says who took them', r);
    check(A.open('h').ok === false && g.G.gold === gold + 22, 'a chest pays only once');
    const hp = g.Game.party().map(c => c.hp);
    g.luck(LOW);
    r = A.open('g');
    check(r.ok && r.hurt.length === 1 && g.Game.party().some((c, i) => c.hp < hp[i]), 'a chest trap hurts someone', r);
    equal(A.state('thorn_ring'), 'ready', 'the ring commission once the ring is in a pack');
    const purse = g.G.gold;
    h = A.hall();
    check(h.paid.includes('thorn_ring') && g.G.gold === purse + 50 && !g.Game.has('marrowRing'), 'the hall takes the ring and pays 50 gold', [h, g.G.gold - purse]);
    const xp = g.Game.party()[2].xp, rich = g.G.gold;
    g.luck(HIGH);
    const won = A.won('d', ['skarrik', 'kobold']);
    check(g.G.flags['thorn_cellar:d'] && g.G.flags['q:thorn_kobolds'] && won.gold >= 60 && g.G.gold === rich + won.gold && won.items.length === 1, 'winning a fight sets its flag and deed and pays its gold and items', won);
    check(g.Game.party()[2].xp > xp && g.G.bestiary.skarrik.slain === 1, 'the fight gives experience and is entered in the bestiary');
    h = A.hall();
    check(h.finished && g.G.done.includes('thornwick') && g.G.won === true, 'reporting the last main commission finishes the adventure', h);
    h = A.hall();
    equal([h.paid, h.finished], [[], false], 'one more visit pays nothing');
    g.G.gold = 100;
    const day = g.G.time;
    g.Game.party()[0].hp = 1; g.Game.party()[5].mem = {};
    check(A.inn().ok && g.G.gold === 94 && g.G.time > day && g.G.time % 1440 === 420 && g.Game.party()[0].hp === 4, 'a night at the inn costs 1 gold each, ends at 07:00 and heals 3', [g.G.gold, g.Game.clock(g.G.time), g.Game.party()[0].hp]);
    check(Object.values(g.Game.party()[5].mem).reduce((a, n) => a + n, 0) === 1, 'and makes spells ready again');
    g.G.gold = 0;
    check(A.inn().ok === false, 'without gold there is no bed');
    W.go('thornwick', 9, 13, 0);
    check(A.camp().ok === false, 'there is no camping in a safe town');
    const pip = g.Game.party()[4];
    g.G.gold = 100;
    pip.inv = ['gem_moon', 'dagger'];
    const stone = g.item('gem_moon').price;
    check(A.sell(pip, 0).ok && g.G.gold === 100 + stone && A.sell(pip, 0).ok && g.G.gold === 101 + stone && pip.inv.length === 0, 'gems sell at full price and gear at half', g.G.gold);
    pip.inv = ['cellarKey'];
    check(A.sell(pip, 0).ok === false && pip.inv.length === 1, 'quest items cannot be sold');
    check(A.buy(pip, 'dagger').ok && pip.inv.includes('dagger') && A.buy(pip, 'full').ok === false, 'buying takes gold, and is refused without enough');
    const store = A.stock('store'), armory = A.stock('armory');
    check(store.includes('dagger') && store.includes('p_heal') && !store.includes('plate') && armory.includes('chain') && !armory.includes('p_heal') && !armory.includes('full'), 'shops without a list of their own sell core goods of their kind', [store, armory]);
    const aldric = g.Game.party()[0];
    aldric.lvl = 1; aldric.xp = 2000; g.G.gold = 150;
    check(A.train(aldric).ok && aldric.lvl === 2 && g.G.gold === 50 && A.train(aldric).ok === false, 'training costs 100 gold a level and needs the experience', [aldric.lvl, g.G.gold]);
    g.seed(3);
    A.travel('coldharrow');
    check(g.G.module === 'coldharrow' && g.G.map === 'cold_town' && g.G.time % 1440 === 480 && g.Game.party().every(c => c.lvl >= 3) && g.G.flags['thorn_cellar:d'] && A.stock('armory').includes('longsword1'), 'traveling moves the company, trains it and keeps what was done', [g.G.map, g.Game.party().map(c => c.lvl)]);
  },

  battle(g0) {
    let g = started(), B = g.Battle;
    g.seed(5);
    B.begin([['rat', 4], ['kobold', '1d3+2']], { arena: 'dungeon' });
    let all = B.b.fighters;
    const foes = () => B.b.fighters.filter(f => f.side === 'foe');
    check(all.filter(f => f.side === 'party').length === 6 && foes().filter(f => f.monster === 'rat').length === 4 && foes().length >= 7 && foes().length <= 9, 'six heroes and all the monsters are on the field', all.map(f => f.name));
    check(new Set(all.map(f => f.x + ',' + f.y)).size === all.length && all.every(f => f.x >= 0 && f.x < 14 && f.y >= 0 && f.y < 10 && !B.b.blocks[f.x + ',' + f.y]), 'everyone has a square of their own, on the field and not on an obstacle');
    check(new Set(foes().map(f => f.name)).size === foes().length, 'monsters of one kind have different names', foes().map(f => f.name));
    check(foes().every(f => f.x > 6) && all.filter(f => f.side === 'party').every(f => f.x < 5), 'the company starts on the left and the monsters on the right');
    const now = B.now(), reach = B.reach(now), far = Object.keys(reach).length;
    check(far > 5 && Object.values(reach).every(c => c.cost <= now.steps) && !reach[now.x + ',' + now.y], 'reach() gives squares within the steps left', [far, now.steps]);
    const [goal] = Object.keys(reach).sort((a, b) => reach[b].cost - reach[a].cost), steps = now.steps;
    const walked = B.walk(now, ...goal.split(',').map(Number));
    check(walked.ok && now.x + ',' + now.y === goal && now.steps === steps - reach[goal].cost && walked.path.length > 1, 'walk() moves there and uses up steps', walked);
    const later = B.reach(now), beyond = [0, 5, 9].flatMap(y => [0, 6, 13].map(x => [x, y])).find(([x, y]) => B.free(x, y) && !later[x + ',' + y]);
    check(beyond && B.walk(now, ...beyond).ok === false && now.x + ',' + now.y === goal, 'walk() refuses a square out of reach', beyond);

    /* one hero beside one monster, everyone else far away */
    const duel = (monster, hero, change) => {
      g = started(); B = g.Battle; g.seed(2);
      if (change) change(g.Game.party()[hero]);
      B.begin([[monster, 1]], {});
      const f = B.b.fighters[hero], t = B.b.fighters.find(o => o.side === 'foe');
      B.b.blocks = {}; f.x = 7; f.y = 5; t.x = 8; t.y = 5; t.hp = t.maxhp = 99; f.swings = 5; f.shots = 0;
      return [f, t];
    };
    let [f, t] = duel('kobold', 0);
    g.luck(LOW);
    let r = B.attack(f, t);
    check(r.ok && r.how === 'melee' && r.roll === 1 && !r.hit && t.hp === 99 && f.swings === 4, 'a natural 1 misses', r);
    g.luck(HIGH);
    r = B.attack(f, t);
    check(r.hit && r.damage === 11 && t.hp === 88, 'a natural 20 with a long sword at +3 does 11 to a kobold', r);
    t.status.asleep = 5;
    g.luck(LOW);
    r = B.attack(f, t);
    check(r.hit && !t.status.asleep, 'a sleeper is always hit, and wakes', r);
    f.swings = 0;
    check(B.attack(f, t).ok === false && B.can(f, t).ok === false && !!B.can(f, t).why, 'no attack without attacks left, and a reason');
    f.x = 1; f.swings = 1;
    check(B.can(f, t).ok === false, 'a sword does not reach seven squares');
    [f, t] = duel('skeleton', 0);
    g.luck(HIGH);
    r = B.attack(f, t);
    equal(r.damage, 5, 'a long sword’s 11 on a skeleton');
    [f, t] = duel('skeleton', 2);
    g.luck(HIGH);
    equal(B.attack(f, t).damage, 7, 'a mace’s 7 on a skeleton');
    [f, t] = duel('gargoyle', 0);
    g.luck(HIGH);
    r = B.attack(f, t);
    check(r.damage === 0 && !!r.note && t.hp === 99, 'plain steel does nothing to a gargoyle, and the note says so', r);
    [f, t] = duel('gargoyle', 0, h => { h.eq.melee = 'longsword1'; });
    g.luck(HIGH);
    check(B.attack(f, t).damage > 0, 'an enchanted sword does');
    [f, t] = duel('goblin', 3);
    f.x = 2; f.shots = 2;
    g.luck(HIGH);
    r = B.attack(f, t);
    check(r.ok && r.how === 'missile' && r.damage === 8 && f.shots === 1, 'a long bow shoots six squares', r);
    B.b.blocks['5,5'] = 1;
    check(B.can(f, t).ok === false, 'an obstacle in the line stops the shot');
    B.b.blocks = {}; t.x = 3;
    f.swings = 0;
    check(B.can(f, t).ok === false, 'no shooting with a foe beside you');

    const results = {}, start = Date.now();
    for (let n = 1; n <= 60; n++) {
      g = started(); g.seed(n);
      const end = fight(g, [['kobold', '1d4+2'], ['rat', '1d3']], { surprise: [null, 'party', 'foe'][n % 3] });
      results[end.result] = (results[end.result] || 0) + 1;
      if (!check(['win', 'lose', 'fled'].includes(end.result), `battle ${n} comes to an end`, end)) break;
      const b = g.Battle.b, wounds = g.Game.party().every(h => { const o = b.fighters.find(q => q.hero === h.id); return h.dead ? h.hp <= 0 : h.hp === Math.max(end.result === 'win' ? 0 : -9, o.hp); });
      if (!check(wounds, `after battle ${n} the heroes carry their wounds`, g.Game.party().map(h => [h.name, h.hp, h.dead]))) break;
      if (end.result === 'win' && !check(end.slain.length + b.fighters.filter(q => q.side === 'foe' && q.left).length === b.fighters.filter(q => q.side === 'foe').length, `battle ${n} counts the slain`, end.slain)) break;
    }
    check(results.win > 40, 'the six ready-made heroes win most small fights', results);
    check(Date.now() - start < 20000, 'sixty battles take less than 20 seconds');
    g = started(); g.seed(4);
    g.Battle.begin([['rat', 3]], { surprise: 'foe' });
    check(g.Battle.b.round === 1 && g.Battle.b.order.every(q => q.side === 'foe'), 'a surprised company misses the first round', g.Battle.b.order.map(q => q.name));
  },

  spells(g0) {
    const field = (caster, spell, monsters, lvl) => {
      const g = started(); g.seed(9);
      const h = g.Game.party()[caster];
      h.lvl = lvl || h.lvl;
      h.mem = { [spell]: 2 };
      g.Battle.begin(monsters, {});
      const f = g.Battle.b.fighters[caster], foes = g.Battle.b.fighters.filter(o => o.side === 'foe');
      g.Battle.b.blocks = {};
      f.acted = false;
      foes.forEach((t, i) => { t.x = 10; t.y = 3 + i; t.hp = t.maxhp = 60; });
      f.x = 5; f.y = 4;
      g.luck(LOW);
      return { g, h, f, foes, S: g.Spells };
    };
    const known = Object.keys(field(5, 'sleep', [['rat', 1]]).S.TABLE);
    check(known.length >= 24, 'Spells.TABLE has the 24 spells of the step', known.length);
    let { h, f, foes, S, g } = field(5, 'magicmissile', [['kobold', 3]], 5), r;
    r = S.cast(f, 'magicmissile', foes[0].x, foes[0].y);
    check(r.ok && foes[0].hp === 54 && foes[1].hp === 60 && h.mem.magicmissile === 1, 'magic missile at level 5: three darts, 6 harm on the lowest roll, one copy used', [r, foes[0].hp, h.mem]);
    check(S.cast(f, 'magicmissile', foes[0].x, foes[0].y).ok === false && h.mem.magicmissile === 1, 'only one spell a turn');
    ({ h, f, foes, S } = field(5, 'magicmissile', [['kobold', 1]]));
    check(S.cast(f, 'magicmissile', 0, 0).ok === false && h.mem.magicmissile === 2, 'aiming at an empty square costs nothing');
    check(S.cast(f, 'fireball', foes[0].x, foes[0].y).ok === false, 'a spell that is not ready cannot be cast');
    ({ h, f, foes, S } = field(5, 'fireball', [['kobold', 3]], 6));
    r = S.cast(f, 'fireball', 10, 4);
    check(r.ok && foes.every(t => t.hp === 54), 'a level 6 fireball does 6 to all three on the lowest roll', foes.map(t => t.hp));
    ({ h, f, foes, S, g } = field(5, 'fireball', [['kobold', 1]], 6));
    foes[0].x = 7; foes[0].y = 4;
    r = S.cast(f, 'fireball', 7, 4);
    check(f.hp < f.maxhp, 'a fireball too close burns the caster as well', f.hp);
    ({ h, f, foes, S, g } = field(5, 'sleep', [['kobold', 2], ['skeleton', 1]]));
    g.luck(HIGH);
    r = S.cast(f, 'sleep', 10, 4);
    check(r.ok && foes[0].status.asleep && foes[1].status.asleep && !foes[2].status.asleep, 'sleep takes kobolds and leaves the skeleton', foes.map(t => t.status));
    ({ h, f, foes, S, g } = field(2, 'curelight', [['rat', 1]]));
    const aldric = g.Battle.b.fighters[0];
    aldric.x = 5; aldric.y = 5; aldric.hp = 5;
    r = S.cast(f, 'curelight', 5, 5);
    check(r.ok && aldric.hp === 6, 'cure light wounds heals 1 on the lowest roll', aldric.hp);
    ({ h, f, foes, S, g } = field(2, 'curelight', [['rat', 1]]));
    g.Battle.b.fighters[0].x = 12;
    check(S.cast(f, 'curelight', 12, g.Battle.b.fighters[0].y).ok === false, 'a healing touch does not reach across the field');
    ({ h, f, foes, S } = field(5, 'lightning', [['kobold', 3]], 6));
    foes.forEach((t, i) => { t.x = 7 + i; t.y = 4; });
    r = S.cast(f, 'lightning', 7, 4);
    check(r.ok && foes.every(t => t.hp < 60), 'a lightning bolt goes through a row', foes.map(t => t.hp));
    ({ h, f, foes, S } = field(2, 'holdpersonc', [['brigand', 1]], 5));
    r = S.cast(f, 'holdpersonc', 10, 3);
    check(r.ok && foes[0].status.held > 0, 'hold person holds a brigand who fails the save', foes[0].status);
    ({ h, f, foes, S, g } = field(2, 'curelight', [['rat', 1]]));
    const pip = g.Game.party()[4];
    pip.hp = 1;
    check(S.camp(h, 'curelight', pip).ok && pip.hp === 2 && h.mem.curelight === 1, 'cures also work outside battle');
    h.mem.raisedead = 1; pip.dead = true; pip.hp = -10;
    check(S.camp(h, 'raisedead', pip).ok && !pip.dead && pip.hp === 1, 'raise dead brings a companion back with 1 hit point');
    h.mem.bless = 1;
    check(S.camp(h, 'bless', pip).ok === false && h.mem.bless === 1, 'a battle spell is refused in camp and not used up');
    g = started(); g.seed(3);
    giants(g);
    const end = fight(g, [['adept', 2], ['malvek', 1]]);
    check(end.result === 'win', 'a battle against spell casters comes to an end', end);
  },

  magic(g0, only) {
    const signatures = new Map(), all = Object.keys(g0.CORE.SPELLS).filter(id => !only || g0.CORE.SPELLS[id].c + g0.CORE.SPELLS[id].l === only);
    if (!check(all.length > 0, `there are spells of the kind ${only}`)) return;
    const missing = all.filter(id => !g0.Spells.TABLE[id]);
    check(!missing.length, 'Spells.TABLE has every spell of CORE.SPELLS', missing);
    for (const id of all.filter(k => g0.Spells.TABLE[k])) {
      const s = g0.CORE.SPELLS[id];
      const trial = luck => {
        const g = started(); g.seed(9);
        const h = g.Game.party()[s.c === 'M' ? 5 : 2];
        h.lvl = 18; h.mem = { [id]: 1 };
        g.Battle.begin([[id === 'dispelevil' ? 'zombie' : 'brigand', 3]], {});
        const b = g.Battle.b, f = b.fighters.find(o => o.hero === h.id), friend = b.fighters[0], foes = b.fighters.filter(o => o.side === 'foe');
        b.blocks = {}; f.x = 5; f.y = 4; f.acted = false; f.hp = f.maxhp = 40;
        b.fighters.filter(o => o.side === 'party' && o !== f && o !== friend).forEach((o, i) => { o.x = i; o.y = 9; });
        friend.x = 5; friend.y = 5; friend.hp = 5;
        const near = ['enemy', 'area'].includes(s.tgt) ? Math.max(1, Math.min(5, s.range)) : 1;
        foes.forEach((t, i) => { t.x = 5 + near + (s.tgt === 'line' ? i : 0); t.y = s.tgt === 'line' ? 4 : 4 - i; t.hp = t.maxhp = 60; });
        if (s.tgt === 'cone') foes.forEach((t, i) => { t.x = 6 + (i > 0 ? 1 : 0); t.y = 4 + (i === 2 ? 1 : 0); });
        if (/^dispelc?$/.test(id)) foes.forEach(t => { t.status.bless = 9; t.status.haste = 9; });
        if (['cureblind', 'removepara', 'heal', 'neutralize', 'slowpoison'].includes(id)) { Object.assign(friend.status, { blind: 9, held: 9, slow: 9 }); friend.poisoned = true; }
        const picture = () => JSON.stringify([b.fighters.map(o => [o.hp, o.ac, !!o.dead, !!o.left, o.status, !!o.poisoned, o.hero ? g.Game.hero(o.hero).fx : 0]), Object.keys(b).filter(k => !['fighters', 'order', 'turn', 'round', 'result'].includes(k)).map(k => b[k])]);
        const before = picture(), others = JSON.stringify(b.fighters.filter(o => o.side === 'party' && o !== f).map(o => o.hp));
        g.luck(luck);
        const at = { ally: [5, 5], self: [5, 4], party: [5, 4] }[s.tgt] || [foes[0].x, foes[0].y], answer = g.Spells.cast(f, id, ...at);
        return { answer, before, after: picture(), mem: h.mem[id] || 0, hurtFriend: JSON.stringify(b.fighters.filter(o => o.side === 'party' && o !== f).map(o => o.hp)) !== others };
      };
      const low = trial(LOW);
      if (['explore', 'corpse'].includes(s.tgt)) { check(low.answer.ok === false && low.mem === 1, `${id} is refused in battle and not used up`, low.answer); continue; }
      if (!check(low.answer.ok === true, `${id} can be cast`, low.answer)) continue;
      check(low.before !== low.after, `${id} changes something`, s.desc);
      check(low.mem === 0, `${id} uses up its copy`);
      if (s.tgt === 'enemy') check(!low.hurtFriend, `${id} touches only its target`);
      const high = trial(HIGH), key = low.after + high.after;
      signatures.set(key, (signatures.get(key) || []).concat(id));
    }
    const doubles = [...signatures.values()].filter(v => v.length > 1).map(v => v.filter(id => !['holdpersonc', 'dispelc'].includes(id))).filter(v => v.length > 1);
    const spare = doubles.reduce((n, v) => n + v.length - 1, 0);
    check(spare <= 5, 'different spells have different effects (at most five may match another)', `${spare}: ${JSON.stringify(doubles)}`);
  },

  wild(g0) {
    const g = started(), W = g.Wild;
    g.World.go('thornwick', 9, 13, 2);
    g.World.leave();
    equal([g.G.map, g.G.x, g.G.y], ['thorn_wild', 13, 3], 'the way out of the gate');
    g.luck(HIGH);
    let t = g.G.time;
    let r = W.move(0, 1);
    equal([r.type, g.G.time - t, g.G.y], ['step', 15, 4], 'one mile of road with a dwarf along');
    t = g.G.time;
    r = W.move(1, 0);
    equal([r.type, g.G.time - t], ['step', 30], 'one mile of grass');
    t = g.G.time;
    W.move(1, 1);
    equal(g.G.time - t, 42, 'one mile of grass on the diagonal');
    g.G.march = 600; t = g.G.time;
    W.move(-1, 0);
    equal(g.G.time - t, 45, 'one mile of grass when weary');
    const river = [];
    g.World.map().grid.forEach((row, y) => [...row].forEach((c, x) => { if (c === '~' && '.nT'.includes(row[x - 1])) river.push([x - 1, y]); }));
    [g.G.x, g.G.y] = river[0]; t = g.G.time;
    check(W.move(1, 0).type === 'blocked' && g.G.time === t && g.G.x === river[0][0], 'the river stops the company and takes no time');
    const spot = c => { let at; g.World.map().grid.forEach((row, y) => { if (row.includes(c)) at = [row.indexOf(c), y]; }); return at; };
    const [vx, vy] = spot('V');
    g.G.x = vx; g.G.y = vy + 1;
    r = W.move(0, -1);
    equal([r.type, r.letter], ['site', 'V'], 'stepping onto the village');
    check(W.enter('V').ok && g.G.map === 'thornwick' && g.G.x === 9, 'the village can be entered');
    g.World.leave();
    [g.G.x, g.G.y] = spot('D');
    const gold = g.G.gold, got = W.collect('D');
    check(got.gold === 20 && got.items.length === 2 && g.G.gold === gold + 20 && W.collect('D').gold === 0, 'a lair pays once', got);
    check(W.enter('D').ok === false, 'there is no way into a wolf den');
    g.luck(LOW);
    g.G.x = 13; g.G.y = 4; g.G.march = 0;
    r = W.move(0, 1);
    check(r.type === 'meet' && Array.isArray(r.mons) && !!r.arena, 'bad luck on the road is a meeting', r);
    g.Game.create('ravenmoor');
    for (const h of g.G.roster) g.Game.join(h.id);
    g.World.go('rav_wild', 1, 1);
    const gated = Object.keys(g.World.map().sites).find(c => g.World.map().sites[c].needQuest);
    const quest = g.World.map().sites[gated].needQuest;
    check(W.enter(gated).ok === false && !!W.enter(gated).why && g.G.map === 'rav_wild', 'a barred place says why', W.enter(gated));
    g.G.flags['q:' + quest] = true;
    check(W.enter(gated).ok && g.G.map !== 'rav_wild', 'and opens after its deed');
  },

  story(g0, only) {
    const saga = ['thornwick', 'hollow', 'coldharrow', 'ravenmoor'];
    if (only && !check(saga.includes(only), `${only} is an adventure of the saga`)) return;
    for (const module of only ? [only] : saga) {
      const g = started(module);
      giants(g);
      const bad = playAdventure(g, module);
      check(!bad, `${module} can be played from the first visit to the hall to the last`, bad);
    }
    if (only) return;
    const g = boot();
    const toll = g.run(`ExchangeCheck.inspect(${JSON.stringify(kitFile('toll-house.campaign.json'))})`);
    g.Exchange.campaignIn(toll.data, 'skip');
    g.seed(11);
    g.Game.create('toll-house/tollhouse');
    for (const h of g.G.roster) g.Game.join(h.id);
    giants(g);
    const bad = playAdventure(g, 'toll-house/tollhouse');
    check(!bad, 'the imported Toll-House can be played to its end', bad);
    const save = g.Exchange.saveOut(g.G);
    const other = boot(), seen = other.run(`ExchangeCheck.inspect(${JSON.stringify(JSON.stringify(save))})`);
    check(seen.ok, 'the finished journey exports as a valid save', seen.errors);
    const back = seen.ok && other.Exchange.saveIn(seen.data);
    check(back && back.ok && same(back.game, JSON.parse(JSON.stringify(g.G))), 'and opens in a browser that never saw the campaign', back && back.errors);
  }
};

const asked = process.argv.slice(2), unknown = asked.filter(p => !PARTS[p.split(':')[0]] || p.includes(':') && !/^(magic|story):/.test(p));
if (unknown.length) { console.log(`Unknown part: ${unknown.join(', ')}. Parts: ${Object.keys(PARTS).join(' ')}`); process.exit(2); }
const has = n => fs.existsSync(path.join(root, 'js', n + '.js'));
const many = () => { try { return Object.keys(boot().Spells.TABLE).length > 40; } catch (e) { return false; } };
const parts = asked.length ? asked : Object.keys(PARTS).filter(p => NEEDS[p].every(has) && (p !== 'magic' || many()));
if (!parts.length) { console.log('There is nothing to check yet. Run this in the project folder.'); process.exit(2); }
for (const part of parts) {
  const [name, only] = part.split(':'), needs = part === 'story:thornwick' ? NEEDS.story.filter(n => n !== 'wild') : NEEDS[name];
  const missing = needs.filter(n => !has(n));
  if (missing.length) { check(false, `${part}: needs ${missing.map(n => `js/${n}.js`).join(', ')}`); continue; }
  const before = [passed, failed];
  try {
    const g = boot(), gone = needs.filter(n => !g[NAMES[n]]);
    if (gone.length) throw new Error(`js/${gone[0]}.js does not define ${NAMES[gone[0]]}`);
    PARTS[name](g, only);
  } catch (e) {
    const where = /(js\/[\w/-]+\.js:\d+)/.exec(e.stack || '');
    check(false, `${part} stopped: ${e.message}${where ? ` at ${where[1]}` : ''}${/document|window/.test(e.message) ? ' (this file must not touch the page)' : ''}`);
  }
  console.log(`${failed === before[1] ? 'pass' : 'FAIL'}  ${part}: ${passed - before[0]} checks passed${failed > before[1] ? `, ${failed - before[1]} failed` : ''}`);
}
process.exit(failed ? 1 : 0);
