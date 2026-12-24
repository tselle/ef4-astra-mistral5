'use strict';
Generate.populate = (() => {
  const TRAPS = ['pit', 'spear', 'dart', 'blade', 'stones', 'rune', 'gas'];
  const ROOM_PLACES = [
    'north passage', 'east store', 'south gallery', 'west cell',
    'lower hall', 'upper vault', 'hidden alcove', 'guarded chamber'
  ];
  const ROOMS = [
    'flooded store room', 'collapsed archive', 'candlelit cell', 'broken chapel',
    'old counting room', 'root-filled tunnel', 'dusty vestry', 'sunken workshop',
    'narrow guardroom', 'collapsed stair', 'damp larder', 'sealed niche',
    'ruined scriptorium', 'black-water cistern', 'abandoned barracks', 'buried cache'
  ];
  const WALLS = {
    vermin: 'stone', fungus: 'brick', beasts: 'stone', bandits: 'brick',
    goblinoid: 'cave', swamp: 'mine', lycanthrope: 'cave', undead: 'crypt',
    menagerie: 'keep', wizard: 'keep', frozen: 'stone', giants: 'barrow',
    demons: 'burnt', dragon: 'barrow', elemental: 'cave', underdark: 'mine',
    devils: 'burnt'
  };
  const FLOORS = {
    vermin: 'flagstone', fungus: 'dirt', beasts: 'dirt', bandits: 'cobble',
    goblinoid: 'dirt', swamp: 'ash', lycanthrope: 'dirt', undead: 'flagstone',
    menagerie: 'cobble', wizard: 'flagstone', frozen: 'flagstone', giants: 'ash',
    demons: 'ash', dragon: 'flagstone', elemental: 'ash', underdark: 'dirt',
    devils: 'ash'
  };
  const DANGER = {
    poison: 0.45, paralyze: 0.7, drain: 0.8, weaken: 0.6, petrify: 0.65,
    rust: 0.45, regen: 0.5, magicResist: 0.35, need: 0.55, half: 0.45,
    breath: 1.2, gaze: 0.8, undead: 0.35, fear: 0.3, aura: 0.3,
    fly: 0.2, web: 0.25, grab: 0.25, hug: 0.25, swallow: 0.6,
    charge: 0.2, blink: 0.3, invisible: 0.3, ambush: 0.25, slow: 0.15,
    still: 0.15, slowTouch: 0.2
  };

  function number(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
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

  function diceAverage(value) {
    const match = /^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/i.exec(String(value).trim());
    if (!match) return Math.max(0, number(value, 0));
    const modifier = Number(match[4] || 0) * (match[3] === '-' ? -1 : 1);
    return Number(match[1]) * (Number(match[2]) + 1) / 2 + modifier;
  }

  function rollDice(value, random) {
    const match = /^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/i.exec(String(value).trim());
    if (!match) return number(value, 1);
    let total = Number(match[4] || 0) * (match[3] === '-' ? -1 : 1);
    for (let i = 0; i < Number(match[1]); i++) total += 1 + Math.floor(random() * Number(match[2]));
    return total;
  }

  /* Threat is both a budget unit and a weight: HD, attacks and danger all count. */
  function threat(monster) {
    let value = Math.max(0.25, number(monster.hd, 1));
    const attacks = Array.isArray(monster.atk) ? monster.atk : [];
    value += attacks.length * 0.12;
    for (const attack of attacks) value += Math.max(0, diceAverage(attack) - 1) * 0.06;
    if (monster.ranged) value += 0.25 + diceAverage(monster.ranged.dmg) * 0.08;
    if (monster.cast && monster.cast.list) {
      value += 0.4 + Object.keys(monster.cast.list).length * 0.15 + number(monster.cast.lvl, 1) * 0.02;
    }
    const traits = monster.traits || {};
    for (const key of Object.keys(DANGER)) {
      if (!traits[key]) continue;
      const amount = typeof traits[key] === 'number' ? Math.max(0.5, Math.min(2, traits[key])) : 1;
      value += DANGER[key] * amount;
    }
    return Math.max(0.2, value);
  }

  function weightedPick(list, weight, random) {
    let total = 0;
    for (const entry of list) total += Math.max(0, number(weight(entry), 0));
    if (total <= 0) return list[Math.floor(random() * list.length)];
    let roll = random() * total;
    for (const entry of list) {
      roll -= Math.max(0, number(weight(entry), 0));
      if (roll < 0) return entry;
    }
    return list[list.length - 1];
  }

  function poolFor(file, o) {
    const table = Generate.pools[o.t] && Generate.pools[o.t][o.theme];
    const result = [], seen = new Set();
    for (const id of table || []) {
      const monster = file.defs.monsters[id];
      if (monster && !seen.has(id)) {
        result.push({ id, m: monster });
        seen.add(id);
      }
    }
    if (!result.length) {
      for (const id of Object.keys(file.defs.monsters)) {
        const monster = file.defs.monsters[id];
        if (monster && !monster.leader && !seen.has(id)) {
          result.push({ id, m: monster });
          seen.add(id);
        }
      }
    }
    if (!result.length) throw new Error('Generate.populate needs a theme monster pool.');
    return result;
  }

  /* Enumerate small groups, then choose among the closest to the fight budget. */
  function makeGroup(pool, budget, random, maxTotal) {
    const kinds = pool.map(entry => ({ id: entry.id, m: entry.m, unit: threat(entry.m) }));
    const limit = Math.max(1, Math.min(10, maxTotal));
    const options = [];
    for (let i = 0; i < kinds.length; i++) {
      for (let n = 1; n <= limit; n++) {
        options.push({ mons: [[kinds[i].id, n]], cost: kinds[i].unit * n, threat: kinds[i].unit * n });
      }
    }
    for (let i = 0; i < kinds.length; i++) {
      for (let j = i + 1; j < kinds.length; j++) {
        for (let a = 1; a < limit; a++) {
          for (let b = 1; a + b <= limit; b++) {
            const cost = kinds[i].unit * a + kinds[j].unit * b;
            options.push({ mons: [[kinds[i].id, a], [kinds[j].id, b]], cost, threat: cost });
          }
        }
      }
    }
    options.sort((a, b) => Math.abs(a.cost - budget) - Math.abs(b.cost - budget) || a.cost - b.cost);
    const shortlist = options.slice(0, Math.min(14, options.length));
    return weightedPick(shortlist, option => 1 + option.threat / Math.max(1, budget), random);
  }

  function roomName(story, o, depth, mapName, letter) {
    const index = 'abcdefgh'.indexOf(letter);
    const base = ROOMS[(Number(o.i) * 3 + depth * 5 + index * 3) % ROOMS.length];
    return mapName + ' — ' + base + ', ' + ROOM_PLACES[index];
  }

  function foeNames(mons, file) {
    return mons.map(group => {
      const monster = file.defs.monsters[group[0]];
      const name = monster && monster.name ? monster.name : group[0];
      return name + (Number(group[1]) > 1 ? ' (' + group[1] + ')' : '');
    }).join(', ');
  }

  function itemNames(items, file) {
    return items.map(ref => {
      const definition = CORE.ITEMS[ref] || file.defs.items[ref];
      return definition && definition.name ? definition.name : ref;
    }).join(', ');
  }

  function encounterText(story, room, mons, file, proseIndex) {
    const prose = story.fights[proseIndex % story.fights.length];
    return prose + ' At ' + room + ', ' + foeNames(mons, file) + ' fill the chamber.';
  }

  function leaderText(story, room, mons, file, leader, proseIndex) {
    const prose = story.fights[proseIndex % story.fights.length];
    const guards = foeNames(mons.slice(1), file);
    return prose + ' At ' + room + ', ' + leader.name + ' commands ' + guards + '. ' + leader.lore;
  }

  function chestText(story, room, items, file, proseIndex, trap, guardName) {
    const prose = story.finds[proseIndex % story.finds.length];
    let text = prose + ' At ' + room + ', the cache holds ' + itemNames(items, file) + '.';
    if (guardName) text += ' The guard is ' + guardName + '.';
    if (trap) text += ' A wire runs beneath the lid.';
    return text;
  }

  function makeLeader(file, o, depth, story, who, pool, random) {
    const huge = number(o.size, 1) === 4 || number(o.floors, 1) === 5;
    const ordinal = depth - 1 - (huge ? 1 : 0);
    const count = Math.max(1, story.leaders.length);
    const index = Math.min(pool.length - 1, Math.floor((ordinal + 1) * pool.length / count));
    const source = pool[Math.max(0, index)] || pool[pool.length - 1];
    const id = o.id + '_leader' + depth;
    const monster = copy(source.m);
    monster.name = who.name;
    monster.lore = who.lore;
    monster.hp = Math.max(1, Math.min(9999, Math.round(rollDice(source.m.hp, random))));
    monster.ml = Math.max(16, Math.min(20, Math.round(number(source.m.ml, 16))));
    monster.xp = number(source.m.xp, 0) * 2;
    monster.leader = true;
    file.defs.monsters[id] = monster;
    return { id, m: monster };
  }

  function mainQuest(o, depth, story, who, mapName, room) {
    const level = Math.max(1, number(o.level, 1));
    const style = (depth + Number(o.i)) % 3;
    let offer;
    if (style === 0) {
      offer = story.giver + ' of ' + story.place + ' asks you to stop ' + who.name + '. ' + who.lore;
    } else if (style === 1) {
      offer = story.intro + ' ' + story.giver + ' specifically names ' + who.name + '. ' + who.lore;
    } else {
      offer = story.place + ' needs ' + who.name + ' dealt with in ' + story.dungeon + '. ' + who.lore;
    }
    return {
      name: who.name,
      goal: 'Stop ' + who.name + ': ' + who.lore + ' Clear ' + mapName + ' for ' + story.place + '.',
      lead: 'The trail leads to ' + room + ' in ' + story.dungeon + '.',
      offer,
      done: story.giver + ' records the fall of ' + who.name + ' in ' + mapName + '. ' +
        story.place + ' can begin to recover from ' + story.name + '.',
      gold: Math.round(60 + level * 30 + depth * 20),
      xp: Math.round(100 + level * 80 + depth * 50)
    };
  }

  function fitName(value) {
    const text = String(value || 'Commission');
    return text.length <= 80 ? text : text.slice(0, 77) + '...';
  }

  function makeSideQuest(file, o, depth, story, mapName, room) {
    const itemId = o.id + '_side' + depth;
    const base = story.relic || story.name + ' keepsake';
    const itemName = fitName((depth === 1 ? '' : 'Depth ' + depth + ' — ') + base);
    const qid = o.id + '_s' + depth;
    const who = story.leaders[0];
    const description = story.finds[0] + ' Recovered from ' + mapName + '.';
    file.defs.items[itemId] = { name: itemName, t: 'q', price: 0, desc: description };
    file.quests[qid] = {
      name: itemName,
      side: true,
      needItem: itemId,
      goal: 'Recover ' + itemName + ' from ' + mapName + ' and bring it to ' + story.giver + '.',
      lead: 'The guarded chest at ' + room + ' in ' + story.dungeon + ' holds the trail.',
      offer: story.giver + ' of ' + story.place + ' asks for ' + itemName + '. ' +
        (who ? who.name + ' is connected to this cache; ' + who.lore : '') + ' ' + story.finds[0],
      done: story.giver + ' receives ' + itemName + ' from ' + story.place + '. ' + description,
      gold: Math.round(30 + number(o.level, 1) * 15 + depth * 10),
      xp: Math.round(60 + number(o.level, 1) * 40 + depth * 20)
    };
    return { qid, itemId, itemName };
  }

  function coreTreasure(o, depth, count, random) {
    const level = Math.max(1, number(o.level, 1));
    const ceiling = 30 + level * 20 + depth * 55;
    let candidates = Object.keys(CORE.ITEMS).filter(id => {
      const price = number(CORE.ITEMS[id].price, 0);
      return price <= ceiling && price < 2000;
    });
    const result = [];
    while (result.length < count && candidates.length) {
      const chosen = weightedPick(candidates, id => {
        return 1 + number(CORE.ITEMS[id].price, 0) / 80 + depth * 0.12;
      }, random);
      result.push(chosen);
      candidates = candidates.filter(id => id !== chosen);
    }
    if (!result.length) result.push('p_heal');
    return result;
  }

  function chestGold(o, depth, letter, random) {
    const bonus = letter === 'h' ? 30 : letter === 'g' ? 8 : 0;
    const base = 12 + number(o.level, 1) * 5 + depth * 14 + bonus;
    return Math.max(1, Math.round(base * (0.75 + random() * 0.5)));
  }

  function makeWander(pool, budget, depth, random) {
    const mobile = pool.filter(entry => !(entry.m.traits && entry.m.traits.still));
    if (!mobile.length) throw new Error('Generate.populate needs a mobile wandering monster.');
    const weak = mobile.slice(0, Math.max(1, Math.ceil(mobile.length / 2)));
    const table = [];
    for (let i = 0; i < 5; i++) {
      const group = makeGroup(weak, Math.max(0.4, budget * 0.28), random, 4);
      table.push({ w: Math.max(1, Math.min(100, Math.round(group.threat))), mons: group.mons });
    }
    return { p: Math.min(0.08, 0.01 + depth * 0.002), table };
  }

  return function (file, o, d) {
    const depth = Math.max(1, Math.floor(Number(d) || 1));
    const story = Generate.stories[o.t][o.i - 1];
    const pool = poolFor(file, o);
    const random = Generate.rng((number(o.seed, 0) + depth * 1009 + 7919) >>> 0);
    const huge = number(o.size, 1) === 4 || number(o.floors, 1) === 5;
    const level = Math.max(1, number(o.level, 1));
    const budget = level <= 8 ? 2.4 * level : 19.2 + 1.7 * (level - 8);
    const mapName = story.dungeon + (depth === 1 ? '' : ' — Depth ' + depth);
    const ev = {};
    for (let i = 0; i < 4; i++) {
      const letter = 'abcd'[i];
      const group = makeGroup(pool, budget, random, 10);
      const room = roomName(story, o, depth, mapName, letter);
      ev[letter] = {
        t: 'enc', mons: group.mons,
        text: encounterText(story, room, group.mons, file, depth + i)
      };
    }
    let leader = null, who = null, mainId = null;
    if (!huge || depth !== 1) {
      const ordinal = depth - 1 - (huge ? 1 : 0);
      who = story.leaders[ordinal] || story.leaders[story.leaders.length - 1];
      leader = makeLeader(file, o, depth, story, who, pool, random);
      const guards = makeGroup(pool, Math.max(1, budget * 0.55), random, 9);
      const mons = [[leader.id, 1]].concat(guards.mons);
      const room = roomName(story, o, depth, mapName, 'e');
      mainId = o.id + '_q' + depth;
      file.quests[mainId] = mainQuest(o, depth, story, who, mapName, room);
      ev.e = {
        t: 'enc', mons, surprise: -1, quest: mainId,
        text: leaderText(story, room, mons, file, leader.m, depth + 4)
      };
    } else {
      const group = makeGroup(pool, budget, random, 10);
      const room = roomName(story, o, depth, mapName, 'e');
      ev.e = {
        t: 'enc', mons: group.mons,
        text: encounterText(story, room, group.mons, file, depth + 4)
      };
    }
    let side = null;
    if (depth === 1 || huge && depth === 4) {
      side = makeSideQuest(file, o, depth, story, mapName, roomName(story, o, depth, mapName, 'g'));
    }
    const traps = {};
    for (const letter of ['f', 'g', 'h']) {
      const chance = letter === 'g' ? 0.7 : 0.35;
      if (random() < chance) traps[letter] = TRAPS[Math.floor(random() * TRAPS.length)];
    }
    if (!Object.keys(traps).length) traps.f = TRAPS[Math.floor(random() * TRAPS.length)];
    for (const letter of ['f', 'g', 'h']) {
      const index = 'abcdefgh'.indexOf(letter);
      const room = roomName(story, o, depth, mapName, letter);
      const count = letter === 'h' ? 2 + Math.floor(random() * 2) : 1 + Math.floor(random() * 3);
      const items = coreTreasure(o, depth, count, random);
      if (side && letter === 'g') items.unshift(side.itemId);
      const event = {
        t: 'chest', gold: chestGold(o, depth, letter, random), items,
        prop: letter === 'h' ? 'altar' : letter === 'g' ? 'sacks' : 'chest'
      };
      if (traps[letter]) event.trap = traps[letter];
      if (letter === 'g') {
        event.guard = 'e';
        if (side) event.quest = side.qid;
      }
      const guardName = letter === 'g' ? foeNames(ev.e.mons.slice(0, 1), file) : null;
      event.text = chestText(story, room, items, file, depth + index, traps[letter], guardName);
      ev[letter] = event;
    }
    return {
      name: mapName,
      wall: WALLS[o.theme] || 'stone',
      floor: FLOORS[o.theme] || 'flagstone',
      arena: 'dungeon',
      lvl: depth,
      wander: makeWander(pool, budget, depth, random),
      ev
    };
  };
})();
