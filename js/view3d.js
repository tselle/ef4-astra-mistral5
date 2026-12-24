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
    if (first) {
      if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 3) return 3;
      if (typeof raw === 'number' && Number.isFinite(raw) && raw === 2) return 2;
      return 2 + textHash(letter) % 2;
    }
    if (typeof raw === 'number' && Number.isFinite(raw)) return clamp(Math.floor(raw), 1, 2);
    return 2;
  }

  function monsterFigures(event, x, y, letter) {
    const entries = [], groups = Array.isArray(event.mons) ? event.mons : [];
    const defs = typeof WORLD !== 'undefined' && WORLD.monsters ? WORLD.monsters : {};
    for (let i = 0; i < groups.length; i++) {
      const group = groups[i], def = defs[group[0]];
      const fallback = { shape: 'humanoid', tall: 6, colors: { main: '#8a6a52', second: '#4a3a32' }, gear: ['longsword'] };
      const fig = def && def.fig ? def.fig : fallback;
      const count = visualCount(group, i === 0, letter);
      for (let n = 0; n < count; n++) {
        entries.push({ fig });
      }
    }
    const total = entries.length, spacing = total > 8 ? 0.14 : 0.24;
    return entries.map((entry, i) => ({
      x: x + 0.5,
      y: y + 0.5,
      fig: entry.fig,
      offset: (i - (total - 1) / 2) * spacing
    }));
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
        else if (event.t === 'enc' && !event.hidden) out.push(...monsterFigures(event, x, y, event.letter));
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
    const figures = collectFigures(m), placed = [];
    for (let i = 0; i < figures.length; i++) {
      const f = figures[i], offset = num(f.offset, 0), perpX = -dirY, perpY = dirX;
      const fx = f.x + perpX * offset - eyeX, fy = f.y + perpY * offset - eyeY;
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

  function gearList(fig) {
    if (Array.isArray(fig.gear)) return fig.gear.map(value => String(value).toLowerCase());
    return String(fig.gear || '').toLowerCase().split(',');
  }

  function hasGear(gear, name) {
    return gear.some(value => value.indexOf(name) >= 0);
  }

  function weaponName(gear) {
    const names = [
      'halberd', 'longsword', 'shortsword', 'battleaxe', 'morningstar', 'warhammer', 'longbow',
      'shortbow', 'staff', 'spear', 'club', 'mace', 'dagger', 'axe'
    ];
    return names.find(name => hasGear(gear, name)) || null;
  }

  function drawWeapon(pen, gear) {
    const weapon = weaponName(gear);
    if (!weapon) return;
    const steel = [190, 195, 188], dark = [ 50, 54, 56], gold = [184, 145,  70];
    if (weapon === 'spear' || weapon === 'halberd' || weapon === 'staff') {
      penLine(pen, 25, -35, 34, -101, penColor([104,  70, 42]), weapon === 'staff' ? 4 : 3);
      if (weapon === 'staff') penEllipse(pen, 34, -101, 5, 5, penRadial(pen, 34, -101, 6, [163, 191, 190]));
      else penPoly(pen, [[31, -94], [34, -108], [38, -94], [34, -89]], penGradient(pen, 31, -108, 38, -89, steel), dark, 1);
      if (weapon === 'halberd') penPoly(pen, [[34, -91], [46, -86], [35, -78]], penColor(steel, 0.9), dark, 1);
      return;
    }
    if (weapon === 'club' || weapon === 'mace' || weapon === 'morningstar' || weapon === 'warhammer') {
      penLine(pen, 24, -36, 34, -83, penColor([104,  70, 42]), 5);
      if (weapon === 'club') penEllipse(pen, 35, -87, 8, 12, penGradient(pen, 28, -98, 42, -76, [111, 76, 43]), dark, 1);
      else {
        penEllipse(pen, 35, -87, 9, 10, penGradient(pen, 27, -97, 43, -77, steel), dark, 1);
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          penLine(pen, 35 + Math.cos(a) * 7, -87 + Math.sin(a) * 8, 35 + Math.cos(a) * 13, -87 + Math.sin(a) * 13, penColor(steel, 0.8), 2);
        }
      }
      return;
    }
    if (weapon === 'battleaxe' || weapon === 'axe') {
      penLine(pen, 24, -35, 34, -91, penColor([104,  70, 42]), 4);
      penPoly(pen, [[32, -88], [48, -96], [51, -78], [35, -73]], penGradient(pen, 32, -96, 51, -73, steel), dark, 1);
      penLine(pen, 37, -87, 47, -91, penColor(steel, 1.25), 1);
      return;
    }
    if (weapon === 'longbow' || weapon === 'shortbow') {
      pen.strokeStyle = penColor([126, 82, 43]);
      pen.lineWidth = 3;
      pen.beginPath();
      pen.arc(29, -61, 28, -Math.PI * 0.55, Math.PI * 0.55);
      pen.stroke();
      penLine(pen, 43, -87, 43, -35, penColor([210, 200, 170]), 1);
      return;
    }
    const long = weapon === 'longsword';
    const blade = [[24, -44], [28, -48], [long ? 39 : 35, long ? -96 : -78], [long ? 35 : 32, long ? -99 : -81], [25, -51]];
    penPoly(pen, blade, penGradient(pen, 24, -99, 39, -44, steel), dark, 1);
    penLine(pen, 28, -51, long ? 36 : 33, long ? -92 : -76, penColor(steel, 1.3), 1);
    penLine(pen, 19, -45, 34, -43, penColor(gold), 3);
    penLine(pen, 25, -43, 25, -34, penColor([ 90, 58, 35]), 4);
  }

  function drawShield(pen, gear) {
    if (!hasGear(gear, 'round') && !hasGear(gear, 'heater') && !hasGear(gear, 'shield')) return;
    const heater = hasGear(gear, 'heater'), metal = [132, 139, 137];
    if (heater) {
      const shape = [[-39, -65], [-17, -65], [-18, -39], [-28, -25], [-38, -39]];
      penPoly(pen, shape, penGradient(pen, -39, -65, -17, -25, metal), [40, 43, 44], 2);
    } else {
      penEllipse(pen, -28, -48, 14, 19, penGradient(pen, -42, -67, -14, -29, metal), [ 40, 43, 44], 2);
    }
    penLine(pen, -28, -61, -28, -33, penColor([190, 157,  90]), 2);
    penEllipse(pen, -28, -48, 4, 4, penColor([190, 157,  90]), [ 60, 55, 42], 1);
  }

  function drawArmor(pen, gear, second) {
    if (hasGear(gear, 'robe')) {
      const robe = [[-18, -68], [18, -68], [25, -8], [12, -3], [4, -10], [-5, -3], [-25, -8]];
      penPoly(pen, robe, penGradient(pen, -20, -68, 22, -5, second), penColor(second, 0.48), 1);
      penLine(pen, -10, -62, -15, -10, penColor(second, 1.25), 1);
      penLine(pen, 9, -62, 15, -10, penColor(second, 0.65), 1);
      return;
    }
    if (hasGear(gear, 'rags')) {
      const rags = [[-18, -67], [18, -67], [21, -37], [13, -31], [8, -38], [2, -30], [-5, -37], [-13, -30], [-21, -38]];
      penPoly(pen, rags, penColor(second, 0.9), penColor(second, 0.45), 1);
      return;
    }
    const armored = ['mail', 'plate', 'scale', 'leather', 'hide'].some(name => hasGear(gear, name));
    if (!armored) return;
    const metal = hasGear(gear, 'leather') || hasGear(gear, 'hide') ? second : [125, 133, 135];
    const cuirass = [[-17, -69], [17, -69], [20, -43], [12, -34], [-13, -34], [-20, -43]];
    penPoly(pen, cuirass, penGradient(pen, -20, -69, 20, -34, metal), penColor(metal, 0.42), 1);
    if (hasGear(gear, 'scale')) {
      for (let y = -62; y < -39; y += 6) {
        for (let x = -13; x <= 13; x += 7) {
          penEllipse(pen, x + (y % 12 ? 2 : 0), y, 3, 2, penColor(metal, 1.15), penColor(metal, 0.55), 0.6);
        }
      }
    } else {
      penLine(pen, 0, -66, 0, -37, penColor(metal, 1.3), 1);
      for (const x of [-12, 12]) {
        penEllipse(pen, x, -59, 1.5, 1.5, penColor([205, 184, 132]));
      }
    }
  }

  function drawHumanoid(pen, fig, main, second) {
    const gear = gearList(fig), like = String(fig.like || '').toLowerCase();
    const leftLeg = [[-16, -38], [-3, -38], [-5, -7], [-10, 0], [-21, 0], [-19, -30]];
    penPoly(pen, leftLeg, penGradient(pen, -20, -38, -4, 0, second), penColor(second, 0.45), 1);
    const rightLeg = [[3, -38], [16, -38], [19, -30], [21, 0], [10, 0], [5, -7]];
    penPoly(pen, rightLeg, penGradient(pen, 4, -38, 20, 0, second), penColor(second, 0.45), 1);
    penEllipse(pen, -13, -2, 9, 4, penColor(second, 0.42));
    penEllipse(pen, 13, -2, 9, 4, penColor(second, 0.42));
    const torso = [[-18, -72], [17, -72], [22, -43], [13, -32], [-14, -32], [-22, -44]];
    penPoly(pen, torso, penGradient(pen, -22, -72, 22, -32, second), penColor(second, 0.42), 1);
    penLine(pen, -18, -64, -29, -39, penColor(second, 0.8), 9);
    penLine(pen, 18, -64, 29, -41, penColor(second, 0.8), 9);
    penEllipse(pen, -29, -37, 5, 6, penGradient(pen, -34, -43, -24, -31, main));
    penEllipse(pen, 29, -39, 5, 6, penGradient(pen, 24, -45, 34, -33, main));
    penEllipse(pen, 0, -84, 12, 14, penGradient(pen, -12, -98, 12, -70, main), penColor(main, 0.45), 1);
    if (like === 'kobold' || like === 'lizard' || like === 'hyena') {
      penPoly(pen, [[-10, -91], [-17, -103], [-4, -96]], penColor(main, 0.85), penColor(main, 0.42), 1);
      penPoly(pen, [[10, -91], [17, -103], [4, -96]], penColor(main, 0.85), penColor(main, 0.42), 1);
      penEllipse(pen, 0, -78, 9, 6, penColor(main, 1.08));
      penEllipse(pen, 0, -80, 2, 1.5, penColor(second, 0.5));
    } else {
      penEllipse(pen, -12, -84, 3, 5, penColor(main, 0.85));
      penEllipse(pen, 12, -84, 3, 5, penColor(main, 0.85));
    }
    const eye = main[0] + main[1] + main[2] < 180 ? [210, 220, 190] : [ 30, 27, 24];
    penEllipse(pen, -5, -86, 2, 1.5, penColor(eye));
    penEllipse(pen, 5, -86, 2, 1.5, penColor(eye));
    if (hasGear(gear, 'hood')) {
      const hood = [[-15, -82], [-13, -98], [0, -105], [13, -98], [15, -82], [9, -91], [-9, -91]];
      penPoly(pen, hood, penColor(second, 0.72), penColor(second, 0.4), 1);
      penEllipse(pen, 0, -85, 9, 10, penColor(main, 0.95));
      penEllipse(pen, -4, -86, 1.5, 1.2, penColor(eye));
      penEllipse(pen, 4, -86, 1.5, 1.2, penColor(eye));
    }
    if (hasGear(gear, 'horned')) {
      penPoly(pen, [[-9, -94], [-20, -108], [-12, -91]], penColor([190, 178, 145]), [ 60, 55, 45], 1);
      penPoly(pen, [[9, -94], [20, -108], [12, -91]], penColor([190, 178, 145]), [ 60, 55, 45], 1);
    }
    if (hasGear(gear, 'crown')) {
      const crown = [[-12, -97], [-12, -108], [-6, -102], [0, -111], [6, -102], [12, -108], [12, -97]];
      penPoly(pen, crown, penColor([218, 176, 70]), [112, 78, 30], 1);
    }
    if (hasGear(gear, 'kettle') || hasGear(gear, 'pot')) {
      penEllipse(pen, 0, -102, 13, 5, penColor([ 80, 82, 80]), [ 40, 42, 42], 1);
      penLine(pen, 12, -103, 20, -103, penColor([ 80, 82, 80]), 3);
    }
    drawArmor(pen, gear, second);
    drawShield(pen, gear);
    drawWeapon(pen, gear);
  }

  function drawQuadruped(pen, fig, main, second) {
    const like = String(fig.like || '').toLowerCase();
    penLine(pen, -29, -48, -48, -62, penColor(second, 0.75), 6);
    penLine(pen, -47, -61, -53, -52, penColor(main, 0.7), 3);
    const legs = [[-23, -34, -28, -2], [-9, -32, -12, 0], [12, -32, 10, 0], [25, -35, 30, -2]];
    for (let i = 0; i < legs.length; i++) {
      const p = legs[i];
      penLine(pen, p[0], p[1], p[2], p[3], penGradient(pen, p[0] - 4, p[1], p[2] + 4, p[3], i % 2 ? second : main), 7);
      penEllipse(pen, p[2], p[3], 6, 3, penColor(second, 0.48));
    }
    penEllipse(pen, -2, -47, 35, 21, penGradient(pen, -35, -68, 31, -26, main), penColor(main, 0.42), 1);
    penEllipse(pen, -5, -38, 25, 10, penColor(second, 0.72));
    penEllipse(pen, 27, -59, 18, 15, penGradient(pen, 12, -74, 43, -44, main), penColor(main, 0.42), 1);
    penEllipse(pen, 40, -54, 12, 8, penColor(main, 1.08));
    penEllipse(pen, 49, -55, 3, 2, penColor(second, 0.45));
    if (like === 'frog' || like === 'toad') {
      penEllipse(pen, 18, -75, 8, 7, penColor(main, 1.1));
      penEllipse(pen, 35, -75, 8, 7, penColor(main, 1.1));
      penEllipse(pen, 18, -76, 2, 2, penColor([218, 196,  90]));
      penEllipse(pen, 35, -76, 2, 2, penColor([218, 196,  90]));
    } else {
      penPoly(pen, [[17, -69], [15, -86], [27, -73]], penColor(second, 0.8), penColor(main, 0.4), 1);
      penPoly(pen, [[32, -71], [39, -85], [42, -67]], penColor(second, 0.8), penColor(main, 0.4), 1);
      penEllipse(pen, 34, -62, 2.5, 2, penColor([225, 194,  90]));
    }
    penLine(pen, 8, -64, 19, -67, penColor(second, 0.65), 3);
    for (let i = 0; i < 5; i++) {
      penLine(pen, -23 + i * 10, -61, -19 + i * 10, -52, penColor(second, 0.55), 1);
    }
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
    pen.strokeStyle = penColor(main, 0.65);
    pen.lineWidth = worm ? 13 : 16;
    pen.lineCap = 'round';
    pen.beginPath();
    pen.moveTo(-42, -8);
    pen.bezierCurveTo(-20, -42, 22, -5, 30, - 40);
    pen.bezierCurveTo(36, -67, 4, - 70, 14, -88);
    pen.stroke();
    pen.strokeStyle = penColor(main, 1.18);
    pen.lineWidth = worm ? 5 : 6;
    pen.beginPath();
    pen.moveTo(-40, -10);
    pen.bezierCurveTo(-18, -39, 20, -7, 28, - 40);
    pen.bezierCurveTo(33, -64, 7, -68, 14, -86);
    pen.stroke();
    penEllipse(pen, 15, -89, worm ? 10 : 13, worm ? 9 : 11, penGradient(pen, 3, -100, 27, -78, main), penColor(main, 0.4), 1);
    penEllipse(pen, 10, -92, 2, 2, penColor([225, 205, 130]));
    penEllipse(pen, 20, -92, 2, 2, penColor([225, 205, 130]));
    if (!worm) {
      penLine(pen, 22, -84, 34, -80, penColor(second), 2);
      penLine(pen, 34, -80, 39, -84, penColor([190,  70,  60]), 1);
      penLine(pen, 34, -80, 39, -76, penColor([190,  70,  60]), 1);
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

  function figure(pen, fig, x, y, tall) {
    if (!pen || !fig || !isFinite(tall) || tall <= 0 || !isFinite(x) || !isFinite(y)) return;
    const colors = fig.colors || {}, main = rgb(colors.main, [138, 116,  90]), second = rgb(colors.second, [ 70, 58, 46]);
    const shape = String(fig.shape || 'humanoid').toLowerCase();
    pen.save();
    pen.translate(x, y);
    pen.scale(tall / 100, tall / 100);
    pen.lineJoin = 'round';
    pen.lineCap = 'round';
    const customObject = shape === 'object' && ['chest', 'stairs', 'fountain'].includes(fig.kind);
    if (fig.shadow !== false && !customObject) penEllipse(pen, 0, 2, 30, 5, 'rgba(0,0,0,.25)');
    if (shape === 'humanoid' || shape === 'human' || shape === 'two legs' || shape === 'twolegs') drawHumanoid(pen, fig, main, second);
    else if (shape === 'quadruped' || shape === 'animal' || shape === 'four legs' || shape === 'fourlegs') {
      drawQuadruped(pen, fig, main, second);
    }
    else if (shape === 'spider') drawManyLegs(pen, fig, main, second, true);
    else if (shape === 'centipede' || shape === 'many legs' || shape === 'manylegs') drawManyLegs(pen, fig, main, second, false);
    else if (shape === 'insect' || shape === 'beetle') drawInsect(pen, fig, main, second);
    else if (shape === 'bird' || shape === 'wings') drawBird(pen, fig, main, second);
    else if (shape === 'serpent' || shape === 'snake' || shape === 'worm') drawSerpent(pen, fig, main, second, shape === 'worm');
    else if (shape === 'blob' || shape === 'ball') drawBlob(pen, fig, main, second);
    else if (shape === 'cube') drawCube(pen, fig, main, second);
    else if (shape === 'orb') drawOrb(pen, fig, main, second);
    else if (shape === 'plant') drawPlant(pen, fig, main, second);
    else if (shape === 'hydra') drawHydra(pen, fig, main, second);
    else if (shape === 'dragon') drawDragon(pen, fig, main, second);
    else if (shape === 'elemental') drawElemental(pen, fig, main, second);
    else if (shape === 'object') drawObject(pen, fig, main, second);
    else drawHumanoid(pen, fig, main, second);
    pen.restore();
  }

  return { draw, figure };
})();
