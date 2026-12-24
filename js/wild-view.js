'use strict';

const WildView = (() => {
  const TILE = 44;
  const PARCHMENT = '#d8c89f';
  const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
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

  /* Art variation is a coordinate hash, never a game roll. */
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

  function night() {
    return typeof Wild !== 'undefined' && Wild && typeof Wild.night === 'function' && Wild.night();
  }

  function inSight(x, y, m) {
    if (typeof G === 'undefined' || !G) return false;
    const here = at(G.x, G.y);
    let radius = night() ? 2.2 : 4.2;
    if (here === 'n') radius += 2;
    else if (here === 'T' || here === '%') radius -= 1.2;
    return Math.hypot(x - G.x, y - G.y) <= radius;
  }

  function palette(m) {
    return PALETTES[m && m.colors] || PALETTES.vale;
  }

  function shade(color, factor) {
    const value = parseInt(color.slice(1), 16);
    const r = Math.max(0, Math.min(255, Math.round((value >> 16) * factor)));
    const g = Math.max(0, Math.min(255, Math.round(((value >> 8) & 255) * factor)));
    const b = Math.max(0, Math.min(255, Math.round((value & 255) * factor)));
    return 'rgb(' + r + ', ' + g + ', ' + b + ')';
  }

  function rgba(color, alpha) {
    const value = parseInt(color.slice(1), 16);
    return 'rgba(' + ((value >> 16) & 255) + ', ' + ((value >> 8) & 255) + ', ' + (value & 255) + ', ' + alpha + ')';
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
    if (typeof pen.ellipse === 'function') pen.ellipse(x, y, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
    else pen.arc(x, y, Math.max(0.5, Math.max(rx, ry)), 0, Math.PI * 2);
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

  function softPatch(pen, x, y, radius, color, alpha) {
    if (radius <= 0 || alpha <= 0) return;
    pen.save();
    if (typeof pen.createRadialGradient === 'function') {
      const gradient = pen.createRadialGradient(x, y, radius * 0.05, x, y, radius);
      gradient.addColorStop(0, rgba(color, alpha));
      gradient.addColorStop(0.55, rgba(color, alpha * 0.65));
      gradient.addColorStop(1, rgba(color, 0));
      pen.fillStyle = gradient;
    } else {
      pen.globalAlpha = alpha;
      pen.fillStyle = color;
    }
    pen.beginPath();
    pen.arc(x, y, radius, 0, Math.PI * 2);
    pen.fill();
    pen.restore();
  }

  function center(x, y, originX, originY) {
    return { x: originX + (x + 0.5) * TILE, y: originY + (y + 0.5) * TILE };
  }

  function clipCells(pen, cells, originX, originY) {
    if (!cells.length) return false;
    pen.beginPath();
    for (const cell of cells) pen.rect(originX + cell.x * TILE, originY + cell.y * TILE, TILE, TILE);
    pen.clip();
    return true;
  }

  function moveCurve(pen, a, b, bend) {
    const dx = b.x - a.x, dy = b.y - a.y, length = Math.hypot(dx, dy) || 1;
    const offset = bend || 0;
    pen.moveTo(a.x, a.y);
    pen.quadraticCurveTo((a.x + b.x) / 2 - dy / length * offset,
      (a.y + b.y) / 2 + dx / length * offset, b.x, b.y);
  }

  function parchment(pen, cells, originX, originY, width, height) {
    pen.fillStyle = PARCHMENT;
    pen.fillRect(0, 0, width, height);
    for (const cell of cells) {
      const px = originX + cell.x * TILE, py = originY + cell.y * TILE;
      softPatch(pen, px + hash(cell.x, cell.y, 71) * TILE, py + hash(cell.x, cell.y, 72) * TILE,
        24 + hash(cell.x, cell.y, 73) * 28, '#a58c5e', 0.045);
      for (let i = 0; i < 4; i++) {
        const gx = px + hash(cell.x, cell.y, i + 80) * TILE;
        const gy = py + hash(cell.x, cell.y, i + 90) * TILE;
        const length = 4 + hash(cell.x, cell.y, i + 100) * 10;
        line(pen, gx, gy, gx + length, gy + (hash(cell.x, cell.y, i + 110) - 0.5) * 3,
          'rgba(112, 91, 57, .13)', 0.65);
      }
    }
    if (typeof pen.createLinearGradient === 'function') {
      const top = pen.createLinearGradient(0, 0, 0, 34);
      top.addColorStop(0, 'rgba(91, 67, 39, .18)');
      top.addColorStop(1, 'rgba(91, 67, 39, 0)');
      pen.fillStyle = top;
      pen.fillRect(0, 0, width, 34);
      const bottom = pen.createLinearGradient(0, height - 30, 0, height);
      bottom.addColorStop(0, 'rgba(91, 67, 39, 0)');
      bottom.addColorStop(1, 'rgba(91, 67, 39, .16)');
      pen.fillStyle = bottom;
      pen.fillRect(0, height - 30, width, 30);
      const left = pen.createLinearGradient(0, 0, 28, 0);
      left.addColorStop(0, 'rgba(91, 67, 39, .14)');
      left.addColorStop(1, 'rgba(91, 67, 39, 0)');
      pen.fillStyle = left;
      pen.fillRect(0, 0, 28, height);
      const right = pen.createLinearGradient(width - 28, 0, width, 0);
      right.addColorStop(0, 'rgba(91, 67, 39, 0)');
      right.addColorStop(1, 'rgba(91, 67, 39, .14)');
      pen.fillStyle = right;
      pen.fillRect(width - 28, 0, 28, height);
    }
    for (let i = 0; i < 34; i++) {
      const x = hash(i, 4, 601) * width, y = hash(i, 8, 602) * height;
      const vertical = i % 2 === 0;
      line(pen, x, y, x + (vertical ? 2 : 8), y + (vertical ? 8 : 2), 'rgba(105, 79, 46, .13)', 0.7);
    }
  }

  function roadLetter(letter) {
    return letter === '=' || letter === '+';
  }

  function riverLetter(letter) {
    return letter === '~' || letter === '+';
  }

  function riverKnown(x, y, m) {
    if (!seen(x, y, m)) return false;
    return riverLetter(at(x, y));
  }

  function roadKnown(x, y, m) {
    if (!seen(x, y, m)) return false;
    return roadLetter(at(x, y));
  }

  function isolatedRoad(x, y, m, letter) {
    if (!roadLetter(letter)) return false;
    for (const d of DIRS) {
      const nx = x + d[0], ny = y + d[1];
      if (seen(nx, ny, m) && !roadLetter(at(nx, ny))) return false;
    }
    return true;
  }

  function placeAt(x, y, m) {
    if (!seen(x, y, m) || !m.sites) return null;
    const letter = at(x, y);
    return own(m.sites, letter) ? { letter, place: m.sites[letter] } : null;
  }

  function terrainBase(pen, cells, m, p, originX, originY) {
    for (const cell of cells) {
      const x = cell.x, y = cell.y, px = originX + x * TILE, py = originY + y * TILE;
      const letter = at(x, y), cx = px + TILE / 2, cy = py + TILE / 2;
      if (isolatedRoad(x, y, m, letter)) continue;
      pen.fillStyle = p.grass;
      pen.fillRect(px, py, TILE, TILE);
      if (letter === '^') softPatch(pen, cx, cy, 34, p.rock, 0.28);
      else if (letter === 'T') softPatch(pen, cx, cy, 34, p.dark, 0.34);
      else if (letter === 'n') softPatch(pen, cx, cy, 31, p.hill, 0.18);
      else if (letter === '%') softPatch(pen, cx, cy, 32, '#405f55', 0.25);
    }
  }

  function grassTexture(pen, cells, m, p, originX, originY) {
    for (const cell of cells) {
      const x = cell.x, y = cell.y, letter = at(x, y);
      if (riverLetter(letter) || isolatedRoad(x, y, m, letter)) continue;
      const px = originX + x * TILE, py = originY + y * TILE;
      const cx = px + hash(x, y, 301) * TILE, cy = py + hash(x, y, 302) * TILE;
      const color = hash(x, y, 303) > 0.48 ? p.light : p.dark;
      softPatch(pen, cx, cy, 25 + hash(x, y, 304) * 34, color, 0.12 + hash(x, y, 305) * 0.1);
      softPatch(pen, px + hash(x, y, 306) * TILE, py + hash(x, y, 307) * TILE,
        22 + hash(x, y, 308) * 28, hash(x, y, 309) > 0.5 ? p.dark : p.light, 0.1);
      for (let i = 0; i < 20; i++) {
        const gx = px + 2 + hash(x, y, i + 310) * 40;
        const gy = py + 2 + hash(x, y, i + 330) * 40;
        const light = hash(x, y, i + 350) > 0.43;
        ellipse(pen, gx, gy, 0.35 + hash(x, y, i + 370) * 0.65, 0.35 + hash(x, y, i + 390) * 0.55,
          light ? rgba(p.light, 0.46) : rgba(p.dark, 0.38));
      }
      if (letter === '.' || letter === '=' || placeAt(x, y, m)) {
        for (let i = 0; i < 2; i++) {
          const gx = px + 5 + hash(x, y, i + 410) * 34, gy = py + 8 + hash(x, y, i + 420) * 30;
          line(pen, gx, gy, gx - 1, gy - 4, rgba(p.dark, 0.42), 0.8);
          line(pen, gx, gy, gx + 2, gy - 3, rgba(p.light, 0.46), 0.7);
        }
      }
    }
  }

  function treeShadow(pen, x, y, size) {
    ellipse(pen, x + size * 0.22, y + 2, size * 0.48, size * 0.17, 'rgba(25, 42, 28, .25)');
  }

  function conifer(pen, x, y, size, p) {
    line(pen, x, y + 1, x, y - size * 0.78, '#5b4935', Math.max(1.2, size * 0.1));
    for (let i = 0; i < 3; i++) {
      const baseY = y - size * (0.12 + i * 0.23);
      const topY = y - size * (0.65 + i * 0.18);
      const half = size * (0.43 - i * 0.08);
      polygon(pen, [[x - half, baseY], [x, topY], [x + half, baseY]], shade(p.dark, 0.72));
      polygon(pen, [[x - half, baseY], [x, topY], [x, baseY]], shade(p.dark, 1.12));
      line(pen, x, topY + 2, x + half * 0.72, baseY - 1, rgba(p.light, 0.42), 0.7);
    }
  }

  function deciduous(pen, x, y, size, p, seed) {
    line(pen, x, y + 1, x - 1, y - size * 0.72, '#624a34', Math.max(1.2, size * 0.11));
    line(pen, x - 1, y - size * 0.48, x - size * 0.28, y - size * 0.72, '#624a34', 0.9);
    const crownY = y - size * 0.78;
    ellipse(pen, x + 2, crownY + 2, size * 0.48, size * 0.39, shade(p.dark, 0.68));
    for (let i = 0; i < 5; i++) {
      const angle = i * 2.1 + seed * 3;
      const lx = x + Math.cos(angle) * size * 0.22;
      const ly = crownY + Math.sin(angle) * size * 0.16;
      const color = i === 0 ? shade(p.dark, 1.2) : (i % 2 ? p.dark : shade(p.dark, 1.35));
      ellipse(pen, lx, ly, size * (0.23 + hash(seed, i, 501) * 0.1), size * (0.2 + hash(seed, i, 502) * 0.1), color);
    }
    ellipse(pen, x - size * 0.18, crownY - size * 0.2, size * 0.2, size * 0.16, rgba(p.light, 0.72));
    line(pen, x - size * 0.28, crownY - size * 0.28, x + size * 0.18, crownY - size * 0.38,
      rgba(p.light, 0.52), 0.75);
  }

  function forest(pen, cells, m, p, originX, originY) {
    const trees = [];
    for (const cell of cells) {
      if (at(cell.x, cell.y) !== 'T') continue;
      const x = cell.x, y = cell.y, px = originX + x * TILE, py = originY + y * TILE;
      softPatch(pen, px + 22, py + 23, 31, p.dark, 0.28);
      for (let i = 0; i < 3; i++) {
        const sx = px + 4 + hash(x, y, i + 560) * 36, sy = py + 20 + hash(x, y, i + 570) * 20;
        ellipse(pen, sx + 2, sy + 2, 5 + hash(x, y, i + 580) * 3, 3, 'rgba(25, 42, 28, .22)');
        ellipse(pen, sx, sy, 4 + hash(x, y, i + 581) * 3, 3 + hash(x, y, i + 582) * 2,
          i % 2 ? shade(p.dark, 1.15) : p.dark);
        ellipse(pen, sx - 1, sy - 1, 2, 1.5, rgba(p.light, 0.35));
      }
      for (let i = 0; i < 5; i++) {
        const tx = px + 5 + hash(x, y, i + 510) * 34;
        const ty = py + 15 + hash(x, y, i + 520) * 25;
        const size = 9 + hash(x, y, i + 530) * 11;
        trees.push({ x: tx, y: ty, size, seed: hash(x, y, i + 540), conifer: hash(x, y, i + 550) > 0.46 });
      }
    }
    for (const tree of trees) treeShadow(pen, tree.x, tree.y, tree.size);
    for (const tree of trees) {
      if (tree.conifer) conifer(pen, tree.x, tree.y, tree.size, p);
      else deciduous(pen, tree.x, tree.y, tree.size, p, tree.seed);
    }
  }

  function hill(pen, x, y, px, py, p) {
    const cx = px + 10 + hash(x, y, 610) * 24;
    const base = py + 37 + hash(x, y, 611) * 5;
    const width = 19 + hash(x, y, 612) * 15;
    const lift = 11 + hash(x, y, 613) * 13;
    const side = hash(x, y, 614) > 0.5 ? -1 : 1;
    ellipse(pen, cx + 4, base + 2, width * 0.98, 4, 'rgba(38, 55, 32, .22)');
    if (hash(x, y, 615) > 0.42) {
      const bx = cx + side * width * 0.62, bw = width * 0.62, bl = lift * 0.62;
      pen.fillStyle = shade(p.hill, 0.7);
      pen.beginPath();
      pen.moveTo(bx - bw, base);
      pen.bezierCurveTo(bx - bw * 0.6, base - bl * 0.4, bx - bw * 0.2, base - bl, bx, base - bl);
      pen.bezierCurveTo(bx + bw * 0.45, base - bl * 0.8, bx + bw * 0.7, base - bl * 0.25, bx + bw, base);
      pen.closePath();
      pen.fill();
    }
    pen.fillStyle = shade(p.hill, 0.72);
    pen.beginPath();
    pen.moveTo(cx - width, base);
    pen.bezierCurveTo(cx - width * 0.72, base - lift * 0.25, cx - width * 0.42, base - lift * 0.88, cx, base - lift);
    pen.bezierCurveTo(cx + width * 0.42, base - lift * 0.88, cx + width * 0.72, base - lift * 0.25, cx + width, base);
    pen.closePath();
    pen.fill();
    if (typeof pen.createLinearGradient === 'function') {
      const face = pen.createLinearGradient(cx, base - lift, cx, base);
      face.addColorStop(0, shade(p.hill, 1.2));
      face.addColorStop(0.55, p.hill);
      face.addColorStop(1, shade(p.hill, 0.8));
      pen.fillStyle = face;
    } else pen.fillStyle = p.hill;
    pen.beginPath();
    pen.moveTo(cx - width, base);
    pen.bezierCurveTo(cx - width * 0.72, base - lift * 0.25, cx - width * 0.42, base - lift * 0.88, cx, base - lift);
    pen.bezierCurveTo(cx + width * 0.42, base - lift * 0.88, cx + width * 0.72, base - lift * 0.25, cx + width, base);
    pen.closePath();
    pen.fill();
    pen.fillStyle = 'rgba(40, 55, 35, .16)';
    pen.beginPath();
    pen.moveTo(cx, base - lift);
    pen.bezierCurveTo(cx + side * width * 0.2, base - lift * 0.65, cx + side * width * 0.55, base - lift * 0.25, cx + side * width, base);
    pen.lineTo(cx, base);
    pen.closePath();
    pen.fill();
    pen.strokeStyle = rgba(p.light, 0.72);
    pen.lineWidth = 1;
    pen.beginPath();
    pen.moveTo(cx - width * 0.68, base - 3);
    pen.bezierCurveTo(cx - width * 0.35, base - lift * 0.55, cx - width * 0.08, base - lift * 0.82, cx + width * 0.28, base - lift * 0.52);
    pen.stroke();
    pen.strokeStyle = 'rgba(48, 61, 39, .3)';
    pen.beginPath();
    pen.moveTo(cx - width * 0.45, base - 2);
    pen.bezierCurveTo(cx - width * 0.1, base - lift * 0.35, cx + width * 0.25, base - lift * 0.4, cx + width * 0.58, base - 2);
    pen.stroke();
    for (let i = 0; i < 4; i++) {
      const gx = cx - width * 0.6 + hash(x, y, i + 616) * width * 1.2;
      const gy = base - 3 - hash(x, y, i + 617) * lift * 0.45;
      ellipse(pen, gx, gy, 0.7, 0.5, rgba(p.light, 0.45));
    }
  }

  function hills(pen, cells, m, p, originX, originY) {
    for (const cell of cells) {
      if (at(cell.x, cell.y) !== 'n') continue;
      hill(pen, cell.x, cell.y, originX + cell.x * TILE, originY + cell.y * TILE, p);
    }
  }

  function peak(x, y, px, py) {
    return {
      cx: px + 10 + hash(x, y, 710) * 24,
      top: py + 1 + hash(x, y, 711) * 9,
      base: py + 42,
      half: 18 + hash(x, y, 712) * 14
    };
  }

  function mountain(pen, x, y, px, py, p) {
    const q = peak(x, y, px, py), cx = q.cx, top = q.top, base = q.base, half = q.half;
    const left = cx - half, right = cx + half;
    const backX = cx + (hash(x, y, 714) - 0.5) * 20, backTop = top + 8 + hash(x, y, 715) * 8;
    polygon(pen, [[left + 4, base + 3], [cx + 5, top + 5], [right + 4, base + 3]], 'rgba(30, 40, 39, .22)');
    polygon(pen, [[left - 3, base], [backX - 9, backTop + 13], [backX, backTop], [backX + 10, backTop + 14], [right + 3, base]],
      shade(p.rock, 0.62));
    polygon(pen, [[left, base], [cx - half * 0.55, top + 18], [cx - 5, top + 8], [cx, top],
      [cx + 5, top + 9], [cx + half * 0.55, top + 17], [right, base]], shade(p.rock, 0.9));
    polygon(pen, [[left, base], [cx, top], [cx - 2, base]], shade(p.rock, 1.22));
    polygon(pen, [[cx, top], [right, base], [cx + 4, base]], shade(p.rock, 0.62));
    if (p === PALETTES.cold || hash(x, y, 716) > 0.3) {
      const cap = 4 + hash(x, y, 717) * 4;
      polygon(pen, [[cx - 5, top + 8], [cx, top], [cx + 5, top + 9], [cx + cap, top + 14],
        [cx + 1, top + 11], [cx - 3, top + 15], [cx - cap, top + 12]], p === PALETTES.cold ? '#e5e5d9' : '#ddd9c7');
    }
    line(pen, cx, top + 15, cx - 7, base - 3, 'rgba(30, 35, 34, .5)', 1.2);
    line(pen, cx + 2, top + 17, cx + 12, base - 2, 'rgba(30, 35, 34, .4)', 1);
    line(pen, cx - 10, top + 19, cx - 15, base - 5, rgba(p.light, 0.46), 0.8);
    line(pen, cx - 4, top + 23, cx + 5, top + 27, 'rgba(30, 35, 34, .32)', 0.8);
    for (let i = 0; i < 5; i++) {
      const sx = left + hash(x, y, i + 720) * half * 2, sy = base - 2 - hash(x, y, i + 730) * 5;
      ellipse(pen, sx, sy, 0.8 + hash(x, y, i + 740), 0.7, rgba(p.rock, 0.65));
    }
  }

  function mountains(pen, cells, m, p, originX, originY) {
    for (const cell of cells) {
      if (at(cell.x, cell.y) !== '^') continue;
      for (const d of [[1, 0], [0, 1]]) {
        const nx = cell.x + d[0], ny = cell.y + d[1];
        if (!seen(nx, ny, m) || at(nx, ny) !== '^') continue;
        const a = peak(cell.x, cell.y, originX + cell.x * TILE, originY + cell.y * TILE);
        const b = peak(nx, ny, originX + nx * TILE, originY + ny * TILE);
        const mx = (a.cx + b.cx) / 2 + (hash(cell.x, cell.y, 750) - 0.5) * 8;
        const my = (a.top + b.top) / 2 + 8 + hash(cell.x, cell.y, 751) * 6;
        pen.strokeStyle = 'rgba(35, 40, 38, .38)';
        pen.lineWidth = 4;
        pen.beginPath();
        pen.moveTo(a.cx, a.top + 12);
        pen.lineTo(mx, my);
        pen.lineTo(b.cx, b.top + 12);
        pen.stroke();
        pen.strokeStyle = rgba(p.light, 0.35);
        pen.lineWidth = 1;
        pen.stroke();
      }
    }
    for (const cell of cells) {
      if (at(cell.x, cell.y) !== '^') continue;
      mountain(pen, cell.x, cell.y, originX + cell.x * TILE, originY + cell.y * TILE, p);
    }
  }

  function fen(pen, cells, m, p, originX, originY) {
    for (const cell of cells) {
      if (at(cell.x, cell.y) !== '%') continue;
      const x = cell.x, y = cell.y, px = originX + x * TILE, py = originY + y * TILE;
      softPatch(pen, px + 19, py + 28, 23, '#365b55', 0.32);
      ellipse(pen, px + 14, py + 31, 12, 5, 'rgba(60, 91, 80, .58)');
      ellipse(pen, px + 34, py + 14, 8, 3, 'rgba(70, 100, 90, .5)');
      line(pen, px + 5, py + 30, px + 20, py + 28, 'rgba(198, 215, 190, .42)', 0.8);
      for (let i = 0; i < 9; i++) {
        const rx = px + 4 + hash(x, y, i + 770) * 36;
        const ry = py + 39 - hash(x, y, i + 780) * 25;
        const tall = 7 + hash(x, y, i + 790) * 9;
        line(pen, rx, ry, rx + (hash(x, y, i + 800) - 0.5) * 4, ry - tall, '#536b45', 1.1);
        ellipse(pen, rx, ry - tall, 1.4, 2.8, '#8b8150');
      }
    }
  }

  const ALL_DIAGONALS = [[1, -1], [1, 1], [-1, 1], [-1, -1]];

  function pairKey(a, b) {
    return a.key < b.key ? a.key + '|' + b.key : b.key + '|' + a.key;
  }

  function findRoot(parent, key) {
    let root = key;
    while (parent.get(root) !== root) root = parent.get(root);
    while (parent.get(key) !== key) {
      const next = parent.get(key);
      parent.set(key, root);
      key = next;
    }
    return root;
  }

  function joinNetworks(parent, a, b) {
    const ar = findRoot(parent, a), br = findRoot(parent, b);
    if (ar !== br) parent.set(br, ar);
  }

  function riverCenter(x, y, originX, originY) {
    const c = center(x, y, originX, originY);
    return { x: c.x + (hash(x, y, 861) - 0.5) * 5, y: c.y + (hash(x, y, 862) - 0.5) * 5 };
  }

  function pruneRiverEdges(nodes, edges, parent) {
    const full = new Map(), treeParent = new Map(), tree = [], treeEdges = new Map();
    for (const node of nodes) {
      full.set(node.key, []);
      treeParent.set(node.key, node.key);
      treeEdges.set(node.key, []);
    }
    for (const edge of edges) {
      full.get(edge.a.key).push(edge);
      full.get(edge.b.key).push(edge);
    }
    const endpoints = new Set();
    for (const node of nodes) if (full.get(node.key).length <= 1) endpoints.add(findRoot(parent, node.key));
    for (const edge of edges) {
      const ar = findRoot(treeParent, edge.a.key), br = findRoot(treeParent, edge.b.key);
      if (ar === br) continue;
      treeParent.set(br, ar);
      tree.push(edge);
      treeEdges.get(edge.a.key).push(edge);
      treeEdges.get(edge.b.key).push(edge);
    }
    const removed = new Set();
    let changed = true;
    while (changed) {
      changed = false;
      for (const node of nodes) {
        const links = treeEdges.get(node.key).filter(edge => !removed.has(edge));
        if (links.length !== 1 || full.get(node.key).length <= 1 || !endpoints.has(findRoot(parent, node.key))) continue;
        removed.add(links[0]);
        changed = true;
      }
    }
    const finalEdges = tree.filter(edge => !removed.has(edge)), degree = new Map();
    for (const node of nodes) degree.set(node.key, 0);
    for (const edge of finalEdges) {
      degree.set(edge.a.key, degree.get(edge.a.key) + 1);
      degree.set(edge.b.key, degree.get(edge.b.key) + 1);
    }
    const pruned = new Set();
    for (const node of nodes) {
      if (full.get(node.key).length > 1 && degree.get(node.key) === 0) pruned.add(node.key);
    }
    return { edges: finalEdges, pruned };
  }

  /* Orthogonal links come first; a diagonal is kept only if it joins new land. */
  function buildNetwork(m, originX, originY, water) {
    const nodes = [], byKey = new Map(), parent = new Map(), edges = [], edgeKeys = new Set();
    const addNode = (kind, x, y) => {
      const key = kind + x + ',' + y;
      if (byKey.has(key)) return byKey.get(key);
      const node = { key, kind, x, y, c: water ? riverCenter(x, y, originX, originY) : center(x, y, originX, originY) };
      byKey.set(key, node);
      parent.set(key, key);
      nodes.push(node);
      return node;
    };
    const size = dimensions(m);
    for (let y = 0; y < size.height; y++) {
      for (let x = 0; x < size.width; x++) {
        if (water) {
          if (riverKnown(x, y, m)) addNode('w', x, y);
        } else {
          if (roadKnown(x, y, m)) addNode('r', x, y);
          if (placeAt(x, y, m)) addNode('s', x, y);
        }
      }
    }
    const addEdge = (a, b) => {
      if (!a || !b || a === b) return;
      const key = pairKey(a, b);
      if (edgeKeys.has(key)) return;
      edgeKeys.add(key);
      edges.push({ id: edges.length, a, b });
      joinNetworks(parent, a.key, b.key);
    };
    const sources = nodes.filter(node => water ? node.kind === 'w' : node.kind === 'r');
    for (const node of sources) {
      for (const d of DIRS) {
        const nx = node.x + d[0], ny = node.y + d[1];
        if (water) {
          if (riverKnown(nx, ny, m)) addEdge(node, byKey.get('w' + nx + ',' + ny));
        } else if (roadKnown(nx, ny, m)) {
          addEdge(node, byKey.get('r' + nx + ',' + ny));
        } else if (placeAt(nx, ny, m)) {
          addEdge(node, byKey.get('s' + nx + ',' + ny));
        }
      }
    }
    const candidates = [], candidateKeys = new Set();
    for (const node of sources) {
      for (const d of ALL_DIAGONALS) {
        const nx = node.x + d[0], ny = node.y + d[1];
        let target = null, site = false;
        if (water) {
          if (!riverKnown(nx, ny, m)) continue;
          target = byKey.get('w' + nx + ',' + ny);
        } else {
          const otherRoad = roadKnown(nx, ny, m), otherPlace = placeAt(nx, ny, m);
          if (!otherRoad && !otherPlace) continue;
          target = byKey.get((otherRoad ? 'r' : 's') + nx + ',' + ny);
          site = !otherRoad;
        }
        if (!target) continue;
        const key = pairKey(node, target);
        if (candidateKeys.has(key)) continue;
        candidateKeys.add(key);
        candidates.push({ a: node, b: target, site, order: candidates.length });
      }
    }
    candidates.sort((a, b) => a.site === b.site ? a.order - b.order : (a.site ? -1 : 1));
    for (const candidate of candidates) {
      if (findRoot(parent, candidate.a.key) === findRoot(parent, candidate.b.key)) continue;
      addEdge(candidate.a, candidate.b);
    }
    const pruning = water ? pruneRiverEdges(nodes, edges, parent) : { edges, pruned: new Set() };
    const used = new Set();
    for (const edge of pruning.edges) {
      used.add(edge.a.key);
      used.add(edge.b.key);
    }
    const kept = nodes.filter(node => water ? !pruning.pruned.has(node.key) : (node.kind !== 's' || used.has(node.key)));
    return { nodes: kept, edges: pruning.edges };
  }

  function traceNetwork(network) {
    const adjacency = new Map(), visited = new Set(), paths = [];
    for (const node of network.nodes) adjacency.set(node.key, []);
    for (const edge of network.edges) {
      adjacency.get(edge.a.key).push(edge);
      adjacency.get(edge.b.key).push(edge);
    }
    const trace = (start, first) => {
      const points = [start.c];
      let current = start, edge = first;
      while (edge && !visited.has(edge.id)) {
        visited.add(edge.id);
        const next = edge.a === current ? edge.b : edge.a;
        points.push(next.c);
        current = next;
        const links = adjacency.get(current.key) || [];
        if (links.length !== 2) break;
        edge = links.find(link => !visited.has(link.id));
      }
      return points;
    };
    for (const node of network.nodes) {
      const links = adjacency.get(node.key);
      if (!links.length) paths.push([node.c]);
      else if (links.length !== 2) {
        for (const edge of links) if (!visited.has(edge.id)) paths.push(trace(node, edge));
      }
    }
    for (const edge of network.edges) if (!visited.has(edge.id)) paths.push(trace(edge.a, edge));
    return paths;
  }

  function moveSpline(pen, points) {
    if (points.length < 2) return;
    pen.moveTo(points[0].x, points[0].y);
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i - 1] || points[i], p1 = points[i];
      const p2 = points[i + 1], p3 = points[i + 2] || p2;
      pen.bezierCurveTo(p1.x + (p2.x - p0.x) / 7, p1.y + (p2.y - p0.y) / 7,
        p2.x - (p3.x - p1.x) / 7, p2.y - (p3.y - p1.y) / 7, p2.x, p2.y);
    }
  }

  function chaikin(points, iterations) {
    let result = points.map(point => ({ x: point.x, y: point.y }));
    for (let n = 0; n < iterations && result.length > 2; n++) {
      const next = [result[0]];
      for (let i = 0; i < result.length - 1; i++) {
        const a = result[i], b = result[i + 1];
        next.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 });
        next.push({ x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
      }
      next.push(result[result.length - 1]);
      result = next;
    }
    return result;
  }

  function addNetworkGeometry(pen, paths, iterations) {
    for (const points of paths) {
      if (points.length === 1) {
        const c = points[0];
        moveCurve(pen, { x: c.x - 7, y: c.y + 3 }, { x: c.x + 7, y: c.y - 3 }, 3);
      } else moveSpline(pen, chaikin(points, iterations || 0));
    }
  }

  function riverRipples(pen, nodes, originX, originY) {
    pen.save();
    if (!clipCells(pen, nodes, originX, originY)) {
      pen.restore();
      return;
    }
    pen.strokeStyle = 'rgba(224, 232, 207, .62)';
    pen.lineWidth = 0.8;
    pen.lineCap = 'round';
    for (const node of nodes) {
      for (let i = 0; i < 3; i++) {
        const rx = node.c.x + (hash(node.x, node.y, i + 860) - 0.5) * 17;
        const ry = node.c.y + (hash(node.x, node.y, i + 870) - 0.5) * 17;
        const length = 3 + hash(node.x, node.y, i + 880) * 5;
        pen.beginPath();
        pen.moveTo(rx - length, ry);
        pen.quadraticCurveTo(rx, ry - 1.8, rx + length, ry);
        pen.stroke();
      }
    }
    pen.restore();
  }

  function drawRiver(pen, m, seenCells, originX, originY) {
    const network = buildNetwork(m, originX, originY, true);
    if (!network.nodes.length) return;
    const paths = traceNetwork(network);
    pen.save();
    if (!clipCells(pen, seenCells, originX, originY)) {
      pen.restore();
      return;
    }
    pen.beginPath();
    addNetworkGeometry(pen, paths, 2);
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    pen.strokeStyle = 'rgba(38, 50, 45, .22)';
    pen.lineWidth = 46;
    pen.stroke();
    pen.strokeStyle = '#3d6967';
    pen.lineWidth = 39;
    pen.stroke();
    pen.strokeStyle = '#5798a8';
    pen.lineWidth = 31;
    pen.stroke();
    pen.strokeStyle = 'rgba(111, 174, 181, .48)';
    pen.lineWidth = 22;
    pen.stroke();
    pen.restore();
    riverRipples(pen, network.nodes, originX, originY);
  }

  function bridgeAngle(x, y, m) {
    let horizontal = 0, vertical = 0;
    for (const d of DIRS) {
      const nx = x + d[0], ny = y + d[1];
      if (!seen(nx, ny, m)) continue;
      if (roadKnown(nx, ny, m) || placeAt(nx, ny, m)) {
        if (d[0]) horizontal++;
        else vertical++;
      }
    }
    if (horizontal && vertical) return Math.atan2(vertical, horizontal);
    if (horizontal) return 0;
    if (vertical) return Math.PI / 2;
    if (riverKnown(x, y - 1, m) || riverKnown(x, y + 1, m)) return 0;
    if (riverKnown(x - 1, y, m) || riverKnown(x + 1, y, m)) return Math.PI / 2;
    return 0;
  }

  function bridge(pen, x, y, m, originX, originY) {
    const c = center(x, y, originX, originY), angle = bridgeAngle(x, y, m);
    pen.save();
    pen.translate(c.x, c.y);
    pen.rotate(angle);
    pen.fillStyle = 'rgba(30, 30, 25, .25)';
    pen.fillRect(-24, -10, 52, 27);
    pen.fillStyle = '#806044';
    pen.fillRect(-26, -13, 52, 26);
    pen.fillStyle = '#a47b50';
    pen.fillRect(-25, -11, 50, 22);
    for (let i = -21; i <= 21; i += 6) {
      line(pen, i, -11, i + 1, 11, i % 12 ? '#6e5038' : '#c09a67', 1);
    }
    line(pen, -26, -14, 26, -14, '#4e3e30', 2.2);
    line(pen, -26, 14, 26, 14, '#4e3e30', 2.2);
    line(pen, -25, -15, 25, -15, '#c09a67', 0.8);
    line(pen, -25, 13, 25, 13, '#c09a67', 0.8);
    for (const px of [-23, 23]) {
      line(pen, px, -16, px, 16, '#4e3e30', 2);
      ellipse(pen, px, -16, 1.5, 1.5, '#c09a67');
      ellipse(pen, px, 16, 1.5, 1.5, '#c09a67');
    }
    pen.restore();
  }

  function roadGrain(pen, nodes, originX, originY) {
    for (const node of nodes) {
      for (let i = 0; i < 3; i++) {
        const rx = node.c.x - 6 + hash(node.x, node.y, i + 930) * 12;
        const ry = node.c.y - 6 + hash(node.x, node.y, i + 940) * 12;
        ellipse(pen, rx, ry, 0.8 + hash(node.x, node.y, i + 950), 0.6, 'rgba(80, 60, 40, .32)');
      }
    }
  }

  function drawRoads(pen, m, seenCells, originX, originY, p) {
    const network = buildNetwork(m, originX, originY, false);
    if (!network.nodes.length) return;
    const paths = traceNetwork(network), nodes = network.nodes.filter(node => node.kind === 'r');
    pen.save();
    if (!clipCells(pen, seenCells, originX, originY)) {
      pen.restore();
      return;
    }
    pen.beginPath();
    addNetworkGeometry(pen, paths, 1);
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    pen.strokeStyle = 'rgba(74, 57, 38, .42)';
    pen.lineWidth = 20;
    pen.stroke();
    pen.strokeStyle = p.road;
    pen.lineWidth = 15;
    pen.stroke();
    pen.strokeStyle = 'rgba(224, 194, 139, .34)';
    pen.lineWidth = 8;
    pen.stroke();
    roadGrain(pen, nodes, originX, originY);
    pen.restore();
    pen.save();
    if (clipCells(pen, seenCells, originX, originY)) {
      for (const node of nodes) {
        if (at(node.x, node.y) === '+') bridge(pen, node.x, node.y, m, originX, originY);
      }
    }
    pen.restore();
  }

  function house(pen, x, y, scale, color, seed) {
    const w = 16 * scale, h = 12 * scale;
    ellipse(pen, x + 2 * scale, y + 8 * scale, 11 * scale, 2.5 * scale, 'rgba(30, 30, 20, .22)');
    pen.fillStyle = shade(color, 0.82);
    pen.fillRect(x - w / 2, y - 5 * scale, w, h);
    polygon(pen, [[x - w / 2 - 2 * scale, y - 5 * scale], [x, y - 13 * scale], [x + w / 2 + 2 * scale, y - 5 * scale]], '#765044');
    polygon(pen, [[x - w / 2 - 2 * scale, y - 5 * scale], [x, y - 13 * scale], [x, y - 5 * scale]], '#a47655');
    line(pen, x - w / 2, y - 5 * scale, x + w / 2, y - 5 * scale, '#4c4034', 1);
    line(pen, x - w / 2 + 2 * scale, y, x + w / 2 - 2 * scale, y, rgba('#e0c28b', 0.45), 0.7);
    pen.fillStyle = '#4c4034';
    pen.fillRect(x - 2 * scale, y + 1 * scale, 4 * scale, 6 * scale);
    pen.fillStyle = '#e3b54a';
    pen.fillRect(x + 4 * scale, y - 1 * scale, 2.5 * scale, 2.5 * scale);
    line(pen, x + 5 * scale, y - 12 * scale, x + 5 * scale, y - 18 * scale, '#655044', 2 * scale);
    if (hash(seed, 2, 1000) > 0.45) {
      pen.strokeStyle = 'rgba(210, 211, 190, .35)';
      pen.lineWidth = 0.8;
      pen.beginPath();
      pen.moveTo(x + 5 * scale, y - 19 * scale);
      pen.bezierCurveTo(x + 1 * scale, y - 23 * scale, x + 10 * scale, y - 25 * scale, x + 6 * scale, y - 29 * scale);
      pen.stroke();
    }
  }

  function icon(pen, kind, cx, cy, seed) {
    const name = String(kind || '').toLowerCase();
    const glow = ['shrine', 'camp', 'lookout'].includes(name) ? '#e3b54a' : '#b9c2a0';
    softPatch(pen, cx - 4, cy - 7, 27, glow, name === 'ruin' ? 0.07 : 0.12);
    pen.save();
    pen.translate(cx, cy);
    ellipse(pen, 0, 15, 15, 3, 'rgba(30, 30, 20, .25)');
    if (['village', 'town', 'fort', 'hamlet', 'cottage', 'farm'].includes(name)) {
      house(pen, -8, 5, 0.85, '#c7a47a', seed);
      house(pen, 9, 8, 0.72, '#b98e68', seed + 1);
      if (name === 'fort') {
        line(pen, -18, 14, 18, 14, '#6b5138', 3);
        for (let x = -17; x <= 17; x += 6) line(pen, x, 10, x, 17, '#4e3e30', 1.4);
      } else if (name === 'farm') {
        line(pen, -18, 15, 18, 15, '#8b6948', 1.2);
        for (let x = -16; x <= 16; x += 8) line(pen, x, 11, x, 17, '#8b6948', 1);
      } else if (name === 'cottage') {
        ellipse(pen, 15, 12, 3, 2, '#8b8150');
      }
    } else if (['camp', 'den', 'cave', 'lookout'].includes(name)) {
      if (name === 'camp' || name === 'lookout') {
        polygon(pen, [[-15, 13], [0, -13], [15, 13]], '#8b6948');
        polygon(pen, [[0, -13], [15, 13], [4, 13]], '#5e4938');
        line(pen, 0, -13, 0, 15, '#4c3c30', 2);
        line(pen, -11, 10, 9, 10, rgba('#e0c28b', 0.55), 0.8);
        if (name === 'camp') {
          line(pen, 11, 14, 16, 7, '#b86b3e', 2);
          ellipse(pen, 16, 6, 2, 3, '#e3b54a');
        }
      } else {
        ellipse(pen, 0, 5, 17, 13, '#62584a');
        polygon(pen, [[-17, 8], [-11, -7], [-2, -12], [12, -6], [17, 9]], '#77705e');
        pen.fillStyle = '#292b2b';
        pen.beginPath();
        pen.arc(0, 9, 9, Math.PI, 0);
        pen.lineTo(9, 16);
        pen.lineTo(-9, 16);
        pen.closePath();
        pen.fill();
        line(pen, -12, -3, -5, -8, 'rgba(210, 211, 190, .35)', 1);
      }
    } else if (['shrine', 'menhir', 'stones', 'cairn'].includes(name)) {
      polygon(pen, [[-13, 15], [-10, -10], [-5, -14], [-3, 15]], '#8b8b7d');
      polygon(pen, [[3, 15], [5, -7], [11, -11], [14, 15]], '#a09b87');
      polygon(pen, [[-10, -10], [-5, -14], [-6, 12], [-12, 14]], '#b0aa91');
      ellipse(pen, 0, 14, 17, 4, '#767568');
      if (name === 'cairn') {
        ellipse(pen, 0, 4, 9, 5, '#aaa18a');
        ellipse(pen, -2, 0, 6, 4, '#c0b79c');
      } else {
        line(pen, -7, -5, -5, 5, 'rgba(60, 60, 50, .45)', 0.9);
        line(pen, 8, -3, 10, 6, 'rgba(60, 60, 50, .4)', 0.8);
      }
      if (name === 'shrine') ellipse(pen, 0, -2, 2, 3, '#e3b54a');
    } else if (['tower', 'keep', 'ruin'].includes(name)) {
      pen.fillStyle = name === 'ruin' ? '#777469' : '#a39a82';
      pen.fillRect(-10, -15, 20, 31);
      polygon(pen, [[-13, -15], [0, -25], [13, -15]], name === 'ruin' ? '#5e5c55' : '#6c5144');
      pen.fillStyle = '#3c3b38';
      pen.fillRect(-3, 3, 6, 13);
      pen.fillStyle = '#e3b54a';
      pen.fillRect(-6, -8, 3, 4);
      for (let y = -11; y < 14; y += 6) line(pen, -9, y, 9, y, 'rgba(60, 60, 50, .32)', 0.7);
      if (name === 'ruin') {
        polygon(pen, [[-10, -15], [-3, -21], [2, -15], [8, -20], [10, -15]], '#777469');
        line(pen, -8, -12, 7, 12, 'rgba(40, 40, 35, .35)', 1);
      } else {
        pen.fillStyle = name === 'ruin' ? '#777469' : '#a39a82';
        for (let x = -10; x <= 10; x += 7) pen.fillRect(x, -18, 4, 5);
      }
    } else if (name === 'web') {
      pen.strokeStyle = 'rgba(220, 220, 200, .65)';
      pen.lineWidth = 0.7;
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        line(pen, 0, 0, Math.cos(a) * 16, Math.sin(a) * 13, 'rgba(220, 220, 200, .6)', 0.7);
      }
      pen.beginPath();
      pen.arc(0, 0, 10, 0, Math.PI * 2);
      pen.stroke();
      ellipse(pen, 0, 0, 2.5, 2, '#3c3b38');
    } else {
      line(pen, 0, 16, 0, -15, '#65492f', 3);
      polygon(pen, [[-2, -13], [15, -13], [19, -8], [15, -3], [-2, -3]], '#b28a55');
      polygon(pen, [[2, 0], [-14, 0], [-18, 5], [-14, 10], [2, 10]], '#c09a62');
      line(pen, 2, -10, 13, -10, 'rgba(70, 50, 30, .45)', 0.8);
      line(pen, -12, 4, 0, 4, 'rgba(70, 50, 30, .4)', 0.8);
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

  function featherSeen(pen, seenCells, m, originX, originY) {
    pen.save();
    if (!clipCells(pen, seenCells, originX, originY)) {
      pen.restore();
      return;
    }
    for (const cell of seenCells) {
      const x = cell.x, y = cell.y, px = originX + x * TILE, py = originY + y * TILE;
      const letter = at(x, y), isolated = isolatedRoad(x, y, m, letter);
      for (const d of DIRS) {
        if (seen(x + d[0], y + d[1], m)) continue;
        const depth = (isolated ? 8 : 20) + hash(x, y, 1200 + d[0] * 3 + d[1]) * (isolated ? 6 : 14);
        let gradient;
        if (typeof pen.createLinearGradient === 'function') {
          if (d[1] === -1) gradient = pen.createLinearGradient(px, py, px, py + depth);
          else if (d[1] === 1) gradient = pen.createLinearGradient(px, py + TILE, px, py + TILE - depth);
          else if (d[0] === -1) gradient = pen.createLinearGradient(px, py, px + depth, py);
          else gradient = pen.createLinearGradient(px + TILE, py, px + TILE - depth, py);
          gradient.addColorStop(0, rgba(PARCHMENT, 0.96));
          gradient.addColorStop(0.55, rgba(PARCHMENT, 0.55));
          gradient.addColorStop(1, rgba(PARCHMENT, 0));
          pen.fillStyle = gradient;
        } else {
          pen.fillStyle = rgba(PARCHMENT, 0.45);
        }
        if (d[1] === -1) pen.fillRect(px, py, TILE, depth);
        else if (d[1] === 1) pen.fillRect(px, py + TILE - depth, TILE, depth);
        else if (d[0] === -1) pen.fillRect(px, py, depth, TILE);
        else pen.fillRect(px + TILE - depth, py, depth, TILE);
        if (!isolated) {
          const along = hash(x, y, 1230 + d[0] * 5 + d[1]);
          const sx = d[0] ? px + (d[0] < 0 ? 0 : TILE) : px + along * TILE;
          const sy = d[1] ? py + (d[1] < 0 ? 0 : TILE) : py + along * TILE;
          softPatch(pen, sx, sy, 10 + hash(x, y, 1240 + d[0] * 5 + d[1]) * 10, PARCHMENT, 0.28);
        }
      }
    }
    pen.restore();
  }

  function fog(pen, seenCells, m, originX, originY, width, height) {
    const fogCells = seenCells;
    if (!fogCells.length) return;
    const cx = originX + (G.x + 0.5) * TILE, cy = originY + (G.y + 0.5) * TILE;
    pen.save();
    if (!clipCells(pen, fogCells, originX, originY)) {
      pen.restore();
      return;
    }
    if (typeof pen.createRadialGradient === 'function') {
      const radius = (night() ? 2.2 : 4.2) * TILE;
      const gradient = pen.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius * 1.65);
      gradient.addColorStop(0, 'rgba(30, 20, 15, 0)');
      gradient.addColorStop(0.55, 'rgba(30, 20, 15, .06)');
      gradient.addColorStop(1, 'rgba(30, 20, 15, .3)');
      pen.fillStyle = gradient;
      pen.fillRect(0, 0, width, height);
    }
    for (const cell of fogCells) {
      if (inSight(cell.x, cell.y, m)) continue;
      softPatch(pen, originX + (cell.x + 0.5) * TILE, originY + (cell.y + 0.5) * TILE, 31, '#30201a', 0.08);
    }
    pen.restore();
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
    const bounds = { minX, maxX, minY, maxY }, cells = [], seenCells = [];
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        cells.push({ x, y });
        if (seen(x, y, m)) seenCells.push({ x, y });
      }
    }
    canvas.dataset.tile = String(TILE);
    canvas.dataset.originX = String(originX);
    canvas.dataset.originY = String(originY);
    canvas.dataset.night = night() ? 'true' : 'false';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Painted map of ' + (m.name || G.map));
    pen.clearRect(0, 0, width, height);
    parchment(pen, cells, originX, originY, width, height);
    pen.save();
    if (clipCells(pen, seenCells, originX, originY)) {
      terrainBase(pen, seenCells, m, p, originX, originY);
      grassTexture(pen, seenCells, m, p, originX, originY);
      forest(pen, seenCells, m, p, originX, originY);
      hills(pen, seenCells, m, p, originX, originY);
      mountains(pen, seenCells, m, p, originX, originY);
      fen(pen, seenCells, m, p, originX, originY);
    }
    pen.restore();
    drawRiver(pen, m, seenCells, originX, originY);
    drawRoads(pen, m, seenCells, originX, originY, p);
    pen.save();
    if (clipCells(pen, seenCells, originX, originY)) {
      for (const cell of seenCells) {
        const found = placeAt(cell.x, cell.y, m);
        if (!found) continue;
        const c = center(cell.x, cell.y, originX, originY);
        icon(pen, found.place.icon, c.x, c.y, hash(cell.x, cell.y, 1100));
      }
    }
    pen.restore();
    featherSeen(pen, seenCells, m, originX, originY);
    fog(pen, seenCells, m, originX, originY, width, height);
    if (night()) {
      pen.fillStyle = 'rgba(8, 15, 30, .5)';
      pen.fillRect(0, 0, width, height);
    }
    party(pen, width / 2, height / 2);
    return canvas;
  }

  return { draw, TILE };
})();
