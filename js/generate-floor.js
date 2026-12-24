'use strict';
Generate.floor = (() => {
  const WIDTH = 25;
  const HEIGHT = 19;
  const DX = [0, 1, 0, -1];
  const DY = [-1, 0, 1, 0];
  const CX = [3, 9, 15, 21];
  const CY = [3, 9, 15];
  const TRAP_TYPES = ['pit', 'spear', 'dart', 'blade', 'stones', 'rune', 'gas'];
  const ENTRY = [2, 3];
  const UP = [2, 2];
  const END = [21, 16];
  const DOWN = [22, 16];
  /* Two corner vaults leave the fixed arrival and downward stair clear. */
  const POCKETS = [
    {
      slot: 3, h: [23, 1], s: [22, 1], outside: [21, 1], inner: [22, 2],
      outer: [23, 2], room: [21, 2], block: [19, 3]
    },
    {
      slot: 8, h: [1, 17], s: [2, 17], outside: [3, 17], inner: [2, 16],
      outer: [1, 16], room: [3, 16], block: [3, 13]
    }
  ];
  const key = (x, y) => x + ',' + y;
  const inside = (x, y) => x > 0 && x < WIDTH - 1 && y > 0 && y < HEIGHT - 1;
  const distance = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

  function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const value = list[i];
      list[i] = list[j];
      list[j] = value;
    }
    return list;
  }

  function slotInfo(index) {
    const col = index % 4;
    const row = Math.floor(index / 4);
    return { index, col, row, cx: CX[col], cy: CY[row] };
  }

  function rectangle(x, y, size) {
    const tiles = [];
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) tiles.push([x + dx, y + dy]);
    }
    return tiles;
  }

  function specialTiles(index, pocket) {
    if (index === 0) {
      /* The entry stair and its southern view sit beside a real 3x3 room. */
      return rectangle(3, 3, 3).concat([[2, 3], [2, 4], [2, 5]]);
    }
    if (index === 11) {
      /* The downward stair is east of the arrival, outside this room. */
      return rectangle(19, 13, 3).concat([[20, 16], [21, 16], [21, 17]]);
    }
    if (index === pocket.slot) {
      return rectangle(pocket.block[0], pocket.block[1], 3).concat([pocket.outside, pocket.room]);
    }
    return null;
  }

  function normalTiles(info, intact, random) {
    const tiles = [];
    const corners = new Set([
      key(info.cx - 2, info.cy - 2), key(info.cx + 2, info.cy - 2),
      key(info.cx - 2, info.cy + 2), key(info.cx + 2, info.cy + 2)
    ]);
    for (let y = info.cy - 2; y <= info.cy + 2; y++) {
      for (let x = info.cx - 2; x <= info.cx + 2; x++) {
        /* Only outer corners jitter; the inner 3x3 always remains open. */
        if (!intact && corners.has(key(x, y)) && random() < 0.5) continue;
        tiles.push([x, y]);
      }
    }
    return tiles;
  }

  function makeRooms(grid, random, pocket) {
    const special = new Set([0, 11, pocket.slot]);
    const ordinary = [];
    for (let index = 0; index < 12; index++) {
      if (!special.has(index)) ordinary.push(index);
    }
    shuffle(ordinary, random);
    /* Eight intact 5x5 rooms leave margin over the required seven. */
    const intact = new Set(ordinary.slice(0, 8));
    const rooms = [];
    for (let index = 0; index < 12; index++) {
      const info = slotInfo(index);
      let tiles = specialTiles(index, pocket);
      if (!tiles) tiles = normalTiles(info, intact.has(index), random);
      const tileSet = new Set(tiles.map(p => key(p[0], p[1])));
      const room = { ...info, tiles, tileSet, distance: Infinity };
      rooms.push(room);
      for (const p of tiles) grid[p[1]][p[0]] = '.';
    }
    return rooms;
  }

  function spanningTree(random) {
    const visited = new Set([0]);
    const stack = [0];
    const edges = [];
    while (stack.length) {
      const current = stack[stack.length - 1];
      const info = slotInfo(current);
      const neighbors = [];
      if (info.row > 0) neighbors.push(current - 4);
      if (info.col < 3) neighbors.push(current + 1);
      if (info.row < 2) neighbors.push(current + 4);
      if (info.col > 0) neighbors.push(current - 1);
      shuffle(neighbors, random);
      const next = neighbors.find(index => !visited.has(index));
      if (next === undefined) {
        stack.pop();
        continue;
      }
      visited.add(next);
      edges.push([current, next]);
      stack.push(next);
    }
    return edges;
  }

  function edgeName(a, b) {
    return Math.min(a, b) + ':' + Math.max(a, b);
  }

  function connectionCandidates(a, b, reserved, random) {
    const candidates = [];
    if (a.row === b.row && Math.abs(a.col - b.col) === 1) {
      const left = a.col < b.col ? a : b;
      const right = a.col < b.col ? b : a;
      for (let y = left.cy - 2; y <= left.cy + 2; y++) {
        const aEdge = [left.cx + 2, y], bEdge = [right.cx - 2, y], gap = [left.cx + 3, y];
        if (!left.tileSet.has(key(aEdge[0], aEdge[1]))) continue;
        if (!right.tileSet.has(key(bEdge[0], bEdge[1]))) continue;
        if (!inside(gap[0], gap[1]) || reserved.has(key(gap[0], gap[1]))) continue;
        candidates.push({ a: aEdge, b: bEdge, gap, score: Math.abs(y - left.cy) * 2 + random() * 2 });
      }
    } else if (a.col === b.col && Math.abs(a.row - b.row) === 1) {
      const top = a.row < b.row ? a : b;
      const bottom = a.row < b.row ? b : a;
      for (let x = top.cx - 2; x <= top.cx + 2; x++) {
        const aEdge = [x, top.cy + 2], bEdge = [x, bottom.cy - 2], gap = [x, top.cy + 3];
        if (!top.tileSet.has(key(aEdge[0], aEdge[1]))) continue;
        if (!bottom.tileSet.has(key(bEdge[0], bEdge[1]))) continue;
        if (!inside(gap[0], gap[1]) || reserved.has(key(gap[0], gap[1]))) continue;
        candidates.push({ a: aEdge, b: bEdge, gap, score: Math.abs(x - top.cx) * 2 + random() * 2 });
      }
    }
    candidates.sort((u, v) => u.score - v.score || key(u.gap[0], u.gap[1]).localeCompare(key(v.gap[0], v.gap[1])));
    return candidates;
  }

  function connectRooms(a, b, grid, corridor, connections, reserved, random) {
    const candidates = connectionCandidates(a, b, reserved, random);
    if (!candidates.length) return false;
    const chosen = candidates[0], gap = chosen.gap;
    if (grid[gap[1]][gap[0]] === '#') grid[gap[1]][gap[0]] = '.';
    corridor.add(key(gap[0], gap[1]));
    connections.push(chosen);
    return true;
  }

  function distances(grid, start) {
    const result = new Int32Array(WIDTH * HEIGHT);
    result.fill(-1);
    const queue = [start[1] * WIDTH + start[0]];
    result[queue[0]] = 0;
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      const x = current % WIDTH;
      const y = Math.floor(current / WIDTH);
      for (let direction = 0; direction < 4; direction++) {
        const nx = x + DX[direction];
        const ny = y + DY[direction];
        if (nx < 0 || nx >= WIDTH || ny < 0 || ny >= HEIGHT) continue;
        const next = ny * WIDTH + nx;
        if (result[next] !== -1) continue;
        const square = grid[ny][nx];
        if (square === '#' || square === 'S' || square === '<' || square === '>') continue;
        result[next] = result[current] + 1;
        queue.push(next);
      }
    }
    return result;
  }

  function chooseTrapCells(grid, corridor, reserved, entry, end, stairs, random, dist) {
    const candidates = [];
    for (let y = 1; y < HEIGHT - 1; y++) {
      for (let x = 1; x < WIDTH - 1; x++) {
        const k = key(x, y), index = y * WIDTH + x;
        if (grid[y][x] !== '.' || reserved.has(k) || dist[index] < 0) continue;
        if (distance([x, y], entry) <= 2 || distance([x, y], end) <= 2) continue;
        if (stairs.some(s => s && distance([x, y], [s.x, s.y]) <= 1)) continue;
        candidates.push({ x, y, key: k, corridor: corridor.has(k) });
      }
    }
    const shuffled = shuffle(candidates.slice(), random);
    const count = Math.min(2 + Math.floor(random() * 2), shuffled.length);
    let chosen = [];
    for (const separation of [4, 3, 2, 1]) {
      chosen = [];
      for (const candidate of shuffled) {
        if (chosen.length >= count) break;
        if (chosen.every(other => distance([candidate.x, candidate.y], [other.x, other.y]) >= separation)) {
          chosen.push(candidate);
        }
      }
      if (chosen.length >= Math.min(2, count)) break;
    }
    if (chosen.length < count) {
      for (const candidate of shuffled) {
        if (chosen.length >= count) break;
        if (!chosen.includes(candidate)) chosen.push(candidate);
      }
    }
    return chosen.slice(0, count);
  }

  return function (o, d) {
    const depth = Math.max(1, Math.floor(Number(d) || 1));
    const floors = Math.max(1, Math.floor(Number(o.floors) || 1));
    const base = (Number(o.seed) + depth * 1009) >>> 0;
    const random = Generate.rng(base);
    const detailRandom = Generate.rng((base + 32452843) >>> 0);
    const pocket = POCKETS[Math.floor(detailRandom() * POCKETS.length)];
    const grid = Array.from({ length: HEIGHT }, () => new Array(WIDTH).fill('#'));
    const reserved = new Set();
    const reserve = p => reserved.add(key(p[0], p[1]));
    for (const p of [ENTRY, UP, END, DOWN, pocket.h, pocket.s, pocket.inner, pocket.outer, pocket.outside, pocket.room]) {
      reserve(p);
    }
    const rooms = makeRooms(grid, random, pocket);
    const corridor = new Set();
    const connections = [];
    const tree = spanningTree(random);
    const treeNames = new Set(tree.map(edge => edgeName(edge[0], edge[1])));
    for (const edge of tree) {
      if (!connectRooms(rooms[edge[0]], rooms[edge[1]], grid, corridor, connections, reserved, random)) {
        throw new Error('Unable to connect dungeon rooms');
      }
    }
    const loops = [];
    for (let index = 0; index < 12; index++) {
      const info = slotInfo(index);
      const neighbors = [];
      if (info.col < 3) neighbors.push(index + 1);
      if (info.row < 2) neighbors.push(index + 4);
      for (const other of neighbors) {
        if (!treeNames.has(edgeName(index, other)) && random() < 0.18) loops.push([index, other]);
      }
    }
    for (const edge of loops) {
      connectRooms(rooms[edge[0]], rooms[edge[1]], grid, corridor, connections, reserved, random);
    }

    /* Keep the arrival's southern view open through the first lane. */
    grid[ENTRY[1] + 3][ENTRY[0]] = '.';
    corridor.add(key(ENTRY[0], ENTRY[1] + 3));
    let doorCount = 0;
    for (const connection of connections) {
      const x = connection.gap[0], y = connection.gap[1];
      /* Do not put an opaque door in the entry's southern view. */
      const viewDoor = x === ENTRY[0] && y > ENTRY[1];
      if (!viewDoor && random() < 0.38) {
        grid[y][x] = 'D';
        doorCount++;
      }
    }
    if (!doorCount) {
      const connection = connections.find(c => c.gap[0] !== ENTRY[0] || c.gap[1] <= ENTRY[1]);
      if (connection) {
        const gap = connection.gap;
        grid[gap[1]][gap[0]] = 'D';
        doorCount = 1;
      }
    }

    const needsStair = depth < floors;
    grid[UP[1]][UP[0]] = '<';
    if (needsStair) grid[DOWN[1]][DOWN[0]] = '>';
    grid[pocket.s[1]][pocket.s[0]] = 'S';
    grid[pocket.h[1]][pocket.h[0]] = 'h';
    grid[ENTRY[1]][ENTRY[0]] = '.';
    grid[END[1]][END[0]] = '.';

    const dist = distances(grid, ENTRY);
    for (const room of rooms) {
      for (const p of room.tiles) {
        const value = dist[p[1] * WIDTH + p[0]];
        if (value >= 0) room.distance = Math.min(room.distance, value);
      }
    }
    const excluded = new Set([0, 11, pocket.slot]);
    const available = rooms.filter(room => !excluded.has(room.index) && Number.isFinite(room.distance));
    if (available.length < 7) throw new Error('Unable to place dungeon events');
    const far = available.slice().sort((a, b) => b.distance - a.distance || a.index - b.index);
    const eRoom = far[0], gRoom = far[1];
    const rest = shuffle(far.slice(2), random);
    const fRoom = rest.pop();
    const fightRooms = rest.slice(0, 4);
    const used = new Set([key(ENTRY[0], ENTRY[1]), key(END[0], END[1])]);
    function putLetter(room, letter, farTile) {
      const choices = room.tiles.filter(p => {
        const k = key(p[0], p[1]);
        return grid[p[1]][p[0]] === '.' && !reserved.has(k) && !used.has(k) && dist[p[1] * WIDTH + p[0]] >= 0;
      });
      if (farTile) {
        choices.sort((a, b) => dist[b[1] * WIDTH + b[0]] - dist[a[1] * WIDTH + a[0]] || a[0] - b[0] || a[1] - b[1]);
      } else shuffle(choices, random);
      const p = choices[0];
      if (!p) throw new Error('Unable to place dungeon event');
      const k = key(p[0], p[1]);
      grid[p[1]][p[0]] = letter;
      reserved.add(k);
      used.add(k);
    }
    putLetter(eRoom, 'e', true);
    putLetter(gRoom, 'g', true);
    putLetter(fRoom, 'f', false);
    const letters = ['a', 'b', 'c', 'd'];
    for (let i = 0; i < 4; i++) putLetter(fightRooms[i], letters[i], false);

    const stairs = [{ x: UP[0], y: UP[1] }, needsStair ? { x: DOWN[0], y: DOWN[1] } : null];
    const trapCells = chooseTrapCells(grid, corridor, reserved, ENTRY, END, stairs, detailRandom, dist);
    const traps = {};
    for (const p of trapCells) traps[p.key] = TRAP_TYPES[Math.floor(detailRandom() * TRAP_TYPES.length)];
    return { grid: grid.map(row => row.join('')), traps, entry: ENTRY.slice(), end: END.slice() };
  };
})();
