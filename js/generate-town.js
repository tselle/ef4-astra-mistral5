'use strict';
Generate.town = (() => {
  const key = (x, y) => x + ',' + y;

  function find(grid, letter) {
    for (let y = 0; y < grid.length; y++) {
      for (let x = 0; x < grid[y].length; x++) {
        if (grid[y][x] === letter) return [x, y];
      }
    }
    return null;
  }

  function protect(grid, letter, fixed) {
    for (let y = 1; y < grid.length - 1; y++) {
      for (let x = 1; x < grid[0].length - 1; x++) {
        if (grid[y][x] !== letter || fixed.has(key(x, y))) continue;
        fixed.add(key(x, y));
        return;
      }
    }
  }

  function town(o, place, home, entry) {
    const thornwick = o.t === 1 && o.size === 1 && o.i <= 4;
    const base = SAGA_FILE.maps[thornwick ? 'thornwick' : 'cold_town'];
    const grid = base.grid.map(row => row.split(''));
    const random = Generate.rng((Number(o.seed) + 7919) >>> 0);
    const stair = find(grid, '>');
    const gate = find(grid, 'G');
    const arrival = [stair[0], stair[1] + 1];
    const fixed = new Set();
    fixed.add(key(stair[0], stair[1]));
    fixed.add(key(gate[0], gate[1]));
    fixed.add(key(arrival[0], arrival[1]));
    fixed.add(key(base.start.x, base.start.y));

    /* Keep one example of every kind of ground and town feature. */
    protect(grid, '.', fixed);
    protect(grid, ',', fixed);
    protect(grid, 'F', fixed);
    protect(grid, 'T', fixed);
    protect(grid, 'H', fixed);
    protect(grid, 'B', fixed);

    /* These open squares carry a unique, deterministic signature. */
    const signatureCells = [];
    for (let y = 1; y < grid.length - 1; y++) {
      for (let x = 1; x < grid[0].length - 1; x++) {
        const ch = grid[y][x];
        if ((ch === '.' || ch === ',') && !fixed.has(key(x, y))) signatureCells.push([x, y]);
      }
    }

    /* Only solid-to-solid and floor-to-grass changes are made below.
       Thus every route and every service door keeps its original access. */
    for (let y = 1; y < grid.length - 1; y++) {
      for (let x = 1; x < grid[0].length - 1; x++) {
        if (fixed.has(key(x, y))) continue;
        const ch = grid[y][x];
        if (ch === '.' || ch === ',') {
          if (random() < 0.32) grid[y][x] = ch === '.' ? ',' : '.';
        } else if (ch === 'H' || ch === 'B') {
          if (random() < 0.38) grid[y][x] = ch === 'H' ? 'B' : 'H';
          else if (random() < 0.08) grid[y][x] = '#';
        } else if (ch === 'T' || ch === 'F') {
          if (random() < 0.38) grid[y][x] = ch === 'T' ? 'F' : 'T';
        } else if (ch === '#' && random() < 0.1) {
          grid[y][x] = random() < 0.5 ? 'H' : 'B';
        }
      }
    }

    /* The eight bits distinguish all fifty adventures without global state. */
    const signature = ((Number(o.t) || 1) - 1) * 10 + ((Number(o.i) || 1) - 1);
    for (let bit = 0; bit < signatureCells.length && bit < 8; bit++) {
      const p = signatureCells[bit];
      grid[p[1]][p[0]] = (signature & (1 << bit)) ? '.' : ',';
    }
    grid[arrival[1]][arrival[0]] = '.';

    const locs = {};
    for (const letter of Object.keys(base.locs || {})) locs[letter] = base.locs[letter];
    const map = {
      name: String(place || 'Emberfall'),
      outdoor: base.outdoor,
      safe: base.safe,
      wall: base.wall,
      floor: base.floor,
      arena: base.arena,
      start: { x: base.start.x, y: base.start.y, dir: base.start.dir },
      grid: grid.map(row => row.join('')),
      locs,
      stairs: { '>': [o.id + '_d1', entry[0], entry[1], 2] },
      exit: [o.id + '_wild', home[0], home[1]]
    };
    return { map, arrival };
  }

  return town;
})();
