'use strict';
Generate.region = (() => {
  const THEMES = {
    vermin: { word: 'Vermin', arena: 'plains', biome: ['T', 'n'] },
    fungus: { word: 'Fungal', arena: 'plains', biome: ['%', 'T'] },
    beasts: { word: 'Beast', arena: 'forest', biome: ['T', 'n'] },
    bandits: { word: 'Bandit', arena: 'road', biome: ['T', 'n'] },
    goblinoid: { word: 'Goblin', arena: 'forest', biome: ['T', 'n'] },
    swamp: { word: 'Mire', arena: 'swamp', biome: ['%', 'T'] },
    lycanthrope: { word: 'Wolf', arena: 'forest', biome: ['T', 'n'] },
    undead: { word: 'Grave', arena: 'swamp', biome: ['%', 'T'] },
    menagerie: { word: 'Menagerie', arena: 'plains', biome: ['T', 'n'] },
    wizard: { word: 'Wizard', arena: 'plains', biome: ['T', 'n'] },
    frozen: { word: 'Frost', arena: 'hills', biome: ['n', 'T'] },
    giants: { word: 'Giant', arena: 'hills', biome: ['n', 'T'] },
    demons: { word: 'Demon', arena: 'plains', biome: ['%', 'n'] },
    dragon: { word: 'Dragon', arena: 'hills', biome: ['n', 'T'] },
    elemental: { word: 'Elemental', arena: 'plains', biome: ['n', '%'] },
    underdark: { word: 'Underdark', arena: 'hills', biome: ['n', '%'] },
    devils: { word: 'Devil', arena: 'plains', biome: ['%', 'n'] }
  };
  const LAIRS = ['K', 'D', 'O', 'B'];
  const CARDINAL = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const key = (x, y) => x + ',' + y;

  function push(heap, node) {
    let at = heap.length;
    heap.push(node);
    while (at > 0) {
      const parent = Math.floor((at - 1) / 2);
      if (heap[parent].f <= node.f) break;
      heap[at] = heap[parent];
      at = parent;
    }
    heap[at] = node;
  }

  function pop(heap) {
    const first = heap[0], last = heap.pop();
    if (!heap.length) return first;
    let at = 0;
    while (true) {
      const left = at * 2 + 1, right = left + 1;
      if (left >= heap.length) break;
      let child = left;
      if (right < heap.length && heap[right].f < heap[left].f) child = right;
      if (heap[child].f >= last.f) break;
      heap[at] = heap[child];
      at = child;
    }
    heap[at] = last;
    return first;
  }

  function region(o, ids, place) {
    const size = Math.max(1, Math.min(4, Number(o.size) || 1));
    const width = 24 + 4 * size, height = 18 + 2 * size;
    const random = Generate.rng(o.seed + 15485863);
    const pick = list => list[Math.floor(random() * list.length)];
    const integer = (low, high) => low + Math.floor(random() * (high - low + 1));
    const monsterIds = Array.isArray(ids) ? ids.filter(id => typeof id === 'string' && id.length) : [];
    if (!monsterIds.length) throw new Error('Generate.region needs at least one supplied monster id.');
    const uniqueIds = monsterIds.filter((id, index) => monsterIds.indexOf(id) === index);
    const theme = String(o.theme || 'beasts');
    const info = THEMES[theme] || THEMES.beasts;
    const level = Math.max(1, Number(o.level) || 1);
    const homeName = String(place || 'Emberfall');
    const grid = [], positions = {}, reserved = new Set(), usedNames = new Set();
    const monsterAt = index => uniqueIds[index % uniqueIds.length];
    const direction = (from, to) => {
      const dx = to[0] - from[0], dy = to[1] - from[1];
      const vertical = dy < 0 ? 'north' : dy > 0 ? 'south' : '';
      const horizontal = dx < 0 ? 'west' : dx > 0 ? 'east' : '';
      if (vertical && horizontal) return vertical + '-' + horizontal;
      return vertical || horizontal || 'nearby';
    };
    const uniqueName = base => {
      let name = base, number = 2;
      while (usedNames.has(name)) name = base + ' ' + number++;
      usedNames.add(name);
      return name;
    };
    const reserve = (letter, point) => {
      positions[letter] = point;
      reserved.add(key(point[0], point[1]));
    };
    const randomPoint = (spacing = 2) => {
      const candidates = [];
      for (let attempt = 0; attempt < 100; attempt++) {
        const x = integer(2, width - 3), y = integer(3, height - 4);
        if (reserved.has(key(x, y))) continue;
        let clear = true;
        for (const point of Object.values(positions)) {
          if (Math.abs(point[0] - x) + Math.abs(point[1] - y) < spacing) clear = false;
        }
        if (clear) candidates.push([x, y]);
      }
      if (candidates.length) return pick(candidates);
      for (let y = 3; y <= height - 4; y++) {
        for (let x = 2; x <= width - 3; x++) if (!reserved.has(key(x, y))) return [x, y];
      }
      throw new Error('No room for a region site.');
    };

    for (let y = 0; y < height; y++) {
      const row = [];
      for (let x = 0; x < width; x++) row.push(x === 0 || y === 0 || x === width - 1 || y === height - 1 ? '^' : '.');
      grid.push(row);
    }
    reserve('V', [13, 2]);
    reserve('R', [integer(4, width - 5), height - 3]);
    const lairCount = integer(2, 4), lairLetters = LAIRS.slice(0, lairCount);
    const roles = ['W', 'H'].concat(lairLetters);
    if (size > 1) roles.push('M');
    roles.push('F', 'C');
    for (const letter of roles) reserve(letter, randomPoint(letter === 'F' || letter === 'C' ? 2 : 3));
    usedNames.add(homeName);

    /* A broken inner edge keeps the mountain rim from looking like a rectangle. */
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const rim = x === 1 || y === 1 || x === width - 2 || y === height - 2;
        if (rim && !reserved.has(key(x, y)) && random() < 0.32) grid[y][x] = '^';
      }
    }
    for (let n = 0; n < integer(1, 3); n++) {
      const cx = integer(3, width - 4), cy = integer(3, height - 4);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = cx + dx, y = cy + dy;
        if (x > 0 && y > 0 && x < width - 1 && y < height - 1 && !reserved.has(key(x, y)) && random() < 0.72) {
          grid[y][x] = '^';
        }
      }
    }

    /* Each theme has its own pair of open biome patches. */
    for (let patch = 0; patch < 5; patch++) {
      const terrain = info.biome[patch < 3 ? 0 : 1];
      const cx = integer(3, width - 4), cy = integer(3, height - 4);
      const rx = integer(2, 5), ry = integer(2, 4);
      for (let y = Math.max(1, cy - ry); y <= Math.min(height - 2, cy + ry); y++) {
        for (let x = Math.max(1, cx - rx); x <= Math.min(width - 2, cx + rx); x++) {
          const ellipse = Math.pow((x - cx) / rx, 2) + Math.pow((y - cy) / ry, 2);
          if (ellipse <= 1 && !reserved.has(key(x, y)) && grid[y][x] !== '^' && random() < 0.84) grid[y][x] = terrain;
        }
      }
    }

    /* The river runs from rim to rim and never covers a reserved site. */
    let riverX = integer(4, width - 5);
    if (Math.abs(riverX - 13) < 2) riverX = riverX < 13 ? 8 : width - 9;
    for (let y = 0; y < height; y++) {
      if (y > 0 && random() < 0.62) riverX += pick([-1, 1]);
      riverX = Math.max(3, Math.min(width - 4, riverX));
      if (reserved.has(key(riverX, y))) {
        const alternatives = [];
        for (let distance = 1; distance < width; distance++) {
          for (const x of [riverX - distance, riverX + distance]) {
            if (x >= 2 && x <= width - 3 && !reserved.has(key(x, y))) alternatives.push(x);
          }
        }
        if (alternatives.length) riverX = pick(alternatives);
      }
      grid[y][riverX] = '~';
      if (random() < 0.18) {
        const x = riverX + pick([-1, 1]);
        if (x > 0 && x < width - 1 && !reserved.has(key(x, y))) grid[y][x] = '~';
      }
    }

    function findPath(start, end, allowMountain) {
      const startKey = key(start[0], start[1]), endKey = key(end[0], end[1]);
      const distances = new Map(), previous = new Map(), heap = [];
      distances.set(startKey, 0);
      push(heap, { x: start[0], y: start[1], g: 0, f: Math.abs(start[0] - end[0]) + Math.abs(start[1] - end[1]) });
      while (heap.length) {
        const node = pop(heap), current = key(node.x, node.y);
        if (node.g !== distances.get(current)) continue;
        if (current === endKey) {
          const path = [];
          let at = end;
          while (true) {
            path.push(at);
            if (key(at[0], at[1]) === startKey) break;
            at = previous.get(key(at[0], at[1]));
          }
          return path.reverse();
        }
        for (const [dx, dy] of CARDINAL) {
          const x = node.x + dx, y = node.y + dy;
          if (x < 1 || y < 1 || x >= width - 1 || y >= height - 1) continue;
          const ground = grid[y][x];
          if (ground === '^' && !allowMountain) continue;
          const step = ground === '~' ? 12 : ground === '^' ? 28 : 1;
          const next = key(x, y), cost = node.g + step;
          if (distances.has(next) && distances.get(next) <= cost) continue;
          distances.set(next, cost);
          previous.set(next, [node.x, node.y]);
          const estimate = Math.abs(x - end[0]) + Math.abs(y - end[1]);
          push(heap, { x, y, g: cost, f: cost + estimate });
        }
      }
      return null;
    }

    function directPath(start, end) {
      const path = [];
      let x = start[0], y = start[1];
      path.push([x, y]);
      while (x !== end[0]) {
        x += Math.sign(end[0] - x);
        path.push([x, y]);
      }
      while (y !== end[1]) {
        y += Math.sign(end[1] - y);
        path.push([x, y]);
      }
      return path;
    }

    function carve(path) {
      for (const [x, y] of path) {
        if (reserved.has(key(x, y))) continue;
        grid[y][x] = grid[y][x] === '~' ? '+' : '=';
      }
    }

    function connect(start, end) {
      let path = findPath(start, end, false);
      if (!path) path = findPath(start, end, true);
      if (!path) path = directPath(start, end);
      carve(path);
    }

    const order = ['R', 'W', 'H'].concat(lairLetters);
    if (size > 1) order.push('M');
    order.push('F', 'C');
    const connected = ['V'];
    for (const target of order) {
      let best = null;
      for (const source of connected) {
        const path = findPath(positions[source], positions[target], false);
        if (path && (!best || path.length < best.length)) best = path;
      }
      if (!best) {
        for (const source of connected) {
          const path = findPath(positions[source], positions[target], true);
          if (path && (!best || path.length < best.length)) best = path;
        }
      }
      if (best) carve(best);
      else connect(positions[connected[0]], positions[target]);
      connected.push(target);
    }

    /* A road must have at least one real bridge, even on an unusually short river. */
    if (!grid.some(row => row.includes('+'))) {
      let bridged = false;
      for (let y = 1; y < height - 1 && !bridged; y++) {
        for (let x = 2; x < width - 2; x++) {
          if (grid[y][x] === '~') {
            carve(directPath([x - 1, y], [x + 1, y]));
            bridged = true;
            break;
          }
        }
      }
    }

    for (const letter of Object.keys(positions)) {
      const point = positions[letter];
      grid[point[1]][point[0]] = letter;
    }

    const sites = {};
    sites.V = {
      name: homeName, icon: 'village', home: true,
      text: homeName + ' keeps its northern gate open and its kettles warm for the company.'
    };
    sites.R = {
      name: uniqueName(homeName + ' South Road'), icon: 'road', road: true,
      text: 'The southern road leaves ' + homeName + ' between the last hills and follows the river away.'
    };
    sites.W = {
      name: uniqueName(homeName + ' Refuge of the ' + info.word), icon: 'shrine', holy: true, xp: 15 + level * 5,
      text: 'A quiet refuge ' + direction(positions.V, positions.W) + ' of ' + homeName +
        '. Its keeper asks only that travelers leave a little bread for the road.'
    };
    sites.H = {
      name: uniqueName(homeName + ' Healer'), icon: 'cottage', heal: true,
      text: 'A healer’s cottage ' + direction(positions.V, positions.H) + ' of the home village, with clean linen and a steady hand.',
      done: 'The healer is resting; a note asks travelers to return in seven days.'
    };

    lairLetters.forEach((letter, index) => {
      const point = positions[letter], name = uniqueName(homeName + ' ' + info.word + ' ' + ['Den', 'Hollow', 'Camp', 'Roost'][index]);
      const first = monsterAt(index * 2), second = monsterAt(index * 2 + 1);
      const mons = [[first, '1d' + (4 + (index % 3) * 2) + '+' + Math.min(6, level)]];
      if (uniqueIds.length > 1 && index % 2 === 1) mons.push([second, 1 + index % 2]);
      const loot = [pick(['p_heal', 'p_antivenom', 'scroll:sleep'])];
      sites[letter] = {
        name, icon: info.arena === 'swamp' ? 'ruin' : info.arena === 'forest' ? 'den' : 'camp',
        text: 'A ' + info.word.toLowerCase() + ' lair ' + direction(positions.V, point) + ' of ' + homeName +
          ', marked by broken branches and a watchful smell.',
        fight: {
          mons, arena: info.arena, gold: 12 + integer(0, 28) + Math.min(40, level * 2), items: loot,
          text: 'The ' + info.word.toLowerCase() + ' lair is occupied, and its keepers have not been expecting company.',
          scout: 'A cautious watch counts a small band, with more movement beyond the nearest cover.'
        },
        after: 'The lair is quiet now; only tracks and a few abandoned supplies remain.'
      };
    });

    if (size > 1) {
      sites.M = {
        name: uniqueName(homeName + ' Hamlet'), icon: 'hamlet', hamlet: true, bed: true, shop: 'store',
        text: 'A small hamlet with beds, a shop and travelers exchanging rumors beside the common fire.'
      };
    }

    const traveler = (letter, target, title) => {
      const point = positions[letter], targetPoint = positions[target];
      const targetName = sites[target].name;
      sites[letter] = {
        name: uniqueName(homeName + ' ' + title), icon: 'traveler',
        reveal: [String(o.id) + '_wild', target],
        text: 'A friendly traveler shares a rumor: “' + targetName + ' lies ' + direction(point, targetPoint) +
          ' of here. ' + homeName + ' is ' + direction(point, positions.V) + ', and the southern road is ' +
          direction(point, positions.R) + '.”'
      };
    };
    traveler('F', lairLetters[0], 'Wayfarer');
    traveler('C', lairLetters[lairLetters.length - 1], 'Peddler');

    function blocked(x, y) {
      return x < 0 || y < 0 || x >= width || y >= height || grid[y][x] === '^' || grid[y][x] === '~';
    }

    function reachable(start) {
      const seen = new Set(), queue = [start];
      for (let at = 0; at < queue.length; at++) {
        const point = queue[at], x = point[0], y = point[1], here = key(x, y);
        if (seen.has(here) || blocked(x, y)) continue;
        seen.add(here);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          if (dx && dy && (blocked(x + dx, y) || blocked(x, y + dy))) continue;
          queue.push([x + dx, y + dy]);
        }
      }
      return seen;
    }

    /* Repair any disconnected site with a cardinal road, then check again. */
    for (let pass = 0; pass < 12; pass++) {
      const seen = reachable(positions.V);
      const missing = Object.keys(positions).filter(letter => !seen.has(key(positions[letter][0], positions[letter][1])));
      if (!missing.length) break;
      for (const letter of missing) {
        let source = positions.V, distance = Infinity;
        for (const other of Object.keys(positions)) {
          if (!seen.has(key(positions[other][0], positions[other][1]))) continue;
          const candidate = positions[other], point = positions[letter];
          const d = Math.abs(candidate[0] - point[0]) + Math.abs(candidate[1] - point[1]);
          if (d < distance) {
            distance = d;
            source = candidate;
          }
        }
        connect(source, positions[letter]);
      }
    }

    const enc = {};
    ['.', '=', 'T', 'n', '%'].forEach((ground, groundIndex) => {
      const table = [], count = ground === '=' ? 5 : 4;
      for (let index = 0; index < count; index++) {
        const entry = {
          w: 1 + (groundIndex + index) % 4,
          mons: [[monsterAt(groundIndex + index), '1d' + (4 + (groundIndex + index) % 3 * 2) + '+' + Math.min(5, level)]]
        };
        if ((groundIndex + index) % 5 === 0) entry.night = true;
        else if ((groundIndex + index) % 7 === 0) entry.day = true;
        if (ground === '=' && index === 0) entry.pass = true;
        if (ground === '=' && index === 1) entry.toll = true;
        table.push(entry);
      }
      enc[ground] = table;
    });
    const colors = ['frozen', 'underdark'].includes(theme) ? 'cold' :
      ['swamp', 'fungus', 'undead'].includes(theme) ? 'moor' :
        ['beasts', 'goblinoid', 'lycanthrope', 'menagerie'].includes(theme) ? 'wood' : 'vale';
    const map = {
      name: homeName + ' Wilds', overland: true, colors, encRate: 0.7 + random() * 0.5,
      grid: grid.map(row => row.join('')), sites, enc
    };
    return { map, home: positions.V.slice() };
  }

  return region;
})();
