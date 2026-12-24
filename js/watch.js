'use strict';

const Watch = (() => {
  const COMPANY_SIGHT = 9.5, BAND_SIGHT = 6.5, AMBUSH_SIGHT = 1.5;
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const copy = value => {
    if (Array.isArray(value)) return value.map(copy);
    if (value && typeof value === 'object') {
      const out = {};
      for (const key of Object.keys(value)) out[key] = copy(value[key]);
      return out;
    }
    return value;
  };

  function state() {
    if (typeof G === 'undefined' || !G) return null;
    if (!G.watch || typeof G.watch !== 'object' || Array.isArray(G.watch)) {
      G.watch = { visit: 0, map: null, bands: {}, known: {}, listens: {} };
    }
    const s = G.watch;
    if (!s.bands || typeof s.bands !== 'object') s.bands = {};
    if (!s.known || typeof s.known !== 'object') s.known = {};
    if (!s.listens || typeof s.listens !== 'object') s.listens = {};
    s.visit = Math.max(0, Math.floor(num(s.visit)));
    return s;
  }

  function mapId(id) {
    return id || (typeof G !== 'undefined' && G ? G.map : null);
  }

  function mapDef(id) {
    return typeof WORLD !== 'undefined' && WORLD && WORLD.maps ? WORLD.maps[mapId(id)] || null : null;
  }

  function letterAt(id, x, y) {
    const m = mapDef(id);
    if (!m || !Array.isArray(m.grid)) return '#';
    const mods = typeof G !== 'undefined' && G && G.mods ? G.mods[mapId(id)] : null;
    const changed = mods && mods[x + ',' + y];
    if (typeof changed === 'string') return changed;
    const row = m.grid[y];
    return row && typeof row[x] === 'string' ? row[x] : '#';
  }

  function opaqueAt(id, x, y) {
    const letter = letterAt(id, x, y);
    return typeof letter === 'string' && letter.length === 1 && ('#HBDLSG'.includes(letter) || /^[0-9]$/.test(letter));
  }

  function eventAt(id, letter) {
    const m = mapDef(id);
    if (!m || !m.ev || !own(m.ev, letter)) return null;
    const event = m.ev[letter];
    if (!event || event.t !== 'enc') return null;
    if (typeof G !== 'undefined' && G && G.flags && G.flags[mapId(id) + ':' + letter]) return null;
    return Object.assign(copy(event), { letter });
  }

  function location(id, letter) {
    const m = mapDef(id);
    if (!m || !Array.isArray(m.grid)) return null;
    for (let y = 0; y < m.grid.length; y++) {
      const row = String(m.grid[y] || '');
      for (let x = 0; x < row.length; x++) if (letterAt(id, x, y) === letter) return { x, y };
    }
    return null;
  }

  function infoOf(ref, id) {
    if (typeof ref === 'string') return { id: mapId(id), letter: ref };
    const letter = ref && ref.letter;
    return { id: mapId(ref && ref.map ? ref.map : id), letter };
  }

  function ensureVisit(id) {
    const s = state(), map = mapId(id);
    if (!s || !map) return null;
    if (s.map !== map) {
      s.map = map;
      s.visit += 1;
      s.bands[map] = {};
      s.listens[map] = {};
    }
    if (!s.bands[map] || typeof s.bands[map] !== 'object') s.bands[map] = {};
    if (!s.listens[map] || typeof s.listens[map] !== 'object') s.listens[map] = {};
    if (!s.known[map] || typeof s.known[map] !== 'object') s.known[map] = {};
    return s;
  }

  function rollGroups(groups) {
    const list = Array.isArray(groups) ? groups : [];
    return list.map(group => {
      if (!Array.isArray(group)) return [String(group && group[0] || ''), 0];
      const raw = group[1], count = typeof raw === 'number' ? raw : Rules.roll(raw);
      return [group[0], Math.max(0, Math.floor(num(count)))];
    });
  }

  function band(ref, id) {
    const info = infoOf(ref, id), map = info.id, letter = info.letter;
    const event = eventAt(map, letter);
    if (!event) return null;
    const s = ensureVisit(map);
    if (!s) return null;
    if (!s.bands[map][letter] || !Array.isArray(s.bands[map][letter].groups)) {
      s.bands[map][letter] = {
        groups: rollGroups(event.mons), seen: false, suppressed: false, creeping: false, engaged: false
      };
    }
    return s.bands[map][letter];
  }

  function visit(id) {
    const map = mapId(id), s = ensureVisit(map), m = mapDef(map);
    if (!s || !m) return null;
    const events = m.ev && typeof m.ev === 'object' ? m.ev : {};
    for (const letter of Object.keys(events)) {
      if (events[letter] && events[letter].t === 'enc' && eventAt(map, letter)) band(letter, map);
    }
    return s.visit;
  }

  function enter(id) {
    const s = state(), map = mapId(id);
    if (s && map) s.map = null;
    return visit(map);
  }

  function groups(ref, id) {
    const record = band(ref, id);
    return record ? copy(record.groups) : [];
  }

  function resolve(groupsValue, context) {
    if (context && context.letter) return groups(context.letter, context.map);
    return rollGroups(groupsValue);
  }

  function distance(id, event) {
    if (typeof G === 'undefined' || !G || mapId(id) !== G.map) return Infinity;
    const at = location(mapId(id), event.letter);
    if (!at) return Infinity;
    return Math.hypot(at.x - G.x, at.y - G.y);
  }

  /* Sampling the centre line also catches walls crossed at a corner. */
  function clearLine(id, ax, ay, bx, by) {
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 8));
    let lastX = ax, lastY = ay;
    for (let i = 1; i < steps; i++) {
      const x = Math.floor(ax + 0.5 + (bx - ax) * i / steps);
      const y = Math.floor(ay + 0.5 + (by - ay) * i / steps);
      if (x === lastX && y === lastY) continue;
      if ((x === ax && y === ay) || (x === bx && y === by)) {
        lastX = x;
        lastY = y;
        continue;
      }
      if (opaqueAt(id, x, y)) return false;
      lastX = x;
      lastY = y;
    }
    return true;
  }

  function lineToParty(id, event) {
    if (typeof G === 'undefined' || !G || mapId(id) !== G.map) return false;
    const at = location(mapId(id), event.letter);
    return !!at && clearLine(mapId(id), G.x, G.y, at.x, at.y);
  }

  function remember(event, id) {
    const s = ensureVisit(id);
    if (!s) return;
    s.known[id][event.letter] = true;
    const record = band(event, id);
    if (record) record.seen = true;
    const at = location(id, event.letter);
    if (at) markSeen(id, at.x, at.y);
  }

  function visible(ref, id) {
    const info = infoOf(ref, id), event = eventAt(info.id, info.letter);
    if (!event || event.hidden || distance(info.id, event) > COMPANY_SIGHT) return false;
    if (!lineToParty(info.id, event)) return false;
    remember(event, info.id);
    return true;
  }

  function notices(ref, id) {
    const info = infoOf(ref, id), event = eventAt(info.id, info.letter);
    if (!event) return false;
    const range = Math.max(BAND_SIGHT, num(event.sight, BAND_SIGHT));
    return distance(info.id, event) <= range && lineToParty(info.id, event);
  }

  function markSeen(id, x, y) {
    if (typeof G === 'undefined' || !G || mapId(id) !== G.map || !G.seen) return;
    const m = mapDef(id);
    if (!m || !Array.isArray(m.grid)) return;
    if (!Array.isArray(G.seen[mapId(id)]) || G.seen[mapId(id)].length !== m.grid.length * String(m.grid[0] || '').length) {
      G.seen[mapId(id)] = new Array(m.grid.length * String(m.grid[0] || '').length).fill(0);
    }
    const width = String(m.grid[0] || '').length;
    if (x >= 0 && y >= 0 && y < m.grid.length && x < width) G.seen[mapId(id)][y * width + x] = 1;
  }

  function remembered(ref, id) {
    const info = infoOf(ref, id), event = eventAt(info.id, info.letter), s = state();
    if (!event || event.hidden || !s) return false;
    return !!(s.known[info.id] && s.known[info.id][info.letter]);
  }

  function scan(id) {
    const map = mapId(id);
    visit(map);
    const s = state();
    if (!s) return [];
    const m = mapDef(map), events = m && m.ev ? m.ev : {}, found = [];
    for (const letter of Object.keys(events)) {
      const event = eventAt(map, letter);
      if (!event) continue;
      const record = band(letter, map);
      if (!record) continue;
      if (record.suppressed && !notices(event, map)) {
        record.suppressed = false;
        record.creeping = false;
      }
      if (!event.hidden && visible(event, map)) {
        record.seen = true;
        found.push(letter);
      }
    }
    return found;
  }

  function bestThief(skill) {
    if (typeof Game === 'undefined' || !Game || typeof Game.able !== 'function') return { hero: null, value: 0 };
    let chosen = null, value = -Infinity;
    for (const hero of Game.able()) {
      if (!hero || hero.cls !== 'T') continue;
      const skills = Rules.sheet(hero).skills, score = skills && skills[skill];
      if (typeof score !== 'number' || !Number.isFinite(score)) continue;
      if (score > value) {
        chosen = hero;
        value = score;
      }
    }
    return chosen ? { hero: chosen, value } : { hero: null, value: 0 };
  }

  function creep(ref, id) {
    const record = band(ref, id);
    if (!record) return { ok: false, hero: null, roll: 0, value: 0 };
    const best = bestThief('ms');
    if (!best.hero) {
      record.creeping = false;
      return { ok: false, hero: null, roll: 0, value: 0 };
    }
    const roll = Rules.d(100), ok = roll <= best.value;
    record.creeping = ok;
    return { ok, hero: best.hero, roll, value: best.value };
  }

  function fled(ref, id) {
    const record = band(ref, id);
    if (!record) return null;
    record.suppressed = true;
    record.creeping = false;
    record.engaged = false;
    return copy(record);
  }

  function say(text, kind = '') {
    if (typeof Game !== 'undefined' && Game && typeof Game.say === 'function') Game.say(text, kind);
  }

  function somethingBeyond(id, x, y, dx, dy) {
    const bx = x + dx, by = y + dy, m = mapDef(id);
    if (!m) return false;
    const ground = typeof G !== 'undefined' && G && G.ground && G.ground[mapId(id)] ?
      G.ground[mapId(id)][bx + ',' + by] : null;
    if (Array.isArray(ground) && ground.length) return true;
    const events = m.ev && typeof m.ev === 'object' ? m.ev : {};
    for (const letter of Object.keys(events)) {
      if (!eventAt(id, letter)) continue;
      const at = location(id, letter);
      if (!at) continue;
      const along = (at.x - x) * dx + (at.y - y) * dy;
      const across = Math.abs((at.x - x) * dy - (at.y - y) * dx);
      if (along > 0 && across <= 1.5) return true;
    }
    return false;
  }

  function listen(id) {
    const map = mapId(id), s = ensureVisit(map);
    if (!s || typeof G === 'undefined' || !G || map !== G.map) return [];
    const best = bestThief('hn');
    if (!best.hero) return [];
    const results = [], dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (const [dx, dy] of dirs) {
      const x = G.x + dx, y = G.y + dy, letter = letterAt(map, x, y);
      if (!['D', 'L', 'S'].includes(letter) || own(s.listens[map], x + ',' + y)) continue;
      const something = somethingBeyond(map, x, y, dx, dy);
      s.listens[map][x + ',' + y] = s.visit;
      const roll = Rules.d(100), heard = something && roll <= best.value;
      const result = { hero: best.hero, x, y, roll, value: best.value, something, heard };
      results.push(result);
      if (!something) continue;
      if (heard) say(best.hero.name + ' listens at the door and hears something there.', 'magic');
      else say(best.hero.name + ' listens at the door, but hears nothing.', '');
    }
    return results;
  }

  function touchAt(id, x, y) {
    const map = mapId(id), m = mapDef(map);
    if (!m || !m.ev) return null;
    const candidates = [];
    for (const letter of Object.keys(m.ev)) {
      const event = eventAt(map, letter);
      if (!event || !event.hidden) continue;
      const record = band(letter, map);
      if (!record || record.suppressed) continue;
      const at = location(map, letter);
      if (!at || Math.hypot(at.x - x, at.y - y) > AMBUSH_SIGHT || !clearLine(map, x, y, at.x, at.y)) continue;
      candidates.push({ letter, distance: Math.hypot(at.x - x, at.y - y) });
    }
    candidates.sort((a, b) => a.distance - b.distance || a.letter.localeCompare(b.letter));
    return candidates.length ? candidates[0].letter : null;
  }

  function touch(letter, id) {
    const map = mapId(id), m = mapDef(map);
    if (!m || !m.ev || !own(m.ev, letter)) return null;
    const treasure = m.ev[letter];
    if (!treasure || treasure.t !== 'chest' || (typeof G !== 'undefined' && G.flags && G.flags[map + ':' + letter])) return null;
    const at = location(map, letter);
    return at ? touchAt(map, at.x, at.y) : null;
  }

  function touchGround(id) {
    if (typeof G === 'undefined' || !G || mapId(id) !== G.map) return null;
    const ground = G.ground && G.ground[mapId(id)] && G.ground[mapId(id)][G.x + ',' + G.y];
    return Array.isArray(ground) && ground.length ? touchAt(mapId(id), G.x, G.y) : null;
  }

  function groupText(groupsValue) {
    const list = Array.isArray(groupsValue) ? groupsValue : [];
    if (!list.length) return 'Monsters appear.';
    return list.map(group => {
      const definition = typeof WORLD !== 'undefined' && WORLD.monsters ? WORLD.monsters[group[0]] : null;
      const name = definition && definition.name ? definition.name : String(group[0]);
      return name + ' × ' + String(group[1]);
    }).join('; ');
  }

  function defaultHooks(hooks) {
    const h = Object.assign({}, hooks || {});
    if (!h.ask && typeof Dialog !== 'undefined' && Dialog && typeof Dialog.ask === 'function') {
      h.ask = (title, text, buttons, fallback) => Dialog.ask(title, text, buttons).then(choice => {
        const match = buttons.find(entry => entry[0] === choice || entry[1] === choice);
        return match ? match[1] : (choice || fallback);
      });
    }
    if (!h.fight && typeof Play !== 'undefined' && Play && typeof Play.fight === 'function') {
      h.fight = (groupsValue, options, letter) => Play.fight(groupsValue, options, letter);
    }
    if (!h.preview && typeof Play !== 'undefined' && Play && typeof Play.fightPreview === 'function') {
      h.preview = groupsValue => Play.fightPreview(groupsValue);
    }
    return h;
  }

  function fightOptions(event, surprise, skipPreview) {
    const m = typeof World !== 'undefined' && World && typeof World.map === 'function' ? World.map() : null;
    return {
      arena: event.arena || (m && m.arena) || 'dungeon', surprise,
      skipPreview: !!skipPreview
    };
  }

  async function encounter(ref, hooks, options) {
    const info = infoOf(ref), event = eventAt(info.id, info.letter), opts = options || {};
    if (!event) return null;
    const record = band(event, info.id);
    if (!record || record.suppressed || record.engaged) return null;
    const h = defaultHooks(hooks), groupsValue = copy(record.groups);
    const first = !event.hidden && !opts.ambush && visible(event, info.id);
    if (!first) {
      record.engaged = false;
      if (event.hidden) say('Something hidden strikes from cover!', 'bad');
      else say('The band notices the company before it can be seen.', 'bad');
      const fightOptionsValue = fightOptions(event, 'foe', false);
      if (typeof h.fight !== 'function') return { type: 'fight', letter: info.letter, groups: groupsValue, options: fightOptionsValue };
      return h.fight(groupsValue, fightOptionsValue, info.letter);
    }
    record.engaged = true;
    const summary = event.text || 'The band has seen the company. ' + groupText(groupsValue);
    let content = summary;
    if (typeof h.preview === 'function') {
      const preview = h.preview(groupsValue);
      if (preview && typeof make === 'function') {
        const wrapper = make('div', '', { class: 'watch-encounter' });
        wrapper.append(make('p', summary), preview);
        content = wrapper;
      } else if (preview) content = preview;
    }
    const buttons = [['Attack', 'attack'], ['Creep closer', 'creep'], ['Back away', 'back']];
    let choice;
    try {
      if (typeof h.ask !== 'function') {
        record.engaged = false;
        return { type: 'choice', letter: info.letter, groups: groupsValue, event, buttons };
      }
      choice = await h.ask('Encounter', content, buttons, 'back');
    } catch (error) {
      record.engaged = false;
      throw error;
    }
    record.engaged = false;
    if (choice === 'attack' || choice === 'Attack') {
      record.creeping = false;
      say('You attack; the band is surprised.', 'good');
      const fightOptionsValue = fightOptions(event, 'party', true);
      if (typeof h.fight !== 'function') return { type: 'fight', letter: info.letter, groups: groupsValue, options: fightOptionsValue };
      return h.fight(groupsValue, fightOptionsValue, info.letter);
    }
    if (choice === 'creep' || choice === 'Creep closer') {
      const roll = creep(event, info.id);
      if (!roll.ok) {
        say((roll.hero ? roll.hero.name + ' is' : 'The company is') + ' noticed while creeping.', 'bad');
        const fightOptionsValue = fightOptions(event, 'foe', false);
        if (typeof h.fight !== 'function') return { type: 'fight', letter: info.letter, groups: groupsValue, options: fightOptionsValue };
        return h.fight(groupsValue, fightOptionsValue, info.letter);
      }
      say(roll.hero.name + ' creeps closer without being noticed.', 'good');
      return { result: 'crept', letter: info.letter, roll };
    }
    fled(event, info.id);
    say('The company backs away; the band does not follow.', '');
    return { result: 'backed', letter: info.letter };
  }

  async function afterStep(hooks) {
    const map = mapId(), s = scan(map);
    if (!s || typeof G === 'undefined' || !G || map !== G.map) return { handled: false };
    const heard = listen(map);
    if (typeof Game === 'undefined' || !Game || !Game.able().length) return { handled: false, listens: heard };
    const m = mapDef(map), events = m && m.ev ? m.ev : {}, candidates = [];
    let crept = false;
    for (const letter of Object.keys(events)) {
      const event = eventAt(map, letter);
      if (!event) continue;
      const record = band(letter, map);
      if (!record || record.suppressed || record.engaged) continue;
      const d = distance(map, event);
      if (record.creeping && !event.hidden) {
        if (!notices(event, map)) {
          record.creeping = false;
        } else {
          const roll = creep(event, map);
          if (roll.ok) {
            crept = true;
            say(roll.hero.name + ' creeps another step without being noticed.', 'good');
            continue;
          }
          record.creeping = false;
          candidates.push({ event, ambush: true, distance: d });
          continue;
        }
      }
      if (event.hidden) {
        if (d <= AMBUSH_SIGHT && lineToParty(map, event)) candidates.push({ event, ambush: true, distance: d });
      } else if (notices(event, map)) {
        candidates.push({ event, ambush: !visible(event, map), distance: d });
      }
    }
    if (!candidates.length) return { handled: crept, crept, listens: heard, seen: s };
    candidates.sort((a, b) => a.distance - b.distance || a.event.letter.localeCompare(b.event.letter));
    const chosen = candidates[0], outcome = await encounter(chosen.event, hooks, { ambush: chosen.ambush });
    return { handled: true, letter: chosen.event.letter, result: outcome, listens: heard, seen: s };
  }

  return {
    visit, enter, scan, groups, resolve, band, visible, remembered, notices, clearLine,
    creep, fled, listen, touch, touchGround, afterStep, encounter, state
  };
})();
