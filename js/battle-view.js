'use strict';

const BattleView = (() => {
  const WIDTH = 14, HEIGHT = 10, TILE_W = 72, TILE_H = 36;
  const LOGICAL_W = 960, LOGICAL_H = 600;
  const GOLD = '#e3b54a', BLUE = '#6aa9ee', RED = '#d9584a';
  const TEXT = '#e9e2cf', QUIET = '#a89f8a', INK = '#0d0e13';
  const DIRS = {
    w: [0, -1], arrowup: [0, -1], d: [1, 0], arrowright: [1, 0],
    s: [0, 1], arrowdown: [0, 1], a: [-1, 0], arrowleft: [-1, 0]
  };
  const api = { active: false };
  let session = null;

  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const key = (x, y) => x + ',' + y;
  const copy = value => {
    if (Array.isArray(value)) return value.map(copy);
    if (value && typeof value === 'object') {
      const out = {};
      for (const k of Object.keys(value)) out[k] = copy(value[k]);
      return out;
    }
    return value;
  };
  const hash = (x, y, seed) => {
    let n = Math.imul((x | 0) + 0x9e3779b9, 0x85ebca6b);
    n ^= Math.imul((y | 0) + 0x632be5ab, 0xc2b2ae35);
    n ^= Math.imul((seed | 0) + 0x165667b1, 0x27d4eb2f);
    n ^= n >>> 15;
    n = Math.imul(n, 0x2c1b3c6d);
    n ^= n >>> 12;
    return (n >>> 0) / 4294967296;
  };
  const rgb = value => {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) {
      const n = parseInt(value.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    return [128, 128, 128];
  };
  const shade = (value, factor) => {
    const c = rgb(value);
    return [clamp(Math.round(c[0] * factor), 0, 255), clamp(Math.round(c[1] * factor), 0, 255),
      clamp(Math.round(c[2] * factor), 0, 255)];
  };
  const css = (value, alpha = 1) => {
    const c = rgb(value);
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + clamp(alpha, 0, 1) + ')';
  };
  const pause = (s, ms) => new Promise(resolve => {
    const token = s.token;
    setTimeout(() => resolve(api.active && session === s && token === s.token), ms);
  });
  const animate = (s, ms, frame) => new Promise(resolve => {
    const token = s.token, start = Date.now();
    let ticks = 0;
    const tick = () => {
      if (!api.active || session !== s || token !== s.token) {
        resolve(false);
        return;
      }
      const elapsed = Math.max(Date.now() - start, ++ticks * 16);
      const t = clamp(elapsed / Math.max(1, ms), 0, 1);
      try {
        frame(t);
        draw(s);
      } catch (e) {
        resolve(false);
        return;
      }
      if (t < 1) setTimeout(tick, 16);
      else resolve(true);
    };
    tick();
  });
  const say = (s, text, kind = '') => {
    if (typeof Game !== 'undefined' && Game && typeof Game.say === 'function') Game.say(String(text), kind);
    refreshLog(s);
  };
  const fighter = (s, id) => {
    const b = Battle.b;
    if (!b || id === undefined || id === null) return null;
    return b.fighters.find(f => f.id === id || String(f.id) === String(id)) || null;
  };
  const isActive = f => {
    if (typeof Battle.active === 'function') return !!Battle.active(f);
    return !!f && !f.dead && !f.left && num(f.hp) > 0;
  };
  const isPresent = f => {
    if (typeof Battle.present === 'function') return !!Battle.present(f);
    return !!f && !f.dead && !f.left && num(f.hp) > -10;
  };
  const distance = (a, b) => {
    if (typeof Battle.distance === 'function') return Battle.distance(a, b);
    return Math.max(Math.abs(num(a.x) - num(b.x)), Math.abs(num(a.y) - num(b.y)));
  };
  const heroRecord = f => {
    if (typeof Battle.heroRecord === 'function') return Battle.heroRecord(f);
    if (f && f.hero && typeof f.hero === 'object') return f.hero;
    return f && typeof Game !== 'undefined' && Game && typeof Game.hero === 'function' ? Game.hero(f.hero) : null;
  };
  const visual = (s, f) => {
    if (!s.visual.has(f.id)) s.visual.set(f.id, entry(f));
    return s.visual.get(f.id);
  };
  const entry = f => ({
    x: num(f.x), y: num(f.y), hp: num(f.hp), maxhp: Math.max(1, num(f.maxhp, num(f.hp, 1))),
    status: copy(f.status || {}), dead: !!f.dead, left: !!f.left, alpha: 1
  });
  const capture = s => {
    s.visual = new Map();
    for (const f of Battle.b.fighters) s.visual.set(f.id, entry(f));
  };
  const sync = s => {
    if (!Battle.b) return;
    capture(s);
    s.lunge = null;
    s.projectile = null;
  };
  const point = (s, x, y) => ({
    x: s.originX + (x - y) * (TILE_W / 2),
    y: s.originY + (x + y) * (TILE_H / 2)
  });
  const diamond = (s, x, y, inset = 0) => {
    const p = point(s, x, y), w = TILE_W / 2 - inset, h = TILE_H / 2 - inset * 0.5;
    return [[p.x, p.y - h], [p.x + w, p.y], [p.x, p.y + h], [p.x - w, p.y]];
  };
  const poly = (pen, points, fill, stroke, width = 1) => {
    if (!points || !points.length) return;
    pen.beginPath();
    pen.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) pen.lineTo(points[i][0], points[i][1]);
    pen.closePath();
    if (fill) {
      pen.fillStyle = typeof fill === 'string' || typeof fill === 'object' && !Array.isArray(fill) ? fill : css(fill);
      pen.fill();
    }
    if (stroke) {
      pen.strokeStyle = typeof stroke === 'string' ? stroke : css(stroke);
      pen.lineWidth = width;
      pen.stroke();
    }
  };
  const ellipse = (pen, x, y, rx, ry, fill, stroke, width = 1) => {
    pen.beginPath();
    if (typeof pen.ellipse === 'function') pen.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
    else pen.arc(x, y, Math.max(rx, ry), 0, Math.PI * 2);
    if (fill) {
      pen.fillStyle = typeof fill === 'string' ? fill : css(fill);
      pen.fill();
    }
    if (stroke) {
      pen.strokeStyle = typeof stroke === 'string' ? stroke : css(stroke);
      pen.lineWidth = width;
      pen.stroke();
    }
  };
  const line = (pen, x0, y0, x1, y1, color, width = 1) => {
    pen.strokeStyle = typeof color === 'string' ? color : css(color);
    pen.lineWidth = width;
    pen.beginPath();
    pen.moveTo(x0, y0);
    pen.lineTo(x1, y1);
    pen.stroke();
  };
  const label = (pen, text, x, y, size, color, align = 'left') => {
    pen.font = (size || 14) + 'px Georgia, serif';
    pen.textAlign = align;
    pen.textBaseline = 'alphabetic';
    pen.lineWidth = 3;
    pen.strokeStyle = 'rgba(13,14,19,.85)';
    pen.strokeText(String(text), x, y);
    pen.fillStyle = color || TEXT;
    pen.fillText(String(text), x, y);
  };

  const ARENAS = {
    stone: { base: [82, 87, 96], light: [157, 139, 105], dark: [39, 43, 51], kind: 'stone' },
    grass: { base: [60, 94, 50], light: [133, 145, 70], dark: [30, 60, 30], kind: 'grass' },
    road: { base: [126, 108, 79], light: [177, 151, 105], dark: [66, 57, 47], kind: 'road' },
    reeds: { base: [60, 90, 70], light: [139, 153, 103], dark: [30, 50, 40], kind: 'reeds' }
  };

  function arena(name) {
    const value = String(name || 'dungeon').toLowerCase();
    if (/reed|swamp|marsh|fen/.test(value)) return ARENAS.reeds;
    if (/road|street/.test(value)) return ARENAS.road;
    if (/grass|forest|plains|hills|wild|meadow|moor/.test(value)) return ARENAS.grass;
    return ARENAS.stone;
  }

  function paintGroundTile(pen, s, x, y, palette) {
    const p = point(s, x, y), shape = diamond(s, x, y), n = hash(x, y, 731);
    let base = palette.base;
    if (palette.kind === 'stone' && n > 0.79) base = palette.light;
    const color = shade(base, 0.88 + hash(x, y, 991) * 0.22);
    pen.save();
    poly(pen, shape, color, null);
    if (typeof pen.createLinearGradient === 'function') {
      const g = pen.createLinearGradient(p.x - 34, p.y - 18, p.x + 34, p.y + 18);
      g.addColorStop(0, css(shade(color, 1.17), 0.34));
      g.addColorStop(0.48, css(color, 0));
      g.addColorStop(1, css(palette.dark, 0.24));
      poly(pen, shape, g, null);
    }
    pen.beginPath();
    pen.moveTo(shape[0][0], shape[0][1]);
    for (let i = 1; i < shape.length; i++) pen.lineTo(shape[i][0], shape[i][1]);
    pen.closePath();
    pen.clip();
    for (let i = 0; i < 13; i++) {
      const hx = hash(x * 37 + i, y * 19, 441), hy = hash(x * 11, y * 43 + i, 442);
      const px = p.x + (hx - 0.5) * 62, py = p.y + (hy - 0.5) * 29;
      const light = hash(i, x + y, 443) > 0.48;
      const c = shade(light ? palette.light : palette.dark, 0.75 + hx * 0.45);
      if (palette.kind === 'grass' || palette.kind === 'reeds') {
        line(pen, px, py + 3, px + (hx - 0.5) * 5, py - 3 - hy * 4, c, 1);
      } else if (palette.kind === 'road') {
        ellipse(pen, px, py, 1 + hx * 2.2, 0.7 + hy, c, null);
      } else if (i % 4 === 0) {
        line(pen, px - 4, py - 2, px + 3, py + 2, c, 0.7);
        line(pen, px + 3, py + 2, px + 1, py + 5, c, 0.7);
      } else {
        ellipse(pen, px, py, 0.6 + hx, 0.5 + hy * 0.6, c, null);
      }
    }
    poly(pen, [[p.x, p.y - 18], [p.x + 36, p.y], [p.x, p.y]], 'rgba(255,239,199,.035)', null);
    poly(pen, [[p.x - 36, p.y], [p.x, p.y + 18], [p.x + 36, p.y]], css(palette.dark, 0.055), null);
    pen.restore();
    poly(pen, shape, null, 'rgba(20,23,29,.72)', 0.75);
  }

  function buildGround(s) {
    const canvas = document.createElement('canvas');
    canvas.width = LOGICAL_W;
    canvas.height = LOGICAL_H;
    const pen = canvas.getContext('2d');
    if (!pen) return null;
    const palette = arena(s.options.arena);
    pen.fillStyle = INK;
    pen.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    const corners = [point(s, 0, 0), point(s, WIDTH - 1, 0), point(s, WIDTH - 1, HEIGHT - 1), point(s, 0, HEIGHT - 1)];
    const outline = [[corners[0].x, corners[0].y - 18], [corners[1].x + 36, corners[1].y],
      [corners[2].x, corners[2].y + 18], [corners[3].x - 36, corners[3].y]];
    poly(pen, outline.map(p => [p[0] + 3, p[1] + 9]), 'rgba(0,0,0,.48)', null);
    const tiles = [];
    for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) tiles.push({ x, y });
    tiles.sort((a, b) => a.x + a.y - b.x - b.y || a.x - b.x);
    for (const tile of tiles) paintGroundTile(pen, s, tile.x, tile.y, palette);
    poly(pen, outline, null, '#51483a', 2);
    poly(pen, outline.map(p => [p[0], p[1] - 1]), null, 'rgba(227,181,74,.22)', 1);
    return canvas;
  }

  function drawReach(s) {
    const f = s.current, b = Battle.b;
    if (!f || f.side !== 'party' || s.auto || s.busy || !s.turnResolve || s.mode === 'bandage' ||
      s.mode === 'cast' || s.castPicker || b.result) return;
    let reach = {};
    try { reach = Battle.reach(f) || {}; } catch (e) { return; }
    for (const square of Object.keys(reach)) {
      const parts = square.split(',').map(Number);
      poly(s.pen, diamond(s, parts[0], parts[1], 3), 'rgba(60,130,220,.34)', BLUE, 1.6);
      const p = point(s, parts[0], parts[1]);
      ellipse(s.pen, p.x, p.y, 3, 1.5, 'rgba(190,225,255,.65)', null);
    }
  }

  function drawBandageTargets(s) {
    if (s.mode !== 'bandage' || !s.current) return;
    for (const target of bandageTargets(s.current)) {
      const p = point(s, target.x, target.y);
      ellipse(s.pen, p.x, p.y, 31, 15, 'rgba(127,176,105,.18)', '#7fb069', 2);
    }
  }

  /* Show exactly what the current aim answer touches, without changing the battle. */
  function drawCastAim(s, targetsOnly = false) {
    if (s.mode !== 'cast' || !s.castAim) return;
    const preview = s.castAim, answer = preview.answer;
    const onBoardSquare = Number.isInteger(preview.x) && Number.isInteger(preview.y) &&
      preview.x >= 0 && preview.y >= 0 && preview.x < WIDTH && preview.y < HEIGHT;
    if (!targetsOnly) {
      if (!answer || !answer.ok) {
        if (onBoardSquare) poly(s.pen, diamond(s, preview.x, preview.y, 2), 'rgba(217,88,74,.18)', RED, 1.5);
        return;
      }
      const squares = Array.isArray(answer.squares) ? answer.squares.slice() : [];
      const def = spellDefinition(s.castId);
      if (!squares.length && def && ['enemy', 'ally'].includes(def.tgt) && onBoardSquare) squares.push([preview.x, preview.y]);
      for (const square of squares) {
        if (!Array.isArray(square) || square.length < 2 || !Number.isInteger(square[0]) || !Number.isInteger(square[1])) continue;
        poly(s.pen, diamond(s, square[0], square[1], 2), 'rgba(185,165,226,.25)', '#b9a5e2', 1.5);
      }
      return;
    }
    if (!answer || !answer.ok || !Array.isArray(answer.on)) return;
    for (const target of answer.on) {
      if (!target) continue;
      const v = visual(s, target);
      if (!v || v.left || v.alpha <= 0) continue;
      const p = point(s, v.x, v.y);
      ellipse(s.pen, p.x, p.y, 36, 17, null, GOLD, 2.4);
      ellipse(s.pen, p.x, p.y, 31, 14, null, '#b9a5e2', 1.2);
    }
  }

  function cloudEntries() {
    if (typeof Battle.cloudEntries === 'function') {
      try { return Battle.cloudEntries() || []; } catch (e) { return []; }
    }
    const source = Battle.b && Battle.b.clouds;
    return Array.isArray(source) ? source : [];
  }

  function drawClouds(s) {
    for (const cloud of cloudEntries()) {
      if (!cloud || !Number.isInteger(cloud.x) || !Number.isInteger(cloud.y)) continue;
      const p = point(s, cloud.x, cloud.y);
      poly(s.pen, diamond(s, cloud.x, cloud.y, 1), 'rgba(139,112,171,.22)', 'rgba(185,165,226,.42)', 1);
      for (let i = 0; i < 3; i++) {
        const n = hash(cloud.x + i, cloud.y, 881);
        ellipse(s.pen, p.x + (n - 0.5) * 32, p.y - 4 - i * 4, 8 + n * 6, 3 + n * 2,
          'rgba(185,165,226,.12)', null);
      }
    }
  }

  function obstacleKind(s, x, y, value) {
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object' && value.kind) return value.kind;
    const kind = arena(s.options.arena).kind, n = hash(x, y, 617);
    if (kind === 'stone') return n > 0.43 ? 'pillar' : 'rock';
    if (kind === 'grass') return n > 0.22 ? 'tree' : 'rock';
    return n > 0.63 ? 'tree' : 'rock';
  }

  function drawRock(s, x, y) {
    const pen = s.pen, p = point(s, x, y), n = hash(x, y, 313);
    ellipse(pen, p.x + 3, p.y + 3, 28, 8, 'rgba(0,0,0,.32)', null);
    poly(pen, [[p.x - 25, p.y], [p.x - 18, p.y - 17], [p.x + 4, p.y - 25], [p.x + 25, p.y - 10], [p.x + 20, p.y + 2]],
      shade([91, 91, 88], 0.72 + n * 0.2), '#292c30', 1);
    poly(pen, [[p.x - 18, p.y - 17], [p.x + 4, p.y - 25], [p.x + 25, p.y - 10], [p.x + 3, p.y - 5]],
      [139, 132, 115], '#3b3d3e', 1);
    poly(pen, [[p.x - 25, p.y], [p.x - 18, p.y - 17], [p.x + 3, p.y - 5], [p.x + 20, p.y + 2]],
      [70, 72, 70], null);
    line(pen, p.x - 13, p.y - 15, p.x + 1, p.y - 20, [190, 176, 143], 1);
    line(pen, p.x + 4, p.y - 20, p.x + 14, p.y - 12, [60, 60, 58], 1);
  }

  function drawPillar(s, x, y) {
    const pen = s.pen, p = point(s, x, y), n = hash(x, y, 314);
    ellipse(pen, p.x + 4, p.y + 3, 25, 8, 'rgba(0,0,0,.36)', null);
    poly(pen, [[p.x - 24, p.y], [p.x, p.y - 10], [p.x + 24, p.y], [p.x, p.y + 10]], [70, 72, 73], '#292c30', 1);
    const g = typeof pen.createLinearGradient === 'function' ? pen.createLinearGradient(p.x - 14, 0, p.x + 14, 0) : null;
    if (g) {
      g.addColorStop(0, '#555a61');
      g.addColorStop(0.45, '#a49a83');
      g.addColorStop(1, '#4a4e55');
    }
    poly(pen, [[p.x - 13, p.y - 7], [p.x - 11, p.y - 56], [p.x + 11, p.y - 56], [p.x + 13, p.y - 7]], g || [126, 123, 112], '#34373c', 1);
    ellipse(pen, p.x, p.y - 56, 15, 6, [157, 148, 126], '#34373c', 1);
    poly(pen, [[p.x - 19, p.y - 61], [p.x, p.y - 68], [p.x + 19, p.y - 61], [p.x, p.y - 54]], [171, 157, 126], '#3b3d3e', 1);
    line(pen, p.x - 7, p.y - 50, p.x - 8, p.y - 13, [205, 187, 146], 1);
    line(pen, p.x + 7, p.y - 49, p.x + 8, p.y - 15, [60, 60, 62], 1);
    if (n > 0.5) line(pen, p.x - 2, p.y - 43, p.x + 4, p.y - 30, [60, 62, 64], 1);
  }

  function drawTree(s, x, y) {
    const pen = s.pen, p = point(s, x, y), n = hash(x, y, 315);
    ellipse(pen, p.x + 5, p.y + 3, 27, 8, 'rgba(0,0,0,.34)', null);
    poly(pen, [[p.x - 6, p.y], [p.x - 3, p.y - 42], [p.x + 5, p.y - 42], [p.x + 8, p.y]], [90, 60, 38], '#2d2a24', 1);
    line(pen, p.x - 1, p.y - 5, p.x, p.y - 37, [151, 111, 60], 2);
    const leaves = [[0, -55, 23, 17], [-17, -48, 17, 14], [17, -49, 18, 15], [-7, -69, 17, 13], [12, -67, 16, 12]];
    for (let i = 0; i < leaves.length; i++) {
      const q = leaves[i], c = shade(i % 2 ? [40, 90, 50] : [60, 110, 50], 0.85 + n * 0.25);
      ellipse(pen, p.x + q[0], p.y + q[1], q[2], q[3], c, 'rgba(30,50,30,.65)', 1);
    }
    line(pen, p.x - 12, p.y - 66, p.x - 2, p.y - 73, [139, 165, 90], 1);
  }

  function drawObstacle(s, x, y, kind) {
    if (kind === 'pillar') drawPillar(s, x, y);
    else if (kind === 'tree') drawTree(s, x, y);
    else drawRock(s, x, y);
  }

  function itemBase(ref) {
    let def = null;
    try { if (typeof item === 'function') def = item(ref); } catch (e) { def = null; }
    return def && def.base ? def.base : String(ref || '').split('#')[0];
  }

  function heroGear(h) {
    const eq = h && h.eq ? h.eq : {}, gear = [];
    for (const slot of ['melee', 'missile', 'armor', 'shield']) {
      if (!eq[slot]) continue;
      const base = itemBase(eq[slot]);
      const weapons = { broadsword: 'longsword', bastardsword: 'longsword', twohander: 'longsword', scimitar: 'longsword',
        flail: 'mace', handxbow: 'shortbow', heavyxbow: 'longbow', javelin: 'spear', throwaxe: 'battleaxe', throwdagger: 'dagger' };
      gear.push(weapons[base] || base);
      if (slot === 'armor') {
        if (['chain', 'ring', 'splint', 'banded'].includes(base)) gear.push('mail');
        if (['full', 'field', 'plate'].includes(base)) gear.push('plate');
        if (['padded', 'studded'].includes(base)) gear.push('leather');
        if (base === 'brigandine') gear.push('scale');
      }
      if (slot === 'shield') gear.push('shield');
    }
    return gear;
  }

  function heroFigure(f) {
    const record = heroRecord(f);
    const custom = record && record.look && typeof record.look === 'object' ? record.look : {};
    const fig = Object.assign({ shape: 'humanoid', colors: { main: record && record.color || '#3f6fb5', second: '#4a3b32' },
      gear: heroGear(record) }, custom);
    if (!fig.colors) fig.colors = { main: record && record.color || '#3f6fb5', second: '#4a3b32' };
    if (!fig.gear) fig.gear = heroGear(record);
    return fig;
  }

  function monsterFigure(f) {
    let def = null;
    try { if (typeof WORLD !== 'undefined' && WORLD.monsters) def = WORLD.monsters[f.monster]; } catch (e) { def = null; }
    const source = f.fig || def && def.fig || {};
    const fig = Object.assign({}, source);
    fig.colors = Object.assign({}, source.colors || {});
    if (Array.isArray(source.gear)) fig.gear = source.gear.slice();
    if (!fig.shape) {
      const id = String(f.monster || '');
      fig.shape = /spider/.test(id) ? 'spider' : /rat|wolf|dog|bear|boar|toad/.test(id) ? 'quadruped' : 'humanoid';
    }
    if (!fig.colors.main) fig.colors.main = f.size === 'S' ? '#8a6a52' : '#77705f';
    if (!fig.colors.second) fig.colors.second = '#403a32';
    return fig;
  }

  function figureFor(f) {
    return f.side === 'party' ? heroFigure(f) : monsterFigure(f);
  }

  function figureHeight(f, fig) {
    let feet = num(fig.tall, f.size === 'S' ? 3.5 : f.size === 'L' ? 9 : 6);
    if (f.side === 'party' && !num(fig.tall, 0)) {
      const h = heroRecord(f);
      const race = h && h.race;
      feet = 6 * (race === 'halfling' ? 0.76 : race === 'gnome' ? 0.82 : race === 'dwarf' ? 0.88 : 1);
    }
    const cap = { S: 60, M: 74, L: 84, H: 94, G: 104 }[f.size] || 82;
    return clamp(feet * 7.8, 24, Math.min(82, cap));
  }

  function statusMarks(pen, v, x, y, tall) {
    const marks = [];
    if (v.status.asleep) marks.push(['Z', '#b9a5e2']);
    if (v.status.held || v.status.webbed || v.status.stunned) marks.push(['H', GOLD]);
    if (v.status.fleeing) marks.push(['F', '#e58b4a']);
    marks.forEach((mark, i) => {
      const mx = x + 24 + i * 13, my = y - tall + 9;
      ellipse(pen, mx, my, 6, 6, 'rgba(13,14,19,.88)', mark[1], 1);
      label(pen, mark[0], mx, my + 3, 9, mark[1], 'center');
    });
  }

  function drawFighter(s, f, v) {
    if (!v || v.left || v.dead || v.alpha <= 0 || v.hp <= -10) return;
    const pen = s.pen, p = point(s, v.x, v.y), fig = figureFor(f), tall = figureHeight(f, fig);
    const down = f.side === 'party' && v.hp <= 0 && !v.dead;
    const active = s.current === f && !Battle.b.result;
    const ring = f.side === 'party' ? BLUE : RED;
    ellipse(pen, p.x, p.y + 2, 29, 13, 'rgba(0,0,0,.24)', null);
    ellipse(pen, p.x, p.y + 1, 29, 13, null, ring, 2.2);
    if (active) ellipse(pen, p.x, p.y + 1, 34, 16, null, GOLD, 2.6);
    let ox = 0, oy = 0;
    if (s.lunge && s.lunge.id === f.id) {
      const amount = Math.sin(Math.PI * clamp(s.lunge.t, 0, 1)) * s.lunge.amount;
      ox = s.lunge.dx * amount;
      oy = s.lunge.dy * amount;
    }
    const hover = Math.min(12, num(fig.hover, 0) * 1.5);
    const alpha = v.alpha * (down ? 0.52 : 1);
    pen.save();
    pen.globalAlpha = alpha;
    if (typeof View !== 'undefined' && View && typeof View.figure === 'function') {
      View.figure(pen, fig, p.x + ox, p.y + oy - hover, down ? tall * 0.58 : tall);
    } else {
      ellipse(pen, p.x + ox, p.y + oy - tall * 0.45 - hover, tall * 0.22, tall * 0.45, fig.colors.main, null);
    }
    pen.restore();
    const hp = clamp(v.hp, 0, v.maxhp), percent = clamp(hp / Math.max(1, v.maxhp), 0, 1);
    const bw = clamp(tall * 0.82, 30, 52), bx = p.x - bw / 2, by = p.y - tall - 13 - hover;
    pen.fillStyle = 'rgba(13,14,19,.9)';
    pen.fillRect(bx - 1, by - 1, bw + 2, 7);
    pen.fillStyle = percent > 0.5 ? '#7fb069' : percent > 0.25 ? GOLD : RED;
    pen.fillRect(bx, by, bw * percent, 5);
    pen.strokeStyle = 'rgba(233,226,207,.55)';
    pen.lineWidth = 0.7;
    pen.strokeRect(bx - 1, by - 1, bw + 2, 7);
    statusMarks(pen, v, p.x, p.y, tall + hover);
    if (down) label(pen, 'down', p.x, by - 5, 9, QUIET, 'center');
  }

  function drawProjectile(s) {
    const p = s.projectile;
    if (!p) return;
    const t = clamp(p.t, 0, 1), x = p.from.x + (p.to.x - p.from.x) * t, y = p.from.y + (p.to.y - p.from.y) * t;
    const pen = s.pen;
    if (p.kind === 'missile') {
      line(pen, x - p.dx * 12, y - p.dy * 12, x, y, '#e9e2cf', 2);
      ellipse(pen, x, y, 2.5, 2.5, GOLD, null);
    } else {
      ellipse(pen, x, y, 7, 7, css(p.color || '#b9a5e2', 0.28), p.color || '#b9a5e2', 1.5);
      ellipse(pen, x, y, 2.5, 2.5, '#f4e7bd', null);
    }
  }

  function drawFloats(s) {
    for (const float of s.floats) {
      const pen = s.pen;
      pen.save();
      pen.globalAlpha = clamp(float.alpha, 0, 1);
      label(pen, float.text, float.x, float.y - float.rise, float.size || 17, float.color, 'center');
      pen.restore();
    }
  }

  function bannerLines(s) {
    const b = Battle.b, f = s.current;
    const result = b.result === 'win' ? 'Victory' : b.result === 'lose' ? 'Defeat' : b.result === 'fled' ? 'Fled' : '';
    const who = result || (f ? f.name : 'Battle');
    const right = s.castPicker ? 'Choose a spell or item' : s.mode === 'cast' ? 'Casting ' + spellName(s.castId) :
      s.auto ? 'Auto is playing' : s.busy ? 'Moving…' : f && f.side === 'party' ? 'Your turn' : 'Enemy turn';
    const hint = s.castPicker ? 'Choose a ready spell, scroll or device · Escape cancels.' : s.mode === 'cast' ?
      'Move to aim · click to cast · Escape cancels.' : s.mode === 'bandage' ?
      'Choose a fallen friend beside you.' : 'Blue squares move · foes attack · Space ends the turn';
    return { turn: 'Round ' + num(b.round, 1) + '  ·  ' + who, right, hint, gold: !!result };
  }

  function updateStatus(s, lines) {
    if (!s.status) return;
    const small = typeof window !== 'undefined' && window.innerWidth <= 650;
    s.status.hidden = !small;
    if (!lines && typeof Battle !== 'undefined' && Battle && Battle.b) lines = bannerLines(s);
    if (!lines) return;
    s.statusTurn.textContent = lines.turn + ' · ' + lines.right;
    s.statusHint.textContent = lines.hint;
  }

  function drawBanner(s) {
    const lines = bannerLines(s), pen = s.pen;
    pen.fillStyle = 'rgba(13,14,19,.72)';
    pen.fillRect(12, LOGICAL_H - 58, LOGICAL_W - 24, 48);
    label(pen, lines.turn, 24, LOGICAL_H - 35, 16, lines.gold ? GOLD : TEXT);
    label(pen, lines.right, LOGICAL_W - 24, LOGICAL_H - 35, 14, s.auto || s.mode === 'cast' ? GOLD : QUIET, 'right');
    label(pen, lines.hint, 24, LOGICAL_H - 16, 12, QUIET);
    updateStatus(s, lines);
  }

  function draw(s) {
    if (!api.active || session !== s || !s.pen || !Battle.b || s.canvas.hidden) return;
    const pen = s.pen, b = Battle.b;
    pen.globalAlpha = 1;
    pen.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    if (s.ground) pen.drawImage(s.ground, 0, 0);
    else {
      pen.fillStyle = INK;
      pen.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
    }
    drawReach(s);
    drawBandageTargets(s);
    drawClouds(s);
    drawCastAim(s, false);
    const items = [];
    const blocks = b.blocks || {};
    for (const square of Object.keys(blocks)) {
      const parts = square.split(',').map(Number);
      if (parts.length !== 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) continue;
      items.push({ depth: parts[0] + parts[1], across: parts[0] - parts[1], kind: 0, x: parts[0], y: parts[1],
        obstacle: obstacleKind(s, parts[0], parts[1], blocks[square]) });
    }
    for (const f of b.fighters) {
      const v = visual(s, f);
      if (!v || v.left || v.dead || v.alpha <= 0 || v.hp <= -10) continue;
      items.push({ depth: v.x + v.y, across: v.x - v.y, kind: 1, f, v });
    }
    items.sort((a, c) => a.depth - c.depth || a.across - c.across || a.kind - c.kind);
    for (const item of items) {
      if (item.kind === 0) drawObstacle(s, item.x, item.y, item.obstacle);
      else drawFighter(s, item.f, item.v);
    }
    drawCastAim(s, true);
    drawProjectile(s);
    drawFloats(s);
    drawBanner(s);
  }

  function refreshLog(s) {
    if (!s || !s.log || typeof Game === 'undefined' || !Array.isArray(Game.lines)) return;
    const lines = Game.lines.slice(-20), nodes = [];
    for (const entry of lines) {
      const kind = entry && ['good', 'bad', 'magic'].includes(entry.kind) ? entry.kind : '';
      const node = document.createElement('div');
      node.textContent = entry && entry.text !== undefined ? String(entry.text) : '';
      node.className = 'log-line' + (kind ? ' ' + kind : '');
      node.setAttribute('data-kind', kind);
      nodes.push(node);
    }
    s.log.replaceChildren(...nodes);
    s.log.setAttribute('role', 'log');
    s.log.setAttribute('aria-live', 'polite');
    s.log.scrollTop = s.log.scrollHeight;
  }

  function hasActions(f) {
    return !!f && !f.dead && !f.left && (num(f.steps) > 0 || num(f.swings) > 0 || num(f.shots) > 0 || hasBattleSpell(f));
  }

  function bandageTargets(f) {
    if (!f || !Battle.b) return [];
    return Battle.b.fighters.filter(o => o !== f && o.side === f.side && isPresent(o) && num(o.hp) <= 0 &&
      distance(f, o) <= 1);
  }

  function updateCommands(s) {
    if (!s || !s.buttons) return;
    const b = Battle.b, f = s.current, partyTurn = !!f && f.side === 'party' && !!s.turnResolve && !(b && b.result);
    for (const [name, button] of Object.entries(s.buttons)) {
      let disabled = s.busy || !partyTurn || !!s.castPicker;
      if (name === 'auto') disabled = !!(b && b.result) || !!s.castPicker;
      else if (s.auto || s.castPicker) disabled = true;
      button.disabled = disabled;
    }
    if (s.buttons.cast) {
      s.buttons.cast.setAttribute('aria-pressed', s.mode === 'cast' ? 'true' : 'false');
      s.buttons.cast.dataset.casting = s.mode === 'cast' ? 'on' : 'off';
    }
    if (s.buttons.auto) {
      s.buttons.auto.setAttribute('aria-pressed', s.auto ? 'true' : 'false');
      s.buttons.auto.dataset.auto = s.auto ? 'on' : 'off';
      s.buttons.auto.classList.toggle('cmd-move', s.auto);
      s.buttons.auto.title = s.auto ? 'Auto is on (Q); press to take manual control' : 'Play this hero automatically (Q)';
    }
  }

  function focusCanvas(s) {
    if (!s.canvas || typeof s.canvas.focus !== 'function') return;
    try { s.canvas.focus({ preventScroll: true }); } catch (e) { s.canvas.focus(); }
  }

  function commandButton(s, name, text, keyName, action) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.dataset.action = name;
    button.dataset.key = keyName;
    button.className = 'cmd-button cmd-action cmd-battle-' + name;
    button.setAttribute('aria-label', text + (keyName ? ' (' + keyName + ')' : ''));
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      action(s);
      if (typeof Dialog === 'undefined' || !Dialog.open) focusCanvas(s);
    });
    s.bar.append(button);
    s.buttons[name] = button;
  }

  function setupCommands(s) {
    const bar = document.getElementById('cmdbar');
    if (!bar) return;
    s.bar = bar;
    s.oldCommands = Array.from(bar.childNodes);
    s.oldReady = bar.getAttribute('data-play-ready');
    s.oldLabel = bar.getAttribute('aria-label');
    bar.replaceChildren();
    bar.setAttribute('aria-label', 'Battle commands');
    /* Keep Play from replacing these buttons if it refreshes during a fight. */
    bar.dataset.playReady = 'true';
    s.buttons = {};
    s.status = document.createElement('div');
    s.status.className = 'battle-status-text';
    s.status.dataset.battleStatus = 'true';
    s.status.setAttribute('role', 'status');
    s.status.setAttribute('aria-live', 'polite');
    s.status.hidden = true;
    Object.assign(s.status.style, {
      gridColumn: '1 / -1', width: '100%', minWidth: '0', padding: '5px 7px',
      color: TEXT, background: INK, border: '1px solid #51483a', borderRadius: '3px',
      fontSize: '16px', lineHeight: '1.25', overflowWrap: 'anywhere'
    });
    s.statusTurn = document.createElement('div');
    s.statusTurn.className = 'battle-turn-text';
    s.statusHint = document.createElement('div');
    s.statusHint.className = 'battle-hint-text';
    s.statusHint.style.color = QUIET;
    s.statusHint.style.fontSize = '15px';
    s.status.append(s.statusTurn, s.statusHint);
    bar.append(s.status);
    commandButton(s, 'cast', 'Cast', 'C', pressCast);
    commandButton(s, 'bandage', 'Bandage', 'B', pressBandage);
    commandButton(s, 'flee', 'Flee', 'F', pressFlee);
    commandButton(s, 'end', 'End turn', 'Space', pressEnd);
    commandButton(s, 'auto', 'Auto', 'Q', pressAuto);
    updateCommands(s);
  }

  function finishHero(s, mode) {
    if (!s.turnResolve) return;
    const resolve = s.turnResolve;
    s.turnResolve = null;
    s.mode = null;
    s.castId = null;
    s.castItem = null;
    s.castAim = null;
    s.hover = null;
    if (s.canvas) {
      delete s.canvas.dataset.castSpell;
      delete s.canvas.dataset.castItem;
    }
    resolve(mode);
  }

  function pressEnd(s) {
    if (!canManual(s)) return;
    s.mode = null;
    finishHero(s, 'next');
    updateCommands(s);
  }

  /* Auto only changes who plays later; it never performs an action during an animation. */
  function pressAuto(s) {
    if (!api.active || session !== s || !Battle.b || Battle.b.result) return;
    if (s.auto) {
      s.auto = false;
      if (s.autoPauseResolve) {
        clearTimeout(s.autoPauseTimer);
        const resolve = s.autoPauseResolve;
        s.autoPauseResolve = null;
        resolve('manual');
      }
      say(s, 'Manual control.', '');
    } else {
      s.auto = true;
      if (!s.busy && s.current && s.current.side === 'party' && s.turnResolve) finishHero(s, 'auto');
      say(s, 'Auto is playing.', 'magic');
    }
    updateCommands(s);
    draw(s);
  }

  function pressBandage(s) {
    if (!canManual(s)) return;
    const f = s.current, targets = bandageTargets(f);
    if (s.mode === 'bandage') {
      s.mode = null;
      updateCommands(s);
      draw(s);
      return;
    }
    if (!targets.length) {
      say(s, 'Choose a fallen friend beside you.', 'bad');
      return;
    }
    if (targets.length === 1) {
      performManual(s, 'bandage', targets[0].x, targets[0].y, targets[0]);
      return;
    }
    s.mode = 'bandage';
    say(s, 'Choose a fallen friend beside you.', '');
    updateCommands(s);
    draw(s);
  }

  function pressFlee(s) {
    if (!canManual(s)) return;
    performManual(s, 'flee', s.current.x, s.current.y, s.current);
  }

  function canManual(s) {
    return !!(api.active && session === s && !s.busy && !s.castPicker && s.current && s.current.side === 'party' &&
      !!s.turnResolve && !s.auto && Battle.b && !Battle.b.result);
  }

  function autoPause(s, f) {
    return new Promise(resolve => {
      s.busy = false;
      s.autoPauseResolve = resolve;
      updateCommands(s);
      draw(s);
      const token = s.token;
      s.autoPauseTimer = setTimeout(() => {
        if (!api.active || session !== s || token !== s.token || !s.autoPauseResolve) return;
        s.autoPauseResolve = null;
        resolve('auto');
      }, 170);
    });
  }

  function boardAt(s, event) {
    const rect = s.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height || !Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return null;
    const px = (event.clientX - rect.left) * s.canvas.width / rect.width;
    const py = (event.clientY - rect.top) * s.canvas.height / rect.height;
    const a = (px - s.originX) / (TILE_W / 2), b = (py - s.originY) / (TILE_H / 2);
    return { x: Math.round((a + b) / 2), y: Math.round((b - a) / 2) };
  }

  function fighterAt(s, x, y, present = false) {
    if (!Battle.b) return null;
    return Battle.b.fighters.find(f => f.x === x && f.y === y && (present ? isPresent(f) : isActive(f))) || null;
  }

  function clickBoard(s, event) {
    if (!canManual(s)) return;
    const square = boardAt(s, event);
    if (!square || square.x < 0 || square.y < 0 || square.x >= WIDTH || square.y >= HEIGHT) return;
    const f = s.current;
    if (s.mode === 'cast') {
      const id = s.castId;
      updateCastPreview(s, square.x, square.y);
      performManual(s, 'cast', square.x, square.y, null, id);
      return;
    }
    if (s.mode === 'bandage') {
      const target = fighterAt(s, square.x, square.y, true);
      if (target && target.side === 'party' && bandageTargets(f).includes(target)) performManual(s, 'bandage', target.x, target.y, target);
      else say(s, 'Choose a fallen friend beside you.', 'bad');
      return;
    }
    const target = fighterAt(s, square.x, square.y);
    if (target && target.side !== f.side) {
      performManual(s, 'attack', target.x, target.y, target);
      return;
    }
    let reach = {};
    try { reach = Battle.reach(f) || {}; } catch (e) { return; }
    if (reach[key(square.x, square.y)]) performManual(s, 'walk', square.x, square.y, null);
  }

  function keyBoard(s, name) {
    if (!canManual(s) || s.mode === 'cast') return;
    const direction = DIRS[name];
    if (!direction) return;
    const f = s.current, x = f.x + direction[0], y = f.y + direction[1], target = fighterAt(s, x, y);
    if (target && target.side !== f.side) {
      performManual(s, 'attack', x, y, target);
      return;
    }
    let reach = {};
    try { reach = Battle.reach(f) || {}; } catch (e) { return; }
    if (reach[key(x, y)]) performManual(s, 'walk', x, y, null);
    else say(s, 'That square is out of reach.', 'bad');
  }

  function typing(target) {
    return !!target && (target.isContentEditable || typeof target.matches === 'function' && target.matches('input, textarea, select'));
  }

  function handleKey(s, name, target) {
    if (!api.active || session !== s || typing(target)) return;
    if (typeof Dialog !== 'undefined' && Dialog.open) {
      if (name === 'escape' && s.castPicker) cancelCastPicker(s);
      return;
    }
    if (name === 'q') {
      pressAuto(s);
      return;
    }
    if (s.busy) return;
    if (name === 'escape') {
      if (s.castPicker) cancelCastPicker(s);
      else if (s.mode === 'cast') cancelCast(s);
      else if (s.mode === 'bandage') {
        s.mode = null;
        updateCommands(s);
        draw(s);
      }
      return;
    }
    if (!canManual(s)) return;
    if (name === ' ' || name === 'space' || name === 'spacebar' || name === 'enter') {
      pressEnd(s);
      return;
    }
    if (name === 'c') {
      pressCast(s);
      return;
    }
    if (name === 'b') {
      pressBandage(s);
      return;
    }
    if (name === 'f') {
      pressFlee(s);
      return;
    }
    keyBoard(s, name);
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', event => {
      const s = session;
      if (!s || !api.active || typing(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
      const name = String(event.key || '').toLowerCase();
      if (typeof Dialog !== 'undefined' && Dialog.open) {
        if (name === 'escape' && s.castPicker) {
          event.preventDefault();
          event.stopImmediatePropagation();
          cancelCastPicker(s);
        }
        return;
      }
      const buttonKey = event.target && typeof event.target.closest === 'function' && event.target.closest('button') &&
        (name === 'enter' || name === ' ' || name === 'spacebar');
      if (buttonKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) handleKey(s, name, event.target);
    }, true);
  }

  function eventTarget(s, event) {
    if (!event) return null;
    if (event.target && typeof event.target === 'object') return event.target;
    return fighter(s, event.target);
  }

  function attackText(event, attacker, target) {
    const roll = num(event.roll, NaN), need = num(event.need, NaN);
    let text = attacker.name + (event.hit ? ' hits ' : ' misses ') + target.name;
    if (event.hit) text += ' for ' + num(event.damage);
    if (Number.isFinite(roll) && Number.isFinite(need)) text += ' (rolled ' + roll + ', needed ' + need + ')';
    text += '.';
    if (event.note) text += ' ' + String(event.note);
    return text;
  }

  function applyAttack(s, event, attacker, target) {
    if (!attacker || !target) return null;
    if (event.ok === false) {
      say(s, event.why || 'That attack cannot be made.', 'bad');
      return null;
    }
    const v = visual(s, target), damage = num(event.damage);
    if (event.hit && damage > 0) {
      const floor = target.side === 'foe' ? 0 : -10;
      v.hp = Math.max(floor, v.hp - damage);
      if (target.dead && (target.side === 'foe' && v.hp <= 0 || target.side === 'party' && v.hp <= -10)) v.dead = true;
    }
    v.status = copy(target.status || {});
    say(s, attackText(event, attacker, target), event.hit ? attacker.side === 'party' ? 'good' : 'bad' : '');
    const text = event.hit ? damage > 0 ? '-' + damage : '0' : 'miss';
    const color = event.hit ? attacker.side === 'party' ? '#f0c36a' : '#ef7668' : QUIET;
    return floatText(s, target, text, color, 390);
  }

  function floatText(s, f, text, color, ms = 360) {
    const v = visual(s, f), p = point(s, v.x, v.y), fig = figureFor(f), tall = figureHeight(f, fig);
    const float = { x: p.x, y: Math.max(28, p.y - tall - 19), text, color, rise: 0, alpha: 1, size: 17 };
    s.floats.push(float);
    return animate(s, ms, t => {
      float.rise = 24 * t;
      float.alpha = 1 - t * 0.72;
    }).then(done => {
      const index = s.floats.indexOf(float);
      if (index >= 0) s.floats.splice(index, 1);
      if (done) draw(s);
      return done;
    });
  }

  async function animateWalk(s, event, f) {
    if (!f) {
      await pause(s, 60);
      return;
    }
    const v = visual(s, f), path = Array.isArray(event.path) ? event.path : [];
    if (path.length < 2) {
      await pause(s, 60);
      return;
    }
    v.x = num(path[0][0], v.x);
    v.y = num(path[0][1], v.y);
    for (let i = 1; i < path.length; i++) {
      const fromX = v.x, fromY = v.y, toX = num(path[i][0], fromX), toY = num(path[i][1], fromY);
      await animate(s, 95, t => {
        v.x = fromX + (toX - fromX) * t;
        v.y = fromY + (toY - fromY) * t;
      });
      if (!api.active || session !== s) return;
    }
    v.x = num(path[path.length - 1][0], v.x);
    v.y = num(path[path.length - 1][1], v.y);
  }

  async function animateAttack(s, event) {
    const attacker = fighter(s, event.id), target = eventTarget(s, event);
    if (!attacker || !target) {
      await pause(s, 70);
      return;
    }
    const a = visual(s, attacker), v = visual(s, target), pa = point(s, a.x, a.y), pv = point(s, v.x, v.y);
    const dx = pv.x - pa.x, dy = pv.y - pa.y, length = Math.max(1, Math.hypot(dx, dy));
    const missile = event.how === 'missile';
    s.lunge = { id: attacker.id, dx: dx / length, dy: dy / length, amount: missile ? 5 : 13, t: 0 };
    if (missile) s.projectile = {
      from: { x: pa.x, y: pa.y - 25 }, to: { x: pv.x, y: pv.y - 20 }, kind: 'missile', t: 0,
      dx: dx / length, dy: dy / length
    };
    let floating = null, impacted = false;
    await animate(s, missile ? 190 : 220, t => {
      s.lunge.t = t;
      if (s.projectile) s.projectile.t = t;
      if (!impacted && t >= 0.43) {
        impacted = true;
        floating = applyAttack(s, event, attacker, target);
      }
    });
    s.lunge = null;
    s.projectile = null;
    if (floating) await floating;
    else await pause(s, 130);
  }

  async function animateFlee(s, event) {
    const f = fighter(s, event.id);
    if (!f) return;
    const v = visual(s, f), startX = v.x, startY = v.y;
    say(s, f.name + ' flees the battle.', f.side === 'party' ? 'good' : '');
    await animate(s, 230, t => {
      v.alpha = 1 - t;
      v.x = startX + t * 0.7;
      v.y = startY - t * 0.25;
    });
    v.left = true;
    v.alpha = 0;
  }

  function spellName(id) {
    let def = null;
    try { if (typeof CORE !== 'undefined' && CORE.SPELLS) def = CORE.SPELLS[id]; } catch (e) { def = null; }
    return def && def.name ? def.name : String(id || 'spell');
  }

  function spellDefinition(id) {
    try { return typeof CORE !== 'undefined' && CORE.SPELLS ? CORE.SPELLS[id] || null : null; }
    catch (e) { return null; }
  }

  function spellDescription(id) {
    const def = spellDefinition(id);
    return def && def.desc ? String(def.desc) : 'No description is available.';
  }

  function itemDefinition(ref) {
    try { return typeof item === 'function' ? item(ref) : null; } catch (e) { return null; }
  }

  function itemName(ref) {
    const definition = itemDefinition(ref);
    return definition && definition.name ? definition.name : String(ref || 'item');
  }

  function itemCharges(ref, definition) {
    try { if (typeof chargesLeft === 'function') return chargesLeft(ref); } catch (e) { /* Use the definition below. */ }
    const parts = String(ref || '').split('#'), n = Number(parts[1]);
    return Number.isFinite(n) && parts.length > 1 ? n : num(definition && definition.charges);
  }

  function itemChoices(f) {
    const record = castRecord(f), pack = record && Array.isArray(record.inv) ? record.inv : [], choices = [];
    if (!record || typeof Spells === 'undefined' || !Spells || typeof Spells.itemSpells !== 'function' ||
      typeof Spells.itemAnswer !== 'function') return choices;
    pack.forEach((ref, index) => {
      const definition = itemDefinition(ref), ids = Spells.itemSpells(ref) || [];
      const usable = ids.filter(id => {
        const spell = spellDefinition(id), effect = Spells.TABLE && Spells.TABLE[id];
        return !!spell && !!effect && !effect.campOnly && !['corpse', 'explore'].includes(spell.tgt) &&
          Spells.itemAnswer(record, ref, id, false).ok;
      });
      if (!usable.length) return;
      if (definition && definition.t === 'd' && definition.use && definition.use.random) {
        choices.push({ ref, index, id: null, ids: usable, random: true, definition });
        return;
      }
      for (const id of usable) choices.push({ ref, index, id, ids: [id], random: false, definition });
    });
    return choices;
  }

  function castRecord(f) {
    const record = heroRecord(f);
    if (record) return record;
    return f && (f.mem && typeof f.mem === 'object' || Array.isArray(f.inv)) ? f : null;
  }

  function spellCopies(f, id) {
    const record = castRecord(f);
    return record ? Math.max(0, Math.floor(num(record.mem && record.mem[id]))) : 0;
  }

  function readySpells(f) {
    const record = castRecord(f);
    if (!record || !record.mem || typeof record.mem !== 'object') return [];
    let ids = [];
    try {
      if (typeof Spells !== 'undefined' && Spells && typeof Spells.ready === 'function') ids = Spells.ready(record) || [];
      else ids = Object.keys(record.mem).filter(id => Math.floor(num(record.mem[id])) > 0);
    } catch (e) {
      ids = [];
    }
    return Array.from(new Set(ids)).filter(id => spellCopies(f, id) > 0);
  }

  function hasBattleSpell(f) {
    if (!f || f.side !== 'party' || f.acted || typeof Spells === 'undefined' || !Spells || !Spells.TABLE) return false;
    if (itemChoices(f).length) return true;
    return readySpells(f).some(id => {
      const def = spellDefinition(id), effect = Spells.TABLE[id];
      return !!effect && !effect.campOnly && def && !['corpse', 'explore'].includes(def.tgt);
    });
  }

  function updateCastPreview(s, x, y) {
    if (s.mode !== 'cast' || !s.current || !s.castId || !Number.isInteger(x) || !Number.isInteger(y)) {
      s.castAim = null;
      return null;
    }
    let answer;
    try {
      if (typeof Spells === 'undefined' || !Spells || typeof Spells.aim !== 'function') {
        answer = { ok: false, why: 'Spells are not available.' };
      } else answer = Spells.aim(s.current, s.castId, x, y) || { ok: false, why: 'That spell cannot be aimed.' };
    } catch (e) {
      answer = { ok: false, why: 'That spell cannot be aimed.' };
    }
    s.castAim = { x, y, answer };
    return answer;
  }

  function cancelCast(s) {
    if (!s || s.mode !== 'cast') return;
    s.mode = null;
    s.castId = null;
    s.castItem = null;
    s.castAim = null;
    s.hover = null;
    if (s.canvas) {
      delete s.canvas.dataset.castSpell;
      delete s.canvas.dataset.castItem;
    }
    say(s, 'Cast cancelled.', '');
    updateCommands(s);
    draw(s);
  }

  function chooseCast(s, id, choice = null) {
    if (!canManual(s)) return;
    let item = choice;
    if (item && item.random) {
      const ids = Array.isArray(item.ids) ? item.ids : [];
      if (!ids.length) {
        say(s, 'That device has no usable spell.', 'bad');
        return;
      }
      const at = Math.max(0, Math.min(ids.length - 1, Math.floor(Rules.random() * ids.length)));
      id = ids[at];
      item = Object.assign({}, item, { id });
    }
    const record = castRecord(s.current);
    const validItem = !!(item && record && Array.isArray(record.inv) && record.inv[item.index] === item.ref &&
      Spells.itemAnswer(record, item.ref, id, false).ok);
    const validPrepared = !item && readySpells(s.current).includes(id);
    if (!validItem && !validPrepared) {
      say(s, 'That spell or item is no longer ready.', 'bad');
      updateCommands(s);
      draw(s);
      return;
    }
    s.mode = 'cast';
    s.castId = id;
    s.castItem = item;
    s.castAim = null;
    s.hover = null;
    s.canvas.dataset.castSpell = id;
    if (item) s.canvas.dataset.castItem = item.ref;
    else delete s.canvas.dataset.castItem;
    say(s, (item ? itemName(item.ref) + ': ' : '') + spellName(id) + ': choose a target. Escape cancels.', 'magic');
    updateCommands(s);
    draw(s);
    focusCanvas(s);
  }

  function cancelCastPicker(s) {
    if (!s || !s.castPicker) return;
    if (typeof s.cancelCastPicker === 'function') {
      s.cancelCastPicker();
      return;
    }
    s.castPicker = false;
    s.cancelCastPicker = null;
    if (s.castDialog) {
      s.castDialog.hidden = true;
      s.castDialog.replaceChildren();
      if (typeof Dialog !== 'undefined') Dialog.open = false;
    }
    s.castDialog = null;
    updateCommands(s);
    draw(s);
    focusCanvas(s);
  }

  function pressCast(s) {
    if (!api.active || session !== s) return;
    if (s.castPicker) {
      cancelCastPicker(s);
      return;
    }
    if (!canManual(s)) return;
    if (s.mode === 'cast') {
      cancelCast(s);
      return;
    }
    if (typeof Dialog !== 'undefined' && Dialog.open) return;
    const f = s.current, ids = readySpells(f), items = itemChoices(f);
    if (!ids.length && !items.length) {
      say(s, 'No spells, scrolls or devices are ready.', 'bad');
      return;
    }
    if (typeof Dialog === 'undefined' || !Dialog) {
      say(s, 'The spell list is unavailable.', 'bad');
      return;
    }
    const dialog = document.getElementById('dialog');
    if (!dialog) {
      say(s, 'The spell list is unavailable.', 'bad');
      return;
    }
    const close = (id, choice = null) => {
      if (!s.castPicker) return;
      const ownsDialog = s.castDialog === dialog;
      s.castPicker = false;
      s.cancelCastPicker = null;
      s.castDialog = null;
      if (ownsDialog) {
        dialog.hidden = true;
        dialog.replaceChildren();
        Dialog.open = false;
      }
      updateCommands(s);
      if ((id || choice) && api.active && session === s && canManual(s)) chooseCast(s, id, choice);
      else {
        draw(s);
        if (api.active && session === s) focusCanvas(s);
      }
    };
    s.mode = null;
    s.castId = null;
    s.castItem = null;
    s.castAim = null;
    s.castPicker = true;
    s.castDialog = dialog;
    s.cancelCastPicker = () => close(null);
    const content = document.createElement('div');
    content.className = 'cast-spell-list';
    const intro = document.createElement('p');
    intro.textContent = 'Choose a ready spell, scroll or device. Scrolls are used once; devices lose one charge.';
    content.append(intro);
    const actions = document.createElement('div');
    actions.className = 'dialog-actions';
    for (const id of ids) {
      const copies = spellCopies(f, id), row = document.createElement('section');
      row.className = 'cast-spell';
      row.dataset.spellRow = id;
      row.dataset.copies = String(copies);
      row.addEventListener('click', () => close(id));
      const title = document.createElement('h3');
      title.textContent = spellName(id) + ' (' + copies + ' ' + (copies === 1 ? 'copy' : 'copies') + ')';
      const desc = document.createElement('p');
      desc.className = 'quiet';
      desc.textContent = spellDescription(id);
      row.append(title, desc);
      content.append(row);
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = spellName(id) + ' ×' + copies;
      button.dataset.spell = id;
      button.dataset.copies = String(copies);
      button.setAttribute('data-cast-spell', id);
      button.title = spellDescription(id);
      button.setAttribute('aria-label', button.textContent + '. ' + spellDescription(id));
      button.addEventListener('click', event => { event.stopPropagation(); close(id); });
      actions.append(button);
    }
    for (const choice of items) {
      const id = choice.random ? null : choice.id;
      const spellText = choice.random ? 'a random spell' : spellName(id);
      const charges = choice.definition && choice.definition.t === 'd' ?
        ' (' + itemCharges(choice.ref, choice.definition) + ' charges)' : '';
      const titleText = itemName(choice.ref) + ' — ' + spellText + charges;
      const possible = choice.random ? 'Possible spells: ' + choice.ids.map(spellName).join(', ') + '.' : spellDescription(id);
      const description = (choice.definition && choice.definition.desc ? choice.definition.desc + ' ' : '') + possible;
      const row = document.createElement('section');
      row.className = 'cast-spell cast-item';
      row.dataset.itemRow = choice.ref;
      row.dataset.itemIndex = String(choice.index);
      if (id) row.dataset.spell = id;
      if (choice.random) row.dataset.random = 'true';
      row.addEventListener('click', () => close(id, choice));
      const title = document.createElement('h3');
      title.textContent = titleText;
      const desc = document.createElement('p');
      desc.className = 'quiet';
      desc.textContent = description;
      row.append(title, desc);
      content.append(row);
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = titleText;
      button.dataset.item = choice.ref;
      button.dataset.itemRef = choice.ref;
      button.dataset.itemIndex = String(choice.index);
      button.setAttribute('data-cast-item', choice.ref);
      if (id) {
        button.dataset.spell = id;
        button.dataset.itemSpell = id;
      }
      if (choice.random) button.dataset.random = 'true';
      button.title = description;
      button.setAttribute('aria-label', button.textContent + '. ' + description);
      button.addEventListener('click', event => { event.stopPropagation(); close(id, choice); });
      actions.append(button);
    }
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    cancel.dataset.action = 'cancel-cast';
    cancel.setAttribute('data-cast-cancel', 'true');
    cancel.addEventListener('click', () => close(null));
    actions.append(cancel);
    const heading = document.createElement('h2');
    heading.textContent = 'Cast';
    dialog.replaceChildren(heading, content, actions);
    dialog.hidden = false;
    Dialog.open = true;
    updateCommands(s);
    draw(s);
    const first = actions.querySelector('button');
    if (first) first.focus();
  }

  function applyCastResult(s, caster, result) {
    if (!result) return null;
    const target = fighter(s, result && result.id) || eventTarget(s, result);
    if (!target) return null;
    const v = visual(s, target), damage = num(result.damage), healed = num(result.healed);
    if (damage > 0) {
      const floor = target.side === 'foe' ? 0 : -10;
      v.hp = Math.max(floor, v.hp - damage);
      if (target.dead && (target.side === 'foe' && v.hp <= 0 || target.side === 'party' && v.hp <= -10)) v.dead = true;
    }
    if (healed > 0) {
      v.hp = Math.min(v.maxhp, v.hp + healed);
      v.dead = false;
    }
    v.status = copy(target.status || {});
    let text = target.name;
    if (damage > 0) text += ' takes ' + damage + ' damage';
    else if (healed > 0) text += ' recovers ' + healed + ' hit points';
    else text += result.note ? ': ' + result.note : ': ' + spellName(result.spell);
    if (result.note && (damage > 0 || healed > 0)) text += '. ' + result.note;
    else if (!result.note) text += '.';
    say(s, text, 'magic');
    if (damage > 0) return floatText(s, target, '-' + damage, '#ef7668', 390);
    if (healed > 0) return floatText(s, target, '+' + healed, '#7fb069', 390);
    if (result.note) return floatText(s, target, String(result.note), '#b9a5e2', 390);
    return null;
  }

  async function animateCast(s, event) {
    const caster = fighter(s, event.id), results = Array.isArray(event.on) ? event.on : [];
    const target = results.map(result => fighter(s, result && result.id)).find(Boolean) || null;
    const name = spellName(event.spell);
    if (caster && event.item) say(s, caster.name + ' uses ' + itemName(event.item) + ' to cast ' + name + '.', 'magic');
    else if (caster) say(s, caster.name + ' casts ' + name + '.', 'magic');
    if (!caster || !target) {
      await pause(s, 150);
      return;
    }
    const a = visual(s, caster), v = visual(s, target), pa = point(s, a.x, a.y), pv = point(s, v.x, v.y);
    s.projectile = { from: { x: pa.x, y: pa.y - 28 }, to: { x: pv.x, y: pv.y - 22 }, kind: 'magic', color: '#b9a5e2', t: 0 };
    const floating = [];
    let impacted = false;
    await animate(s, 240, t => {
      if (s.projectile) s.projectile.t = t;
      if (!impacted && t >= 0.46) {
        impacted = true;
        for (const result of results) {
          if (result && !result.spell) result.spell = event.spell;
          const float = applyCastResult(s, caster, result);
          if (float) floating.push(float);
        }
      }
    });
    s.projectile = null;
    if (floating.length) await Promise.all(floating);
    else await pause(s, 130);
  }

  async function animateBandage(s, event) {
    const f = fighter(s, event.id), target = eventTarget(s, event);
    if (!f || !target) return;
    const v = visual(s, target);
    v.hp = 0;
    v.dead = false;
    v.status.stable = 1;
    say(s, f.name + ' bandages ' + target.name + '.', 'good');
    const floating = floatText(s, target, 'stable', '#7fb069', 360);
    await Promise.all([pause(s, 180), floating]);
  }

  async function playEvents(s, events) {
    for (const event of events || []) {
      if (!api.active || session !== s || !event) continue;
      if (event.type === 'walk') await animateWalk(s, event, fighter(s, event.id));
      else if (event.type === 'attack') await animateAttack(s, event);
      else if (event.type === 'flee') await animateFlee(s, event);
      else if (event.type === 'cast') await animateCast(s, event);
      else if (event.type === 'bandage') await animateBandage(s, event);
      else await pause(s, 80);
    }
  }

  async function runAutoTurn(s, f) {
    if (!f || !Battle.b || Battle.b.result) return;
    s.busy = true;
    s.mode = null;
    s.castId = null;
    s.castItem = null;
    s.castAim = null;
    s.hover = null;
    if (s.canvas) {
      delete s.canvas.dataset.castSpell;
      delete s.canvas.dataset.castItem;
    }
    updateCommands(s);
    capture(s);
    draw(s);
    let events = [];
    try { events = Battle.auto(f) || []; } catch (error) { say(s, 'The battle could not choose an action.', 'bad'); }
    if (!Array.isArray(events)) events = [];
    if (!events.length) await pause(s, 70);
    await playEvents(s, events);
    sync(s);
    s.busy = false;
    if (api.active && session === s) {
      draw(s);
      updateCommands(s);
      refreshLog(s);
    }
  }

  async function performManual(s, kind, x, y, target, spellId) {
    if (!canManual(s)) return;
    const f = s.current, casting = kind === 'cast' ? spellId || s.castId : null;
    const itemCast = kind === 'cast' ? s.castItem : null;
    if (kind === 'attack') {
      const allowed = Battle.can(f, target);
      if (!allowed.ok) {
        say(s, allowed.why || 'That attack cannot be made.', 'bad');
        return;
      }
    }
    capture(s);
    s.busy = true;
    s.mode = null;
    s.castAim = null;
    updateCommands(s);
    draw(s);
    let answer = null, event = null;
    try {
      if (kind === 'walk') {
        answer = Battle.walk(f, x, y);
        if (answer.ok) event = { type: 'walk', id: f.id, path: answer.path };
      } else if (kind === 'attack') {
        answer = Battle.attack(f, target);
        if (answer.ok) event = Object.assign({ type: 'attack', id: f.id, target: target.id }, answer);
      } else if (kind === 'bandage') {
        answer = Battle.bandage(f, target);
        if (answer.ok) event = { type: 'bandage', id: f.id, target: target.id };
      } else if (kind === 'flee') {
        answer = Battle.flee(f);
        if (answer.ok) event = { type: 'flee', id: f.id };
      } else if (kind === 'cast') {
        if (!casting || typeof Spells === 'undefined' || !Spells || typeof Spells.cast !== 'function' ||
          itemCast && typeof Spells.castItem !== 'function') {
          answer = { ok: false, why: 'That spell is not ready.' };
        } else if (itemCast) {
          answer = Spells.castItem(f, itemCast.ref, casting, x, y, itemCast.index);
          if (answer.ok) event = { type: 'cast', id: f.id, spell: casting, item: itemCast.ref, x, y,
            on: Array.isArray(answer.on) ? answer.on : [] };
        } else {
          answer = Spells.cast(f, casting, x, y);
          if (answer.ok) event = { type: 'cast', id: f.id, spell: casting, x, y, on: Array.isArray(answer.on) ? answer.on : [] };
        }
      }
    } catch (error) {
      answer = { ok: false, why: 'That action could not be completed.' };
    }
    if (!answer || !answer.ok) {
      say(s, answer && answer.why || 'That action cannot be made.', 'bad');
      sync(s);
      s.busy = false;
      if (kind === 'cast' && casting && api.active && session === s && s.turnResolve && Battle.b && !Battle.b.result) {
        s.mode = 'cast';
        s.castId = casting;
        s.castItem = itemCast;
        if (s.canvas && itemCast) s.canvas.dataset.castItem = itemCast.ref;
        updateCastPreview(s, x, y);
      }
      draw(s);
      updateCommands(s);
      return;
    }
    s.castId = null;
    s.castItem = null;
    s.castAim = null;
    s.hover = null;
    if (s.canvas) {
      delete s.canvas.dataset.castSpell;
      delete s.canvas.dataset.castItem;
    }
    await playEvents(s, [event]);
    sync(s);
    s.busy = false;
    if (api.active && session === s) {
      draw(s);
      updateCommands(s);
      refreshLog(s);
    }
    if (kind === 'cast' || kind === 'bandage' || kind === 'flee' || Battle.b.result || !hasActions(f)) finishHero(s, 'next');
    else if (s.auto && s.turnResolve) finishHero(s, 'auto');
  }

  function heroTurn(s, f) {
    return new Promise(resolve => {
      s.turnResolve = resolve;
      s.busy = false;
      s.mode = null;
      updateCommands(s);
      draw(s);
      if (!hasActions(f)) finishHero(s, 'next');
    });
  }

  async function playBattle(s) {
    let f = Battle.now(), guard = 0;
    while (api.active && session === s && f && Battle.b && !Battle.b.result && guard++ < 5000) {
      s.current = f;
      s.busy = false;
      s.mode = null;
      s.floats = [];
      capture(s);
      draw(s);
      updateCommands(s);
      refreshLog(s);
      let autoDone = false;
      if (f.side === 'party' && s.auto && hasActions(f)) {
        const choice = await autoPause(s, f);
        if (choice === 'manual') s.auto = false;
        if (choice === 'auto') {
          await runAutoTurn(s, f);
          autoDone = true;
        }
      }
      if (!autoDone) {
        if (f.side === 'party') {
          if (s.auto) await runAutoTurn(s, f);
          else {
            let mode = await heroTurn(s, f);
            while (mode === 'auto' && !s.auto) mode = await heroTurn(s, f);
            if (mode === 'auto') await runAutoTurn(s, f);
          }
        } else await runAutoTurn(s, f);
      }
      if (!api.active || session !== s || !Battle.b) break;
      s.busy = true;
      updateCommands(s);
      if (!Battle.b.result) {
        await pause(s, 35);
        if (api.active && session === s && !Battle.b.result) f = Battle.next();
        else f = null;
      } else f = null;
    }
  }

  function restoreCommands(s) {
    if (!s.bar) return;
    s.bar.replaceChildren(...s.oldCommands);
    if (s.oldReady === null) s.bar.removeAttribute('data-play-ready');
    else s.bar.setAttribute('data-play-ready', s.oldReady);
    if (s.oldLabel === null) s.bar.removeAttribute('aria-label');
    else s.bar.setAttribute('aria-label', s.oldLabel);
  }

  function cleanup(s, result) {
    if (s.castPicker) cancelCastPicker(s);
    if (typeof window !== 'undefined' && s.resize) window.removeEventListener('resize', s.resize);
    s.token += 1;
    if (s.autoPauseTimer) clearTimeout(s.autoPauseTimer);
    if (s.turnResolve) {
      const resolve = s.turnResolve;
      s.turnResolve = null;
      resolve('next');
    }
    if (s.autoPauseResolve) {
      const resolve = s.autoPauseResolve;
      s.autoPauseResolve = null;
      resolve('manual');
    }
    api.active = false;
    session = null;
    if (s.canvas) {
      if (s.click) s.canvas.removeEventListener('click', s.click);
      if (s.pointer) s.canvas.removeEventListener('pointerup', s.pointer);
      if (s.move) s.canvas.removeEventListener('pointermove', s.move);
      if (s.leave) s.canvas.removeEventListener('pointerleave', s.leave);
      s.canvas.hidden = true;
      if (s.oldTouchAction !== undefined) s.canvas.style.touchAction = s.oldTouchAction;
      if (s.oldCursor !== undefined) s.canvas.style.cursor = s.oldCursor;
      if (s.oldRole === null) s.canvas.removeAttribute('role');
      else s.canvas.setAttribute('role', s.oldRole);
      if (s.oldAria === null) s.canvas.removeAttribute('aria-label');
      else s.canvas.setAttribute('aria-label', s.oldAria);
      if (s.oldTabIndex === null) s.canvas.removeAttribute('tabindex');
      else s.canvas.setAttribute('tabindex', s.oldTabIndex);
    }
    if (s.view) s.view.hidden = s.oldViewHidden;
    if (s.over) s.over.hidden = s.oldOverHidden;
    restoreCommands(s);
    if (typeof Play !== 'undefined' && Play) {
      if (typeof Play.releaseAll === 'function') Play.releaseAll();
      Play.busy = s.oldBusy;
      if (typeof Play.refresh === 'function') {
        try { Play.refresh(); } catch (e) { /* The journey is still restored if a view is unavailable. */ }
      }
    }
    s.resolve(result);
  }

  function run(groups, options = {}) {
    if (api.active && session) return session.promise;
    const canvas = document.getElementById('combatCanvas'), view = document.getElementById('view3d');
    const over = document.getElementById('overCanvas');
    if (!canvas || !canvas.getContext) {
      try { Battle.begin(groups, options || {}); } catch (e) { /* There is no board to animate. */ }
      return Promise.resolve(Battle.finish());
    }
    let resolveRun;
    const promise = new Promise(resolve => { resolveRun = resolve; });
    const s = {
      canvas, view, over, options: options || {}, promise, resolve: resolveRun, token: 0,
      oldViewHidden: view ? view.hidden : true, oldOverHidden: over ? over.hidden : true,
      oldBusy: typeof Play !== 'undefined' && Play ? !!Play.busy : false,
      oldTouchAction: canvas.style.touchAction, oldCursor: canvas.style.cursor,
      oldRole: canvas.getAttribute('role'), oldAria: canvas.getAttribute('aria-label'),
      oldTabIndex: canvas.getAttribute('tabindex'),
      current: null, busy: false, auto: false, mode: null, visual: new Map(), floats: [], suppressClick: 0,
      castId: null, castItem: null, castAim: null, castPicker: false, cancelCastPicker: null, castDialog: null, hover: null,
      lunge: null, projectile: null, buttons: null, bar: null, log: document.getElementById('log')
    };
    session = s;
    api.active = true;
    canvas.width = LOGICAL_W;
    canvas.height = LOGICAL_H;
    canvas.hidden = false;
    if (view) view.hidden = true;
    if (over) over.hidden = true;
    canvas.style.touchAction = 'manipulation';
    canvas.style.cursor = 'pointer';
    canvas.setAttribute('role', 'application');
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'Battle board. Blue squares are reachable; choose a foe to attack.');
    s.originX = LOGICAL_W / 2 - (WIDTH - HEIGHT) * (TILE_W / 4);
    s.originY = LOGICAL_H / 2 - (WIDTH + HEIGHT - 2) * (TILE_H / 4);
    s.pen = canvas.getContext('2d');
    try { s.ground = buildGround(s); } catch (e) { s.ground = null; }
    s.click = event => {
      if (Date.now() < s.suppressClick) {
        s.suppressClick = 0;
        return;
      }
      clickBoard(s, event);
    };
    s.pointer = event => {
      if (event.button !== undefined && event.button !== 0) return;
      s.suppressClick = Date.now() + 800;
      clickBoard(s, event);
      focusCanvas(s);
      event.preventDefault();
    };
    s.move = event => {
      if (!canManual(s)) return;
      const square = boardAt(s, event);
      s.hover = square;
      if (s.mode === 'cast') updateCastPreview(s, square && square.x, square && square.y);
      draw(s);
    };
    s.leave = () => {
      s.hover = null;
      if (s.mode === 'cast') s.castAim = null;
      draw(s);
    };
    canvas.addEventListener('click', s.click);
    canvas.addEventListener('pointerup', s.pointer);
    canvas.addEventListener('pointermove', s.move);
    canvas.addEventListener('pointerleave', s.leave);
    if (typeof window !== 'undefined') {
      s.resize = () => {
        if (!api.active || session !== s) return;
        updateStatus(s);
        draw(s);
      };
      window.addEventListener('resize', s.resize);
    }
    if (typeof Play !== 'undefined' && Play && typeof Play.releaseAll === 'function') Play.releaseAll();
    if (typeof Play !== 'undefined' && Play) Play.busy = true;
    setupCommands(s);
    focusCanvas(s);
    try {
      Battle.begin(groups, options || {});
      capture(s);
      draw(s);
      refreshLog(s);
    } catch (error) {
      say(s, 'The battle could not begin.', 'bad');
      cleanup(s, Battle.finish());
      return promise;
    }
    (async () => {
      let result = null;
      try {
        await playBattle(s);
        result = Battle.finish();
      } catch (error) {
        say(s, 'The battle could not be completed.', 'bad');
        try { result = Battle.finish(); } catch (e) { result = { result: null, slain: [] }; }
      }
      cleanup(s, result);
    })();
    return promise;
  }

  Object.assign(api, {
    run,
    draw: () => session && draw(session),
    key: name => session && handleKey(session, String(name).toLowerCase(), null)
  });
  return api;
})();
