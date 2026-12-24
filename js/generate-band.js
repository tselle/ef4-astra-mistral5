'use strict';
Generate.band = (() => {
  const TITLES = [
    'The Barley and the Barrow',
    'The Frozen Menagerie',
    'The Underdark Requiem',
    'The Winter Wizard’s Road',
    'The Last Dragon’s Ember'
  ];
  const SIZE_NAMES = { 1: 'Small', 2: 'Medium', 3: 'Large', 4: 'Huge' };
  const LENGTH_NAMES = {
    1: 'About an hour',
    2: 'Several hours',
    3: 'Two to three hours',
    4: 'Three hours or more'
  };
  const DX = [0, 1, 0, -1];
  const DY = [-1, 0, 1, 0];

  function copy(value) {
    if (Array.isArray(value)) return value.map(copy);
    if (value && typeof value === 'object') {
      const result = {};
      for (const key of Object.keys(value)) result[key] = copy(value[key]);
      return result;
    }
    return value;
  }

  function own(object, key) {
    return Object.prototype.hasOwnProperty.call(object, key);
  }

  function findLetter(grid, letter) {
    for (let y = 0; y < grid.length; y++) {
      const x = grid[y].indexOf(letter);
      if (x >= 0) return [x, y];
    }
    return null;
  }

  /* The arrival faces away from the stair on the destination map. */
  function facingAway(grid, stairLetter, arrival) {
    const stair = findLetter(grid, stairLetter);
    if (!stair) throw new Error('A generated stair is missing.');
    for (let direction = 0; direction < 4; direction++) {
      if (stair[0] + DX[direction] === arrival[0] && stair[1] + DY[direction] === arrival[1]) {
        return direction;
      }
    }
    throw new Error('A generated stair arrival is not adjacent to its stair.');
  }

  function setStair(map, letter, destination, destinationGrid, destinationStair, arrival) {
    if (!map.stairs) map.stairs = {};
    map.stairs[letter] = [
      destination,
      arrival[0],
      arrival[1],
      facingAway(destinationGrid, destinationStair, arrival)
    ];
  }

  function serviceNames(story) {
    const place = story.place;
    return {
      place,
      giver: story.giver,
      trainer: story.trainer,
      inn: `The ${place} Hearth`,
      tavern: `The ${place} Lantern`,
      armory: `${place} Arms and Armor`,
      store: `${place} General Goods`,
      apothecary: `${place} Remedy House`,
      temple: `Shrine of ${place}`,
      hall: `${place} Commission Hall`,
      training: `${place} Training Yard`
    };
  }

  function mobileIds(file, o) {
    const table = Generate.pools[o.t] && Generate.pools[o.t][o.theme] || [];
    const mobile = table.filter(id => {
      const monster = file.defs.monsters[id];
      return monster && !(monster.traits && monster.traits.still);
    });
    if (mobile.length) return mobile.slice();
    return Object.keys(file.defs.monsters).filter(id => {
      const monster = file.defs.monsters[id];
      return monster && !monster.leader && !(monster.traits && monster.traits.still);
    });
  }

  function foeNames(file, ids) {
    return ids.map(id => {
      const monster = file.defs.monsters[id];
      return monster && monster.name ? monster.name : id;
    }).join(', ');
  }

  function rumorsFor(story, file, ids) {
    const rumors = [
      story.rumor,
      `${story.giver} of ${story.place} says ${story.relic} is hidden in ${story.dungeon}.`,
      `Scouts report ${foeNames(file, ids)} near ${story.dungeon}.`
    ];
    for (const leader of story.leaders || []) rumors.push(`${leader.name}: ${leader.lore}`);
    return rumors;
  }

  function questLists(file, o) {
    const main = [], side = [];
    for (let depth = 1; depth <= o.floors; depth++) {
      const mainId = `${o.id}_q${depth}`, sideId = `${o.id}_s${depth}`;
      if (own(file.quests, mainId)) main.push(mainId);
      if (own(file.quests, sideId)) side.push(sideId);
    }
    return { main, side };
  }

  return function (t) {
    const file = {
      format: 'emberfall-exchange',
      formatVersion: 1,
      kind: 'campaign',
      id: `band-${t}`,
      version: '1.0.0',
      title: TITLES[t - 1],
      author: 'Emberfall',
      blurb: `Ten linked adventures for a company entering the Emberfall wilds at level ${4 * t - 3}.`,
      order: [],
      modules: {},
      maps: {},
      quests: {},
      defs: { monsters: copy(Generate.beasts[t]), items: {} }
    };

    for (let i = 1; i <= 10; i++) {
      const o = Generate.spec(t, i), story = Generate.stories[t][i - 1];
      const townId = `${o.id}_town`, wildId = `${o.id}_wild`;
      const dungeonIds = [];
      const floors = [];
      for (let depth = 1; depth <= o.floors; depth++) {
        floors.push(Generate.floor(o, depth));
        dungeonIds.push(`${o.id}_d${depth}`);
      }

      const roaming = mobileIds(file, o);
      if (!roaming.length) throw new Error(`No mobile monsters are available for ${o.id}.`);
      const region = Generate.region(o, roaming, story.place);
      const town = Generate.town(o, story.place, region.home, floors[0].entry);
      file.maps[townId] = town.map;
      file.maps[wildId] = region.map;

      for (let depth = 1; depth <= o.floors; depth++) {
        const id = `${o.id}_d${depth}`, raw = floors[depth - 1];
        const map = Generate.populate(file, o, depth);
        map.grid = raw.grid;
        map.traps = raw.traps;
        file.maps[id] = map;
      }

      setStair(town.map, '>', dungeonIds[0], floors[0].grid, '<', floors[0].entry);
      setStair(file.maps[dungeonIds[0]], '<', townId, town.map.grid, '>', town.arrival);
      for (let depth = 1; depth < o.floors; depth++) {
        const currentId = dungeonIds[depth - 1], nextId = dungeonIds[depth];
        const current = floors[depth - 1], next = floors[depth];
        setStair(file.maps[currentId], '>', nextId, next.grid, '<', next.entry);
        setStair(file.maps[nextId], '<', currentId, current.grid, '>', current.end);
      }

      const quests = questLists(file, o), names = serviceNames(story);
      file.modules[o.id] = {
        code: o.code,
        name: story.name,
        lvl: o.level,
        levels: [o.level, Math.min(20, o.level + o.size - 1)],
        diff: o.size,
        size: SIZE_NAMES[o.size],
        length: LENGTH_NAMES[o.size],
        hub: townId,
        maps: [townId].concat(dungeonIds, [wildId]),
        gold: Math.round(4 * Math.pow(o.level, 1.5)) * 10,
        next: i < 10 ? `adv${t}_${i + 1}` : null,
        quests: quests.main,
        side: quests.side,
        final: quests.main[quests.main.length - 1],
        names,
        rumors: rumorsFor(story, file, roaming),
        blurb: story.blurb,
        intro: story.intro,
        hint: `Take commissions at ${names.hall}; the stairs down into ${story.dungeon} are at the north end of ${story.place}.`,
        victory: story.victory,
        lose: story.lose
      };
      file.order.push(o.id);
    }
    return file;
  };
})();
