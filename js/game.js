'use strict';
let G = null;
const Game = (() => {
  const SLOTS = ['auto', '1', '2', '3'];
  const key = slot => 'emberfall.save.' + slot;
  const yes = () => ({ ok: true });
  const no = why => ({ ok: false, why });
  const own = (table, id) => typeof id === 'string' && Object.prototype.hasOwnProperty.call(table, id);

  function hero(id) {
    if (!G || !Array.isArray(G.roster)) return null;
    return G.roster.find(h => h.id === id) || null;
  }

  function party() {
    if (!G || !Array.isArray(G.party)) return [];
    return G.party.map(id => hero(id)).filter(h => h !== null);
  }

  function able() {
    return party().filter(h => !h.dead && h.hp > 0);
  }

  function prepare(hero) {
    const level = WORLD.modules[G.module].lvl;
    while (!hero.dead && hero.lvl < level) {
      const before = hero.lvl;
      Rules.raise(hero);
      if (hero.lvl === before) break;
    }
    Rules.fillPrep(hero);
    Rules.ready(hero);
    hero.hp = hero.dead ? -10 : hero.maxhp;
    if (hero.dead) hero.dead = true;
    return hero;
  }

  function create(moduleId, records) {
    const mod = WORLD.modules[moduleId], map = WORLD.maps[mod.hub], start = map.start;
    let source = records;
    if (source && !Array.isArray(source) && Array.isArray(source.heroes)) source = source.heroes;
    if (source === undefined || source === null || !Array.isArray(source)) source = CORE.HEROES;
    G = {
      v: 3,
      module: moduleId,
      done: [],
      won: false,
      roster: [],
      party: [],
      gold: mod.gold,
      time: 480,
      march: 0,
      map: mod.hub,
      x: start.x,
      y: start.y,
      dir: start.dir,
      flags: {},
      mods: {},
      seen: {},
      quests: {},
      ground: {},
      journal: [],
      bestiary: {},
      rumors: [],
      defs: { items: {} }
    };
    G.roster = source.map(record => Exchange.readyHero(record));
    for (const h of G.roster) prepare(h);
    return G;
  }

  function join(id) {
    if (!G || !hero(id)) return no('That hero is not in the roster.');
    if (!Array.isArray(G.party)) G.party = [];
    if (G.party.includes(id)) return no('That hero is already in the party.');
    if (G.party.length >= 6) return no('The party already has six heroes.');
    G.party.push(id);
    return yes();
  }

  function leave(id) {
    if (!G || !Array.isArray(G.party)) return no('There is no party.');
    const at = G.party.indexOf(id);
    if (at >= 0) G.party.splice(at, 1);
    return yes();
  }

  function give(ref) {
    const carrier = able().find(h => {
      if (!Array.isArray(h.inv)) h.inv = [];
      return h.inv.length < 20;
    });
    if (carrier) {
      carrier.inv.push(ref);
      return carrier.name;
    }
    if (!G.ground[G.map]) G.ground[G.map] = {};
    const square = G.x + ',' + G.y;
    if (!Array.isArray(G.ground[G.map][square])) G.ground[G.map][square] = [];
    G.ground[G.map][square].push(ref);
    return 'the ground';
  }

  function has(ref) {
    return party().some(h => Array.isArray(h.inv) && h.inv.includes(ref));
  }

  function say(text, kind = '') {
    Game.lines.push({ text, kind });
    if (Game.lines.length > 250) Game.lines.splice(0, Game.lines.length - 250);
  }

  function note(text) {
    if (!Array.isArray(G.journal)) G.journal = [];
    const duplicate = G.journal.some(entry => entry.module === G.module && entry.text === text);
    if (!duplicate) G.journal.push({ module: G.module, time: G.time, text });
  }

  function clock(minutes) {
    const day = 1 + Math.floor(minutes / 1440);
    const hour = Math.floor((minutes % 1440) / 60);
    const minute = minutes % 60;
    return 'Day ' + day + ', ' + String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
  }

  function save(slot) {
    const marching = party(), company = marching.length ? marching : (G.roster || []);
    const leader = company[0];
    const total = company.reduce((sum, h) => sum + Number(h.lvl || 0), 0);
    G.meta = {
      leader: leader ? leader.name : '',
      where: WORLD.maps[G.map] ? WORLD.maps[G.map].name : G.map,
      when: clock(G.time),
      saved: new Date().toLocaleString(),
      ts: Date.now(),
      mod: WORLD.modules[G.module] ? WORLD.modules[G.module].name : G.module,
      lvl: company.length ? total / company.length : 0
    };
    try {
      localStorage.setItem(key(slot), JSON.stringify(G));
      return yes();
    } catch (e) {
      return no('The browser could not save this journey; storage may be full.');
    }
  }

  function read(slot) {
    try {
      const text = localStorage.getItem(key(slot));
      if (!text) return null;
      const data = JSON.parse(text);
      return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
    } catch (e) {
      return null;
    }
  }

  function slots() {
    return SLOTS.map(slot => {
      const data = read(slot);
      return { slot, meta: data && data.meta ? data.meta : null };
    });
  }

  function load(slot) {
    const data = read(slot);
    if (!data) return no('That save slot is empty or damaged.');
    if (!own(WORLD.modules, data.module)) return no('This journey belongs to an adventure that is not available.');
    if (!own(WORLD.maps, data.map)) return no('This journey is on a map that is not available.');
    G = data;
    Exchange.restoreDefs(G);
    return yes();
  }

  return { lines: [], create, prepare, hero, party, able, join, leave, give, has, say, note, clock, save, read, slots, load };
})();
