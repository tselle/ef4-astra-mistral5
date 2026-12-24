'use strict';
Generate.floor = (() => {
  const WIDTH = 25;
  const HEIGHT = 19;
  const DX = [0, 1, 0, -1];
  const DY = [-1, 0, 1, 0];
  const CX = [3, 9, 15, 21];
  const CY = [3, 9, 15];
  const TRAP_TYPES = ['pit', 'spear', 'dart', 'blade', 'stones', 'rune', 'gas'];
  /* The other three corners leave the entry stair's little alcove clear. */
  const POCKETS = [
    { slot: 3, h: [23, 1], s: [22, 1], outside: [21, 1], inner: [22, 2], outer: [23, 2], room: [21, 2] },
    { slot: 8, h: [1, 17], s: [2, 17], outside: [3, 17], inner: [2, 16], outer: [1, 16], room: [3, 16] },
    { slot: 11, h: [23, 17], s: [22, 17], outside: [21, 17], inner: [22, 16], outer: [23, 16], room: [21, 16] }
  ];
  const key = (x, y) => x + ',' + y;
  const point = k => k.split(',').map(Number);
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

  function inSlot(x, y, info) {
    return x >= info.cx - 2 && x <= info.cx + 2 && y >= info.cy - 2 && y <= info.cy + 2;
  }

  function makeRooms(grid, random, pocket, reserved, roomAt, innerAt) {
    const rooms = [];
    for (let index = 0; index < 12; index++) {
      const info = slotInfo(index);
      let forced;
      if (index === 0) forced = [[2, 3], [3, 3], [4, 3]];
      else if (index === pocket.slot) forced = [[info.cx, info.cy], pocket.room];
      else forced = [[info.cx, info.cy]];
      const tiles = new Set(forced.map(p => key(p[0], p[1])));
      let target = 3 + Math.floor(random() * 3);
      target = Math.max(target, forced.length);
      while (tiles.size < target) {
        const candidates = [];
        for (let y = info.cy - 1; y <= info.cy + 1; y++) {
          for (let x = info.cx - 1; x <= info.cx + 1; x++) {
            const k = key(x, y);
            if (tiles.has(k) || reserved.has(k)) continue;
            if (index === 0 && x === 3 && y === 2) continue;
            let touches = false;
            for (let direction = 0; direction < 4; direction++) {
              if (tiles.has(key(x + DX[direction], y + DY[direction]))) touches = true;
            }
            if (touches) candidates.push([x, y]);
          }
        }
        if (!candidates.length) break;
        const chosen = candidates[Math.floor(random() * candidates.length)];
        tiles.add(key(chosen[0], chosen[1]));
      }
      const room = { ...info, tiles: Array.from(tiles, point), tileSet: tiles, distance: Infinity, mouths: [] };
      rooms.push(room);
      for (const k of tiles) {
        const p = point(k);
        grid[p[1]][p[0]] = '.';
        roomAt.set(k, index);
      }
      for (let y = info.cy - 1; y <= info.cy + 1; y++) {
        for (let x = info.cx - 1; x <= info.cx + 1; x++) innerAt.set(key(x, y), index);
      }
    }
    return rooms;
  }

  function discoverMouths(rooms, pocket, reserved, roomAt, innerAt) {
    for (const room of rooms) {
      const found = new Map();
      for (const p of room.tiles) {
        for (let direction = 0; direction < 4; direction++) {
          const x = p[0] + DX[direction];
          const y = p[1] + DY[direction];
          const k = key(x, y);
          if (!inside(x, y) || reserved.has(k) || roomAt.has(k) || innerAt.has(k)) continue;
          found.set(k, { x, y, key: k, dir: direction });
        }
      }
      room.mouths = Array.from(found.values());
      if (room.index === 0) room.forcedMouth = { x: 5, y: 3, key: key(5, 3), dir: 1 };
      if (room.index === pocket.slot) {
        room.forcedMouth = { x: pocket.outside[0], y: pocket.outside[1], key: key(pocket.outside[0], pocket.outside[1]), dir: 2 };
      }
    }
  }

  function pathGrid(reserved, innerAt) {
    const open = new Uint8Array(WIDTH * HEIGHT);
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const k = key(x, y);
        open[y * WIDTH + x] = inside(x, y) && !reserved.has(k) && !innerAt.has(k) ? 1 : 0;
      }
    }
    return open;
  }

  function findPath(start, finish, open, roomAt, innerAt, reserved, allowInner) {
    const startIndex = start.y * WIDTH + start.x;
    const finishIndex = finish.y * WIDTH + finish.x;
    const previous = new Int32Array(WIDTH * HEIGHT);
    previous.fill(-2);
    previous[startIndex] = -1;
    const queue = [startIndex];
    for (let head = 0; head < queue.length; head++) {
      const current = queue[head];
      if (current === finishIndex) break;
      const x = current % WIDTH;
      const y = Math.floor(current / WIDTH);
      for (let direction = 0; direction < 4; direction++) {
        const nx = x + DX[direction];
        const ny = y + DY[direction];
        if (!inside(nx, ny)) continue;
        const next = ny * WIDTH + nx;
        if (previous[next] !== -2) continue;
        const k = key(nx, ny);
        if (roomAt.has(k) || reserved.has(k)) continue;
        if (!allowInner && (innerAt.has(k) || !open[next])) continue;
        previous[next] = current;
        queue.push(next);
      }
    }
    if (previous[finishIndex] === -2) return null;
    const path = [];
    let current = finishIndex;
    while (current !== -1) {
      path.push([current % WIDTH, Math.floor(current / WIDTH)]);
      current = previous[current];
    }
    return path.reverse();
  }

  function connectRooms(a, b, grid, corridor, mouthSet, random, reserved, roomAt, innerAt, open) {
    const candidatesA = a.forcedMouth ? [a.forcedMouth] : a.mouths;
    const candidatesB = b.forcedMouth ? [b.forcedMouth] : b.mouths;
    const pairs = [];
    for (const left of candidatesA) {
      for (const right of candidatesB) {
        const score = Math.abs(left.x - right.x) + Math.abs(left.y - right.y) + random() * 4;
        pairs.push({ left, right, score });
      }
    }
    pairs.sort((u, v) => u.score - v.score);
    for (let attempt = 0; attempt < Math.min(pairs.length, 18); attempt++) {
      const pair = pairs[attempt];
      let path = findPath(pair.left, pair.right, open, roomAt, innerAt, reserved, false);
      if (!path) path = findPath(pair.left, pair.right, open, roomAt, innerAt, reserved, true);
      if (!path) continue;
      for (const p of path) {
        const k = key(p[0], p[1]);
        if (grid[p[1]][p[0]] === '#') grid[p[1]][p[0]] = '.';
        corridor.add(k);
      }
      mouthSet.add(pair.left.key);
      mouthSet.add(pair.right.key);
      return true;
    }
    return false;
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

  function chooseEnd(grid, dist, rooms, roomAt, innerAt, mouthSet, reserved, random, pocket, needsStair) {
    const entry = [2, 3];
    const candidates = [];
    for (let y = 1; y < HEIGHT - 1; y++) {
      for (let x = 1; x < WIDTH - 1; x++) {
        const k = key(x, y);
        const index = y * WIDTH + x;
        if (grid[y][x] !== '.' || dist[index] < 4 || reserved.has(k) || mouthSet.has(k)) continue;
        if (distance([x, y], entry) < 5) continue;
        const room = roomAt.has(k) ? roomAt.get(k) : -1;
        if (room === 0 || room === pocket.slot || inSlot(x, y, slotInfo(pocket.slot))) continue;
        let stair = null;
        if (needsStair) {
          const options = [];
          for (let direction = 0; direction < 4; direction++) {
            const sx = x + DX[direction];
            const sy = y + DY[direction];
            const sk = key(sx, sy);
            if (!inside(sx, sy) || grid[sy][sx] !== '#' || reserved.has(sk)) continue;
            if (sx === 2 && sy === 2 || inSlot(sx, sy, slotInfo(0)) || inSlot(sx, sy, slotInfo(pocket.slot))) continue;
            let leaf = true;
            for (let side = 0; side < 4; side++) {
              const nx = sx + DX[side];
              const ny = sy + DY[side];
              if (nx === x && ny === y) continue;
              if (inside(nx, ny) && grid[ny][nx] !== '#' && !reserved.has(key(nx, ny))) leaf = false;
            }
            options.push({ x: sx, y: sy, key: sk, leaf });
          }
          if (!options.length) continue;
          options.sort((u, v) => Number(v.leaf) - Number(u.leaf) || u.key.localeCompare(v.key));
          stair = options[0];
        }
        candidates.push({ x, y, key: k, dist: dist[index], room, stair });
      }
    }
    candidates.sort((a, b) => b.dist - a.dist || a.key.localeCompare(b.key));
    return candidates[0] || null;
  }

  function chooseTrapCells(corridor, grid, reserved, mouthSet, entry, end, stairs, random) {
    const candidates = [];
    for (const k of corridor) {
      const p = point(k);
      if (grid[p[1]][p[0]] !== '.' || reserved.has(k) || mouthSet.has(k)) continue;
      if (distance(p, entry) <= 2 || distance(p, end) <= 2) continue;
      if (stairs.some(s => s && distance(p, [s.x, s.y]) <= 1)) continue;
      candidates.push({ x: p[0], y: p[1], key: k });
    }
    const count = 2 + Math.floor(random() * 2);
    const shuffled = shuffle(candidates.slice(), random);
    let chosen = [];
    for (const separation of [4, 3, 2, 1]) {
      chosen = [];
      for (const candidate of shuffled) {
        if (chosen.every(other => distance([candidate.x, candidate.y], [other.x, other.y]) >= separation)) {
          chosen.push(candidate);
          if (chosen.length === count) break;
        }
      }
      if (chosen.length >= 2) break;
    }
    return chosen.slice(0, count);
  }

  return function (o, d) {
    const depth = Number(d) || 1;
    const base = (Number(o.seed) + depth * 1009) >>> 0;
    const random = Generate.rng(base);
    const detailRandom = Generate.rng((base + 32452843) >>> 0);
    const pocket = POCKETS[Math.floor(detailRandom() * POCKETS.length)];
    const grid = Array.from({ length: HEIGHT }, () => new Array(WIDTH).fill('#'));
    const reserved = new Set([key(2, 2)]);
    for (const p of [pocket.h, pocket.s, pocket.inner, pocket.outer]) reserved.add(key(p[0], p[1]));
    const roomAt = new Map();
    const innerAt = new Map();
    const rooms = makeRooms(grid, random, pocket, reserved, roomAt, innerAt);
    discoverMouths(rooms, pocket, reserved, roomAt, innerAt);
    const open = pathGrid(reserved, innerAt);
    const corridor = new Set();
    const mouthSet = new Set();
    const tree = spanningTree(random);
    const treeNames = new Set(tree.map(edge => edgeName(edge[0], edge[1])));
    for (const edge of tree) {
      connectRooms(rooms[edge[0]], rooms[edge[1]], grid, corridor, mouthSet, random, reserved, roomAt, innerAt, open);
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
      connectRooms(rooms[edge[0]], rooms[edge[1]], grid, corridor, mouthSet, random, reserved, roomAt, innerAt, open);
    }

    /* Every floor cell touching a room and outside its inner slot is a mouth. */
    for (const room of rooms) {
      for (const p of room.tiles) {
        for (let direction = 0; direction < 4; direction++) {
          const x = p[0] + DX[direction];
          const y = p[1] + DY[direction];
          const k = key(x, y);
          if (!inside(x, y) || reserved.has(k) || roomAt.has(k) || innerAt.has(k)) continue;
          if (grid[y][x] !== '#') mouthSet.add(k);
        }
      }
    }
    const secretMouth = key(pocket.outside[0], pocket.outside[1]);
    const entryMouth = key(5, 3);
    if (grid[3][5] === '.') grid[3][5] = 'D';
    mouthSet.add(entryMouth);
    let doorCount = 1;
    for (const k of mouthSet) {
      if (k === secretMouth || k === entryMouth || reserved.has(k)) continue;
      const p = point(k);
      if (grid[p[1]][p[0]] === '.' && random() < 0.3) {
        grid[p[1]][p[0]] = 'D';
        doorCount++;
      }
    }
    if (doorCount < 2) {
      for (const k of mouthSet) {
        if (k === secretMouth || k === entryMouth || reserved.has(k)) continue;
        const p = point(k);
        if (grid[p[1]][p[0]] === '.') {
          grid[p[1]][p[0]] = 'D';
          doorCount++;
          break;
        }
      }
    }

    const dist = distances(grid, [2, 3]);
    for (const room of rooms) {
      for (const p of room.tiles) {
        const value = dist[p[1] * WIDTH + p[0]];
        if (value >= 0) room.distance = Math.min(room.distance, value);
      }
    }
    const ordered = rooms.slice().sort((a, b) => a.distance - b.distance || a.index - b.index);
    const needsStair = depth < o.floors;
    const end = chooseEnd(grid, dist, rooms, roomAt, innerAt, mouthSet, reserved, random, pocket, needsStair);
    if (!end) throw new Error('Unable to place dungeon arrival');
    reserved.add(end.key);
    if (end.stair) reserved.add(end.stair.key);
    const endRoom = end.room;

    const excluded = new Set([0, pocket.slot]);
    if (endRoom >= 0) excluded.add(endRoom);
    let available = ordered.filter(room => !excluded.has(room.index));
    if (available.length < 7) available = ordered.filter(room => room.index !== 0 && room.index !== pocket.slot);
    const far = available.slice().sort((a, b) => b.distance - a.distance || a.index - b.index);
    const eRoom = far[0];
    const gRoom = far[1];
    const rest = shuffle(far.slice(2), random);
    const fRoom = rest.pop();
    const fightRooms = rest.slice(0, 4);
    const used = new Set([key(2, 3), end.key]);
    function putLetter(room, letter, farTile) {
      const choices = room.tiles.filter(p => {
        const k = key(p[0], p[1]);
        return grid[p[1]][p[0]] === '.' && !reserved.has(k) && !used.has(k);
      });
      if (farTile) choices.sort((a, b) => dist[b[1] * WIDTH + b[0]] - dist[a[1] * WIDTH + a[0]] || a[0] - b[0] || a[1] - b[1]);
      else shuffle(choices, random);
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

    grid[2][2] = '<';
    if (end.stair) grid[end.stair.y][end.stair.x] = '>';
    grid[pocket.s[1]][pocket.s[0]] = 'S';
    grid[pocket.h[1]][pocket.h[0]] = 'h';

    const stairs = [{ x: 2, y: 2 }, end.stair];
    const trapCells = chooseTrapCells(corridor, grid, reserved, mouthSet, [2, 3], [end.x, end.y], stairs, detailRandom);
    const traps = {};
    for (const p of trapCells) traps[p.key] = TRAP_TYPES[Math.floor(detailRandom() * TRAP_TYPES.length)];
    return { grid: grid.map(row => row.join('')), traps, entry: [2, 3], end: [end.x, end.y] };
  };
})();
