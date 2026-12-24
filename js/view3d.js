'use strict';

const View = (() => {
  const TEX = 64, FOV = 0.66;
  const textures = Object.create(null);
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };

  /* Coordinate hashes keep all painting independent of the game's dice. */
  function hash(x, y, seed) {
    let n = Math.imul((x | 0) + 0x9e3779b9, 0x85ebca6b);
    n ^= Math.imul((y | 0) + 0x632be5ab, 0xc2b2ae35);
    n ^= Math.imul((seed | 0) + 0x165667b1, 0x27d4eb2f);
    n ^= n >>> 15;
    n = Math.imul(n, 0x2c1b3c6d);
    n ^= n >>> 12;
    return (n >>> 0) / 4294967296;
  }

  function textHash(text) {
    let h = 2166136261;
    for (let i = 0; i < String(text).length; i++) {
      h ^= String(text).charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function noise(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed);
    const c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
    const top = a + (b - a) * sx, bottom = c + (d - c) * sx;
    return top + (bottom - top) * sy;
  }

  function rgb(value, fallback = [128, 128, 128]) {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) {
      const n = parseInt(value.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    }
    return fallback;
  }

  function css(value, alpha = 1) {
    const c = rgb(value);
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + clamp(alpha, 0, 1) + ')';
  }

  function shade(value, factor) {
    const c = rgb(value);
    return [clamp(Math.round(c[0] * factor), 0, 255), clamp(Math.round(c[1] * factor), 0, 255), clamp(Math.round(c[2] * factor), 0, 255)];
  }

  function mix(a, b, amount) {
    const x = rgb(a), y = rgb(b), t = clamp(amount, 0, 1);
    return [x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t];
  }

  function raw(t, x, y, c) {
    if (x < 0 || y < 0 || x >= TEX || y >= TEX) return;
    const i = (y * TEX + x) * 4;
    t.data[i] = c[0];
    t.data[i + 1] = c[1];
    t.data[i + 2] = c[2];
    t.data[i + 3] = 255;
  }

  function paint(t, x, y, c, alpha = 1) {
    x = Math.floor(x);
    y = Math.floor(y);
    if (x < 0 || y < 0 || x >= TEX || y >= TEX) return;
    const i = (y * TEX + x) * 4, a = clamp(alpha, 0, 1);
    t.data[i] = c[0] * a + t.data[i] * (1 - a);
    t.data[i + 1] = c[1] * a + t.data[i + 1] * (1 - a);
    t.data[i + 2] = c[2] * a + t.data[i + 2] * (1 - a);
    t.data[i + 3] = 255;
  }

  function rect(t, x, y, w, h, c, alpha = 1) {
    for (let yy = Math.floor(y); yy < Math.ceil(y + h); yy++) {
      for (let xx = Math.floor(x); xx < Math.ceil(x + w); xx++) {
        paint(t, xx, yy, c, alpha);
      }
    }
  }

  function line(t, x0, y0, x1, y1, c, width = 1, alpha = 1) {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    const radius = Math.max(0, width / 2), reach = Math.ceil(radius);
    for (let i = 0; i <= steps; i++) {
      const x = x0 + (x1 - x0) * i / steps, y = y0 + (y1 - y0) * i / steps;
      for (let oy = -reach; oy <= reach; oy++) {
        for (let ox = -reach; ox <= reach; ox++) {
          if (ox * ox + oy * oy <= radius * radius + 0.25) paint(t, Math.round(x) + ox, Math.round(y) + oy, c, alpha);
        }
      }
    }
  }

  function ellipse(t, cx, cy, rx, ry, c, alpha = 1, light = 0) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / Math.max(0.1, rx), dy = (y - cy) / Math.max(0.1, ry);
        const q = dx * dx + dy * dy;
        if (q <= 1) paint(t, x, y, shade(c, 1 + light * (1 - q) - 0.12 * dy), alpha);
      }
    }
  }

  function poly(t, points, c, alpha = 1) {
    let minY = Infinity, maxY = -Infinity;
    for (const p of points) {
      minY = Math.min(minY, p[1]);
      maxY = Math.max(maxY, p[1]);
    }
    for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
      for (let x = 0; x < TEX; x++) {
        let inside = false;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const a = points[i], b = points[j];
          if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
        }
        if (inside) paint(t, x, y, c, alpha);
      }
    }
  }

  function base(t, c, seed, amount = 0.09) {
    for (let y = 0; y < TEX; y++) {
      for (let x = 0; x < TEX; x++) {
        const fine = hash(x, y, seed) - 0.5, broad = noise(x / 8, y / 8, seed + 19) - 0.5;
        raw(t, x, y, shade(c, 1 + fine * amount * 2 + broad * amount));
      }
    }
  }

  function blocks(t, c, seed, bw = 32, bh = 16) {
    base(t, shade(c, 0.55), seed, 0.08);
    const rows = Math.ceil(TEX / bh);
    for (let row = 0; row < rows; row++) {
      const y = row * bh, offset = row % 2 ? -bw / 2 : 0;
      for (let x = offset; x < TEX; x += bw) {
        const n = hash(row, x, seed + 7) - 0.5;
        const color = shade(c, 0.88 + n * 0.28);
        rect(t, x + 1, y + 1, bw - 2, bh - 2, color);
        line(t, x + 2, y + 2, x + bw - 3, y + 2, shade(color, 1.18), 1, 0.65);
        line(t, x + 2, y + bh - 2, x + bw - 2, y + bh - 2, shade(color, 0.58), 1, 0.8);
        if (hash(row, x, seed + 31) > 0.57) line(t, x + bw * 0.35, y + 3, x + bw * 0.5, y + bh * 0.55, shade(c, 0.48), 1, 0.55);
      }
    }
    for (let i = 0; i < 18; i++) {
      const x = hash(i, 2, seed) * TEX, y = hash(i, 3, seed) * TEX;
      paint(t, x, y, shade(c, 1.25), 0.35);
    }
  }

  const DIGITS = {
    '0': ['111', '101', '101', '101', '111'],
    '1': ['010', '110', '010', '010', '111'],
    '2': ['111', '001', '111', '100', '111'],
    '3': ['111', '001', '111', '001', '111'],
    '4': ['101', '101', '111', '001', '001'],
    '5': ['111', '100', '111', '001', '111'],
    '6': ['111', '100', '111', '101', '111'],
    '7': ['111', '001', '010', '010', '010'],
    '8': ['111', '101', '111', '101', '111'],
    '9': ['111', '101', '111', '001', '111']
  };

  function number(t, value, x, y, scale, c) {
    const rows = DIGITS[String(value)] || DIGITS['0'];
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 3; col++) {
        if (rows[row][col] === '1') rect(t, x + col * scale, y + row * scale, scale, scale, c);
      }
    }
  }

  function brick(t, name) {
    const palettes = {
      brick: [137, 82,  60], stone: [126, 124, 112], keep: [111, 117, 124],
      crypt: [105, 109, 103], barrow: [116, 118, 126], townwall: [119, 116, 105], burnt: [ 70, 62, 54]
    };
    const c = palettes[name] || palettes.brick, seed = textHash(name);
    base(t, shade(c, 0.62), seed, 0.12);
    for (let row = 0; row < 8; row++) {
      const y = row * 8, offset = row % 2 ? -8 : 0;
      for (let x = offset; x < TEX; x += 16) {
        const color = shade(c, 0.82 + hash(row, x, seed) * 0.34);
        rect(t, x + 1, y + 1, 14, 6, color);
        line(t, x + 2, y + 2, x + 13, y + 2, shade(color, 1.22), 1, 0.7);
        line(t, x + 2, y + 6, x + 14, y + 6, shade(color, 0.55), 1, 0.8);
      }
    }
    for (let i = 0; i < 24; i++) {
      const x = hash(i, 8, seed) * TEX, y = hash(i, 9, seed) * TEX;
      line(t, x, y, x + hash(i, 10, seed) * 7 - 3, y + 3 + hash(i, 11, seed) * 5, shade(c, 0.48), 1, 0.45);
    }
    rect(t, 0, 58, TEX, 6, shade(c, 0.43), 0.65);
  }

  function largeBlocks(t, name) {
    const palettes = {
      stone: [126, 124, 112], keep: [111, 117, 124], crypt: [105, 109, 103],
      barrow: [116, 118, 126], townwall: [119, 116, 105]
    };
    const c = palettes[name] || palettes.stone, seed = textHash(name);
    blocks(t, c, seed, 32, 16);
    for (let i = 0; i < 14; i++) {
      const x = hash(i, 4, seed) * TEX, y = 35 + hash(i, 5, seed) * 27;
      line(t, x, y, x + hash(i, 6, seed) * 9 - 4, y + 4 + hash(i, 7, seed) * 7, shade(c, 0.42), 1, 0.5);
    }
    rect(t, 0, 60, TEX, 4, shade(c, 0.42), 0.65);
  }

  function roughRock(t, name) {
    const c = name === 'cave' ? [ 70, 72, 76] : [103, 98, 88], seed = textHash(name);
    base(t, shade(c, 0.62), seed, 0.2);
    for (let i = 0; i < 95; i++) {
      const x = hash(i, 1, seed) * TEX, y = hash(i, 2, seed) * TEX;
      const rx = 3 + hash(i, 3, seed) * 10, ry = 2 + hash(i, 4, seed) * 8;
      ellipse(t, x, y, rx, ry, shade(c, 0.65 + hash(i, 5, seed) * 0.65), 0.55, 0.25);
    }
    for (let i = 0; i < 25; i++) {
      const x = hash(i, 6, seed) * TEX, y = hash(i, 7, seed) * TEX;
      line(t, x, y, x + hash(i, 8, seed) * 18 - 9, y + hash(i, 9, seed) * 16 - 8, shade(c, 0.32), 1 + hash(i, 10, seed) * 2, 0.65);
    }
  }

  function palisade(t) {
    const seed = 712;
    base(t, [ 50, 36, 25], seed, 0.16);
    for (let x = 0; x < TEX; x += 9) {
      const c = [104 + hash(x, 1, seed) *  30,  70, 42];
      for (let xx = x; xx < Math.min(TEX, x + 8); xx++) {
        const f = 0.68 + 0.35 * Math.sin((xx - x + 1) / 9 * Math.PI);
        rect(t, xx, 0, 1, TEX, shade(c, f));
      }
      line(t, x + 2, 0, x + 2, TEX, shade(c, 1.25), 1, 0.45);
      line(t, x + 7, 0, x + 7, TEX, shade(c, 0.42), 1, 0.8);
      for (let i = 0; i < 5; i++) {
        const y = hash(i, x, seed) * TEX;
        line(t, x + 2, y, x + 6, y + hash(i, x + 1, seed) * 9, shade(c, 0.48), 1, 0.5);
      }
      ellipse(t, x + 4, 18 + hash(x, 4, seed) * 28, 1.5, 3, shade(c, 0.42), 0.8);
    }
    rect(t, 0, 12, TEX, 4, [ 60, 43, 28], 0.8);
    rect(t, 0, 48, TEX, 4, [ 60, 43, 28], 0.8);
    for (let x = 4; x < TEX; x += 16) {
      paint(t, x, 14, [155, 137, 96]);
      paint(t, x, 50, [155, 137, 96]);
    }
  }

  function houseTimber(t) {
    const seed = 811;
    base(t, [184, 165, 126], seed, 0.1);
    for (let i = 0; i < 22; i++) {
      const x = hash(i, 1, seed) * TEX, y = hash(i, 2, seed) * TEX;
      line(t, x, y, x + 4 + hash(i, 3, seed) * 8, y + 2, [139, 123, 92], 1, 0.35);
    }
    const timber = [ 60,  40, 27];
    rect(t, 0, 0, 6, TEX, timber);
    rect(t, 58, 0, 6, TEX, timber);
    rect(t, 0, 0, TEX, 7, timber);
    rect(t, 0, 29, TEX, 5, timber);
    rect(t, 0, 55, TEX, 9, timber);
    line(t, 7, 8, 29, 28, timber, 4);
    line(t, 57, 8, 36, 28, timber, 4);
    line(t, 7, 34, 29, 54, timber, 4);
    line(t, 57, 34, 36, 54, timber, 4);
    line(t, 8, 3, 56, 3, [122, 91, 54], 1, 0.8);
    rect(t, 39, 11, 15, 16, [ 50, 38, 27]);
    rect(t, 41, 13, 11, 12, [238, 177,  70]);
    rect(t, 45, 13, 2, 12, timber);
    rect(t, 41, 18, 11, 2, timber);
    line(t, 40, 12, 53, 12, [255, 216, 132], 1, 0.8);
    rect(t, 0, 54, TEX, 10, [ 90, 88, 79], 0.75);
    for (let x = 0; x < TEX; x += 16) {
      line(t, x, 54, x, 64, [50, 49, 45], 1, 0.7);
    }
    rect(t, 0, 62, TEX, 2, [ 30, 28, 25], 0.8);
  }

  function serviceIcon(t, service, x, y, c) {
    const dark = [45, 35, 28];
    if (service === 'inn' || service === 'tavern') {
      rect(t, x - 5, y - 5, 8, 10, dark);
      rect(t, x - 4, y - 4, 6, 8, c);
      line(t, x + 3, y - 3, x + 6, y - 3, dark, 2);
      line(t, x + 6, y - 3, x + 6, y + 3, dark, 2);
      line(t, x + 3, y + 3, x + 6, y + 3, dark, 2);
      if (service === 'tavern') {
        ellipse(t, x - 1, y - 7, 2, 2, c);
        ellipse(t, x + 3, y - 7, 2, 2, c);
      }
    } else if (service === 'store') {
      ellipse(t, x, y, 6, 6, dark);
      ellipse(t, x, y, 4, 4, c);
      line(t, x, y - 4, x, y + 4, dark, 1);
    } else if (service === 'temple') {
      poly(t, [[x, y - 7], [x + 5, y + 5], [x, y + 2], [x - 5, y + 5]], c);
      line(t, x, y - 9, x, y - 7, c, 1);
      line(t, x - 7, y - 3, x - 5, y - 2, c, 1);
      line(t, x + 5, y - 2, x + 7, y - 3, c, 1);
    } else if (service === 'hall') {
      poly(t, [[x - 6, y + 5], [x - 6, y - 4], [x - 2, y], [x, y - 7], [x + 2, y], [x + 6, y - 4], [x + 6, y + 5]], c);
      line(t, x - 5, y + 3, x + 5, y + 3, dark, 1);
    } else if (service === 'training') {
      line(t, x - 6, y + 6, x + 5, y - 6, dark, 3);
      line(t, x - 6, y + 6, x + 5, y - 6, c, 1);
      line(t, x + 6, y + 6, x - 5, y - 6, dark, 3);
      line(t, x + 6, y + 6, x - 5, y - 6, c, 1);
    } else if (service === 'armory') {
      poly(t, [[x - 6, y - 6], [x + 6, y - 6], [x + 5, y + 2], [x, y + 7], [x - 5, y + 2]], c);
      line(t, x, y - 5, x, y + 4, dark, 1);
      line(t, x - 4, y - 1, x + 4, y - 1, dark, 1);
    } else if (service === 'apothecary') {
      poly(t, [[x - 2, y - 7], [x + 2, y - 7], [x + 2, y - 2], [x + 6, y + 6], [x - 6, y + 6], [x - 2, y - 2]], c);
      line(t, x - 3, y - 7, x + 3, y - 7, dark, 2);
      ellipse(t, x + 1, y + 2, 2, 2, dark);
    } else {
      poly(t, [[x, y - 7], [x + 6, y], [x, y + 7], [x - 6, y]], c);
      line(t, x, y - 5, x, y + 5, dark, 1);
    }
  }

  function lantern(t, x, y) {
    ellipse(t, x, y + 5, 8, 10, [255, 174, 70], 0.12);
    line(t, x, y - 4, x, y, [60, 45, 30], 1);
    rect(t, x - 4, y, 9, 11, [45, 35, 28]);
    rect(t, x - 3, y + 2, 7, 7, [255, 190, 70]);
    rect(t, x - 1, y + 3, 3, 5, [255, 239, 171]);
    line(t, x - 5, y, x + 5, y, [126, 91, 48], 1);
    line(t, x - 5, y + 11, x + 5, y + 11, [126, 91, 48], 1);
  }

  function stoneHouse(t, key) {
    const parts = key.split(':'), digit = parts[1] || 'B', service = parts[2] || '';
    const seed = textHash(key), entrance = /^[1-9]$/.test(digit);
    blocks(t, [119, 116, 103], seed, 32, 16);
    const accents = {
      inn: [255, 174, 72], store: [239, 207, 91], temple: [255, 224, 128], hall: [255, 193, 79],
      training: [255, 121, 82], armory: [169, 211, 229], apothecary: [137, 229, 163], tavern: [255, 145, 65]
    };
    const accent = accents[service] || [238, 190, 90];
    rect(t, 0, 51, TEX, 13, [70, 70, 65], 0.8);
    for (let x = 0; x < TEX; x += 16) {
      line(t, x, 51, x + 3, 64, [40, 41, 39], 1, 0.75);
      line(t, x + 2, 54, x + 13, 54, [145, 141, 126], 1, 0.45);
    }
    for (const x of [5, 46]) {
      rect(t, x - 2, 13, 17, 19, [50, 38, 27]);
      rect(t, x, 15, 13, 15, [244, 183, 80]);
      rect(t, x + 5, 15, 2, 15, [70, 49, 31]);
      rect(t, x, 21, 13, 2, [70, 49, 31]);
      line(t, x - 1, 14, x + 14, 14, [255, 221, 148], 1, 0.75);
      line(t, x + 1, 29, x + 12, 29, [40, 35, 30], 1, 0.7);
    }
    if (entrance) {
      rect(t, 18, 5, 29, 20, [35, 31, 27]);
      rect(t, 20, 7, 25, 16, shade(accent, 0.48));
      line(t, 20, 7, 44, 7, shade(accent, 1.25), 1);
      line(t, 20, 22, 44, 22, shade(accent, 1.25), 1);
      serviceIcon(t, service, 27, 15, accent);
      number(t, digit, 35, 10, 2, [255, 244, 190]);
      rect(t, 20, 27, 25, 37, [50, 38, 27]);
      rect(t, 22, 30, 21, 34, [112, 70, 42]);
      for (let x = 25; x < 41; x += 4) line(t, x, 31, x, 63, [70, 45, 28], 1, 0.7);
      rect(t, 21, 28, 23, 3, [70, 70, 65]);
      rect(t, 23, 38, 19, 3, [50, 50, 48]);
      rect(t, 23, 54, 19, 3, [50, 50, 48]);
      ellipse(t, 38, 48, 1.5, 1.5, [230, 194, 108]);
      lantern(t, 17, 29);
      lantern(t, 47, 29);
    } else {
      line(t, 27, 38, 36, 43, [60, 59, 54], 1, 0.55);
      line(t, 36, 43, 33, 49, [60, 59, 54], 1, 0.55);
    }
    rect(t, 0, 62, TEX, 2, [30, 29, 26], 0.85);
  }

  function door(t, locked) {
    const seed = locked ? 991 : 990;
    base(t, [ 90, 58, 34], seed, 0.13);
    for (let x = 0; x < TEX; x += 8) {
      const c = shade([124, 78, 43], 0.75 + hash(x, 1, seed) * 0.35);
      rect(t, x + 1, 0, 6, TEX, c);
      line(t, x + 2, 0, x + 2, TEX, shade(c, 1.25), 1, 0.55);
      line(t, x + 7, 0, x + 7, TEX, shade(c, 0.42), 1, 0.8);
      for (let i = 0; i < 4; i++) {
        const y = hash(i, x, seed) * TEX;
        line(t, x + 2, y, x + 6, y + 5, shade(c, 0.5), 1, 0.5);
      }
    }
    rect(t, 0, 10, TEX, 5, [ 50,  50, 49]);
    rect(t, 0, 49, TEX, 5, [ 50,  50, 49]);
    line(t, 0, 11, TEX, 11, [145, 145, 135], 1, 0.65);
    line(t, 0, 50, TEX, 50, [145, 145, 135], 1, 0.65);
    for (const x of [5, 58]) {
      for (const y of [12, 51]) {
        ellipse(t, x, y, 1.5, 1.5, [180, 177, 158]);
      }
    }
    ellipse(t, 48, 33, 3, 3, [ 40, 37, 31]);
    ellipse(t, 47, 32, 1.2, 1.2, [211, 184, 116]);
    if (locked) {
      rect(t, 40, 27, 12, 15, [ 50, 52, 54]);
      rect(t, 42, 29, 8, 10, [129, 127, 115]);
      ellipse(t, 46, 33, 2, 2, [ 30, 29, 27]);
      line(t, 46, 34, 46, 38, [ 30, 29, 27], 2);
    }
    rect(t, 0, 61, TEX, 3, [ 30, 23, 18], 0.8);
  }

  function gate(t) {
    base(t, [ 40, 32, 25], 1001, 0.12);
    for (let x = 3; x < TEX; x += 10) {
      rect(t, x, 0, 5, TEX, [112, 73, 40]);
      line(t, x + 1, 0, x + 1, TEX, [157, 111,  60], 1, 0.6);
    }
    line(t, 0, 12, TEX, 52, [ 70, 48, 30], 5);
    line(t, 0, 52, TEX, 12, [ 70, 48, 30], 5);
    rect(t, 0, 8, TEX, 5, [ 50,  50, 48]);
    rect(t, 0, 51, TEX, 5, [ 50,  50, 48]);
  }

  function floorTexture(t, name) {
    const seed = textHash(name);
    if (name === 'grass') {
      base(t, [ 60, 92, 47], seed, 0.18);
      for (let i = 0; i < 190; i++) {
        const x = hash(i, 1, seed) * TEX, y = hash(i, 2, seed) * TEX;
        const blade = shade([70, 112, 50], 0.7 + hash(i, 5, seed) * 0.6);
        line(t, x, y, x + hash(i, 3, seed) * 3 - 1.5, y - 2 - hash(i, 4, seed) * 4, blade, 1, 0.65);
      }
      return;
    }
    if (name === 'cobble' || name === 'flagstone') {
      const flag = name === 'flagstone', c = flag ? [125, 124, 116] : [108, 110, 108];
      base(t, shade(c, 0.48), seed, 0.12);
      const size = flag ? 16 : 11;
      for (let y = -size; y < TEX + size; y += size) {
        for (let x = -size; x < TEX + size; x += size) {
          const ox = (Math.floor(y / size) % 2) * size * 0.35;
          const color = shade(c, 0.72 + hash(x, y, seed) * 0.42);
          if (flag) {
            rect(t, x + ox + 1, y + 1, size - 2, size - 2, color);
            line(t, x + ox + 2, y + 2, x + ox + size - 3, y + 2, shade(color, 1.2), 1, 0.55);
            line(t, x + ox + 2, y + size - 2, x + ox + size - 2, y + size - 2, shade(color, 0.55), 1, 0.65);
          } else {
            ellipse(t, x + ox + size / 2, y + size / 2, size * 0.47, size * 0.39, color, 1, 0.2);
            line(t, x + ox + 2, y + 2, x + ox + size - 3, y + 2, shade(color, 1.2), 1, 0.5);
          }
        }
      }
      return;
    }
    if (name === 'ash') {
      base(t, [ 60, 59, 57], seed, 0.22);
      for (let i = 0; i < 45; i++) {
        const x = hash(i, 1, seed) * TEX, y = hash(i, 2, seed) * TEX;
        ellipse(t, x, y, 1 + hash(i, 3, seed) * 3, 1 + hash(i, 4, seed) * 2, [ 90,  80,  70], 0.35);
      }
      for (let i = 0; i < 12; i++) {
        paint(t, hash(i, 5, seed) * TEX, hash(i, 6, seed) * TEX, [205, 90, 40], 0.65);
      }
      return;
    }
    base(t, [116, 91, 60], seed, 0.2);
    for (let i = 0; i < 75; i++) {
      const x = hash(i, 1, seed) * TEX, y = hash(i, 2, seed) * TEX;
      ellipse(t, x, y, 1 + hash(i, 3, seed) * 3, 1 + hash(i, 4, seed) * 2, shade([116, 91, 60], 0.55 + hash(i, 5, seed) * 0.7), 0.65, 0.2);
    }
    for (let i = 0; i < 9; i++) {
      const y = hash(i, 6, seed) * TEX;
      line(t, 0, y, TEX, y + hash(i, 7, seed) * 8 - 4, [ 80, 62, 42], 1, 0.25);
    }
  }

  function ceiling(t) {
    blocks(t, [ 80, 78, 76], 1101, 32, 16);
    rect(t, 0, 0, TEX, 5, [ 40, 38, 37], 0.7);
    rect(t, 0, 59, TEX, 5, [ 30, 29, 28], 0.6);
  }

  function texture(name) {
    if (textures[name]) return textures[name];
    const t = { data: new Uint8ClampedArray(TEX * TEX * 4) };
    if (name.indexOf('stonehouse:') === 0) stoneHouse(t, name);
    else if (name === 'houseH') houseTimber(t);
    else if (name === 'door') door(t, false);
    else if (name === 'lockedDoor') door(t, true);
    else if (name === 'gate') gate(t);
    else if (name === 'dirt' || name === 'cobble' || name === 'grass' || name === 'flagstone' || name === 'ash') floorTexture(t, name);
    else if (name === 'ceiling') ceiling(t);
    else if (name === 'palisade') palisade(t);
    else if (name === 'mine' || name === 'cave') roughRock(t, name);
    else if (['stone', 'keep', 'crypt', 'barrow', 'townwall'].includes(name)) largeBlocks(t, name);
    else brick(t, name);
    textures[name] = t;
    return t;
  }

  function ensureTextures() {
    const names = [
      'brick', 'stone', 'keep', 'crypt', 'barrow', 'mine', 'cave', 'palisade', 'townwall', 'burnt',
      'houseH', 'door', 'lockedDoor', 'gate', 'dirt', 'cobble', 'grass', 'flagstone', 'ash', 'ceiling'
    ];
    for (const name of names) {
      texture(name);
    }
  }

  function wallKey(letter, m) {
    if (letter === 'H') return 'houseH';
    if (letter === 'B') return 'stonehouse:B:';
    if (/^[1-9]$/.test(letter)) return 'stonehouse:' + letter + ':' + (m.locs && m.locs[letter] || '');
    if (letter === 'D') return 'door';
    if (letter === 'L') return 'lockedDoor';
    if (letter === 'G') return 'gate';
    /* Secret doors deliberately use the very same wall texture as '#'. */
    return m.wall || 'brick';
  }

  function floorKey(letter, m) {
    if (letter === ',') return 'grass';
    if (m.floor) return m.floor;
    if (m.outdoor) return m.arena === 'street' ? 'cobble' : 'dirt';
    return m.arena === 'street' ? 'cobble' : 'flagstone';
  }

  function fog(distance) {
    return 1 / (1 + distance * distance * 0.03);
  }

  function writeRGB(data, index, r, g, b) {
    const i = index * 4;
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  }

  function writeTexture(data, index, tex, tx, ty, light) {
    tx = ((tx % TEX) + TEX) % TEX;
    ty = ((ty % TEX) + TEX) % TEX;
    const si = (ty * TEX + tx) * 4, di = index * 4, f = Math.max(0, light);
    data[di] = tex.data[si] * f;
    data[di + 1] = tex.data[si + 1] * f;
    data[di + 2] = tex.data[si + 2] * f;
    data[di + 3] = 255;
  }

  function castRay(eyeX, eyeY, rayX, rayY) {
    let x = Math.floor(eyeX), y = Math.floor(eyeY);
    const deltaX = rayX === 0 ? Infinity : Math.abs(1 / rayX);
    const deltaY = rayY === 0 ? Infinity : Math.abs(1 / rayY);
    const stepX = rayX < 0 ? -1 : 1, stepY = rayY < 0 ? -1 : 1;
    let sideX = rayX === 0 ? Infinity : rayX < 0 ? (eyeX - x) * deltaX : (x + 1 - eyeX) * deltaX;
    let sideY = rayY === 0 ? Infinity : rayY < 0 ? (eyeY - y) * deltaY : (y + 1 - eyeY) * deltaY;
    let distance = 0.05, side = 0;
    if (World.opaque(x, y)) return { distance, x, y, side, letter: World.at(x, y) };
    for (let i = 0; i < 512; i++) {
      if (sideX < sideY) {
        distance = sideX;
        sideX += deltaX;
        x += stepX;
        side = 0;
      } else {
        distance = sideY;
        sideY += deltaY;
        y += stepY;
        side = 1;
      }
      if (World.opaque(x, y)) return { distance: Math.max(0.0001, distance), x, y, side, letter: World.at(x, y) };
    }
    return { distance: 40, x, y, side: 1, letter: '#' };
  }

  function skyColumn(width, height, rayX, rayY, viewAngle) {
    const angle = Math.atan2(rayY, rayX), ridges = [];
    for (let layer = 0; layer < 3; layer++) {
      const n = noise(angle * 2.4 + layer * 7.3, layer * 4.7, 730 + layer);
      ridges.push(height / 2 - height * (0.12 - layer * 0.035) - (n - 0.5) * height * 0.065);
    }
    return { angle, ridges, cloud: noise(angle * 3, 2, 88), viewAngle };
  }

  function paintSky(data, index, column, row, width, height, info) {
    const y = row + 0.5, middle = height / 2, t = clamp(y / middle, 0, 1);
    let r, g, b;
    if (t < 0.58) {
      const q = t / 0.58;
      r = 20 + (113 - 20) * q;
      g = 28 + (72 - 28) * q;
      b = 52 + (91 - 52) * q;
    } else {
      const q = (t - 0.58) / 0.42;
      r = 113 + (244 - 113) * q;
      g = 72 + (166 - 72) * q;
      b = 91 + (111 - 91) * q;
    }
    const sunX = width * (0.72 + 0.1 * Math.sin(info.viewAngle * 2));
    const sunY = height * 0.27;
    const dx = (column - sunX) / width, dy = (y - sunY) / height;
    const glow = Math.exp(-(dx * dx * 32 + dy * dy * 40));
    r += 100 * glow;
    g += 55 * glow;
    b += 28 * glow;
    const cloud = noise(column * 0.018 + info.viewAngle * 2.8, y * 0.035, 91);
    if (cloud > 0.56 && y < middle * 0.82) {
      const a = clamp((cloud - 0.56) * 1.8, 0, 0.38);
      r = r * (1 - a) + 228 * a;
      g = g * (1 - a) + 178 * a;
      b = b * (1 - a) + 157 * a;
    }
    const colors = [[100, 70, 88], [60, 60, 70], [30, 48, 43]];
    for (let layer = 0; layer < 3; layer++) {
      if (y >= info.ridges[layer]) {
        const c = colors[layer], f = 0.88 + hash(column, row, 800 + layer) * 0.18;
        r = c[0] * f;
        g = c[1] * f;
        b = c[2] * f;
      }
    }
    writeRGB(data, index, r, g, b);
  }

  function houseLetter(letter) {
    return letter === 'H' || letter === 'B' || /^[1-9]$/.test(letter);
  }

  function paintRoof(data, index, column, row, u, distance, face, roofTop, wallHeight) {
    const course = Math.max(2, wallHeight * 0.045);
    const band = Math.floor((row + 0.5 - roofTop) / course);
    const slate = shade([62, 70, 84], 0.82 + hash(column, band, 941) * 0.28);
    const light = fog(distance) * face * 0.9;
    writeRGB(data, index, slate[0] * light, slate[1] * light, slate[2] * light);
    if (row + 0.5 - roofTop < 2 || Math.abs(u - 0.5) > 0.46) {
      writeRGB(data, index, slate[0] * light * 1.18, slate[1] * light * 1.18, slate[2] * light * 1.18);
    }
  }

  function paintColumn(data, width, height, column, rayX, rayY, eyeX, eyeY, cast, m, viewAngle) {
    const middle = height / 2, distance = Math.max(0.0001, cast.distance);
    const wallHeight = height / distance, top = middle - wallHeight / 2, bottom = middle + wallHeight / 2;
    const wall = texture(wallKey(cast.letter, m)), hitX = eyeX + rayX * distance, hitY = eyeY + rayY * distance;
    let u = cast.side === 0 ? hitY : hitX;
    u -= Math.floor(u);
    if ((cast.side === 0 && rayX > 0) || (cast.side === 1 && rayY < 0)) u = 1 - u;
    const tx = clamp(Math.floor(u * TEX), 0, TEX - 1), face = cast.side === 0 ? 1.07 : 0.86;
    const ceilingTex = texture(m.ceiling || 'ceiling');
    const sky = m.outdoor ? skyColumn(width, height, rayX, rayY, viewAngle) : null;
    const roof = m.outdoor && houseLetter(cast.letter);
    const roofHeight = wallHeight * (0.16 + 0.20 * (1 - Math.abs(u - 0.5) * 2));
    const roofTop = roof ? top - roofHeight : Infinity;
    for (let row = 0; row < height; row++) {
      const y = row + 0.5, index = row * width + column;
      if (y >= top && y <= bottom) {
        const v = clamp((y - top) / wallHeight, 0, 0.9999), ty = clamp(Math.floor(v * TEX), 0, TEX - 1);
        let light = fog(distance) * face, edge = Math.min(u, 1 - u);
        if (edge < 0.04) light *= 0.68 + edge * 8;
        if (v > 0.93) light *= 0.72 + (1 - v) * 3.5;
        writeTexture(data, index, wall, tx, ty, light);
      } else if (y >= middle) {
        const d = height / Math.max(0.5, 2 * y - height);
        const px = eyeX + rayX * d, py = eyeY + rayY * d;
        const letter = World.at(Math.floor(px), Math.floor(py));
        const floor = texture(floorKey(letter, m));
        writeTexture(data, index, floor, Math.floor(px * TEX), Math.floor(py * TEX), fog(d));
      } else if (sky) {
        if (y >= roofTop) paintRoof(data, index, column, row, u, distance, face, roofTop, wallHeight);
        else paintSky(data, index, column, row, width, height, sky);
      } else {
        const d = height / Math.max(0.5, height - 2 * y);
        const px = eyeX + rayX * d, py = eyeY + rayY * d;
        writeTexture(data, index, ceilingTex, Math.floor(px * TEX), Math.floor(py * TEX), fog(d) * 0.72);
      }
    }
  }

  function sizeProp(fig, feet, width) {
    /* Heights are feet; widths are fractions of one ten-foot square. */
    fig.tall = feet;
    fig.width = width;
    fig.artWidth = 1000 * width / feet;
    fig.shadow = false;
  }

  function propFigure(x, y, kind, extra) {
    const fig = { shape: 'object', kind, tall: 1.2, colors: { main: '#7b5a38', second: '#3e332a' } };
    if (kind === 'tree') {
      fig.shape = 'plant';
      fig.tall = 12 + hash(x, y, 42) * 5;
      fig.colors = { main: '#3f6138', second: '#6b4a2e' };
    } else if (kind === 'fountain') {
      sizeProp(fig, 6.5, 0.9);
      fig.colors = { main: '#8b8b80', second: '#4c817e' };
    } else if (kind === 'stairs') {
      sizeProp(fig, 8, 0.7);
      fig.colors = { main: '#8a8578', second: '#3e3b37' };
    } else if (kind === 'chest') {
      sizeProp(fig, 3.6, 0.5);
      fig.colors = { main: '#8a5a32', second: '#b08a45' };
    } else if (kind === 'sacks') {
      fig.tall = 1.1;
      fig.colors = { main: '#a58b62', second: '#6b573d' };
    } else if (kind === 'bones') {
      fig.tall = 0.65;
      fig.colors = { main: '#c4bda6', second: '#6b6558' };
    }
    Object.assign(fig, extra || {});
    return { x: x + 0.5, y: y + 0.5, fig, offset: 0 };
  }

  function visualCount(group, first, letter) {
    const raw = group[1];
    if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, Math.floor(raw));
    if (typeof raw === 'string' && /^\d+$/.test(raw)) return Number(raw);
    if (first) return 2 + textHash(letter) % 2;
    return 2;
  }

  function monsterFigures(event, x, y, letter) {
    const entries = [], groups = Array.isArray(event.mons) ? event.mons : [];
    const defs = typeof WORLD !== 'undefined' && WORLD.monsters ? WORLD.monsters : {};
    for (let i = 0; i < groups.length; i++) {
      const group = groups[i], def = defs[group[0]];
      const fallback = { shape: 'humanoid', tall: 6, colors: { main: '#8a6a52', second: '#4a3a32' }, gear: ['longsword'] };
      /* Clone the sprite so the immutable WORLD definition keeps its identity. */
      const fig = def && def.fig ? Object.assign({}, def.fig, { monster: group[0] }) : fallback;
      const count = visualCount(group, i === 0, letter);
      for (let n = 0; n < count; n++) entries.push({ fig });
    }
    const total = entries.length, columns = total === 0 ? 1 : total > 12 ? 4 : total > 6 ? 3 : total;
    return entries.map((entry, i) => {
      const row = Math.floor(i / columns), col = i % columns;
      const inRow = Math.min(columns, total - row * columns);
      const stagger = row === 0 ? 0 : row % 2 ? 0.1 : -0.1;
      return {
        x: x + 0.5, y: y + 0.5, fig: entry.fig,
        offset: (col - (inRow - 1) / 2) * 0.24 + stagger, forward: row * 0.16
      };
    });
  }

  function collectFigures(m) {
    const out = [], rows = Array.isArray(m.grid) ? m.grid : [];
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y] || '';
      for (let x = 0; x < row.length; x++) {
        const letter = World.at(x, y);
        if (letter === 'T') out.push(propFigure(x, y, 'tree'));
        else if (letter === 'F') out.push(propFigure(x, y, 'fountain'));
        else if (letter === '<' || letter === '>') out.push(propFigure(x, y, 'stairs', { direction: letter }));
        const event = World.event(x, y);
        if (!event) continue;
        if (event.t === 'chest') out.push(propFigure(x, y, 'chest', { prop: event.prop }));
        else if (event.t === 'enc' && !event.hidden) {
          const watched = typeof Watch !== 'undefined' && Watch && typeof Watch.visible === 'function';
          if (watched && !Watch.visible(event)) continue;
          const source = watched && typeof Watch.groups === 'function' ? Object.assign({}, event, { mons: Watch.groups(event) }) : event;
          out.push(...monsterFigures(source, x, y, event.letter));
        }
        else if (event.t === 'text' && event.prop) out.push(propFigure(x, y, event.prop));
      }
    }
    return out;
  }

  function compositeFigure(image, fig, centerX, feetY, tall, depth, wallDistances, projectedWidth) {
    if (typeof document === 'undefined' || !isFinite(tall) || tall <= 0) return;
    const width = image.width, height = image.height, shape = String(fig.shape || 'humanoid');
    let wide = 1.15;
    if (shape === 'bird' || shape === 'hydra' || shape === 'dragon') wide = 1.75;
    else if (['quadruped', 'centipede', 'spider', 'insect', 'serpent', 'worm'].includes(shape)) wide = 1.35;
    const hasWidth = isFinite(projectedWidth) && projectedWidth > 0;
    const uw = hasWidth ? projectedWidth : Math.max(24, tall * wide);
    const margin = Math.max(10, tall * 0.12), uh = tall + margin * 2;
    const scale = Math.min(1, 900 / uw, 900 / uh);
    const sw = Math.max(8, Math.ceil(uw * scale)), sh = Math.max(8, Math.ceil(uh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const pen = canvas.getContext('2d');
    if (!pen || typeof pen.getImageData !== 'function') return;
    figure(pen, fig, sw / 2, sh - margin * scale, tall * scale);
    const sprite = pen.getImageData(0, 0, sw, sh), source = sprite.data;
    const left = centerX - uw / 2, top = feetY - (uh - margin);
    const x0 = Math.max(0, Math.floor(left)), x1 = Math.min(width - 1, Math.ceil(left + uw) - 1);
    const y0 = Math.max(0, Math.floor(top)), y1 = Math.min(height - 1, Math.ceil(top + uh) - 1);
    const light = fog(depth);
    for (let y = y0; y <= y1; y++) {
      const sy = Math.floor((y - top) * scale);
      if (sy < 0 || sy >= sh) continue;
      for (let x = x0; x <= x1; x++) {
        const wall = wallDistances[x] === undefined ? Infinity : wallDistances[x];
        if (depth >= wall) continue;
        const sx = Math.floor((x - left) * scale);
        if (sx < 0 || sx >= sw) continue;
        const si = (sy * sw + sx) * 4, alpha = source[si + 3] / 255;
        if (alpha <= 0) continue;
        const di = (y * width + x) * 4, data = image.data;
        data[di] = source[si] * light * alpha + data[di] * (1 - alpha);
        data[di + 1] = source[si + 1] * light * alpha + data[di + 1] * (1 - alpha);
        data[di + 2] = source[si + 2] * light * alpha + data[di + 2] * (1 - alpha);
      }
    }
  }

  function draw() {
    if (typeof G === 'undefined' || !G || typeof World === 'undefined' || !World.map || typeof document === 'undefined') return;
    const m = World.map();
    if (!m || m.overland) return;
    const canvas = document.getElementById('view3d');
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const width = Math.floor(canvas.width), height = Math.floor(canvas.height);
    if (!width || !height) return;
    const pen = canvas.getContext('2d');
    if (!pen || typeof pen.putImageData !== 'function') return;
    if (typeof pen.createImageData !== 'function' && typeof pen.getImageData !== 'function') return;
    const image = typeof pen.createImageData === 'function' ? pen.createImageData(width, height) : pen.getImageData(0, 0, width, height);
    if (!image) return;
    if (image.width === undefined) image.width = width;
    if (image.height === undefined) image.height = height;
    ensureTextures();
    const angle = (G.dir - 1) * Math.PI / 2, dirX = Math.cos(angle), dirY = Math.sin(angle);
    const eyeX = G.x + 0.5, eyeY = G.y + 0.5, wallDistances = new Float64Array(width);
    for (let column = 0; column < width; column++) {
      const side = (2 * column / width - 1) * FOV;
      const rayX = dirX - dirY * side, rayY = dirY + dirX * side;
      const cast = castRay(eyeX, eyeY, rayX, rayY);
      wallDistances[column] = cast.distance;
      paintColumn(image.data, width, height, column, rayX, rayY, eyeX, eyeY, cast, m, angle);
    }
    if (typeof Watch !== 'undefined' && Watch && typeof Watch.scan === 'function') Watch.scan();
    const figures = collectFigures(m), placed = [];
    for (let i = 0; i < figures.length; i++) {
      const f = figures[i], offset = num(f.offset, 0), forward = num(f.forward, 0), perpX = -dirY, perpY = dirX;
      const fx = f.x + perpX * offset + dirX * forward - eyeX, fy = f.y + perpY * offset + dirY * forward - eyeY;
      const depth = fx * dirX + fy * dirY;
      if (depth < 0.2) continue;
      const across = (fy * dirX - fx * dirY) / depth / FOV;
      const centerX = width / 2 * (1 + across);
      const square = height / depth;
      const tall = square * num(f.fig.tall, 6) / 10;
      const projectedWidth = f.fig.shape === 'object' ? num(f.fig.width, 0) * square : 0;
      if (tall < 2) continue;
      const feetY = height / 2 + height / (2 * depth);
      placed.push({ fig: f.fig, centerX, feetY, tall, depth, projectedWidth, order: i });
    }
    placed.sort((a, b) => b.depth - a.depth || a.order - b.order);
    for (const p of placed) {
      compositeFigure(image, p.fig, p.centerX, p.feetY, p.tall, p.depth, wallDistances, p.projectedWidth);
    }
    pen.putImageData(image, 0, 0);
  }

  function penColor(value, factor = 1, alpha = 1) {
    return css(shade(value, factor), alpha);
  }

  function penGradient(pen, x0, y0, x1, y1, value) {
    if (typeof pen.createLinearGradient !== 'function') return penColor(value);
    const g = pen.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, penColor(value, 1.28));
    g.addColorStop(0.42, penColor(value, 1));
    g.addColorStop(1, penColor(value, 0.52));
    return g;
  }

  function penRadial(pen, x, y, radius, value) {
    if (typeof pen.createRadialGradient !== 'function') return penColor(value);
    const g = pen.createRadialGradient(x - radius * 0.3, y - radius * 0.35, radius * 0.08, x, y, radius);
    g.addColorStop(0, penColor(value, 1.45));
    g.addColorStop(0.45, penColor(value, 1));
    g.addColorStop(1, penColor(value, 0.35));
    return g;
  }

  function penPaint(value) {
    return Array.isArray(value) ? css(value) : value;
  }

  function penPoly(pen, points, fill, stroke, width = 1) {
    pen.beginPath();
    pen.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) {
      pen.lineTo(points[i][0], points[i][1]);
    }
    pen.closePath();
    if (fill) {
      pen.fillStyle = penPaint(fill);
      pen.fill();
    }
    if (stroke) {
      pen.strokeStyle = penPaint(stroke);
      pen.lineWidth = width;
      pen.stroke();
    }
  }

  function penLine(pen, x0, y0, x1, y1, color, width = 1) {
    pen.strokeStyle = penPaint(color);
    pen.lineWidth = width;
    pen.beginPath();
    pen.moveTo(x0, y0);
    pen.lineTo(x1, y1);
    pen.stroke();
  }

  function penEllipse(pen, x, y, rx, ry, fill, stroke, width = 1) {
    pen.beginPath();
    if (typeof pen.ellipse === 'function') pen.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
    else pen.arc(x, y, Math.max(rx, ry), 0, Math.PI * 2);
    if (fill) {
      pen.fillStyle = penPaint(fill);
      pen.fill();
    }
    if (stroke) {
      pen.strokeStyle = penPaint(stroke);
      pen.lineWidth = width;
      pen.stroke();
    }
  }

  /* A small path vocabulary keeps the illustrations organic at every scale. */
  function penPath(pen, commands, fill, stroke, width = 1) {
    pen.beginPath();
    for (const command of commands) {
      const op = command[0];
      if (op === 'M') pen.moveTo(command[1], command[2]);
      else if (op === 'L') pen.lineTo(command[1], command[2]);
      else if (op === 'Q') pen.quadraticCurveTo(command[1], command[2], command[3], command[4]);
      else if (op === 'C') pen.bezierCurveTo(command[1], command[2], command[3], command[4], command[5], command[6]);
      else if (op === 'Z') pen.closePath();
    }
    if (fill) {
      pen.fillStyle = penPaint(fill);
      pen.fill();
    }
    if (stroke) {
      pen.strokeStyle = penPaint(stroke);
      pen.lineWidth = width;
      pen.stroke();
    }
  }

  function organicLimb(pen, points, widths, fill, edge, highlight) {
    const p = points.map(point => ({ x: point[0], y: point[1] })), left = [], right = [];
    for (let i = 0; i < p.length; i++) {
      const before = p[Math.max(0, i - 1)], after = p[Math.min(p.length - 1, i + 1)];
      const dx = after.x - before.x, dy = after.y - before.y, length = Math.max(0.001, Math.hypot(dx, dy));
      const nx = -dy / length, ny = dx / length, radius = widths[Math.min(i, widths.length - 1)];
      left.push([p[i].x + nx * radius, p[i].y + ny * radius]);
      right.push([p[i].x - nx * radius, p[i].y - ny * radius]);
    }
    const outline = left.concat(right.slice().reverse()), commands = [['M', outline[0][0], outline[0][1]]];
    for (let i = 1; i < outline.length; i++) {
      const a = outline[i], b = outline[i + 1] || a;
      if (i < outline.length - 1) commands.push(['Q', a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      else commands.push(['L', a[0], a[1]]);
    }
    commands.push(['Z']);
    penPath(pen, commands, fill, edge, 0.8);
    if (highlight) {
      const shine = [['M', left[0][0], left[0][1]]];
      for (let i = 1; i < left.length; i++) shine.push(['L', left[i][0], left[i][1]]);
      const shineColor = typeof highlight === 'string' ? highlight : penColor(highlight, 1.18, 0.38);
      penPath(pen, shine, null, shineColor, 1.1);
    }
  }

  function drawFoot(pen, x, y, direction, color, dark) {
    const toe = x + direction * 13, edge = penColor(dark, 0.65);
    penPath(pen, [
      ['M', x - 5, y - 5], ['C', x - 8, y - 2, x - 8, y + 2, x - 5, y + 4],
      ['L', toe - direction * 3, y + 4], ['Q', toe + direction * 5, y + 4, toe + direction * 6, y + 1],
      ['Q', toe + direction * 3, y - 2, x + 4, y - 3], ['Z']
    ], penGradient(pen, x - 7, y - 5, toe, y + 4, color), edge, 0.8);
    penLine(pen, x - 5, y + 3, toe + direction * 3, y + 3, penColor(dark, 0.55), 1);
    for (let i = 0; i < 3; i++) {
      const tx = toe - direction * (i * 2.5);
      penLine(pen, tx, y + 1, tx + direction * 2, y + 2, penColor(dark, 0.8), 0.65);
    }
  }

  function drawEye(pen, x, y, size, iris, slant = 0) {
    const w = size, h = size * 0.48, edge = [42, 35, 31];
    penPath(pen, [
      ['M', x - w, y + slant], ['Q', x, y - h + slant, x + w, y - slant],
      ['Q', x, y + h + slant, x - w, y + slant], ['Z']
    ], [224, 216, 188], edge, 0.55);
    penPath(pen, [
      ['M', x - w * 0.28, y + slant * 0.3], ['Q', x, y - h * 0.72, x + w * 0.3, y - slant * 0.3],
      ['Q', x, y + h * 0.72, x - w * 0.28, y + slant * 0.3], ['Z']
    ], iris, null);
    penLine(pen, x, y - h * 0.58, x, y + h * 0.58, [24, 23, 22], 0.75);
    penLine(pen, x - w * 0.8, y - h * 0.35, x + w * 0.75, y - h * 0.35 - slant, penColor(edge, 1.1), 0.55);
  }

  function drawHand(pen, x, y, color, dark, direction = 1) {
    penEllipse(pen, x, y, 4.2, 5.2, penRadial(pen, x, y, 6, color), penColor(dark, 0.65), 0.7);
    for (let i = 0; i < 3; i++) {
      penPath(pen, [
        ['M', x + direction * (i - 1) * 1.8, y + 1],
        ['Q', x + direction * (i - 1) * 2.2, y + 4, x + direction * (i - 1) * 2.5 + 1, y + 5]
      ], null, penColor(dark, 0.8), 0.65);
    }
  }

  function drawTunic(pen, second, top = -72, hem = -35, width = 19, robe = false) {
    const bottom = robe ? -3 : hem, half = robe ? width + 7 : width;
    const commands = [
      ['M', -width * 0.82, top], ['C', -width, top + 5, -width * 0.95, top + 18, -width * 0.78, top + 27],
      ['L', -half, bottom - 4], ['L', -half * 0.62, bottom], ['L', -half * 0.35, bottom - 5],
      ['L', -half * 0.05, bottom + 1], ['L', half * 0.22, bottom - 4], ['L', half * 0.55, bottom + 1],
      ['L', half * 0.82, bottom - 5], ['L', half, bottom - 1], ['L', width * 0.8, top + 26],
      ['C', width * 0.95, top + 16, width, top + 5, width * 0.82, top], ['Z']
    ];
    penPath(pen, commands, penGradient(pen, -half, top, half, bottom, second), penColor(second, 0.48), 0.9);
    const folds = robe ? 7 : 5;
    for (let i = 0; i < folds; i++) {
      const f = folds === 1 ? 0.5 : i / (folds - 1), x = -half * 0.78 + f * half * 1.56;
      const startX = -width * 0.62 + f * width * 1.24;
      penPath(pen, [
        ['M', startX, top + 8], ['Q', startX + (x - startX) * 0.35, top + 25, x, bottom - 5]
      ], null, penColor(second, i % 2 ? 0.58 : 1.22, 0.72), i % 2 ? 1.1 : 0.8);
    }
    penPath(pen, [
      ['M', -width * 0.83, top + 2], ['Q', 0, top + 10, width * 0.83, top + 2]
    ], null, penColor(second, 1.25, 0.7), 1.1);
  }

  function gearRef(ref) {
    const text = String(ref || '').trim().toLowerCase().split('#')[0];
    if (typeof item === 'function') {
      const definition = item(ref);
      if (definition && definition.base) return String(definition.base).toLowerCase();
    }
    return text;
  }

  function gearList(fig) {
    const out = [];
    const add = value => {
      const text = gearRef(value);
      if (text && !out.includes(text)) out.push(text);
    };
    const visit = source => {
      if (!source) return;
      if (Array.isArray(source.gear)) source.gear.forEach(add);
      else if (source.gear) String(source.gear).toLowerCase().split(',').forEach(add);
      if (source.eq && typeof source.eq === 'object') Object.keys(source.eq).forEach(key => add(source.eq[key]));
      ['weaponRef', 'missileRef', 'armor', 'shield'].forEach(key => add(source[key]));
    };
    visit(fig);
    if (fig.hero && typeof fig.hero === 'object') visit(fig.hero);
    const hero = heroRecordOf(fig);
    if (hero && hero !== fig) visit(hero);
    return out;
  }

  function hasGear(gear, name) {
    const aliases = {
      mail: ['mail', 'chain', 'elvenchain', 'ring', 'plate', 'full', 'field', 'banded', 'splint', 'brigandine'],
      leather: ['leather', 'hide', 'studded', 'padded'],
      shield: ['shield', 'round', 'heater']
    };
    return gear.some(value => {
      const text = String(value).toLowerCase();
      if (text.indexOf(name) >= 0) return true;
      return (aliases[name] || []).some(alias => text.indexOf(alias) >= 0);
    });
  }

  function weaponName(gear) {
    const names = [
      'halberd', 'bastardsword', 'broadsword', 'longsword', 'shortsword', 'battleaxe', 'handaxe',
      'morningstar', 'warhammer', 'longbow', 'shortbow', 'lightxbow', 'heavyxbow', 'staff',
      'spear', 'club', 'mace', 'flail', 'dagger', 'axe', 'sling'
    ];
    return names.find(name => hasGear(gear, name)) || null;
  }

  function drawWeapon(pen, gear) {
    const weapon = weaponName(gear);
    if (!weapon) return;
    const steel = [190, 198, 194], dark = [ 43, 48, 50], gold = [190, 151,  72], wood = [112,  72,  40];
    if (weapon === 'spear' || weapon === 'halberd' || weapon === 'staff') {
      penLine(pen, 24, -34, 34, -103, penColor(wood, 0.62), weapon === 'staff' ? 5 : 4);
      penLine(pen, 25, -36, 33, -101, penColor(wood, 1.25, 0.72), 1.2);
      if (weapon === 'staff') {
        penEllipse(pen, 34, -103, 8, 9, penRadial(pen, 34, -103, 10, [155, 190, 190]), penColor([70, 91, 91]), 1);
        penPath(pen, [['M', 34, -110], ['L', 40, -104], ['L', 34, -94], ['L', 28, -104], ['Z']],
          penGradient(pen, 28, -113, 40, -94, [177, 211, 207]), penColor([70, 100, 100]), 0.8);
        penLine(pen, 31, -108, 35, -98, penColor([232, 246, 225], 1, 0.8), 1);
      } else {
        penPath(pen, [
          ['M', 31, -94], ['Q', 32, -105, 35, -110], ['Q', 39, -103, 38, -94], ['L', 35, -89], ['Z']
        ], penGradient(pen, 31, -114, 38, -89, steel), dark, 0.9);
        penLine(pen, 34, -109, 35, -94, penColor(steel, 1.35), 0.8);
      }
      if (weapon === 'halberd') {
        penPath(pen, [['M', 34, -94], ['Q', 48, -96, 49, -84], ['Q', 41, -78, 35, -80], ['Z']],
          penGradient(pen, 34, -96, 49, -78, steel), dark, 0.9);
      }
      return;
    }
    if (weapon === 'club' || weapon === 'mace' || weapon === 'morningstar' || weapon === 'warhammer' || weapon === 'flail') {
      if (weapon === 'club') {
        organicLimb(pen, [[24, -34], [29, -59], [35, -82]], [3.5, 5.5, 8],
          penGradient(pen, 23, -88, 43, -34, wood), penColor(wood, 0.45), [166, 116, 62]);
        penPath(pen, [
          ['M', 28, -77], ['C', 24, -88, 28, -103, 37, -106], ['C', 47, -105, 50, -91, 44, -79], ['Q', 36, -73, 28, -77], ['Z']
        ], penGradient(pen, 27, -106, 48, -76, [126, 82, 43]), penColor(wood, 0.42), 1.1);
        for (let i = 0; i < 4; i++) {
          penPath(pen, [['M', 31 + i * 3, -82], ['Q', 29 + i * 4, -91, 34 + i * 2, -100]], null, penColor(wood, 0.58, 0.8), 0.8);
        }
        penEllipse(pen, 39, -91, 2.2, 3.2, penColor(wood, 0.42), penColor(wood, 1.2), 0.6);
      } else {
        penLine(pen, 24, -35, 34, -82, penColor(wood, 0.7), 5);
        penLine(pen, 25, -37, 33, -80, penColor(wood, 1.25), 1);
        penEllipse(pen, 35, -87, 10, 11, penRadial(pen, 35, -87, 13, steel), dark, 1);
        for (let i = 0; i < 8; i++) {
          const a = i * Math.PI / 4;
          penPath(pen, [
            ['M', 35 + Math.cos(a) * 7, -87 + Math.sin(a) * 8],
            ['L', 35 + Math.cos(a) * 14, -87 + Math.sin(a) * 14]
          ], null, penColor(steel, i % 2 ? 0.72 : 1.2), 2);
        }
        penLine(pen, 29, -94, 37, -98, penColor([238, 241, 222], 1, 0.75), 1.2);
      }
      return;
    }
    if (weapon === 'battleaxe' || weapon === 'axe' || weapon === 'handaxe') {
      penLine(pen, 24, -35, 34, -91, penColor(wood, 0.68), 4);
      penLine(pen, 25, -37, 33, -88, penColor(wood, 1.2), 1);
      penPath(pen, [
        ['M', 32, -88], ['Q', 43, -103, 51, -96], ['L', 53, -79], ['Q', 43, -72, 35, -75], ['Z']
      ], penGradient(pen, 32, -103, 53, -73, steel), dark, 1);
      penPath(pen, [['M', 38, -91], ['Q', 45, -98, 49, -94]], null, penColor([239, 242, 224], 1, 0.8), 1.1);
      return;
    }
    if (weapon === 'longbow' || weapon === 'shortbow' || weapon === 'lightxbow' || weapon === 'heavyxbow') {
      const crossbow = weapon.indexOf('xbow') >= 0, reach = weapon === 'shortbow' ? 23 : 29;
      if (crossbow) {
        penLine(pen, 20, -58, 43, -58, penColor(wood, 0.75), 5);
        penPath(pen, [['M', 25, -58], ['Q', 34, -79, 45, -58], ['Q', 34, -38, 25, -58]], null, penColor(steel, 0.85), 2);
        penLine(pen, 25, -58, 45, -58, penColor([218, 207, 178]), 0.8);
      } else {
        penPath(pen, [
          ['M', 30, -88], ['Q', 52, -61, 30, -34]
        ], null, penColor(wood, 0.72), 4);
        penPath(pen, [['M', 30, -88], ['Q', 45, -61, 30, -34]], null, penColor(wood, 1.25, 0.7), 1);
        penLine(pen, 30, -88, 30, -34, penColor([218, 207, 178]), 0.8);
        penLine(pen, 24, -61, 48, -61, penColor([177, 139, 82]), 1.2);
        penPath(pen, [['M', 48, -61], ['L', 42, -64], ['L', 42, -58], ['Z']], penColor(steel), dark, 0.5);
      }
      return;
    }
    if (weapon === 'sling') {
      penPath(pen, [['M', 26, -42], ['Q', 42, -57, 35, -72], ['Q', 25, -61, 26, -42]], null, penColor([151, 116, 72]), 1.5);
      penEllipse(pen, 34, -69, 5, 3, penColor([102, 76, 49]), penColor([60, 60, 40]), 0.7);
      return;
    }
    const short = weapon === 'shortsword' || weapon === 'dagger', long = !short;
    const tip = short ? -80 : -103, base = -47;
    penPath(pen, [
      ['M', 24, base], ['L', 29, base - 4], ['L', 36, tip + 10], ['Q', 37, tip + 3, 35, tip],
      ['Q', 31, tip + 5, 29, tip + 12], ['L', 24, base - 5], ['Z']
    ], penGradient(pen, 24, tip, 38, base, steel), dark, 0.9);
    penPath(pen, [['M', 30, base - 7], ['L', 34, tip + 10]], null, penColor([244, 246, 226], 1, 0.82), 1);
    penPath(pen, [['M', 18, -46], ['Q', 26, -50, 37, -45]], null, penColor(gold, 0.72), 4);
    penPath(pen, [['M', 18, -47], ['Q', 26, -51, 37, -46]], null, penColor(gold, 1.25), 1);
    organicLimb(pen, [[26, -45], [25, -36]], [2.8, 2.4], penColor([90, 58, 35]), penColor([40, 30, 24]));
    penEllipse(pen, 25, -34, 3.5, 3, penGradient(pen, 22, -37, 28, -31, gold), penColor(gold, 0.55), 0.7);
  }

  function drawShield(pen, gear) {
    if (!hasGear(gear, 'round') && !hasGear(gear, 'heater') && !hasGear(gear, 'shield')) return;
    const heater = hasGear(gear, 'heater'), metal = [132, 141, 140], rim = [50, 55, 56], gold = [190, 157, 90];
    if (heater) {
      penPath(pen, [
        ['M', -42, -67], ['Q', -29, -72, -15, -66], ['L', -17, -43],
        ['Q', -20, -29, -29, -23], ['Q', -39, -31, -42, -45], ['Z']
      ], penGradient(pen, -43, -70, -15, -23, metal), penColor(rim), 2);
      penPath(pen, [
        ['M', -38, -63], ['Q', -29, -67, -19, -63], ['L', -21, -44], ['Q', -23, -33, -29, -28]
      ], null, penColor([225, 231, 215], 1, 0.65), 1.1);
      penLine(pen, -29, -64, -29, -29, penColor(gold, 0.8), 2.2);
      penLine(pen, -39, -48, -19, -48, penColor(gold, 0.8), 2);
    } else {
      penEllipse(pen, -29, -49, 16, 21, penGradient(pen, -44, -70, -14, -28, metal), penColor(rim), 2);
      penEllipse(pen, -29, -49, 12.5, 17, null, penColor(gold, 0.72), 1.2);
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4;
        penLine(pen, -29 + Math.cos(a) * 5, -49 + Math.sin(a) * 7, -29 + Math.cos(a) * 13, -49 + Math.sin(a) * 17,
          penColor(metal, i % 2 ? 0.68 : 1.18, 0.7), 0.8);
      }
      penPath(pen, [['M', -39, -61], ['Q', -33, -67, -25, -65]], null, penColor([232, 237, 219], 1, 0.7), 1.1);
    }
    penEllipse(pen, -29, -49, 5, 5.5, penRadial(pen, -29, -49, 7, gold), penColor(rim, 0.8), 0.9);
    penLine(pen, -32, -52, -27, -54, penColor([246, 220, 147], 1, 0.8), 1);
    penLine(pen, -37, -36, -32, -33, penColor(rim, 0.65, 0.65), 0.7);
  }

  function drawArmor(pen, gear, second) {
    if (hasGear(gear, 'robe')) {
      drawTunic(pen, second, -70, -3, 18, true);
      penPath(pen, [['M', -15, -65], ['Q', -20, -39, -20, -8]], null, penColor(second, 1.28, 0.65), 1.2);
      penPath(pen, [['M', 12, -63], ['Q', 18, -37, 20, -7]], null, penColor(second, 0.58, 0.8), 1.1);
      penLine(pen, -20, -7, 20, -7, penColor(second, 1.18, 0.65), 1);
      return;
    }
    if (hasGear(gear, 'rags')) {
      drawTunic(pen, second, -70, -31, 20, false);
      penPath(pen, [['M', -13, -55], ['L', 2, -58], ['L', 5, -45], ['L', -10, -42], ['Z']],
        penColor(second, 0.72, 0.8), penColor(second, 0.42), 0.7);
      penLine(pen, -9, -53, 1, -55, penColor(second, 1.25, 0.55), 0.7);
      return;
    }
    const armored = ['mail', 'plate', 'scale', 'leather', 'hide'].some(name => hasGear(gear, name));
    if (!armored) {
      drawTunic(pen, second, -72, -35, 19, false);
      return;
    }
    drawTunic(pen, second, -70, -34, 18, false);
    const leather = hasGear(gear, 'leather') && !hasGear(gear, 'mail');
    const metal = leather ? second : [125, 135, 138], edge = penColor(metal, 0.42);
    penPath(pen, [
      ['M', -17, -70], ['C', -23, -65, -22, -52, -18, -43], ['Q', -12, -35, 0, -35],
      ['Q', 14, -35, 20, -44], ['C', 23, -55, 21, -66, 15, -71], ['Q', 0, -76, -17, -70], ['Z']
    ], penGradient(pen, -22, -73, 22, -35, metal), edge, 1);
    if (hasGear(gear, 'scale')) {
      for (let row = 0; row < 5; row++) {
        const y = -64 + row * 6;
        for (let col = 0; col < 5; col++) {
          const x = -14 + col * 7 + (row % 2 ? 3 : 0);
          penPath(pen, [
            ['M', x - 3, y], ['Q', x, y + 5, x + 3, y], ['Q', x, y - 2, x - 3, y], ['Z']
          ], penColor(metal, 0.82 + (col % 2) * 0.18), penColor(metal, 0.48), 0.55);
          penLine(pen, x - 2, y, x + 1, y + 1, penColor([232, 236, 216], 1, 0.45), 0.55);
        }
      }
    } else if (leather) {
      for (let i = 0; i < 4; i++) {
        const y = -62 + i * 7;
        penPath(pen, [['M', -15, y], ['Q', 0, y + 3, 16, y - 1]], null, penColor(metal, i % 2 ? 0.62 : 1.2, 0.7), 0.8);
      }
      for (const x of [-13, 13]) {
        for (let i = 0; i < 3; i++) penEllipse(pen, x, -59 + i * 8, 1.1, 1.1, penColor([207, 184, 132]));
      }
    } else {
      for (let row = 0; row < 6; row++) {
        const y = -65 + row * 5;
        for (let col = 0; col < 6; col++) {
          const x = -15 + col * 6 + (row % 2 ? 3 : 0);
          penPath(pen, [['M', x - 2.5, y], ['Q', x, y + 3.5, x + 2.5, y]], null, penColor(metal, row % 2 ? 1.15 : 0.72, 0.75), 0.65);
        }
      }
      penPath(pen, [['M', -12, -68], ['Q', -17, -53, -11, -40]], null, penColor([239, 241, 219], 1, 0.72), 1.2);
      penPath(pen, [['M', 10, -67], ['Q', 16, -53, 12, -41]], null, penColor(metal, 0.55, 0.8), 1);
    }
    penPath(pen, [['M', -18, -41], ['Q', 0, -37, 19, -42], ['L', 18, -36], ['Q', 0, -32, -18, -36], ['Z']],
      penColor(second, 0.62), penColor(second, 0.38), 0.8);
    penPath(pen, [['M', -4, -40], ['L', 5, -40], ['L', 5, -34], ['L', -4, -34], ['Z']],
      penColor([188, 151, 77]), penColor([70, 55, 35]), 0.7);
    penLine(pen, -2, -38, 3, -38, penColor([244, 211, 127], 1, 0.8), 0.8);
  }

  function drawHumanHead(pen, fig, main, second, gear, reptile = false) {
    const race = String(fig.race || '').toLowerCase(), dark = penColor(main, 0.43);
    const iris = reptile ? [213, 177, 70] : (main[0] + main[1] + main[2] < 180 ? [185, 199, 161] : [60, 50, 38]);
    pen.save();
    pen.translate(1, -80);
    pen.scale(0.86, 0.86);
    pen.translate(-1, 80);
    if (hasGear(gear, 'hood')) {
      penPath(pen, [
        ['M', -15, -80], ['C', -18, -94, -12, -105, 1, -107], ['C', 15, -105, 20, -94, 16, -79],
        ['L', 10, -84], ['Q', 0, -94, -10, -84], ['Z']
      ], penGradient(pen, -17, -107, 17, -79, second), penColor(second, 0.42), 1);
    } else {
      penPath(pen, [['M', -8, -91], ['Q', -16, -94, -13, -84], ['Q', -10, -80, -7, -84], ['Z']],
        penGradient(pen, -15, -95, -7, -81, main), dark, 0.7);
      penPath(pen, [['M', 11, -92], ['Q', 18, -95, 16, -84], ['Q', 13, -80, 10, -85], ['Z']],
        penGradient(pen, 10, -95, 17, -81, main), dark, 0.7);
      if (race === 'elf' || race === 'halfelf') {
        penPath(pen, [['M', -9, -91], ['L', -18, -99], ['L', -12, -84], ['Z']], penColor(main, 0.9), dark, 0.6);
        penPath(pen, [['M', 12, -91], ['L', 20, -99], ['L', 14, -84], ['Z']], penColor(main, 0.9), dark, 0.6);
      }
    }
    penPath(pen, [
      ['M', -8, -94], ['C', -10, -101, -3, -104, 5, -101], ['C', 13, -99, 16, -93, 13, -86],
      ['C', 12, -81, 8, -78, 2, -79], ['C', -5, -79, -10, -84, -8, -94], ['Z']
    ], penGradient(pen, -10, -103, 15, -79, main), dark, 0.9);
    penPath(pen, [
      ['M', -7, -86], ['Q', -2, -80, 5, -81], ['Q', 11, -82, 13, -87], ['Q', 7, -83, 1, -84], ['Q', -4, -83, -7, -86], ['Z']
    ], penColor(main, 0.78, 0.55), null);
    if (!hasGear(gear, 'hood') && !hasGear(gear, 'kettle') && !hasGear(gear, 'pot') && !hasGear(gear, 'nasal')) {
      penPath(pen, [
        ['M', -9, -94], ['Q', -7, -103, 3, -103], ['Q', 13, -102, 14, -93],
        ['Q', 7, -97, 2, -95], ['Q', -3, -98, -9, -94], ['Z']
      ], penGradient(pen, -8, -103, 13, -93, race === 'dwarf' ? [90, 70, 50] : second), penColor(second, 0.45), 0.7);
      for (let i = 0; i < 4; i++) {
        penPath(pen, [['M', -7 + i * 5, -98], ['Q', -4 + i * 5, -101, 0 + i * 5, -97]], null, penColor(second, 1.2, 0.55), 0.65);
      }
    }
    if (reptile) {
      penPath(pen, [
        ['M', -7, -94], ['L', -15, -108], ['Q', -5, -103, 0, -96], ['Z']
      ], penGradient(pen, -15, -108, 0, -94, [187, 174, 139]), [70, 65, 50], 0.7);
      penPath(pen, [['M', 10, -94], ['L', 17, -106], ['Q', 18, -97, 13, -91], ['Z']],
        penColor([187, 174, 139]), [70, 65, 50], 0.7);
    }
    drawEye(pen, -3.5, -89, 3.1, iris, -0.25);
    drawEye(pen, 6.5, -89, 3.4, iris, 0.2);
    penPath(pen, [['M', -7, -93], ['Q', -3, -96, 1, -93]], null, penColor(main, 0.38), 1.2);
    penPath(pen, [['M', 3, -93], ['Q', 7, -96, 11, -92]], null, penColor(main, 0.38), 1.2);
    penPath(pen, [
      ['M', 2, -90], ['Q', 5, -87, 10, -86], ['L', 14, -84], ['Q', 8, -82, 3, -84], ['Z']
    ], penColor(main, 1.08), dark, 0.55);
    penPath(pen, [['M', 10, -84], ['Q', 12, -83, 13, -84]], null, penColor(main, 0.38), 0.65);
    penPath(pen, [['M', -3, -82], ['Q', 4, -79, 11, -82]], null, penColor(main, 0.42), 0.9);
    penPath(pen, [['M', 0, -81], ['Q', 5, -80, 9, -81]], null, penColor([177, 105, 91], 0.75, 0.65), 0.7);
    if (reptile || race === 'orc') {
      for (const x of [1, 7]) {
        penPath(pen, [['M', x, -82], ['L', x + 1.5, -78], ['L', x + 3, -82], ['Z']], [226, 216, 184], [90, 85, 70], 0.45);
      }
    }
    if (race === 'dwarf' || race === 'halfling') {
      penPath(pen, [
        ['M', -7, -84], ['Q', -5, -73, 3, -72], ['Q', 12, -74, 13, -84],
        ['Q', 7, -80, 3, -82], ['Q', -2, -80, -7, -84], ['Z']
      ], penGradient(pen, -6, -83, 12, -72, race === 'dwarf' ? [90, 70, 50] : second), penColor(second, 0.45), 0.7);
      for (let i = 0; i < 3; i++) penLine(pen, -3 + i * 5, -80, -1 + i * 5, -74, penColor(second, 1.2, 0.55), 0.65);
    }
    if (hasGear(gear, 'nasal')) {
      penPath(pen, [
        ['M', -10, -96], ['Q', 1, -103, 13, -96], ['L', 11, -91], ['L', 5, -92], ['L', 3, -82],
        ['L', -1, -82], ['L', -2, -92], ['L', -9, -91], ['Z']
      ], penGradient(pen, -10, -102, 13, -82, [137, 145, 145]), penColor([50, 55, 56]), 0.8);
      penLine(pen, -7, -96, 9, -96, penColor([229, 233, 216], 1, 0.7), 0.9);
    }
    if (hasGear(gear, 'horned')) {
      penPath(pen, [['M', -8, -96], ['Q', -19, -105, -20, -110], ['Q', -10, -106, -3, -98], ['Z']],
        penGradient(pen, -20, -113, -3, -96, [190, 178, 145]), [60, 55, 45], 0.8);
      penPath(pen, [['M', 9, -96], ['Q', 20, -105, 21, -110], ['Q', 12, -106, 4, -98], ['Z']],
        penGradient(pen, 4, -98, 21, -113, [190, 178, 145]), [60, 55, 45], 0.8);
    }
    if (hasGear(gear, 'crown')) {
      penPath(pen, [
        ['M', -11, -98], ['L', -12, -110], ['L', -6, -104], ['L', 0, -110], ['L', 6, -104],
        ['L', 12, -110], ['L', 11, -97], ['Z']
      ], penGradient(pen, -12, -113, 12, -97, [218, 176, 70]), [112, 78, 30], 0.9);
      penLine(pen, -9, -100, 9, -100, penColor([250, 218, 125], 1, 0.8), 1);
    }
    if (hasGear(gear, 'kettle') || hasGear(gear, 'pot')) {
      penEllipse(pen, 1, -102, 15, 5, penGradient(pen, -14, -107, 16, -97, [90, 92, 90]), [40, 42, 42], 1);
      penPath(pen, [['M', 14, -103], ['Q', 25, -105, 24, -96]], null, penColor([80, 82, 80]), 3);
      penLine(pen, -10, -104, 10, -104, penColor([190, 190, 172], 1, 0.65), 1);
    }
    if (hasGear(gear, 'hood')) {
      penPath(pen, [
        ['M', -13, -96], ['Q', -15, -106, 1, -108], ['Q', 16, -106, 15, -94],
        ['Q', 10, -99, 6, -96], ['Q', -2, -101, -13, -96], ['Z']
      ], null, penColor(second, 1.15, 0.75), 1.2);
    }
    pen.restore();
  }

  function boneSegment(pen, a, b, width, bone) {
    penLine(pen, a[0], a[1], b[0], b[1], penColor(bone, 0.42), width + 1.2);
    penLine(pen, a[0], a[1], b[0], b[1], penGradient(pen, a[0] - width, a[1], b[0] + width, b[1], bone), width);
    penLine(pen, a[0] - 0.5, a[1], b[0] - 0.5, b[1], penColor([239, 232, 204], 1, 0.62), 0.65);
  }

  function boneJoint(pen, x, y, radius, bone) {
    penEllipse(pen, x, y, radius, radius * 0.78, penRadial(pen, x, y, radius * 1.4, bone), penColor(bone, 0.42), 0.65);
    penLine(pen, x - radius * 0.45, y - radius * 0.2, x + radius * 0.25, y - radius * 0.45,
      penColor([244, 237, 209], 1, 0.65), 0.6);
  }

  function drawSkeleton(pen, fig, main, second, gear) {
    const bone = main, dark = penColor(main, 0.38);
    penEllipse(pen, -17, 1, 13, 3, 'rgba(0,0,0,.25)');
    penEllipse(pen, 14, 1, 13, 3, 'rgba(0,0,0,.25)');
    const legs = [
      [[-7, -36], [-16, -21], [-19, -5]], [[7, -36], [16, -22], [12, -5]]
    ];
    for (let i = 0; i < legs.length; i++) {
      const p = legs[i];
      boneSegment(pen, p[0], p[1], 3.1, bone);
      boneSegment(pen, p[1], p[2], 2.5, bone);
      boneJoint(pen, p[1][0], p[1][1], 3.4, bone);
      boneJoint(pen, p[2][0], p[2][1], 2.8, bone);
      const direction = i ? 1 : -1, x = p[2][0], toe = x + direction * 12;
      penPath(pen, [
        ['M', x - 3, -6], ['L', toe - 3, -2], ['Q', toe + 4, -1, toe + 4, 1], ['L', x - 4, 1], ['Z']
      ], penGradient(pen, x - 4, -6, toe, 1, bone), dark, 0.7);
      for (let toeIndex = 0; toeIndex < 3; toeIndex++) {
        penLine(pen, toe - direction * toeIndex * 2, -1, toe + direction * 2, 0, dark, 0.65);
      }
    }
    for (let i = 0; i < 5; i++) {
      const y = -67 + i * 5.4, reach = 19 - i * 1.2;
      const left = [
        ['M', -1, y], ['C', -reach * 0.35, y - 3, -reach * 0.92, y + 1, -reach, y + 8],
        ['Q', -reach * 0.9, y + 11, -reach * 0.7, y + 10]
      ];
      const right = [
        ['M', 1, y], ['C', reach * 0.35, y - 3, reach * 0.92, y + 1, reach, y + 8],
        ['Q', reach * 0.9, y + 11, reach * 0.7, y + 10]
      ];
      penPath(pen, left, null, penColor(bone, 0.45), 3.2);
      penPath(pen, left, null, penGradient(pen, -reach, y - 3, 0, y + 10, bone), 1.8);
      penPath(pen, right, null, penColor(bone, 0.45), 3.2);
      penPath(pen, right, null, penGradient(pen, 0, y - 3, reach, y + 10, bone), 1.8);
      penPath(pen, [['M', -reach * 0.72, y + 2], ['Q', -reach * 0.9, y + 5, -reach * 0.94, y + 8]],
        null, penColor([242, 235, 208], 1, 0.55), 0.65);
      penPath(pen, [['M', reach * 0.72, y + 2], ['Q', reach * 0.9, y + 5, reach * 0.94, y + 8]],
        null, penColor([242, 235, 208], 1, 0.55), 0.65);
    }
    boneSegment(pen, [0, -73], [0, -35], 3.2, bone);
    for (let i = 0; i < 5; i++) boneJoint(pen, 0, -68 + i * 6, 1.8, bone);
    penPath(pen, [
      ['M', -16, -38], ['Q', -9, -43, 0, -38], ['Q', 9, -43, 16, -38],
      ['L', 12, -28], ['Q', 7, -25, 3, -31], ['L', 0, -35], ['L', -3, -31], ['Q', -8, -25, -13, -29], ['Z']
    ], penGradient(pen, -16, -43, 16, -26, bone), dark, 0.9);
    penPath(pen, [['M', -10, -35], ['Q', -7, -31, -4, -35], ['Q', -7, -39, -10, -35], ['Z']], [40, 38, 34], null);
    penPath(pen, [['M', 10, -35], ['Q', 7, -31, 4, -35], ['Q', 7, -39, 10, -35], ['Z']], [40, 38, 34], null);
    const arms = [
      [[-13, -70], [-25, -55], [-20, -41]], [[13, -70], [26, -55], [34, -43]]
    ];
    for (let i = 0; i < arms.length; i++) {
      const p = arms[i];
      boneSegment(pen, p[0], p[1], 2.7, bone);
      boneSegment(pen, p[1], p[2], 2.2, bone);
      boneJoint(pen, p[0][0], p[0][1], 3.1, bone);
      boneJoint(pen, p[1][0], p[1][1], 3, bone);
      boneJoint(pen, p[2][0], p[2][1], 2.5, bone);
      for (let finger = 0; finger < 3; finger++) {
        penLine(pen, p[2][0] + (finger - 1) * 1.5, p[2][1] + 1, p[2][0] + (finger - 1) * 2, p[2][1] + 5, bone, 0.8);
      }
    }
    penPath(pen, [['M', -14, -71], ['Q', 0, -77, 14, -71]], null, penColor(bone, 0.45), 3);
    penPath(pen, [['M', -14, -72], ['Q', 0, -78, 14, -72]], null, bone, 1.5);
    penPath(pen, [
      ['M', -9, -94], ['C', -12, -103, -4, -108, 5, -104], ['C', 14, -102, 17, -94, 13, -86],
      ['L', 10, -80], ['L', 4, -78], ['L', -3, -80], ['L', -8, -86], ['Z']
    ], penGradient(pen, -11, -108, 15, -78, bone), dark, 1);
    penPath(pen, [['M', -7, -91], ['Q', -5, -97, 0, -93], ['Q', -3, -86, -8, -88], ['Z']], [15, 16, 17], null);
    penPath(pen, [['M', 4, -93], ['Q', 10, -97, 12, -91], ['Q', 8, -86, 3, -89], ['Z']], [15, 16, 17], null);
    penPath(pen, [['M', 2, -88], ['L', 6, -82], ['L', -1, -83], ['Z']], [25, 25, 24], null);
    penPath(pen, [['M', -7, -82], ['Q', 2, -77, 11, -82], ['L', 9, -77], ['Q', 2, -73, -5, -78], ['Z']],
      penColor(bone, 0.82), dark, 0.7);
    for (let i = 0; i < 6; i++) {
      const x = -5 + i * 3;
      penPath(pen, [['M', x, -81], ['L', x + 2, -81], ['L', x + 1.5, -76], ['L', x + 0.3, -76], ['Z']],
        [225, 216, 188], [105, 98, 82], 0.4);
    }
    penPath(pen, [['M', -5, -101], ['L', -1, -96], ['L', -4, -93]], null, penColor(main, 0.42), 0.7);
    penPath(pen, [['M', 10, -99], ['L', 7, -95], ['L', 11, -92]], null, penColor(main, 0.42), 0.7);
    drawShield(pen, gear);
    drawWeapon(pen, gear);
  }

  function drawOgre(pen, fig, main, second, gear) {
    const dark = penColor(main, 0.4), muscle = penColor(main, 1.18, 0.48);
    penEllipse(pen, -22, 1, 18, 4, 'rgba(0,0,0,.3)');
    penEllipse(pen, 18, 1, 18, 4, 'rgba(0,0,0,.3)');
    organicLimb(pen, [[-13, -37], [-24, -21], [-21, -5]], [12, 9, 6],
      penGradient(pen, -31, -38, -12, -4, main), dark, [203, 178, 119]);
    organicLimb(pen, [[10, -37], [23, -22], [16, -5]], [13, 9, 6],
      penGradient(pen, 4, -38, 27, -4, main), dark, [215, 187, 127]);
    drawFoot(pen, -21, -4, -1, main, second);
    drawFoot(pen, 16, -4, 1, main, second);
    organicLimb(pen, [[-25, -70], [-38, -52], [-30, -35]], [10, 8, 5],
      penGradient(pen, -39, -73, -26, -34, main), dark, [197, 169, 111]);
    drawHand(pen, -30, -35, main, second, -1);
    penPath(pen, [
      ['M', -29, -72], ['C', -37, -80, -23, -88, -8, -82], ['C', 5, -91, 26, -84, 32, -72],
      ['C', 38, -57, 29, -41, 18, -35], ['L', -18, -35], ['C', -31, -43, -36, -59, -29, -72], ['Z']
    ], penGradient(pen, -34, -86, 34, -35, main), dark, 1.1);
    penPath(pen, [
      ['M', -23, -69], ['Q', -9, -79, 5, -70], ['Q', 17, -79, 28, -68],
      ['Q', 17, -62, 5, -65], ['Q', -8, -61, -23, -69], ['Z']
    ], penColor(main, 0.82, 0.65), null);
    penPath(pen, [['M', -17, -60], ['Q', -4, -52, 15, -59]], null, muscle, 1.5);
    penPath(pen, [['M', -13, -50], ['Q', 0, -44, 14, -50]], null, penColor(main, 0.62, 0.65), 1.1);
    penPath(pen, [['M', 0, -61], ['L', 0, -39]], null, penColor(main, 0.58, 0.55), 1);
    penPath(pen, [
      ['M', -24, -37], ['L', -18, -29], ['L', -8, -32], ['L', 0, -27], ['L', 9, -32], ['L', 20, -28], ['L', 24, -38],
      ['Q', 0, -32, -24, -37], ['Z']
    ], penGradient(pen, -24, -38, 24, -27, second), penColor(second, 0.42), 0.9);
    for (let i = 0; i < 5; i++) {
      penPath(pen, [['M', -18 + i * 9, -35], ['Q', -16 + i * 9, -31, -19 + i * 9, -28]], null, penColor(second, 1.2, 0.55), 0.8);
    }
    penPath(pen, [['M', -20, -70], ['Q', -5, -58, 14, -68], ['L', 18, -60], ['Q', -2, -50, -24, -62], ['Z']],
      penColor(second, 0.78, 0.85), penColor(second, 0.42), 0.8);
    penPath(pen, [
      ['M', -6, -91], ['C', -9, -101, 1, -106, 12, -101], ['C', 23, -98, 27, -89, 24, -82],
      ['L', 17, -77], ['L', 4, -78], ['L', -5, -84], ['Z']
    ], penGradient(pen, -7, -106, 25, -77, main), dark, 1);
    penPath(pen, [['M', -5, -91], ['L', -15, -99], ['L', -10, -83], ['Z']], penColor(main, 0.9), dark, 0.8);
    penPath(pen, [['M', 20, -91], ['L', 30, -97], ['L', 25, -83], ['Z']], penColor(main, 0.9), dark, 0.8);
    drawEye(pen, 1, -89, 3.4, [202, 137, 60], -0.35);
    drawEye(pen, 13, -89, 3.5, [202, 137, 60], 0.25);
    penPath(pen, [['M', -4, -94], ['Q', 3, -98, 9, -93], ['L', 17, -94], ['Q', 10, -99, 2, -97], ['Z']],
      penColor(main, 0.42), null);
    penPath(pen, [
      ['M', 5, -88], ['Q', 13, -85, 25, -85], ['L', 29, -81], ['Q', 18, -78, 7, -82], ['Z']
    ], penColor(main, 1.1), dark, 0.7);
    penPath(pen, [['M', 22, -82], ['Q', 26, -81, 27, -83]], null, dark, 0.8);
    penPath(pen, [['M', 2, -78], ['Q', 12, -74, 22, -79]], null, penColor(main, 0.38), 1.2);
    penPath(pen, [['M', 5, -78], ['Q', 1, -70, 5, -66], ['Q', 9, -72, 9, -78], ['Z']],
      penGradient(pen, 2, -79, 9, -66, [231, 218, 178]), [105, 91, 66], 0.7);
    penPath(pen, [['M', 16, -79], ['Q', 22, -72, 20, -67], ['Q', 15, -72, 12, -78], ['Z']],
      penGradient(pen, 12, -79, 22, -67, [231, 218, 178]), [105, 91, 66], 0.7);
    penPath(pen, [['M', -3, -83], ['Q', 4, -77, 12, -80]], null, penColor(second, 0.65, 0.7), 1.1);
    organicLimb(pen, [[25, -70], [38, -53], [34, -43]], [11, 8, 5],
      penGradient(pen, 19, -73, 40, -42, main), dark, [218, 188, 127]);
    penPath(pen, [['M', 29, -60], ['Q', 36, -56, 39, -49]], null, muscle, 1.4);
    drawHand(pen, 34, -43, main, second, 1);
    if (hasGear(gear, 'mail') || hasGear(gear, 'plate') || hasGear(gear, 'scale')) drawArmor(pen, gear, second);
    drawShield(pen, gear);
    drawWeapon(pen, gear);
  }

  function drawKobold(pen, fig, main, second, gear) {
    const dark = penColor(main, 0.4), scale = penColor(main, 1.2, 0.55);
    penEllipse(pen, -17, 1, 13, 3, 'rgba(0,0,0,.25)');
    penEllipse(pen, 17, 1, 13, 3, 'rgba(0,0,0,.25)');
    organicLimb(pen, [[-8, -30], [-28, -22], [-42, -9], [-54, -4]], [5, 3.8, 2, 0.4],
      penGradient(pen, -54, -4, -8, -30, main), dark, [202, 143, 90]);
    for (let i = 0; i < 6; i++) {
      penPath(pen, [['M', -17 - i * 5, -23 + i * 2.5], ['Q', -20 - i * 5, -20 + i * 2.5, -23 - i * 5, -21 + i * 2.5]],
        null, scale, 0.65);
    }
    organicLimb(pen, [[-8, -31], [-21, -18], [-16, -5]], [6.5, 5, 3.2],
      penGradient(pen, -25, -31, -12, -4, main), dark, [202, 143, 90]);
    organicLimb(pen, [[7, -31], [21, -19], [15, -5]], [7, 5.2, 3.2],
      penGradient(pen, 3, -31, 25, -4, main), dark, [211, 151, 90]);
    drawFoot(pen, -16, -4, -1, main, second);
    drawFoot(pen, 15, -4, 1, main, second);
    organicLimb(pen, [[-10, -55], [-23, -43], [-18, -31]], [4.5, 3.5, 2.5],
      penGradient(pen, -24, -56, -16, -30, main), dark);
    drawHand(pen, -18, -31, main, second, -1);
    penPath(pen, [
      ['M', -13, -58], ['C', -18, -49, -14, -36, -7, -31], ['Q', 4, -27, 14, -34],
      ['C', 20, -43, 18, -56, 11, -61], ['Q', -1, -65, -13, -58], ['Z']
    ], penGradient(pen, -17, -63, 20, -29, main), dark, 0.9);
    for (let i = 0; i < 4; i++) {
      penPath(pen, [['M', -8 + i * 5, -53], ['Q', -5 + i * 5, -47, -8 + i * 5, -40]], null, scale, 0.7);
    }
    if (hasGear(gear, 'rags') || (!hasGear(gear, 'mail') && !hasGear(gear, 'leather') && !hasGear(gear, 'hide'))) {
      drawTunic(pen, second, -57, -28, 15, false);
    } else {
      const metal = hasGear(gear, 'leather') || hasGear(gear, 'hide') ? second : [125, 135, 138];
      penPath(pen, [
        ['M', -12, -57], ['Q', 0, -63, 13, -56], ['L', 16, -39], ['Q', 2, -32, -10, -39], ['Z']
      ], penGradient(pen, -14, -62, 17, -33, metal), penColor(metal, 0.42), 0.9);
      for (let i = 0; i < 3; i++) penPath(pen, [['M', -8, -51 + i * 5], ['Q', 2, -47 + i * 5, 12, -51 + i * 5]],
        null, penColor(metal, 1.2, 0.65), 0.7);
    }
    organicLimb(pen, [[11, -55], [25, -48], [34, -43]], [4.5, 3.5, 2.5],
      penGradient(pen, 9, -57, 36, -42, main), dark, [211, 151, 90]);
    drawHand(pen, 34, -43, main, second, 1);
    penPath(pen, [
      ['M', 3, -72], ['C', 3, -82, 12, -86, 21, -80], ['L', 34, -73], ['L', 39, -67],
      ['Q', 29, -61, 18, -64], ['L', 8, -62], ['Z']
    ], penGradient(pen, 3, -86, 39, -62, main), dark, 0.9);
    penPath(pen, [['M', 5, -76], ['L', -4, -91], ['Q', 8, -85, 13, -77], ['Z']],
      penGradient(pen, -4, -91, 13, -76, [190, 174, 137]), [70, 65, 50], 0.7);
    penPath(pen, [['M', 18, -79], ['L', 24, -94], ['Q', 27, -82, 24, -75], ['Z']],
      penGradient(pen, 18, -94, 27, -75, [190, 174, 137]), [70, 65, 50], 0.7);
    drawEye(pen, 13, -73, 3.2, [218, 178, 70], -0.3);
    drawEye(pen, 24, -72, 3.2, [218, 178, 70], 0.25);
    penPath(pen, [['M', 10, -77], ['Q', 14, -80, 18, -76]], null, dark, 1.1);
    penPath(pen, [['M', 27, -69], ['Q', 33, -68, 37, -67]], null, dark, 0.8);
    penPath(pen, [['M', 20, -65], ['Q', 28, -61, 36, -65]], null, penColor(main, 0.38), 0.9);
    for (const x of [25, 31]) penPath(pen, [['M', x, -65], ['L', x + 1, -61], ['L', x + 2.5, -65], ['Z']],
      [230, 216, 178], [100, 85, 62], 0.45);
    if (hasGear(gear, 'hood')) {
      penPath(pen, [['M', 2, -75], ['Q', 4, -88, 18, -87], ['Q', 29, -84, 29, -75], ['Q', 17, -81, 2, -75], ['Z']],
        penColor(second, 0.78), penColor(second, 0.42), 0.8);
    }
    if (hasGear(gear, 'kettle') || hasGear(gear, 'pot')) {
      penEllipse(pen, 15, -84, 14, 4.5, penGradient(pen, 1, -89, 29, -79, [90, 92, 90]), [40, 42, 42], 1);
      penPath(pen, [['M', 27, -85], ['Q', 38, -87, 36, -78]], null, penColor([80, 82, 80]), 2.5);
    }
    drawShield(pen, gear);
    drawWeapon(pen, gear);
  }

  function drawHumanoid(pen, fig, main, second, identity) {
    const gear = gearList(fig), like = String(fig.like || '').toLowerCase();
    const id = identity && identity.id ? String(identity.id).toLowerCase() : '';
    const tags = identity && identity.def && Array.isArray(identity.def.tags) ? identity.def.tags : [];
    if (id === 'skeleton' || like === 'skeleton') {
      drawSkeleton(pen, fig, main, second, gear);
      return;
    }
    if (id === 'ogre' || tags.includes('ogre') || tags.includes('giant') || like === 'ogre') {
      drawOgre(pen, fig, main, second, gear);
      return;
    }
    if (like === 'kobold' || tags.includes('kobold')) {
      drawKobold(pen, fig, main, second, gear);
      return;
    }
    const race = String(fig.race || '').toLowerCase(), reptile = like === 'lizard' || like === 'hyena' || tags.includes('reptile');
    const stocky = race === 'dwarf' || race === 'halfling', slender = race === 'elf' || race === 'halfelf';
    pen.save();
    if (stocky) pen.scale(1.08, 1);
    else if (slender) pen.scale(0.94, 1);
    penEllipse(pen, -17, 1, 13, 3, 'rgba(0,0,0,.25)');
    penEllipse(pen, 15, 1, 13, 3, 'rgba(0,0,0,.25)');
    if (reptile) {
      organicLimb(pen, [[-10, -35], [-27, -26], [-40, -13], [-51, -5]], [5, 3.5, 1.8, 0.5],
        penGradient(pen, -50, -5, -10, -35, main), penColor(main, 0.42), [180, 150, 105]);
      for (let i = 0; i < 5; i++) penLine(pen, -18 - i * 6, -24 + i * 3, -21 - i * 6, -20 + i * 3, penColor(main, 1.2, 0.55), 0.7);
    }
    organicLimb(pen, [[-8, -38], [-17, -22], [-19, -5]], [8, 6, 4],
      penGradient(pen, -22, -38, -8, -4, second), penColor(second, 0.43), [190, 166, 125]);
    organicLimb(pen, [[-17, -22], [-19, -5]], [5.5, 3.8], penGradient(pen, -23, -22, -15, -4, main), penColor(main, 0.43));
    organicLimb(pen, [[8, -38], [17, -23], [12, -5]], [8.5, 6, 4],
      penGradient(pen, 5, -38, 22, -4, second), penColor(second, 0.43), [210, 184, 142]);
    organicLimb(pen, [[17, -23], [12, -5]], [5.5, 3.8], penGradient(pen, 12, -23, 18, -4, main), penColor(main, 0.43));
    drawFoot(pen, -19, -4, -1, main, second);
    drawFoot(pen, 12, -4, 1, main, second);
    organicLimb(pen, [[-14, -69], [-25, -56], [-20, -42]], [5.5, 4.2, 3],
      penGradient(pen, -28, -70, -18, -41, second), penColor(second, 0.43));
    organicLimb(pen, [[-25, -56], [-20, -42]], [4.2, 3], penGradient(pen, -28, -56, -17, -41, main), penColor(main, 0.43));
    drawHand(pen, -20, -41, main, second, -1);
    penPath(pen, [
      ['M', -16, -73], ['C', -22, -68, -21, -53, -16, -43], ['Q', -9, -36, 0, -37],
      ['Q', 12, -36, 18, -45], ['C', 22, -57, 20, -69, 13, -74], ['Q', 0, -78, -16, -73], ['Z']
    ], penGradient(pen, -21, -76, 21, -36, main), penColor(main, 0.43), 0.9);
    penPath(pen, [['M', -10, -67], ['Q', -2, -61, 10, -66]], null, penColor(main, 1.16, 0.42), 1.1);
    organicLimb(pen, [[1, -77], [2, -81]], [5, 4], penGradient(pen, -3, -81, 7, -76, main), penColor(main, 0.43));
    drawHumanHead(pen, fig, main, second, gear, reptile);
    drawArmor(pen, gear, second);
    organicLimb(pen, [[14, -69], [27, -56], [34, -43]], [5.5, 4.2, 3],
      penGradient(pen, 10, -71, 35, -42, second), penColor(second, 0.43), [220, 190, 145]);
    organicLimb(pen, [[27, -56], [34, -43]], [4.2, 3], penGradient(pen, 23, -56, 36, -42, main), penColor(main, 0.43));
    drawHand(pen, 34, -43, main, second, 1);
    penPath(pen, [['M', 12, -70], ['Q', 20, -66, 25, -59]], null, penColor(main, 1.18, 0.45), 1);
    drawShield(pen, gear);
    drawWeapon(pen, gear);
    pen.restore();
  }

  function drawPaw(pen, x, y, direction, color, dark) {
    penPath(pen, [
      ['M', x - 5, y - 5], ['Q', x - 8, y - 1, x - 5, y + 2], ['L', x + direction * 10, y + 2],
      ['Q', x + direction * 14, y + 1, x + direction * 12, y - 2], ['Q', x + direction * 5, y - 5, x - 5, y - 5], ['Z']
    ], penGradient(pen, x - 6, y - 5, x + direction * 12, y + 2, color), penColor(dark, 0.55), 0.7);
    for (let i = 0; i < 3; i++) {
      const tx = x + direction * (5 + i * 2.5);
      penLine(pen, tx, y - 1, tx + direction * 2, y + 1, penColor(dark, 0.8), 0.6);
    }
  }

  function drawRat(pen, fig, main, second) {
    const dark = penColor(main, 0.38), pink = mix(main, [218, 137, 145], 0.62);
    penEllipse(pen, -17, 1, 15, 3, 'rgba(0,0,0,.25)');
    penEllipse(pen, 20, 1, 14, 3, 'rgba(0,0,0,.25)');
    organicLimb(pen, [[-28, -28], [-40, -21], [-50, -9], [-58, -3], [-63, -8]], [4, 3.2, 2.2, 1.1, 0.25],
      penGradient(pen, -63, -8, -28, -28, pink), penColor([125, 70, 80]), [239, 177, 175]);
    organicLimb(pen, [[-20, -28], [-27, -14], [-22, -4]], [7, 4.5, 2.8],
      penGradient(pen, -28, -28, -18, -4, second), dark);
    organicLimb(pen, [[15, -28], [23, -15], [19, -4]], [6, 4, 2.5],
      penGradient(pen, 12, -28, 25, -4, second), dark);
    organicLimb(pen, [[-12, -27], [-17, -14], [-12, -4]], [7, 4.5, 2.8],
      penGradient(pen, -20, -27, -8, -4, main), dark, [132, 111, 91]);
    organicLimb(pen, [[20, -28], [28, -15], [23, -4]], [6, 4, 2.5],
      penGradient(pen, 16, -28, 30, -4, main), dark, [132, 111, 91]);
    drawPaw(pen, -22, -4, -1, main, second);
    drawPaw(pen, 19, -4, 1, main, second);
    drawPaw(pen, -12, -4, 1, main, second);
    drawPaw(pen, 23, -4, 1, main, second);
    penPath(pen, [
      ['M', -35, -29], ['C', -32, -43, -13, -48, 5, -42], ['C', 19, -41, 30, -35, 32, -27],
      ['C', 22, -18, -12, -17, -35, -23], ['Z']
    ], penGradient(pen, -35, -48, 32, -18, main), dark, 0.9);
    penPath(pen, [
      ['M', -31, -28], ['C', -34, -39, -22, -46, -10, -42], ['C', 2, -38, 2, -22, -12, -19],
      ['C', -23, -18, -31, -22, -31, -28], ['Z']
    ], penRadial(pen, -19, -32, 22, main), penColor(main, 0.48), 0.7);
    penPath(pen, [
      ['M', 19, -38], ['C', 22, -49, 34, -53, 43, -47], ['L', 56, -42], ['L', 62, -39],
      ['Q', 52, -33, 39, -35], ['L', 27, -29], ['Z']
    ], penGradient(pen, 20, -53, 61, -33, main), dark, 0.9);
    penEllipse(pen, 23, -57, 9, 11, penGradient(pen, 15, -68, 31, -46, main), dark, 0.8);
    penEllipse(pen, 38, -55, 8, 10, penGradient(pen, 31, -65, 45, -45, main), dark, 0.8);
    penEllipse(pen, 23, -57, 5, 7, penColor(pink, 0.82, 0.75), null);
    penEllipse(pen, 38, -55, 4.5, 6, penColor(pink, 0.82, 0.75), null);
    drawEye(pen, 35, -46, 2.8, [40, 30, 24], -0.2);
    drawEye(pen, 45, -45, 2.6, [40, 30, 24], 0.2);
    penPath(pen, [['M', 56, -42], ['L', 63, -39], ['L', 56, -37], ['Z']], [40, 30, 28], null);
    penPath(pen, [['M', 48, -37], ['Q', 54, -34, 59, -37]], null, dark, 0.7);
    const whiskers = [[48, -41, 64, -49], [50, -40, 66, -41], [50, -39, 65, -32], [47, -38, 62, -28]];
    for (const w of whiskers) penPath(pen, [['M', w[0], w[1]], ['Q', (w[0] + w[2]) / 2, w[1] - 2, w[2], w[3]]],
      null, penColor([190, 177, 153], 1, 0.72), 0.55);
    for (let i = 0; i < 13; i++) {
      const x = -28 + (i % 7) * 8, y = -39 + Math.floor(i / 7) * 8 + (i % 3) * 2;
      penPath(pen, [['M', x, y], ['Q', x + 2, y - 3, x + 5, y - 2]], null, penColor(main, i % 2 ? 0.62 : 1.2, 0.55), 0.65);
    }
  }

  function drawWolf(pen, fig, main, second) {
    const dark = penColor(main, 0.36), light = penColor(main, 1.18, 0.5);
    penEllipse(pen, -25, 1, 16, 3, 'rgba(0,0,0,.27)');
    penEllipse(pen, 28, 1, 17, 3, 'rgba(0,0,0,.27)');
    penPath(pen, [
      ['M', -29, -52], ['C', -39, -58, -48, -52, -53, -43], ['Q', -58, -47, -60, -39],
      ['Q', -66, -38, -64, -31], ['Q', -69, -27, -63, -21], ['Q', -60, -14, -54, -18],
      ['Q', -49, -13, -45, -21], ['Q', -38, -20, -38, -28], ['C', -33, -35, -29, -43, -29, -52], ['Z']
    ], penGradient(pen, -66, -16, -29, -53, second), dark, 0.9);
    penPath(pen, [
      ['M', -34, -48], ['C', -44, -45, -53, -34, -57, -22], ['C', -49, -26, -42, -31, -34, -48], ['Z']
    ], penColor(main, 0.68, 0.6), null);
    for (let i = 0; i < 11; i++) {
      const x = -35 - i * 2.8, y = -47 + i * 2.4;
      penPath(pen, [['M', x, y], ['Q', x - 4, y + 4, x - 8, y + 6]],
        null, penColor(i % 2 ? second : main, i % 2 ? 0.55 : 1.22, 0.72), 0.85);
      if (i % 2 === 0) {
        penPath(pen, [['M', x - 5, y + 3], ['Q', x - 9, y + 5, x - 10, y + 9], ['Q', x - 5, y + 7, x - 5, y + 3], ['Z']],
          penColor(main, 0.82, 0.65), null);
      }
    }
    const legs = [
      { p: [[-21, -43], [-30, -29], [-34, -16], [-38, -5]], c: second, d: 1 },
      { p: [[17, -44], [27, -30], [34, -17], [38, -5]], c: second, d: 1 },
      { p: [[-12, -42], [-4, -28], [-9, -16], [-15, -4]], c: main, d: 1 },
      { p: [[25, -43], [36, -29], [34, -16], [29, -4]], c: main, d: 1 }
    ];
    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i], p = leg.p, ankle = p[p.length - 1];
      organicLimb(pen, p, [7, 5.2, 4, 2.8],
        penGradient(pen, p[0][0] - 6, p[0][1], ankle[0] + 5, ankle[1], leg.c), dark, i > 1 ? light : null);
      penPath(pen, [
        ['M', p[1][0] - 2, p[1][1]], ['Q', p[1][0] + 2, p[1][1] + 3, p[2][0] - 1, p[2][1]]
      ], null, penColor(leg.c, 1.18, 0.5), 0.8);
      drawPaw(pen, ankle[0], ankle[1], leg.d, leg.c, second);
    }
    penPath(pen, [
      ['M', -36, -53], ['C', -29, -65, -9, -67, 8, -60], ['C', 20, -62, 30, -57, 32, -47],
      ['C', 25, -36, 4, -34, -15, -38], ['C', -27, -39, -36, -44, -36, -53], ['Z']
    ], penGradient(pen, -36, -67, 32, -35, main), dark, 1);
    for (let i = 0; i < 8; i++) {
      const x = -29 + i * 6, top = -68 - (i % 3) * 2;
      penPath(pen, [
        ['M', x, -59], ['Q', x - 2, -64, x, top], ['Q', x + 4, -64, x + 6, -59],
        ['Q', x + 2, -61, x, -59], ['Z']
      ], penGradient(pen, x, top, x + 6, -58, i % 2 ? main : second), dark, 0.55);
      penPath(pen, [['M', x + 1, -60], ['Q', x + 2, -65, x + 1, top + 3]], null, light, 0.65);
    }
    penPath(pen, [
      ['M', 19, -59], ['C', 21, -73, 31, -82, 42, -79], ['L', 57, -70], ['L', 65, -65],
      ['Q', 55, -57, 42, -59], ['L', 29, -51], ['Z']
    ], penGradient(pen, 20, -82, 65, -57, main), dark, 1);
    penPath(pen, [['M', 28, -78], ['L', 25, -96], ['L', 38, -82], ['Z']], penColor(main, 0.9), dark, 0.8);
    penPath(pen, [['M', 42, -79], ['L', 49, -95], ['L', 53, -76], ['Z']], penColor(main, 0.9), dark, 0.8);
    penPath(pen, [['M', 29, -81], ['L', 28, -90], ['L', 34, -82], ['Z']], penColor(second, 0.8), null);
    penPath(pen, [['M', 45, -80], ['L', 49, -89], ['L', 50, -78], ['Z']], penColor(second, 0.8), null);
    drawEye(pen, 39, -72, 3.1, [218, 178, 70], -0.25);
    drawEye(pen, 50, -70, 3, [218, 178, 70], 0.2);
    penPath(pen, [['M', 35, -76], ['Q', 40, -79, 45, -75]], null, dark, 1.1);
    penPath(pen, [['M', 47, -74], ['Q', 51, -77, 55, -72]], null, dark, 1.1);
    penPath(pen, [['M', 58, -68], ['L', 66, -65], ['L', 59, -62], ['Z']], [30, 28, 26], null);
    penPath(pen, [['M', 48, -61], ['Q', 56, -57, 63, -62]], null, dark, 0.9);
    for (const x of [53, 58]) penPath(pen, [['M', x, -61], ['L', x + 1, -57], ['L', x + 2.5, -61], ['Z']],
      [229, 218, 187], [100, 90, 72], 0.45);
    for (let i = 0; i < 15; i++) {
      const x = -28 + (i % 8) * 7, y = -54 + Math.floor(i / 8) * 9 + (i % 3) * 2;
      penPath(pen, [['M', x, y], ['Q', x + 2, y - 4, x + 5, y - 2]], null, penColor(main, i % 2 ? 0.58 : 1.22, 0.5), 0.7);
    }
  }

  function drawBeast(pen, fig, main, second, like) {
    const dark = penColor(main, 0.38), frog = like === 'frog' || like === 'toad';
    const bear = like === 'bear', boar = like === 'boar';
    penEllipse(pen, -18, 1, 17, 3, 'rgba(0,0,0,.25)');
    penEllipse(pen, 22, 1, 17, 3, 'rgba(0,0,0,.25)');
    if (!frog && !bear) {
      organicLimb(pen, [[-28, -40], [-43, -25], [-52, -12]], [4, 2.5, 0.5],
        penGradient(pen, -52, -12, -28, -40, second), dark);
    }
    const legWidth = frog ? 9 : (bear ? 10 : 6);
    const legs = frog ? [[-20, -25], [-30, -13], [-23, -4]] : [[-18, -36], [-25, -18], [-20, -4]];
    const legs2 = frog ? [[15, -25], [27, -13], [21, -4]] : [[18, -36], [28, -18], [23, -4]];
    organicLimb(pen, legs, [legWidth, legWidth * 0.65, 3], penGradient(pen, -30, -35, -15, -4, second), dark);
    organicLimb(pen, legs2, [legWidth, legWidth * 0.65, 3], penGradient(pen, 12, -35, 30, -4, main), dark);
    drawPaw(pen, legs[2][0], legs[2][1], -1, main, second);
    drawPaw(pen, legs2[2][0], legs2[2][1], 1, main, second);
    penPath(pen, [
      ['M', -36, -35], ['C', -31, -53, -8, -59, 12, -51], ['C', 29, -50, 38, -41, 36, -29],
      ['C', 22, -18, -15, -18, -36, -25], ['Z']
    ], penGradient(pen, -36, -59, 36, -18, main), dark, 1);
    if (frog) {
      penPath(pen, [
        ['M', 5, -48], ['C', 7, -65, 20, -72, 31, -63], ['L', 47, -54], ['Q', 38, -42, 20, -44], ['Z']
      ], penGradient(pen, 6, -72, 47, -42, main), dark, 0.9);
      penEllipse(pen, 17, -65, 8, 7, penColor(main, 1.12), dark, 0.7);
      penEllipse(pen, 34, -62, 8, 7, penColor(main, 1.12), dark, 0.7);
      drawEye(pen, 17, -66, 3.4, [218, 190, 70], -0.2);
      drawEye(pen, 34, -63, 3.4, [218, 190, 70], 0.2);
      penPath(pen, [['M', 22, -49], ['Q', 33, -43, 43, -50]], null, dark, 1);
      for (let i = 0; i < 8; i++) penEllipse(pen, -25 + i * 7, -39 + (i % 2) * 5, 2, 1.4, penColor(second, 0.65, 0.55));
      return;
    }
    const headX = bear ? 28 : 32, headY = bear ? -58 : -60;
    penPath(pen, [
      ['M', headX - 13, headY - 10], ['C', headX - 12, headY - 25, headX + 8, headY - 28, headX + 17, headY - 15],
      ['L', headX + 31, headY - 8], ['Q', headX + 24, headY + 3, headX + 10, headY + 1], ['L', headX - 8, headY + 7], ['Z']
    ], penGradient(pen, headX - 13, headY - 28, headX + 31, headY + 7, main), dark, 0.9);
    if (bear) {
      penEllipse(pen, headX - 7, headY - 23, 7, 7, penColor(main, 0.9), dark, 0.7);
      penEllipse(pen, headX + 10, headY - 23, 7, 7, penColor(main, 0.9), dark, 0.7);
    } else {
      penPath(pen, [['M', headX - 8, headY - 18], ['L', headX - 10, headY - 34], ['L', headX + 2, headY - 20], ['Z']],
        penColor(second, 0.85), dark, 0.7);
      penPath(pen, [['M', headX + 8, headY - 19], ['L', headX + 15, headY - 33], ['L', headX + 17, headY - 15], ['Z']],
        penColor(second, 0.85), dark, 0.7);
    }
    drawEye(pen, headX + 2, headY - 10, 3, [218, 178, 70], -0.2);
    drawEye(pen, headX + 13, headY - 9, 3, [218, 178, 70], 0.2);
    penPath(pen, [['M', headX + 25, headY - 8], ['L', headX + 33, headY - 5], ['L', headX + 25, headY - 2], ['Z']],
      [30, 28, 26], null);
    if (boar) {
      penPath(pen, [['M', headX + 20, headY + 1], ['Q', headX + 28, headY + 10, headX + 31, headY + 2], ['Z']],
        [230, 218, 184], [100, 90, 70], 0.6);
      for (let i = 0; i < 9; i++) penLine(pen, -27 + i * 6, -51, -24 + i * 6, -63 - (i % 2) * 3, penColor(second, 0.7), 1);
    }
    for (let i = 0; i < 10; i++) {
      const x = -28 + (i % 5) * 12, y = -43 + Math.floor(i / 5) * 9;
      penPath(pen, [['M', x, y], ['Q', x + 3, y - 3, x + 6, y - 1]], null, penColor(main, 1.18, 0.45), 0.7);
    }
  }

  function drawQuadruped(pen, fig, main, second, identity) {
    const like = String(fig.like || (identity && identity.def && identity.def.fig && identity.def.fig.like) || '').toLowerCase();
    const id = identity && identity.id ? String(identity.id).toLowerCase() : '';
    if (like === 'rat' || id === 'rat') drawRat(pen, fig, main, second);
    else if (like === 'wolf' || ['wolf', 'wilddog', 'worg', 'direwolf', 'hellhound'].includes(id)) drawWolf(pen, fig, main, second);
    else drawBeast(pen, fig, main, second, like);
  }

  function drawManyLegs(pen, fig, main, second, spider) {
    const count = spider ? 8 : 12;
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1, row = Math.floor(i / 2), x = -30 + row * (spider ? 13 : 10);
      const kneeX = x + side * (spider ? 24 : 15), kneeY = spider ? -48 - row * 3 : -34 - row * 2;
      penLine(pen, x, - 30 - row * 2, kneeX, kneeY, penColor(second, 0.8), spider ? 3 : 2);
      penLine(pen, kneeX, kneeY, kneeX + side * 12, -2, penColor(main, 0.72), spider ? 2 : 2);
    }
    if (spider) {
      penEllipse(pen, -9, - 30, 19, 15, penGradient(pen, -28, -45, 10, -15, main), penColor(main, 0.4), 1);
      penEllipse(pen, 17, - 30 - 3, 15, 12, penGradient(pen, 3, -45, 31, -15, second), penColor(main, 0.4), 1);
      for (let i = 0; i < 4; i++) {
        penEllipse(pen, 22 + (i % 2) * 7, -36 + Math.floor(i / 2) * 5, 1.8, 1.8, penColor([218, 190, 90]));
      }
    } else {
      for (let i = 0; i < 8; i++) {
        const x = -35 + i * 10, y = -27 + Math.sin(i * 0.8) * 5;
        penEllipse(pen, x, y, 8, 7, penGradient(pen, x - 7, y - 7, x + 7, y + 7, i % 2 ? main : second), penColor(main, 0.45), 1);
      }
      penEllipse(pen, 43, -29, 10, 8, penColor(main, 1.12));
      penLine(pen, 47, -36, 55, -48, penColor(second), 1.5);
      penLine(pen, 43, -36, 47, -50, penColor(second), 1.5);
    }
  }

  function drawInsect(pen, fig, main, second) {
    for (let i = 0; i < 6; i++) {
      const side = i % 2 ? 1 : -1, y = -55 + Math.floor(i / 2) * 17;
      penLine(pen, side * 10, y, side *  30, y + 8, penColor(second), 3);
      penLine(pen, side *  30, y + 8, side * 43, -2, penColor(main, 0.7), 2);
    }
    penEllipse(pen, -17, -52, 15, 27, penColor(second, 0.65, 0.7));
    penEllipse(pen, 17, -52, 15, 27, penColor(second, 0.65, 0.7));
    penEllipse(pen, 0, - 40, 17,  30, penGradient(pen, -17, -70, 17, -10, main), penColor(main, 0.4), 1);
    penEllipse(pen, 0, -73, 12, 11, penColor(main, 1.12));
    penLine(pen, -5, -82, -13, -96, penColor(second), 2);
    penLine(pen, 5, -82, 13, -96, penColor(second), 2);
    penEllipse(pen, -5, -75, 2, 2, penColor([218,  90,  50]));
    penEllipse(pen, 5, -75, 2, 2, penColor([218,  90,  50]));
  }

  function drawBird(pen, fig, main, second) {
    penPoly(pen, [[-5, -52], [- 50, - 80], [-43, - 30], [-12, - 20]], penGradient(pen, -50, -80, -5, -20, second), penColor(main, 0.45), 1);
    penPoly(pen, [[5, -52], [ 50, - 80], [43, - 30], [12, - 20]], penGradient(pen, 50, -80, 5, -20, second), penColor(main, 0.45), 1);
    penPoly(pen, [[-8, - 30], [-25, -5], [0, - 15], [25, -5], [8, - 30]], penColor(second, 0.7), penColor(main, 0.4), 1);
    penEllipse(pen, 0, - 40, 13, 27, penGradient(pen, -13, -67, 13, -13, main), penColor(main, 0.4), 1);
    penEllipse(pen, 0, - 70, 11, 10, penColor(main, 1.15));
    penPoly(pen, [[8, - 70], [24, -66], [8, -62]], penColor([211, 165,  80]), [ 90,  60,  30], 1);
    penEllipse(pen, -4, -72, 2, 2, penColor([235, 211, 139]));
    penEllipse(pen, 4, -72, 2, 2, penColor([235, 211, 139]));
  }

  function drawSerpent(pen, fig, main, second, worm) {
    const dark = penColor(main, 0.38), light = penColor(main, 1.25, 0.65), width = worm ? 9 : 15;
    penEllipse(pen, 0, 1, 45, 5, 'rgba(0,0,0,.28)');
    const outer = [
      ['M', -43, -8], ['C', -43, -25, -8, -31, 23, -20], ['C', 45, -12, 34, 1, 5, 0],
      ['C', -19, 1, -36, -2, -43, -8], ['Z']
    ];
    penPath(pen, outer, null, penColor(main, 0.42), width + 3);
    penPath(pen, outer, null, penGradient(pen, -43, -30, 42, 0, main), width);
    const inner = [
      ['M', -29, -14], ['C', -20, -27, 12, -27, 26, -16], ['C', 34, -7, 13, -3, -5, -6],
      ['C', -18, -7, -27, -10, -29, -14], ['Z']
    ];
    penPath(pen, inner, null, penColor(main, 0.45), width * 0.72);
    penPath(pen, inner, null, penGradient(pen, -29, -27, 34, -3, main), width * 0.48);
    const rising = [
      ['M', 20, -19], ['C', 35, -39, 2, -54, 12, -72], ['C', 19, -84, 7, -88, 15, -96]
    ];
    penPath(pen, rising, null, penColor(main, 0.42), width + 2);
    penPath(pen, rising, null, penGradient(pen, 35, -96, 2, -19, main), width - 2);
    penPath(pen, [
      ['M', 17, -22], ['C', 28, -39, 0, -53, 9, -70], ['C', 14, -80, 6, -86, 13, -93]
    ], null, light, worm ? 1.5 : 2.2);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6, x = Math.cos(a) * 29, y = -13 + Math.sin(a) * 8;
      penPath(pen, [['M', x - 3, y], ['Q', x, y - 3, x + 3, y]], null, i % 2 ? light : dark, 0.75);
    }
    for (let i = 0; i < 7; i++) {
      const y = -30 - i * 8, x = 17 - Math.sin(i * 0.8) * 8;
      penPath(pen, [['M', x - 4, y], ['Q', x, y - 3, x + 4, y]], null, light, 0.7);
    }
    penPath(pen, [
      ['M', 3, -91], ['C', 4, -102, 16, -106, 25, -99], ['L', 39, -91], ['L', 42, -86],
      ['Q', 29, -79, 16, -83], ['L', 5, -80], ['Z']
    ], penGradient(pen, 3, -106, 42, -80, main), dark, 1);
    penPath(pen, [['M', 7, -96], ['Q', 14, -102, 22, -96]], null, light, 1.1);
    drawEye(pen, 14, -94, 3.2, [220, 188, 90], -0.25);
    drawEye(pen, 26, -92, 3, [220, 188, 90], 0.2);
    penPath(pen, [['M', 10, -98], ['Q', 15, -101, 20, -97]], null, dark, 1);
    penPath(pen, [['M', 33, -87], ['Q', 38, -86, 41, -87]], null, dark, 0.8);
    penPath(pen, [['M', 20, -83], ['Q', 29, -79, 38, -84]], null, dark, 0.9);
    if (!worm) {
      penPath(pen, [['M', 25, -82], ['Q', 23, -74, 27, -71], ['Q', 30, -77, 29, -83], ['Z']],
        [232, 220, 184], [105, 92, 68], 0.55);
      penPath(pen, [['M', 34, -83], ['Q', 35, -77, 38, -75], ['Q', 39, -80, 37, -84], ['Z']],
        [232, 220, 184], [105, 92, 68], 0.55);
      penPath(pen, [['M', 39, -84], ['L', 49, -80], ['L', 54, -83]], null, penColor([190, 70, 60]), 1);
      penPath(pen, [['M', 49, -80], ['L', 55, -77]], null, penColor([190, 70, 60]), 0.8);
    } else {
      penPath(pen, [['M', 37, -84], ['L', 45, -81]], null, penColor(second), 0.8);
    }
  }

  function drawBlob(pen, fig, main, second) {
    penEllipse(pen, 0, - 30,  30,  30, penRadial(pen, 0, - 30,  40, main), penColor(main, 0.4), 1);
    penEllipse(pen, -19, - 40, 19, 22, penColor(main, 0.9, 0.65));
    penEllipse(pen, 20, -35, 17, 20, penColor(second, 0.8, 0.65));
    penEllipse(pen, -9, -42, 3, 4, penColor([230, 220, 170]));
    penEllipse(pen, 9, -42, 3, 4, penColor([230, 220, 170]));
    penEllipse(pen, -9, -42, 1.2, 2, penColor([ 30, 27, 24]));
    penEllipse(pen, 9, -42, 1.2, 2, penColor([ 30, 27, 24]));
    penLine(pen, -8, -25, 8, -25, penColor(second, 0.55), 2);
  }

  function drawCube(pen, fig, main, second) {
    penPoly(pen, [[- 30, -70], [0, -88], [ 30, -70], [0, -52]], penColor(main, 1.15), penColor(main, 0.45), 1);
    penPoly(pen, [[- 30, -70], [0, -52], [0, -8], [- 30, -26]], penGradient(pen, -30, -70, 0, -8, main), penColor(main, 0.4), 1);
    penPoly(pen, [[0, -52], [ 30, -70], [ 30, -26], [0, -8]], penColor(second, 0.85), penColor(second, 0.4), 1);
    penLine(pen, -24, -62, -24, -31, penColor(main, 1.3), 1);
    penLine(pen, 8, -49, 24, -59, penColor(second, 1.25), 1);
  }

  function drawOrb(pen, fig, main, second) {
    penEllipse(pen, 0, - 50,  30,  30, penRadial(pen, 0, - 50, 34, main));
    penEllipse(pen, 0, - 50, 19, 19, penColor(second || main, 1.2, 0.35));
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r =  30 + hash(i, 2, 44) * 15;
      const size = 1.5 + hash(i, 3, 44) * 2;
      penEllipse(pen, Math.cos(a) * r, -50 + Math.sin(a) * r, size, size, penColor(main, 1.3, 0.65));
    }
  }

  function drawPlant(pen, fig, main, second) {
    if (fig.kind !== 'tree') {
      penLine(pen, 0, 0, 0, - 60, penColor(second), 6);
      penEllipse(pen, -12, - 60 - 8, 14, 8, penColor(main, 1.1));
      penEllipse(pen, 12, - 70, 14, 8, penColor(main, 0.9));
      penEllipse(pen, 0, -88, 8, 8, penColor([205, 157,  90]));
      return;
    }
    penLine(pen, -15, 0, -5, - 60, penColor(second, 0.65), 9);
    penLine(pen, 15, 0, 5, - 60, penColor(second, 0.65), 9);
    penLine(pen, 0, -5, 0, -75, penGradient(pen, -8, 0, 8, -75, second), 13);
    penLine(pen, -2, -48, -28, - 70, penColor(second, 0.85), 6);
    penLine(pen, 2, -55, 28, -82, penColor(second, 0.85), 6);
    const leaves = [[0, - 80, 31, 22], [-24, - 70, 23, 18], [25, - 70 - 5, 24, 19], [-10, -98, 22, 16], [17, -96, 21, 17]];
    for (let i = 0; i < leaves.length; i++) {
      const p = leaves[i];
      penEllipse(pen, p[0], p[1], p[2], p[3], penRadial(pen, p[0], p[1], p[2], i % 2 ? main : shade(main, 0.82)), penColor(main, 0.42), 1);
    }
    for (let i = 0; i < 18; i++) {
      const a = hash(i, 1, 61) * Math.PI * 2, r = 12 + hash(i, 2, 61) * 25;
      const rx = 2 + hash(i, 3, 61) * 3, ry = 1.5 + hash(i, 4, 61) * 2;
      penEllipse(pen, Math.cos(a) * r, -80 + Math.sin(a) * r * 0.65, rx, ry, penColor(main, 1.25, 0.65));
    }
    penLine(pen, -5, -2, - 20, 0, penColor(second, 0.55), 3);
    penLine(pen, 5, -2, 20, 0, penColor(second, 0.55), 3);
  }

  function drawHydra(pen, fig, main, second) {
    penEllipse(pen, 0, - 30, 32, 20, penGradient(pen, -32, -50, 32, -10, main), penColor(main, 0.4), 1);
    for (const x of [-20, -7, 10, 23]) {
      penLine(pen, x, -20, x + (x < 0 ? -5 : 5), 0, penColor(second), 7);
    }
    for (let i = 0; i < 3; i++) {
      const x = -24 + i * 24, top = - 80 - (i === 1 ?  10 : 0);
      penLine(pen, x * 0.5, - 40, x, top + 10, penColor(main, 0.85), 8);
      penEllipse(pen, x, top, 10, 8, penGradient(pen, x - 10, top - 8, x + 10, top + 8, main), penColor(main, 0.4), 1);
      penEllipse(pen, x - 3, top - 2, 1.5, 1.5, penColor([225, 198, 110]));
      penEllipse(pen, x + 3, top - 2, 1.5, 1.5, penColor([225, 198, 110]));
    }
    penLine(pen, -28, - 30, -48, - 15, penColor(second), 5);
  }

  function drawDragon(pen, fig, main, second) {
    penPoly(pen, [[-8, - 50], [- 50, - 90], [- 40, - 30], [-8, - 30]], penGradient(pen, -50, -90, -8, -30, second), penColor(main, 0.4), 1);
    penPoly(pen, [[8, - 50], [ 50, - 90], [ 40, - 30], [8, - 30]], penGradient(pen, 50, -90, 8, -30, second), penColor(main, 0.4), 1);
    penLine(pen, -28, - 30, - 50, - 12, penColor(main, 0.75), 7);
    for (const x of [-19, -5, 12, 25]) {
      penLine(pen, x, -20, x, 0, penColor(second), 7);
    }
    penEllipse(pen, 0, - 40, 32, 20, penGradient(pen, -32, - 60, 32, -20, main), penColor(main, 0.4), 1);
    penEllipse(pen, 29, - 60, 17, 13, penColor(main, 1.1), penColor(main, 0.4), 1);
    penEllipse(pen, 42, -56, 11, 7, penColor(main, 1.15));
    penPoly(pen, [[20, - 70], [16, -88], [29, -73]], penColor(second), penColor(main, 0.4), 1);
    penEllipse(pen, 35, -63, 2, 2, penColor([235, 174,  80]));
    for (let i = 0; i < 5; i++) {
      const spike = [[-22 + i * 11, -57], [-17 + i * 11, -70], [-12 + i * 11, -56]];
      penPoly(pen, spike, penColor(second, 1.1));
    }
  }

  function drawElemental(pen, fig, main, second) {
    const flame = [[0, 0], [-25, -20], [-15, -50], [-28, -70], [-8, -60], [0, -100], [12, -60], [28, -80], [15, -40], [25, -15]];
    penPoly(pen, flame, penGradient(pen, 0, 0, 0, -100, main), penColor(second, 0.65), 1);
    penEllipse(pen, 0, - 50, 19, 27, penRadial(pen, 0, - 50, 28, second));
    penLine(pen, - 15, - 50, -35, - 30, penColor(main, 1.2), 6);
    penLine(pen, 15, - 50, 35, - 30, penColor(main, 1.2), 6);
    penEllipse(pen, -6, -58, 2.5, 3, penColor([245, 232, 174]));
    penEllipse(pen, 6, -58, 2.5, 3, penColor([245, 232, 174]));
    for (let i = 0; i < 8; i++) {
      const a = i * 2.1;
      penEllipse(pen, Math.cos(a) * (25 + i % 3 * 5), - 50 + Math.sin(a) * 35, 2, 2, penColor(main, 1.35, 0.7));
    }
  }

  function artHalf(fig) {
    let width = num(fig.artWidth, 0), feet = num(fig.tall, 10);
    if (!width && num(fig.width, 0) > 0 && feet > 0) width = 1000 * num(fig.width, 0) / feet;
    if (!width && fig.kind === 'chest') width = 138.8889;
    if (!width && fig.kind === 'stairs') width = 87.5;
    if (!width && fig.kind === 'fountain') width = 138.4615;
    return Math.max(20, (width || 100) / 2);
  }

  function archPoints(half, bottom, spring, rise) {
    const points = [[-half, bottom], [-half, spring]];
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI - i * Math.PI / 12;
      points.push([Math.cos(a) * half, spring - Math.sin(a) * rise]);
    }
    points.push([half, bottom]);
    return points;
  }

  function drawChest(pen, fig, main, second) {
    const half = artHalf(fig), dark = [42, 29, 22], brass = second;
    penPoly(pen, [[-half, 0], [-half * 0.82, -5], [half * 0.82, -5], [half, 0]], 'rgba(0,0,0,.38)');
    penPoly(pen, [[-half, -38], [half, -38], [half * 0.88, 0], [-half * 0.88, 0]], penGradient(pen, -half, -38, half, 0, main), null);
    for (let i = -4; i <= 4; i++) {
      const x = i * half / 5;
      penLine(pen, x, -35, x * 0.9, -3, penColor(main, i % 2 ? 0.62 : 0.78), 1);
    }
    const dome = [];
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI - i * Math.PI / 16;
      dome.push([Math.cos(a) * half, -38 - Math.sin(a) * 62]);
    }
    penPoly(pen, dome, penGradient(pen, -half, -100, half, -38, main), null);
    rectPen(pen, -half, -41, half * 2, 7, penColor(brass, 0.72));
    penLine(pen, -half + 1, -41, half - 1, -41, penColor(dark), 1);
    for (const x of [-half * 0.64, 0, half * 0.64]) {
      const q = clamp(x / half, -1, 1), top = -38 - 62 * Math.sqrt(Math.max(0, 1 - q * q));
      penLine(pen, x, top + 3, x, -34, penColor(dark, 0.9), 5);
      penLine(pen, x, top + 4, x, -35, penColor(brass, 1.1), 3);
      penLine(pen, x - 1, top + 5, x - 1, -36, penColor([245, 207, 119], 1, 0.65), 1);
    }
    for (const y of [-29, -9]) {
      rectPen(pen, -half * 0.9, y - 2, half * 1.8, 5, penColor(dark));
      rectPen(pen, -half * 0.88, y - 1, half * 1.76, 3, penColor(brass));
      penLine(pen, -half * 0.84, y - 1, half * 0.84, y - 1, penColor([246, 211, 126], 1, 0.7), 1);
    }
    for (const x of [-half * 0.72, half * 0.72]) {
      rectPen(pen, x - 2, -34, 4, 32, penColor(dark));
      rectPen(pen, x - 1, -33, 2, 30, penColor(brass, 0.9));
    }
    rectPen(pen, -10, -33, 20, 25, penColor(dark));
    rectPen(pen, -8, -31, 16, 21, penColor(brass, 1.08));
    penEllipse(pen, 0, -34, 7, 8, null, penColor(brass, 1.15), 2);
    penEllipse(pen, 0, -22, 3, 4, penColor(dark));
    penLine(pen, 0, -20, 0, -15, penColor(dark), 2);
    for (const x of [-half * 0.72, half * 0.72]) {
      for (const y of [-29, -9]) penEllipse(pen, x, y, 1.4, 1.4, penColor([248, 216, 137]));
    }
    for (let i = 0; i < 7; i++) {
      const x = -half * 0.8 + hash(i, 4, 733) * half * 1.6;
      const y = -31 + hash(i, 5, 733) * 25;
      penLine(pen, x, y, x + 3 + hash(i, 6, 733) * 5, y + 1, penColor(main, 0.48), 1);
    }
    if (fig.prop === 'coins') {
      for (let i = 0; i < 7; i++) {
        penEllipse(pen, -half * 0.65 + i * half * 0.2, -2 - i % 2 * 2, 3, 1.5, penColor([229, 188, 72]));
      }
    }
  }

  function drawStairs(pen, fig, main, second) {
    const half = artHalf(fig), descending = fig.direction === '>', dark = [25, 27, 28];
    const archHalf = half * 0.78, innerHalf = archHalf * 0.68;
    const riser = descending ? [20, 22, 24] : second;
    penPoly(pen, [[-half, 0], [-half * 0.86, -5], [half * 0.86, -5], [half, 0]], 'rgba(0,0,0,.42)');
    penPoly(pen, archPoints(archHalf, -48, -76, 24), penGradient(pen, -archHalf, -100, archHalf, -48, main), null);
    const opening = descending ? [9, 13, 18] : [238, 177, 82];
    penPoly(pen, archPoints(innerHalf, -48, -75, 19), penColor(opening, descending ? 1 : 1.08), penColor(dark), 1);
    if (descending) {
      penEllipse(pen, 0, -54, innerHalf * 0.9, 9, [5, 9, 13]);
      penEllipse(pen, 0, -57, innerHalf * 0.58, 5, [2, 5, 9]);
    } else {
      penEllipse(pen, 0, -73, innerHalf * 0.9, 18, 'rgba(255,196,92,.22)');
      penPoly(pen, [[-innerHalf, -48], [innerHalf, -48], [innerHalf * 0.8, -41], [-innerHalf * 0.8, -41]], [255, 215, 137]);
      penLine(pen, -innerHalf * 0.55, -88, -innerHalf * 0.55, -51, [255, 231, 166], 2);
      penLine(pen, innerHalf * 0.55, -88, innerHalf * 0.55, -51, [255, 231, 166], 2);
    }
    const left = [[-half, 0], [-half, -80], [-archHalf - 2, -96], [-archHalf + 5, -88], [-half + 9, -8]];
    const right = [[half, 0], [half, -80], [archHalf + 2, -96], [archHalf - 5, -88], [half - 9, -8]];
    penPoly(pen, left, penGradient(pen, -half, -96, -archHalf, 0, main), null);
    penPoly(pen, right, penGradient(pen, archHalf, -96, half, 0, main), null);
    penLine(pen, -half + 2, -80, -archHalf - 2, -96, penColor(main, 1.28), 3);
    penLine(pen, half - 2, -80, archHalf + 2, -96, penColor(main, 1.28), 3);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const y = -12 - i * 14, f = -y / 96;
        const outer = side * (half + (archHalf + 2 - half) * f);
        const inner = side * ((half - 9) + (archHalf - 5 - (half - 9)) * f);
        penLine(pen, outer, y, inner, y - 2, penColor(dark, 0.75), 1);
      }
      const crackX = side * half * 0.82;
      penLine(pen, crackX, -20, crackX - side * 4, -29, penColor(dark, 0.8), 1);
      penLine(pen, crackX - side * 4, -29, crackX - side * 1, -35, penColor(dark, 0.8), 1);
    }
    for (let i = 5; i >= 0; i--) {
      const y = -i * 9, w = half - 8 - i * 3.2;
      const tread = descending ? shade(main, 0.92 - i * 0.09) : shade(main, 1.18 - i * 0.035);
      const riserLight = descending ? 0.95 - i * 0.1 : 0.82;
      penPoly(pen, [[-w, y], [w, y], [w - 1, y - 8], [-w + 1, y - 8]], penColor(riser, riserLight), null);
      penPoly(pen, [[-w + 1, y - 8], [w - 1, y - 8], [w - 3, y - 12], [-w + 3, y - 12]], penColor(tread), penColor(dark, 0.8), 1);
      penLine(pen, -w + 2, y - 8, w - 2, y - 8, penColor(main, 1.35), 1);
      const chip = (hash(i, 2, 919) - 0.5) * w * 1.4;
      penPoly(pen, [[chip - 2, y - 8], [chip + 2, y - 8], [chip, y - 5]], penColor(dark), 0.8);
    }
  }

  function drawFountain(pen, fig, main, second) {
    const half = artHalf(fig), stone = main, water = second, foam = [199, 244, 235], dark = [44, 52, 52];
    penPoly(pen, [[-half, 0], [-half * 0.86, -5], [half * 0.86, -5], [half, 0]], 'rgba(0,0,0,.35)');
    penEllipse(pen, 0, -13, half, 13, penGradient(pen, -half, -26, half, 0, stone), null);
    penEllipse(pen, 0, -16, half * 0.86, 9, penColor(stone, 0.72), penColor(dark), 1);
    penEllipse(pen, 0, -17, half * 0.77, 6.5, penGradient(pen, -half * .7, -24, half * .7, -10, water), penColor([183, 232, 220], 0.8), 1);
    penPoly(pen, [[-9, -17], [9, -17], [6, -58], [-6, -58]], penGradient(pen, -9, -58, 9, -17, stone), penColor(dark), 1);
    penLine(pen, -4, -21, -3, -53, penColor(stone, 1.3), 2);
    penEllipse(pen, 0, -58, half * 0.52, 9, penGradient(pen, -half * 0.5, -67, half * 0.5, -49, stone), penColor(dark), 2);
    penEllipse(pen, 0, -60, half * 0.43, 5.5, penColor(water, 1.18), penColor(foam, 0.8), 1);
    penLine(pen, 0, -60, 0, -90, penColor(water, 1.25, 0.85), 4);
    penLine(pen, -2, -61, -4, -89, penColor(foam, 1, 0.8), 1.5);
    penEllipse(pen, 0, -94, 4, 6, penColor(foam, 1, 0.85));
    for (const side of [-1, 1]) {
      penLine(pen, side * half * 0.42, -58, side * half * 0.65, -35, penColor(water, 1.15, 0.75), 2);
      penLine(pen, side * half * 0.65, -35, side * half * 0.72, -18, penColor(foam, 1, 0.7), 1.5);
      penEllipse(pen, side * half * 0.68, -34, 2, 3, penColor(foam, 1, 0.75));
    }
    for (let i = 0; i < 18; i++) {
      const a = hash(i, 2, 551) * Math.PI * 2, rx = half * (0.2 + hash(i, 3, 551) * 0.55);
      const x = Math.cos(a) * rx, y = -17 + Math.sin(a) * 4;
      penLine(pen, x - 2, y, x + 2, y - 1, penColor(foam, 1, 0.8), 1);
    }
    for (let i = 0; i < 7; i++) {
      const x = -half * 0.34 + hash(i, 7, 552) * half * 0.68;
      penEllipse(pen, x, -60 + hash(i, 8, 552) * 2, 1.5, 1, penColor(foam, 1, 0.85));
    }
    penLine(pen, -half * 0.86, -13, -half * 0.55, -10, penColor(stone, 1.35), 2);
    penLine(pen, half * 0.55, -10, half * 0.86, -13, penColor(stone, 0.65), 2);
  }

  function drawObject(pen, fig, main, second) {
    const kind = String(fig.kind || 'crate');
    if (kind === 'tree' || kind === 'plant') {
      drawPlant(pen, fig, main, second);
      return;
    }
    if (kind === 'fountain') {
      drawFountain(pen, fig, main, second);
      return;
    }
    if (kind === 'stairs') {
      drawStairs(pen, fig, main, second);
      return;
    }
    if (kind === 'chest') {
      drawChest(pen, fig, main, second);
      return;
    }
    if (kind === 'barrel' || kind === 'barrels') {
      penEllipse(pen, 0, - 30, 23, 30, penGradient(pen, -23, -60, 23, 0, main), penColor(main, 0.4), 1);
      penEllipse(pen, 0, -60, 22, 6, penColor(main, 1.15), penColor(main, 0.4), 1);
      penLine(pen, -22, -46, 22, -46, penColor(second), 4);
      penLine(pen, -22, - 15, 22, - 15, penColor(second), 4);
      return;
    }
    if (kind === 'sacks') {
      penEllipse(pen, -15, - 18, 18, 18, penGradient(pen, -33, -36, 3, 0, main), penColor(main, 0.45), 1);
      penEllipse(pen, 15, - 16, 17, 16, penGradient(pen, -2, -32, 32, 0, main), penColor(main, 0.45), 1);
      penLine(pen, -15, -34, -15, -28, penColor(second), 3);
      penLine(pen, 15, -31, 15, -26, penColor(second), 3);
      return;
    }
    if (kind === 'bones') {
      for (let i = 0; i < 5; i++) {
        const x = -25 + i * 12, y = -5 - i % 2 * 5;
        penLine(pen, x - 7, y, x + 7, y - 8, penColor(main), 3);
        penEllipse(pen, x - 8, y, 3, 3, penColor(main));
        penEllipse(pen, x + 8, y - 8, 3, 3, penColor(main));
      }
      return;
    }
    if (kind === 'altar' || kind === 'tomb' || kind === 'coffin' || kind === 'menhir') {
      penPoly(pen, [[-28, -8], [28, -8], [24, - 40], [-24, - 40]], penGradient(pen, -28, -40, 28, -8, main), penColor(main, 0.4), 1);
      penPoly(pen, [[-24, - 40], [0, - 50], [24, - 40], [0, - 30]], penColor(main, 1.15), penColor(main, 0.4), 1);
      penLine(pen, -15, - 30, 15, - 30, penColor(second), 2);
      penLine(pen, 0, -45, 0, - 18, penColor(second), 2);
      return;
    }
    if (kind === 'rack' || kind === 'shelf') {
      rectPen(pen, -30, - 70, 60, 5, penColor(second));
      rectPen(pen, -30, - 30, 60, 5, penColor(second));
      rectPen(pen, -30, - 70, 5, 70, penColor(second));
      rectPen(pen, 25, - 70, 5, 70, penColor(second));
      for (let i = 0; i < 4; i++) {
        penLine(pen, -20 + i * 13, -65, -20 + i * 13, -34, penColor(main, 1.1), 3);
      }
      return;
    }
    penPoly(pen, [[-28, -48], [28, -48], [28, 0], [-28, 0]], penGradient(pen, -28, -48, 28, 0, main), penColor(main, 0.4), 1);
    penLine(pen, -25, -45, 25, -3, penColor(second), 4);
    penLine(pen, 25, -45, -25, -3, penColor(second), 4);
    rectPen(pen, -28, -48, 56, 5, penColor(second));
  }

  function rectPen(pen, x, y, w, h, color) {
    pen.fillStyle = penPaint(color);
    pen.fillRect(x, y, w, h);
  }

  function heroRecordOf(fig) {
    if (!fig) return null;
    if (fig.hero && typeof fig.hero === 'object') return fig.hero;
    if (fig.record && typeof fig.record === 'object' && (fig.record.race || fig.record.eq)) return fig.record;
    if (fig.race && fig.eq) return fig;
    if (typeof fig.hero === 'string' && typeof G !== 'undefined' && G && Array.isArray(G.roster)) {
      return G.roster.find(hero => hero.id === fig.hero) || null;
    }
    return null;
  }

  function explicitMonster(fig) {
    if (typeof WORLD === 'undefined' || !WORLD.monsters) return null;
    const table = WORLD.monsters;
    const id = typeof fig.monster === 'string' ? fig.monster : (typeof fig.id === 'string' && table[fig.id] ? fig.id : '');
    return id && table[id] && table[id].fig ? { id, def: table[id] } : null;
  }

  function shapeFamily(shape) {
    const value = String(shape || '').toLowerCase();
    if (['human', 'two legs', 'twolegs'].includes(value)) return 'humanoid';
    if (['animal', 'four legs', 'fourlegs'].includes(value)) return 'quadruped';
    if (value === 'snake') return 'serpent';
    return value;
  }

  function colorKey(value) {
    if (Array.isArray(value)) return value.map(part => Math.round(part)).join(',');
    return String(value || '').toLowerCase();
  }

  function monsterIdentity(fig, shape, allowAnyShape = false) {
    const explicit = explicitMonster(fig);
    if (explicit) return explicit;
    if (typeof WORLD === 'undefined' || !WORLD.monsters) return null;
    const table = WORLD.monsters, family = shapeFamily(shape), like = String(fig.like || '').toLowerCase();
    const main = colorKey(fig.colors && fig.colors.main), gear = gearList(fig).slice().sort().join('|');
    const tall = Number(fig.tall), hasTall = isFinite(tall) && tall > 0, name = String(fig.name || '').toLowerCase();
    let best = null, bestScore = -1;
    const likeMatches = [];
    for (const id of Object.keys(table)) {
      const def = table[id], candidate = def && def.fig;
      if (!candidate) continue;
      if (!allowAnyShape && shapeFamily(candidate.shape) !== family) continue;
      const candidateLike = String(candidate.like || '').toLowerCase();
      if (like && candidateLike !== like) continue;
      if (like) likeMatches.push({ id, def });
      let score = 0, matches = 0, conflicts = 0;
      if (candidate === fig) {
        score += 8;
        matches += 1;
      }
      if (like) {
        score += 4;
        matches += 1;
      }
      if (hasTall && isFinite(Number(candidate.tall))) {
        if (Math.abs(tall - Number(candidate.tall)) < 0.0001) {
          score += 4;
          matches += 1;
        } else conflicts += 1;
      }
      const candidateMain = colorKey(candidate.colors && candidate.colors.main);
      if (main && candidateMain) {
        if (main === candidateMain) {
          score += 3;
          matches += 1;
        } else conflicts += 1;
      }
      const candidateGear = gearList(candidate).slice().sort().join('|');
      if (gear && candidateGear) {
        if (gear === candidateGear) {
          score += 3;
          matches += 1;
        } else conflicts += 1;
      }
      if (name && String(def.name || '').toLowerCase() === name) {
        score += 5;
        matches += 1;
      }
      const exact = candidate === fig || (matches >= 2 && conflicts === 0);
      const closeLike = like && matches >= 2 && conflicts <= 1 && score >= 7;
      const closeBone = !like && matches >= 2 && conflicts <= 1 && score >= 7;
      if ((exact || closeLike || closeBone) && score > bestScore) {
        best = { id, def };
        bestScore = score;
      }
    }
    if (best) return best;
    if (like && likeMatches.length === 1) return likeMatches[0];
    return null;
  }

  function figure(pen, fig, x, y, tall) {
    if (!pen || !fig || !isFinite(tall) || tall <= 0 || !isFinite(x) || !isFinite(y)) return;
    let source = fig;
    if (source.fig && typeof source.fig === 'object' && !source.shape) source = Object.assign({}, source.fig, source);
    const explicit = explicitMonster(source);
    if (explicit && (!source.shape || !source.colors || !source.gear)) source = Object.assign({}, explicit.def.fig, source);
    let shape = String(source.shape || '').toLowerCase();
    const identity = monsterIdentity(source, shape, !source.shape);
    if (!source.shape && identity && identity.def && identity.def.fig) shape = String(identity.def.fig.shape || '').toLowerCase();
    if (!shape) shape = 'humanoid';
    if (identity && identity.def && identity.def.fig && !source.gear && !source.eq &&
        !source.weaponRef && !source.missileRef && identity.def.fig.gear) {
      source = Object.assign({}, source, { gear: identity.def.fig.gear });
    }
    const hero = heroRecordOf(source), colors = source.colors || (hero && hero.colors) || {};
    const defColors = identity && identity.def && identity.def.fig ? identity.def.fig.colors || {} : {};
    let mainValue = colors.main || defColors.main, secondValue = colors.second || defColors.second;
    if (hero) {
      if (!colors.main) {
        const race = String(hero.race || '').toLowerCase();
        mainValue = race === 'dwarf' || race === 'halfling' ? [190, 137, 99] :
          (race === 'elf' || race === 'halfelf' ? [220, 177, 137] : [211, 165, 126]);
      }
      if (!colors.second) secondValue = source.color || hero.color || secondValue;
    } else if (source.color && !colors.main) secondValue = source.color;
    if (hero && (!source.race || !source.cls)) source = Object.assign({}, hero, source);
    const main = rgb(mainValue, hero ? [211, 165, 126] : [138, 116, 90]);
    const second = rgb(secondValue, hero ? [70, 80, 100] : [70, 58, 46]);
    pen.save();
    pen.translate(x, y);
    pen.scale(tall / 100, tall / 100);
    pen.lineJoin = 'round';
    pen.lineCap = 'round';
    const customObject = shape === 'object' && ['chest', 'stairs', 'fountain'].includes(source.kind);
    if (source.shadow !== false && !customObject) penEllipse(pen, 0, 2, 30, 5, 'rgba(0,0,0,.25)');
    if (shape === 'humanoid' || shape === 'human' || shape === 'two legs' || shape === 'twolegs') {
      drawHumanoid(pen, source, main, second, identity);
    }
    else if (shape === 'quadruped' || shape === 'animal' || shape === 'four legs' || shape === 'fourlegs') {
      drawQuadruped(pen, source, main, second, identity);
    }
    else if (shape === 'spider') drawManyLegs(pen, source, main, second, true);
    else if (shape === 'centipede' || shape === 'many legs' || shape === 'manylegs') drawManyLegs(pen, source, main, second, false);
    else if (shape === 'insect' || shape === 'beetle') drawInsect(pen, source, main, second);
    else if (shape === 'bird' || shape === 'wings') drawBird(pen, source, main, second);
    else if (shape === 'serpent' || shape === 'snake' || shape === 'worm') drawSerpent(pen, source, main, second, shape === 'worm');
    else if (shape === 'blob' || shape === 'ball') drawBlob(pen, source, main, second);
    else if (shape === 'cube') drawCube(pen, source, main, second);
    else if (shape === 'orb') drawOrb(pen, source, main, second);
    else if (shape === 'plant') drawPlant(pen, source, main, second);
    else if (shape === 'hydra') drawHydra(pen, source, main, second);
    else if (shape === 'dragon') drawDragon(pen, source, main, second);
    else if (shape === 'elemental') drawElemental(pen, source, main, second);
    else if (shape === 'object') drawObject(pen, source, main, second);
    else drawHumanoid(pen, source, main, second, identity);
    pen.restore();
  }

  return { draw, figure };
})();
