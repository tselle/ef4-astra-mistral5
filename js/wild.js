'use strict';
const Wild = (() => {
  const GROUND = {
    '.': { time: 1, danger: 0.05, arena: 'plains' },
    '=': { time: 0.5, danger: 0.035, arena: 'road' },
    '+': { time: 0.5, danger: 0.035, arena: 'road' },
    T: { time: 2, danger: 0.08, arena: 'forest' },
    n: { time: 2, danger: 0.07, arena: 'hills' },
    '%': { time: 3, danger: 0.09, arena: 'swamp' }
  };
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const no = why => ({ ok: false, why });
  const copy = value => {
    if (Array.isArray(value)) return value.map(copy);
    if (value && typeof value === 'object') {
      const out = {};
      for (const key of Object.keys(value)) out[key] = copy(value[key]);
      return out;
    }
    return value;
  };

  function map() {
    return G && own(WORLD.maps, G.map) ? WORLD.maps[G.map] : null;
  }

  function place(letter) {
    const m = map();
    return m && m.sites && typeof letter === 'string' && own(m.sites, letter) ? m.sites[letter] : null;
  }

  function at(x, y) {
    if (!G || !Number.isInteger(x) || !Number.isInteger(y)) return '^';
    const m = map();
    if (!m || !Array.isArray(m.grid) || y < 0 || y >= m.grid.length) return '^';
    const row = m.grid[y];
    if (typeof row !== 'string' || x < 0 || x >= row.length) return '^';
    let letter = row[x];
    const mods = G.mods && G.mods[G.map], key = x + ',' + y;
    if (mods && own(mods, key) && typeof mods[key] === 'string') letter = mods[key];
    return letter || '^';
  }

  function site(x, y) {
    const letter = at(x, y), s = place(letter);
    if (!s || letter === 'T' || !/^[A-Z]$/.test(letter)) return null;
    const out = copy(s);
    out.letter = letter;
    return out;
  }

  function night() {
    if (!G) return false;
    const time = ((num(G.time) % 1440) + 1440) % 1440;
    return time < 330 || time >= 1200;
  }

  function ground(letter) {
    return own(GROUND, letter) ? GROUND[letter] : GROUND['.'];
  }

  function minutes(x, y, diagonal) {
    const heroes = Game.able();
    const slowest = Math.min(...heroes.map(hero => Rules.sheet(hero).move));
    const terrain = ground(at(x, y));
    const tired = num(G.march) >= 600 ? 1.5 : 1;
    return Math.round(600 / (2 * slowest) * terrain.time * (diagonal ? 1.4 : 1) * tired);
  }

  function look() {
    if (!G) return;
    const m = map();
    if (!m || !Array.isArray(m.grid)) return;
    const rows = m.grid, width = rows.length && typeof rows[0] === 'string' ? rows[0].length : 0;
    const height = rows.length, length = width * height;
    if (!G.seen) G.seen = {};
    if (!Array.isArray(G.seen[G.map]) || G.seen[G.map].length !== length) G.seen[G.map] = new Array(length).fill(0);
    const seen = G.seen[G.map];
    const mark = (x, y) => {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      seen[y * width + x] = 1;
    };
    let radius = night() ? 2.2 : 4.2;
    const here = at(G.x, G.y);
    if (here === 'n') radius += 2;
    else if (here === 'T' || here === '%') radius -= 1.2;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const letter = at(x, y);
        if (letter === '=' || letter === '+' || Math.hypot(x - G.x, y - G.y) <= radius) mark(x, y);
      }
    }
  }

  function weighted(table, dark) {
    if (!Array.isArray(table)) return null;
    const eligible = table.filter(entry => entry && !(entry.night && !dark) && !(entry.day && dark));
    const total = eligible.reduce((sum, entry) => sum + Math.max(0, num(entry.w)), 0);
    if (total <= 0) return null;
    let roll = Rules.random() * total;
    for (const entry of eligible) {
      roll -= Math.max(0, num(entry.w));
      if (roll < 0) return entry;
    }
    return eligible[eligible.length - 1] || null;
  }

  function move(dx, dy) {
    if (!G || !map() || !Number.isInteger(dx) || !Number.isInteger(dy)) return { type: 'blocked' };
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (dx === 0 && dy === 0)) return { type: 'blocked' };
    const x = G.x + dx, y = G.y + dy, letter = at(x, y);
    if (letter === '^' || letter === '~') return { type: 'blocked' };
    const cost = minutes(x, y, dx !== 0 && dy !== 0), m = map();
    G.x = x;
    G.y = y;
    G.time = num(G.time) + cost;
    G.march = num(G.march) + cost;
    look();
    const here = site(x, y);
    if (here) return { type: 'site', letter: here.letter, minutes: cost };
    const terrain = ground(letter), dark = night();
    const rate = m.encRate === undefined ? 1 : num(m.encRate, 1);
    const chance = 1 - Math.pow(1 - terrain.danger * rate * (dark ? 1.5 : 1), cost / 60);
    if (Rules.random() < chance) {
      const encounterGround = letter === '+' ? '=' : own(GROUND, letter) ? letter : '.';
      const chosen = weighted(m.enc && m.enc[encounterGround], dark);
      if (chosen) {
        return {
          type: 'meet', minutes: cost, arena: terrain.arena, mons: chosen.mons,
          toll: !!chosen.toll, pass: !!chosen.pass
        };
      }
    }
    return { type: 'step', minutes: cost };
  }

  function key(letter) {
    return 'site:' + (G ? G.map : '') + ':' + letter;
  }

  function barred(letter) {
    const s = place(letter);
    if (!G || !s || !s.needQuest) return null;
    if (G.flags && G.flags['q:' + s.needQuest]) return null;
    return s.needText || 'That place is closed for now.';
  }

  function enter(letter) {
    if (!G) return no('There is no journey to enter.');
    const reason = barred(letter);
    if (reason) return no(reason);
    const s = place(letter);
    if (!s) return no('There is no such place.');
    if (s.home) {
      const mod = own(WORLD.modules, G.module) ? WORLD.modules[G.module] : null;
      const hub = mod && own(WORLD.maps, mod.hub) ? WORLD.maps[mod.hub] : null;
      if (!hub || !hub.start) return no('The way home is not open.');
      World.go(mod.hub, hub.start.x, hub.start.y, hub.start.dir);
      return { ok: true };
    }
    if (s.enter) {
      World.go(...s.enter);
      return { ok: true };
    }
    return no('There is no way into that place.');
  }

  function collect(letter) {
    const s = place(letter), reward = s && (s.fight || s.cache);
    if (!G || !reward) return { gold: 0, items: [] };
    if (!G.flags) G.flags = {};
    const finished = key(letter);
    if (G.flags[finished]) return { gold: 0, items: [] };
    G.flags[finished] = true;
    const gold = num(reward.gold);
    G.gold = num(G.gold) + gold;
    const items = [];
    for (const ref of reward.items || []) {
      const definition = item(ref), to = Game.give(ref);
      items.push({ name: definition ? definition.name : ref, to });
    }
    if (reward.quest) G.flags['q:' + reward.quest] = true;
    return { gold, items };
  }

  /* Older journeys used an array for the rumor count; saved journeys require an object. */
  const create = Game.create;
  Game.create = function(moduleId, records) {
    const game = create.call(Game, moduleId, records);
    if (game && Array.isArray(game.rumors)) game.rumors = Object.assign({}, game.rumors);
    return game;
  };

  return { GROUND, at, site, night, minutes, look, move, key, barred, enter, collect };
})();
