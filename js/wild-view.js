'use strict';

const WildView = (() => {
  const TILE = 44;
  const PARCHMENT = '#d8c89f';
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const PALETTES = {
    vale: { grass: '#78945b', light: '#a4ad68', dark: '#4f734c', hill: '#8b9562', rock: '#77766d', road: '#b49a6c' },
    wood: { grass: '#66865a', light: '#96a66a', dark: '#3e6548', hill: '#7d8661', rock: '#6e716b', road: '#aa9168' },
    cold: { grass: '#899b82', light: '#c2c8b1', dark: '#5d7466', hill: '#929b91', rock: '#777e82', road: '#b2a58c' },
    moor: { grass: '#747c62', light: '#a0a077', dark: '#4c5c4d', hill: '#7d8068', rock: '#686b68', road: '#a18c68' }
  };

  function hash(x, y, salt = 0) {
    let n = Math.imul((x + 31) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul((y + 17) ^ salt, 0xc2b2ae35);
    n ^= n >>> 16;
    n = Math.imul(n, 0x7feb352d);
    n ^= n >>> 15;
    return (n >>> 0) / 4294967296;
  }

  function map() {
    return typeof G !== 'undefined' && G && typeof WORLD !== 'undefined' && own(WORLD.maps, G.map) ? WORLD.maps[G.map] : null;
  }

  function at(x, y) {
    if (typeof Wild !== 'undefined' && Wild && typeof Wild.at === 'function') return Wild.at(x, y);
    const m = map(), row = m && m.grid && m.grid[y];
    return row && typeof row[x] === 'string' ? row[x] : '^';
  }

  function dimensions(m) {
    const rows = m && Array.isArray(m.grid) ? m.grid : [];
    return { width: rows.length && typeof rows[0] === 'string' ? rows[0].length : 0, height: rows.length };
  }

  function seen(x, y, m) {
    if (typeof G === 'undefined' || !G || !G.seen || !Array.isArray(G.seen[G.map])) return false;
    const size = dimensions(m);
    if (x < 0 || y < 0 || x >= size.width || y >= size.height) return false;
    return !!G.seen[G.map][y * size.width + x];
  }

  function inSight(x, y, m) {
    if (typeof G === 'undefined' || !G) return false;
    const here = at(G.x, G.y);
    let radius = typeof Wild !== 'undefined' && Wild && typeof Wild.night === 'function' && Wild.night() ? 2.2 : 4.2;
    if (here === 'n') radius += 2;
    else if (here === 'T' || here === '%') radius -= 1.2;
    return Math.hypot(x - G.x, y - G.y) <= radius;
  }

  function palette(m) {
    return PALETTES[m && m.colors] || PALETTES.vale;
  }

  function shade(color, factor) {
    const value = parseInt(color.slice(1), 16), r = Math.max(0, Math.min(255, Math.round((value >> 16) * factor)));
    const g = Math.max(0, Math.min(255, Math.round(((value >> 8) & 255) * factor)));
    const b = Math.max(0, Math.min(255, Math.round((value & 255) * factor)));
    return 'rgb(' + r + ', ' + g + ', ' + b + ')';
  }

  function line(pen, x1, y1, x2, y2, color, width) {
    pen.strokeStyle = color;
    pen.lineWidth = width || 1;
    pen.lineCap = 'round';
    pen.beginPath();
    pen.moveTo(x1, y1);
    pen.lineTo(x2, y2);
    pen.stroke();
  }

  function ellipse(pen, x, y, rx, ry, color) {
    pen.fillStyle = color;
    pen.beginPath();
    pen.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
    pen.fill();
  }

  function polygon(pen, points, color) {
    pen.fillStyle = color;
    pen.beginPath();
    pen.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) pen.lineTo(points[i][0], points[i][1]);
    pen.closePath();
    pen.fill();
  }

  function parchment(pen, x, y, px, py) {
    pen.fillStyle = PARCHMENT;
    pen.fillRect(px, py, TILE, TILE);
    for (let i = 0; i < 7; i++) {
      const gx = px + 3 + hash(x, y, i + 80) * 37, gy = py + 4 + hash(x, y, i + 90) * 36;
      line(pen, gx, gy, gx + 3 + hash(x, y, i + 100) * 5, gy + 1, 'rgba(112, 91, 57, .16)', 0.7);
    }
  }

  function grass(pen, x, y, px, py, p, forest) {
    const base = forest ? p.dark : p.grass;
    pen.fillStyle = shade(base, 0.88 + hash(x, y, 300) * 0.24);
    pen.fillRect(px, py, TILE, TILE);
    for (let i = 0; i < 19; i++) {
      const gx = px + 2 + hash(x, y, i) * 40, gy = py + 3 + hash(x, y, i + 30) * 38;
      const length = 2 + hash(x, y, i + 60) * 4;
      line(pen, gx, gy, gx + (hash(x, y, i + 90) - 0.5) * 3, gy - length,
        i % 3 ? 'rgba(218, 211, 137, .25)' : 'rgba(30, 60, 40, .22)', 0.8);
    }
  }

  function tree(pen, x, y, size, dark) {
    line(pen, x, y + size * 0.65, x, y - size * 0.15, '#5b4935', Math.max(1.5, size * 0.16));
    ellipse(pen, x, y - size * 0.35, size * 0.55, size * 0.62, dark ? '#294c39' : '#35583c');
    ellipse(pen, x - size * 0.2, y - size * 0.52, size * 0.38, size * 0.42, dark ? '#3c6543' : '#4f7547');
    ellipse(pen, x + size * 0.22, y - size * 0.42, size * 0.34, size * 0.38, '#5d8050');
  }

  function forest(pen, x, y, px, py, p) {
    grass(pen, x, y, px, py, p, true);
    const spots = [[0.25, 0.38, 12], [0.68, 0.30, 14], [0.48, 0.76, 13], [0.82, 0.78, 10]];
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i], dx = (hash(x, y, i + 120) - 0.5) * 5, dy = (hash(x, y, i + 130) - 0.5) * 5;
      tree(pen, px + s[0] * TILE + dx, py + s[1] * TILE + dy, s[2] * (0.85 + hash(x, y, i + 140) * 0.3), i % 2 === 0);
    }
  }

  function hills(pen, x, y, px, py, p) {
    grass(pen, x, y, px, py, p, false);
    const lift = 5 + hash(x, y, 150) * 7;
    pen.fillStyle = p.hill;
    pen.beginPath();
    pen.moveTo(px - 2, py + 35);
    pen.bezierCurveTo(px + 7, py + 12 - lift, px + 19, py + 8 - lift, px + 29, py + 24);
    pen.bezierCurveTo(px + 35, py + 12 - lift, px + 42, py + 18, px + 47, py + 35);
    pen.closePath();
    pen.fill();
    pen.strokeStyle = 'rgba(60, 60, 40, .35)';
    pen.lineWidth = 1.2;
    pen.beginPath();
    pen.moveTo(px + 5, py + 30);
    pen.bezierCurveTo(px + 15, py + 17 - lift, px + 24, py + 17 - lift, px + 34, py + 29);
    pen.stroke();
    ellipse(pen, px + 12, py + 37, 8, 2, 'rgba(40, 60, 30, .18)');
  }

  function mountain(pen, x, y, px, py, p) {
    pen.fillStyle = p.rock;
    pen.fillRect(px, py, TILE, TILE);
    const peak = px + 12 + hash(x, y, 160) * 20, top = py + 3 + hash(x, y, 161) * 6;
    polygon(pen, [[px - 3, py + 43], [peak, top], [px + 47, py + 43]], '#666b6b');
    polygon(pen, [[peak, top], [peak + 8, top + 12], [peak + 2, top + 10], [peak - 3, top + 15], [peak - 8, top + 11]], '#e1e1d5');
    line(pen, peak, top + 14, px + 8, py + 40, 'rgba(30, 30, 30, .45)', 1.4);
    line(pen, peak + 2, top + 16, px + 39, py + 40, 'rgba(30, 30, 30, .35)', 1.1);
    ellipse(pen, px + 9, py + 39, 7, 2, 'rgba(225, 225, 213, .35)');
  }

  function fen(pen, x, y, px, py, p) {
    grass(pen, x, y, px, py, p, true);
    ellipse(pen, px + 14, py + 31, 12, 5, 'rgba(60, 90, 80, .65)');
    ellipse(pen, px + 34, py + 14, 8, 3, 'rgba(70, 100, 90, .55)');
    for (let i = 0; i < 9; i++) {
      const rx = px + 4 + hash(x, y, i + 170) * 36, ry = py + 39 - hash(x, y, i + 180) * 25;
      const tall = 7 + hash(x, y, i + 190) * 9;
      line(pen, rx, ry, rx + (hash(x, y, i + 200) - 0.5) * 4, ry - tall, '#536b45', 1.2);
      ellipse(pen, rx, ry - tall, 1.5, 3, '#8b8150');
    }
  }

  function water(pen, x, y, px, py, m) {
    pen.fillStyle = '#477b8c';
    pen.fillRect(px, py, TILE, TILE);
    for (let i = 0; i < 6; i++) {
      const wx = px + 3 + hash(x, y, i + 210) * 29, wy = py + 5 + hash(x, y, i + 220) * 35;
      line(pen, wx, wy, wx + 8 + hash(x, y, i + 230) * 7, wy, 'rgba(190, 215, 205, .48)', 1);
    }
    const edges = [[0, -1, px, py, px + TILE, py], [1, 0, px + TILE, py, px + TILE, py + TILE],
      [0, 1, px, py + TILE, px + TILE, py + TILE], [-1, 0, px, py, px, py + TILE]];
    for (const edge of edges) {
      const neighbor = at(x + edge[0], y + edge[1]);
      if (neighbor !== '~' && neighbor !== '+') line(pen, edge[2], edge[3], edge[4], edge[5], '#b7b18a', 2.5);
    }
  }

  function road(pen, x, y, px, py, m, p) {
    const letter = at(x, y), cx = px + TILE / 2, cy = py + TILE / 2;
    if (letter === '+') {
      const horizontal = at(x - 1, y) === '=' || at(x + 1, y) === '=' || at(x - 1, y) === '+' || at(x + 1, y) === '+';
      pen.save();
      pen.translate(cx, cy);
      if (!horizontal) pen.rotate(Math.PI / 2);
      pen.fillStyle = '#806044';
      pen.fillRect(-23, -12, 46, 24);
      pen.strokeStyle = '#c09a67';
      pen.lineWidth = 1.2;
      for (let i = -20; i <= 20; i += 6) {
        pen.beginPath();
        pen.moveTo(i, -11);
        pen.lineTo(i, 11);
        pen.stroke();
      }
      line(pen, -22, -13, 22, -13, '#4e3e30', 2);
      line(pen, -22, 13, 22, 13, '#4e3e30', 2);
      pen.restore();
      return;
    }
    const directions = [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]];
    let connections = 0;
    for (const d of directions) {
      const nx = x + d[0], ny = y + d[1], neighbor = at(nx, ny);
      if ((neighbor !== '=' && neighbor !== '+') || !seen(nx, ny, m)) continue;
      connections++;
      const ex = cx + d[0] * TILE / 2, ey = cy + d[1] * TILE / 2;
      line(pen, cx, cy, ex, ey, p.road, d[0] && d[1] ? 10 : 15);
    }
    if (!connections) line(pen, cx, cy - 12, cx, cy + 12, p.road, 13);
    ellipse(pen, cx, cy, connections ? 8 : 7, connections ? 8 : 7, p.road);
    for (let i = 0; i < 4; i++) {
      const rx = cx - 5 + hash(x, y, i + 240) * 10, ry = cy - 5 + hash(x, y, i + 250) * 10;
      ellipse(pen, rx, ry, 1.2, 0.8, 'rgba(80, 60, 40, .35)');
    }
  }

  function house(pen, x, y, scale, color) {
    pen.fillStyle = color || '#c4a47a';
    pen.fillRect(x - 8 * scale, y - 5 * scale, 16 * scale, 12 * scale);
    polygon(pen, [[x - 10 * scale, y - 5 * scale], [x, y - 13 * scale], [x + 10 * scale, y - 5 * scale]], '#765044');
    pen.fillStyle = '#4c4034';
    pen.fillRect(x - 2 * scale, y + 1 * scale, 4 * scale, 6 * scale);
  }

  function icon(pen, kind, cx, cy) {
    const name = String(kind || '').toLowerCase();
    pen.save();
    pen.translate(cx, cy);
    ellipse(pen, 0, 15, 15, 3, 'rgba(30, 30, 20, .22)');
    if (['village', 'town', 'fort'].includes(name)) {
      house(pen, -8, 5, 0.85, '#c7a47a');
      house(pen, 9, 8, 0.72, '#b98e68');
      if (name === 'fort') line(pen, -18, 14, 18, 14, '#6b5138', 3);
    } else if (['camp', 'den', 'cave', 'lookout'].includes(name)) {
      if (name === 'camp' || name === 'lookout') {
        polygon(pen, [[-15, 13], [0, -13], [15, 13]], '#8b6948');
        line(pen, 0, -13, 0, 15, '#4c3c30', 2);
        polygon(pen, [[0, -13], [15, 13], [4, 13]], '#5e4938');
      } else {
        ellipse(pen, 0, 5, 17, 13, '#62584a');
        pen.fillStyle = '#292b2b';
        pen.beginPath();
        pen.arc(0, 9, 9, Math.PI, 0);
        pen.lineTo(9, 16);
        pen.lineTo(-9, 16);
        pen.closePath();
        pen.fill();
      }
    } else if (['shrine', 'menhir', 'stones', 'cairn'].includes(name)) {
      polygon(pen, [[-13, 15], [-10, -10], [-5, -14], [-3, 15]], '#8b8b7d');
      polygon(pen, [[3, 15], [5, -7], [11, -11], [14, 15]], '#a09b87');
      ellipse(pen, 0, 14, 17, 4, '#767568');
      if (name === 'cairn') ellipse(pen, 0, 4, 9, 5, '#aaa18a');
    } else if (['tower', 'keep', 'ruin'].includes(name)) {
      pen.fillStyle = name === 'ruin' ? '#777469' : '#a39a82';
      pen.fillRect(-10, -15, 20, 31);
      polygon(pen, [[-13, -15], [0, -25], [13, -15]], name === 'ruin' ? '#5e5c55' : '#6c5144');
      pen.fillStyle = '#3c3b38';
      pen.fillRect(-3, 3, 6, 13);
      if (name === 'ruin') polygon(pen, [[-10, -15], [-3, -21], [2, -15], [8, -20], [10, -15]], '#777469');
    } else {
      line(pen, 0, 16, 0, -15, '#65492f', 3);
      polygon(pen, [[-2, -13], [15, -13], [19, -8], [15, -3], [-2, -3]], '#b28a55');
      polygon(pen, [[2, 0], [-14, 0], [-18, 5], [-14, 10], [2, 10]], '#c09a62');
    }
    pen.restore();
  }

  function party(pen, cx, cy) {
    const heroes = typeof Game !== 'undefined' && Game && typeof Game.party === 'function' ? Game.party() : [];
    const hero = heroes.find(h => h && !h.dead && num(h.hp) > 0) || heroes[0] || null;
    const color = hero && hero.color ? hero.color : '#c8502c';
    let drawn = false;
    if (typeof View !== 'undefined' && View && typeof View.figure === 'function') {
      try {
        View.figure(pen, { shape: 'humanoid', colors: { main: color, second: '#303849' }, gear: [], shadow: false }, cx, cy + 14, 28);
        drawn = true;
      } catch (error) {
        /* The simple figure below is a fallback for an incomplete view. */
      }
    }
    ellipse(pen, cx, cy + 15, 10, 3, 'rgba(20, 20, 20, .3)');
    line(pen, cx + 10, cy + 14, cx + 10, cy - 22, '#4b3828', 2);
    polygon(pen, [[cx + 11, cy - 22], [cx + 25, cy - 17], [cx + 11, cy - 11]], color);
    if (!drawn) {
      ellipse(pen, cx, cy - 7, 4, 4, '#d2a47c');
      line(pen, cx, cy - 3, cx, cy + 10, color, 5);
      line(pen, cx, cy + 9, cx - 5, cy + 16, '#303849', 2);
      line(pen, cx, cy + 9, cx + 5, cy + 16, '#303849', 2);
    }
  }

  function draw() {
    if (typeof document === 'undefined' || typeof G === 'undefined' || !G) return;
    const canvas = document.getElementById('overCanvas'), m = map();
    if (!canvas || !m || !Array.isArray(m.grid) || !m.grid.length) return;
    const pen = canvas.getContext && canvas.getContext('2d');
    if (!pen) return;
    if (typeof Wild !== 'undefined' && Wild && typeof Wild.look === 'function' &&
      (!G.seen || !Array.isArray(G.seen[G.map]))) Wild.look();
    const width = canvas.width || 960, height = canvas.height || 600;
    const originX = width / 2 - (G.x + 0.5) * TILE, originY = height / 2 - (G.y + 0.5) * TILE;
    const p = palette(m), minX = Math.floor(-originX / TILE) - 1, maxX = Math.ceil((width - originX) / TILE) + 1;
    const minY = Math.floor(-originY / TILE) - 1, maxY = Math.ceil((height - originY) / TILE) + 1;
    canvas.dataset.tile = String(TILE);
    canvas.dataset.originX = String(originX);
    canvas.dataset.originY = String(originY);
    canvas.dataset.night = typeof Wild !== 'undefined' && Wild && typeof Wild.night === 'function' && Wild.night() ? 'true' : 'false';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Painted map of ' + (m.name || G.map));
    pen.clearRect(0, 0, width, height);
    pen.fillStyle = PARCHMENT;
    pen.fillRect(0, 0, width, height);
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const px = originX + x * TILE, py = originY + y * TILE;
        if (!seen(x, y, m)) {
          parchment(pen, x, y, px, py);
          continue;
        }
        const letter = at(x, y);
        pen.save();
        pen.beginPath();
        pen.rect(px, py, TILE, TILE);
        pen.clip();
        if (letter === 'T') forest(pen, x, y, px, py, p);
        else if (letter === 'n') hills(pen, x, y, px, py, p);
        else if (letter === '^') mountain(pen, x, y, px, py, p);
        else if (letter === '%') fen(pen, x, y, px, py, p);
        else if (letter === '~' || letter === '+') water(pen, x, y, px, py, m);
        else grass(pen, x, y, px, py, p, false);
        pen.restore();
      }
    }
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const letter = at(x, y);
        if ((letter === '=' || letter === '+') && seen(x, y, m)) {
          const px = originX + x * TILE, py = originY + y * TILE;
          pen.save();
          pen.beginPath();
          pen.rect(px, py, TILE, TILE);
          pen.clip();
          road(pen, x, y, px, py, m, p);
          pen.restore();
        }
      }
    }
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (!seen(x, y, m)) continue;
        const letter = at(x, y), place = m.sites && m.sites[letter];
        if (place) {
          const px = originX + x * TILE, py = originY + y * TILE;
          pen.save();
          pen.beginPath();
          pen.rect(px, py, TILE, TILE);
          pen.clip();
          icon(pen, place.icon, px + TILE / 2, py + TILE / 2);
          pen.restore();
        }
      }
    }
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (!seen(x, y, m) || inSight(x, y, m)) continue;
        pen.fillStyle = 'rgba(30, 20, 15, .32)';
        pen.fillRect(originX + x * TILE, originY + y * TILE, TILE, TILE);
      }
    }
    if (canvas.dataset.night === 'true') {
      pen.fillStyle = 'rgba(8, 15, 30, .58)';
      pen.fillRect(0, 0, width, height);
    }
    party(pen, width / 2, height / 2);
    return canvas;
  }

  return { draw, TILE };
})();
