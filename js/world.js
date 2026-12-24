'use strict';
const World = (() => {
  const DX = [0, 1, 0, -1];
  const DY = [-1, 0, 1, 0];
  const FACING = ['north', 'east', 'south', 'west'];
  const WAYS = { forward: 0, right: 1, back: 2, left: 3 };
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

  function map() {
    return G ? WORLD.maps[G.map] : null;
  }

  function at(x, y) {
    if (!G) return '#';
    const mods = G.mods && G.mods[G.map];
    const key = x + ',' + y;
    if (mods && own(mods, key) && typeof mods[key] === 'string') return mods[key];
    const m = map(), row = m && m.grid && m.grid[y];
    return row && typeof row[x] === 'string' ? row[x] : '#';
  }

  function digit(letter) {
    return typeof letter === 'string' && /^[0-9]$/.test(letter);
  }

  function solid(x, y) {
    const letter = at(x, y);
    return typeof letter === 'string' && letter.length === 1 && ('#HBTFGS'.includes(letter) || digit(letter));
  }

  function opaque(x, y) {
    const letter = at(x, y);
    return typeof letter === 'string' && letter.length === 1 && ('#HBDLSG'.includes(letter) || digit(letter));
  }

  function dimensions(m) {
    const rows = m && Array.isArray(m.grid) ? m.grid : [];
    return { width: rows.length && typeof rows[0] === 'string' ? rows[0].length : 0, height: rows.length };
  }

  function seen(x, y) {
    if (!G || !G.seen || !G.seen[G.map]) return false;
    const m = map(), size = dimensions(m);
    if (x < 0 || y < 0 || x >= size.width || y >= size.height) return false;
    return !!G.seen[G.map][y * size.width + x];
  }

  function copy(value) {
    if (Array.isArray(value)) return value.map(copy);
    if (value && typeof value === 'object') {
      const out = {};
      for (const key of Object.keys(value)) out[key] = copy(value[key]);
      return out;
    }
    return value;
  }

  function event(x, y) {
    if (!G) return null;
    const letter = at(x, y), m = map();
    if (!/^[a-z]$/.test(letter) || !m || !m.ev || !m.ev[letter]) return null;
    if (G.flags && G.flags[G.map + ':' + letter]) return null;
    const out = copy(m.ev[letter]);
    out.letter = letter;
    return out;
  }

  function mark(x, y) {
    const m = map(), size = dimensions(m), list = G.seen[G.map];
    if (x < 0 || y < 0 || x >= size.width || y >= size.height) return;
    list[y * size.width + x] = 1;
  }

  function look() {
    if (!G) return;
    const m = map();
    if (!m) return;
    if (!G.seen) G.seen = {};
    const size = dimensions(m), length = size.width * size.height;
    if (!Array.isArray(G.seen[G.map]) || G.seen[G.map].length !== length) G.seen[G.map] = new Array(length).fill(0);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) mark(G.x + dx, G.y + dy);
    }
    const direction = ((G.dir % 4) + 4) % 4;
    /* Each of the three forward rays stops after marking an opaque square. */
    for (let side = -1; side <= 1; side++) {
      for (let distance = 1; distance <= 7; distance++) {
        const x = G.x + DX[direction] * distance - DY[direction] * side;
        const y = G.y + DY[direction] * distance + DX[direction] * side;
        mark(x, y);
        if (opaque(x, y)) break;
      }
    }
  }

  function turn(by) {
    if (!G) return;
    G.dir = (((G.dir + Number(by || 0)) % 4) + 4) % 4;
    look();
  }

  function wildLook() {
    if (typeof Wild !== 'undefined' && Wild && typeof Wild.look === 'function') {
      Wild.look();
      return true;
    }
    return false;
  }

  function go(id, x, y, dir) {
    if (!G) return;
    G.map = id;
    G.x = x;
    G.y = y;
    if (dir !== undefined) G.dir = ((Number(dir) % 4) + 4) % 4;
    if (!G.mods) G.mods = {};
    if (!G.flags) G.flags = {};
    const m = map();
    if (m && m.overland && wildLook()) return;
    look();
  }

  function leave() {
    const m = map();
    if (m && m.exit) go(...m.exit);
  }

  function change(x, y, letter) {
    if (!G.mods) G.mods = {};
    if (!G.mods[G.map]) G.mods[G.map] = {};
    G.mods[G.map][x + ',' + y] = letter;
  }

  function move(way) {
    if (!G) return { type: 'wall' };
    const m = map(), id = G.map;
    if (!m) return { type: 'wall' };
    const offset = own(WAYS, way) ? WAYS[way] : 0;
    const direction = ((G.dir + offset) % 4 + 4) % 4;
    const x = G.x + DX[direction], y = G.y + DY[direction], square = at(x, y);
    if (digit(square)) {
      if (offset !== 0) return { type: 'wall' };
      return { type: 'service', service: m.locs && m.locs[square] };
    }
    if (square === 'G') {
      if (offset !== 0) return { type: 'wall' };
      return { type: 'gate', to: m.exit };
    }
    if (square === 'L') return { type: 'locked', x, y, text: m.lockText };
    if (solid(x, y)) return { type: 'wall' };
    const encounter = event(x, y);
    if (encounter && encounter.t === 'enc') return { type: 'fight', letter: encounter.letter };
    G.x = x;
    G.y = y;
    G.time += 1;
    look();
    if (m.stairs && m.stairs[square]) {
      go(...m.stairs[square]);
      return { type: 'stairs', map: G.map };
    }
    const trapKey = 'trap:' + id + ':' + x + ',' + y, trap = m.traps && m.traps[x + ',' + y];
    if (trap && (!G.flags || !G.flags[trapKey])) {
      if (!G.flags) G.flags = {};
      G.flags[trapKey] = 'sprung';
      return { type: 'trap', trap };
    }
    const found = event(x, y);
    if (found && (found.t === 'chest' || found.t === 'text')) return { type: found.t, letter: found.letter };
    return { type: 'step' };
  }

  function answer(ok, why) {
    return { ok, why };
  }

  function best(heroes, skill) {
    let chosen = null, value = -Infinity;
    for (const hero of heroes) {
      const sheet = Rules.sheet(hero), score = skill === 'ol' ? sheet.skills && sheet.skills.ol : sheet.force;
      if (score === null || score === undefined || typeof score !== 'number') continue;
      if (score > value) {
        chosen = hero;
        value = score;
      }
    }
    return chosen ? { hero: chosen, value } : null;
  }

  function unlock(x, y, how) {
    if (!G || !map()) return answer(false, 'There is no locked door there.');
    if (at(x, y) !== 'L') return answer(false, 'There is no locked door there.');
    const m = map();
    if (how === 'key') {
      if (!m.keyItem) return answer(false, 'This door has no key.');
      if (!Game.has(m.keyItem)) return answer(false, 'The party does not carry the key for this door.');
      change(x, y, 'D');
      return answer(true, 'The key opens the door.');
    }
    if (how !== 'pick' && how !== 'force') return answer(false, 'That is not a way to open this door.');
    if (!G.flags) G.flags = {};
    G.time += 10;
    const heroes = Game.able();
    if (how === 'pick') {
      const choice = best(heroes.filter(hero => hero.cls === 'T'), 'ol');
      if (!choice) return answer(false, 'There is no able thief to pick this lock.');
      const hero = choice.hero, flag = 'pick:' + G.map + ':' + x + ',' + y + ':' + hero.id + ':' + hero.lvl;
      if (G.flags[flag]) return answer(false, hero.name + ' has already tried this lock at this level.');
      G.flags[flag] = true;
      if (Rules.d(100) > choice.value) return answer(false, hero.name + ' fails to pick the lock.');
      change(x, y, 'D');
      return answer(true, hero.name + ' picks the lock and opens the door.');
    }
    const choice = best(heroes, 'force');
    if (!choice) return answer(false, 'There is no able hero to force this door.');
    if (Rules.d(20) > choice.value) return answer(false, choice.hero.name + ' cannot force the door.');
    change(x, y, 'D');
    return answer(true, choice.hero.name + ' forces the door open.');
  }

  function search() {
    if (!G) return [];
    G.time += 10;
    const heroes = Game.able(), found = [];
    for (let direction = 0; direction < 4; direction++) {
      const x = G.x + DX[direction], y = G.y + DY[direction];
      if (at(x, y) !== 'S') continue;
      let open = false;
      for (const hero of heroes) {
        const roll = Rules.d(6), elf = hero.race === 'elf' || hero.race === 'halfelf' || hero.race === 'half-elf';
        if (roll === 1 || (elf && roll === 2)) open = true;
      }
      if (open) {
        change(x, y, 'D');
        found.push([x, y]);
      }
    }
    return found;
  }

  return { DX, DY, FACING, map, at, solid, opaque, seen, event, look, turn, go, leave, move, unlock, search };
})();
