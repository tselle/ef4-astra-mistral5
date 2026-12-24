'use strict';

const TitleArt = (() => {
  const WIDTH = 1800;
  const HEIGHT = 1100;
  let canvas = null;
  let pen = null;

  function shade(hex, alpha = 1) {
    const value = parseInt(hex.slice(1), 16);
    const red = (value >> 16) & 255;
    const green = (value >> 8) & 255;
    const blue = value & 255;
    return 'rgba(' + red + ',' + green + ',' + blue + ',' + alpha + ')';
  }

  /* Coordinate hashes keep the painting independent of the game's dice. */
  function hash(x, y, seed) {
    let n = Math.imul((x | 0) + 0x9e3779b9, 0x85ebca6b);
    n ^= Math.imul((y | 0) + 0x632be5ab, 0xc2b2ae35);
    n ^= Math.imul((seed | 0) + 0x165667b1, 0x27d4eb2f);
    n ^= n >>> 15;
    n = Math.imul(n, 0x2c1b3c6d);
    n ^= n >>> 12;
    return (n >>> 0) / 4294967296;
  }

  function noise(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy, seed);
    const b = hash(ix + 1, iy, seed);
    const c = hash(ix, iy + 1, seed);
    const d = hash(ix + 1, iy + 1, seed);
    const top = a + (b - a) * sx;
    const bottom = c + (d - c) * sx;
    return top + (bottom - top) * sy;
  }

  function fbm(x, y, seed) {
    let total = 0;
    let amplitude = 0.55;
    let frequency = 1;
    for (let i = 0; i < 4; i++) {
      total += noise(x * frequency, y * frequency, seed + i * 31) * amplitude;
      frequency *= 2.03;
      amplitude *= 0.48;
    }
    return total;
  }

  function line(x1, y1, x2, y2, color, width) {
    pen.strokeStyle = color;
    pen.lineWidth = width;
    pen.beginPath();
    pen.moveTo(x1, y1);
    pen.lineTo(x2, y2);
    pen.stroke();
  }

  function polyline(points, color, width) {
    if (!points.length) return;
    pen.strokeStyle = color;
    pen.lineWidth = width;
    pen.beginPath();
    pen.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) pen.lineTo(points[i][0], points[i][1]);
    pen.stroke();
  }

  function ridgeY(x, base, amplitude, seed) {
    const broad = fbm(x * 0.003, seed * 0.13, seed);
    const sharp = 1 - Math.abs(noise(x * 0.009, 3.7, seed + 17) * 2 - 1);
    const fine = noise(x * 0.055, 8.2, seed + 41) - 0.5;
    return base - amplitude * (0.12 + broad * 0.48 + sharp * 0.4) + fine * amplitude * 0.18;
  }

  function groundY(x) {
    return 724 + (noise(x * 0.004, 4.2, 707) - 0.5) * 76 + (noise(x * 0.017, 8.1, 708) - 0.5) * 24;
  }

  function paintSky() {
    const sky = pen.createLinearGradient(0, 0, WIDTH, 0);
    pen.fillStyle = sky;
    sky.addColorStop(0, '#070e1b');
    sky.addColorStop(0.28, '#101b2d');
    sky.addColorStop(0.5, '#283148');
    sky.addColorStop(0.62, '#4b4054');
    sky.addColorStop(0.74, '#b96558');
    sky.addColorStop(0.87, '#eda071');
    sky.addColorStop(1, '#ffd19a');
    pen.fillRect(0, 0, WIDTH, HEIGHT);
    const shadeSky = pen.createLinearGradient(0, 0, 0, HEIGHT);
    pen.fillStyle = shadeSky;
    shadeSky.addColorStop(0, 'rgba(3,8,18,.76)');
    shadeSky.addColorStop(0.36, 'rgba(5,10,20,.28)');
    shadeSky.addColorStop(0.64, 'rgba(20,20,30,0)');
    shadeSky.addColorStop(1, 'rgba(6,12,20,.34)');
    pen.fillRect(0, 0, WIDTH, HEIGHT);
    const horizon = pen.createRadialGradient(1420, 350, 30, 1420, 350, 850);
    horizon.addColorStop(0, 'rgba(255,184,123,.34)');
    horizon.addColorStop(0.42, 'rgba(238,132,94,.13)');
    horizon.addColorStop(1, 'rgba(238,132,94,0)');
    pen.fillStyle = horizon;
    pen.fillRect(0, 0, WIDTH, HEIGHT);
    for (let i = 0; i < 380; i++) {
      const x = hash(i, 1, 80) * WIDTH;
      const y = hash(i, 2, 80) * 650;
      const length = 18 + hash(i, 3, 80) * 125;
      const warm = x > 1080;
      const color = warm ? shade('#f4b18a', 0.035 + hash(i, 4, 80) * 0.07) : shade('#8290a5', 0.025 + hash(i, 4, 80) * 0.05);
      pen.strokeStyle = color;
      pen.lineWidth = 0.45 + hash(i, 5, 80) * 1.2;
      pen.beginPath();
      pen.moveTo(x, y);
      pen.bezierCurveTo(x + length * 0.3, y - 4, x + length * 0.7, y + 5, x + length, y + (hash(i, 6, 80) - 0.5) * 8);
      pen.stroke();
    }
  }

  function paintStars() {
    pen.save();
    pen.globalCompositeOperation = 'screen';
    for (let i = 0; i < 230; i++) {
      const x = hash(i, 1, 301) * WIDTH;
      const y = hash(i, 2, 301) * 535;
      const fade = Math.max(0, 1 - x / 1530);
      const quiet = x > 560 && x < 1240 && y > 210 ? 0.35 : 1;
      const alpha = (0.12 + hash(i, 3, 301) * 0.58) * fade * quiet;
      if (alpha < 0.045) continue;
      const size = 0.55 + hash(i, 4, 301) * 1.65;
      pen.fillStyle = shade(i % 5 === 0 ? '#f4dfbd' : '#d5e2eb', alpha);
      pen.beginPath();
      pen.arc(x, y, size, 0, Math.PI * 2);
      pen.fill();
      if (i % 17 === 0) {
        line(x - size * 3.5, y, x + size * 3.5, y, shade('#e7edf0', alpha * 0.55), 0.65);
        line(x, y - size * 3, x, y + size * 3, shade('#e7edf0', alpha * 0.45), 0.65);
      }
    }
    pen.restore();
  }

  function paintSun() {
    const x = 1390;
    const y = 270;
    const glow = pen.createRadialGradient(x, y, 8, x, y, 475);
    glow.addColorStop(0, 'rgba(255,246,207,.88)');
    glow.addColorStop(0.12, 'rgba(255,221,163,.53)');
    glow.addColorStop(0.35, 'rgba(255,177,115,.22)');
    glow.addColorStop(0.7, 'rgba(238,121,86,.07)');
    glow.addColorStop(1, 'rgba(238,121,86,0)');
    pen.fillStyle = glow;
    pen.fillRect(850, 0, 950, 800);
    pen.save();
    pen.globalCompositeOperation = 'screen';
    for (let i = 0; i < 72; i++) {
      const angle = hash(i, 1, 401) * Math.PI * 2;
      const inner = 69 + hash(i, 2, 401) * 25;
      const outer = inner + 25 + hash(i, 3, 401) * 155;
      const alpha = 0.025 + hash(i, 4, 401) * 0.09;
      const x1 = x + Math.cos(angle) * inner;
      const y1 = y + Math.sin(angle) * inner;
      const x2 = x + Math.cos(angle) * outer;
      const y2 = y + Math.sin(angle) * outer;
      line(x1, y1, x2, y2, shade('#ffe4b0', alpha), 0.6 + hash(i, 5, 401));
    }
    pen.restore();
    pen.beginPath();
    for (let i = 0; i <= 160; i++) {
      const angle = i / 160 * Math.PI * 2;
      const radius = 59 + (noise(i * 0.23, 4, 402) - 0.5) * 10;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      if (i === 0) pen.moveTo(px, py);
      else pen.lineTo(px, py);
    }
    pen.closePath();
    const disc = pen.createRadialGradient(x - 18, y - 22, 4, x, y, 76);
    disc.addColorStop(0, '#fffbe4');
    disc.addColorStop(0.48, '#fff0c5');
    disc.addColorStop(0.82, '#f7d49c');
    disc.addColorStop(1, '#e9a877');
    pen.fillStyle = disc;
    pen.fill();
    pen.strokeStyle = 'rgba(255,246,211,.65)';
    pen.lineWidth = 2;
    pen.stroke();
    for (let i = 0; i < 34; i++) {
      const angle = hash(i, 1, 403) * Math.PI * 2;
      const radius = 57 + hash(i, 2, 403) * 8;
      const px = x + Math.cos(angle) * radius;
      const py = y + Math.sin(angle) * radius;
      const ray = 3 + hash(i, 3, 403) * 8;
      const x2 = px + Math.cos(angle) * ray;
      const y2 = py + Math.sin(angle) * ray;
      const alpha = 0.18 + hash(i, 4, 403) * 0.28;
      line(px, py, x2, y2, shade('#fff6d7', alpha), 0.8);
    }
  }

  function cloud(x, y, length, thickness, seed, warmth, alpha) {
    const top = [];
    const bottom = [];
    const steps = 20;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = x + length * t;
      const rag = noise(t * 5.3, seed * 0.17, seed) - 0.5;
      const taper = Math.sin(Math.PI * t);
      top.push([px, y - thickness * (0.22 + taper * 0.68) + rag * thickness * 0.85]);
      bottom.push([px, y + thickness * (0.12 + taper * 0.38) + rag * thickness * 0.48]);
    }
    pen.save();
    pen.globalAlpha = alpha;
    pen.beginPath();
    pen.moveTo(top[0][0], top[0][1]);
    for (let i = 1; i < top.length; i++) pen.lineTo(top[i][0], top[i][1]);
    for (let i = bottom.length - 1; i >= 0; i--) pen.lineTo(bottom[i][0], bottom[i][1]);
    pen.closePath();
    const color = pen.createLinearGradient(x, y - thickness, x, y + thickness);
    if (warmth > 0.45) {
      color.addColorStop(0, shade('#6e4857', 0.18));
      color.addColorStop(0.48, shade('#c77769', 0.5));
      color.addColorStop(1, shade('#f2b18b', 0.12));
    } else {
      color.addColorStop(0, shade('#111c30', 0.42));
      color.addColorStop(0.5, shade('#4c5367', 0.42));
      color.addColorStop(1, shade('#8a7180', 0.08));
    }
    pen.fillStyle = color;
    pen.fill();
    pen.clip();
    for (let i = 0; i < 16; i++) {
      const sx = x + hash(i, seed, 2) * length * 0.86;
      const sy = y - thickness * 0.45 + hash(i, seed, 3) * thickness;
      const len = length * (0.08 + hash(i, seed, 4) * 0.24);
      const light = hash(i, seed, 5) > 0.48;
      const baseColor = light && warmth > 0.45 ? '#ffd0a0' : light ? '#a2a4b1' : '#111827';
      pen.strokeStyle = shade(baseColor, 0.12 + hash(i, seed, 6) * 0.2);
      pen.lineWidth = 0.5 + hash(i, seed, 7) * 2.2;
      pen.beginPath();
      pen.moveTo(sx, sy);
      pen.bezierCurveTo(sx + len * 0.3, sy - 5, sx + len * 0.7, sy + 6, sx + len, sy + (hash(i, seed, 8) - 0.5) * 10);
      pen.stroke();
    }
    pen.restore();
  }

  function paintClouds() {
    for (let i = 0; i < 31; i++) {
      const x = -180 + hash(i, 1, 601) * 1990;
      const y = 75 + hash(i, 2, 601) * 405;
      const length = 230 + hash(i, 3, 601) * 680;
      const thickness = 12 + hash(i, 4, 601) * 43;
      const warmth = Math.max(0, Math.min(1, (x + length * 0.5 - 650) / 900));
      const quiet = x + length * 0.5 > 560 && x + length * 0.5 < 1240 ? 0.62 : 1;
      cloud(x, y, length, thickness, 610 + i * 7, warmth, (0.2 + hash(i, 5, 601) * 0.28) * quiet);
    }
    pen.save();
    for (let i = 0; i < 68; i++) {
      const x = -100 + hash(i, 1, 701) * 1900;
      const y = 105 + hash(i, 2, 701) * 430;
      const length = 100 + hash(i, 3, 701) * 360;
      const warm = x > 1050;
      const alpha = (0.045 + hash(i, 4, 701) * 0.12) * (x > 560 && x < 1240 ? 0.55 : 1);
      pen.strokeStyle = shade(warm ? '#ffd0a0' : '#8997aa', alpha);
      pen.lineWidth = 0.6 + hash(i, 5, 701) * 3.4;
      pen.beginPath();
      pen.moveTo(x, y);
      pen.bezierCurveTo(x + length * 0.25, y - 14, x + length * 0.62, y + 12, x + length, y + (hash(i, 6, 701) - 0.5) * 22);
      pen.stroke();
    }
    pen.restore();
  }

  function pine(x, base, height, color, seed, detail) {
    const levels = detail > 0 ? Math.max(10, Math.floor(height / 24)) : 6;
    const right = [];
    const left = [];
    const lean = (hash(seed, 2, 811) - 0.5) * height * 0.035;
    pen.save();
    pen.fillStyle = color;
    pen.beginPath();
    pen.moveTo(x + lean, base - height);
    for (let i = 0; i <= levels; i++) {
      const t = i / levels;
      const y = base - height + t * height * 0.94;
      const spread = height * (0.018 + 0.18 * Math.pow(t, 0.82)) * (0.72 + hash(i, seed, 12) * 0.55);
      const drop = height / levels * (0.18 + hash(i, seed, 13) * 0.35);
      const center = x + lean * (1 - t);
      right.push([center + spread, y + drop]);
      right.push([center + spread * 0.25, y + drop + height / levels * 0.35]);
      left.push([center - spread, y + drop]);
      left.push([center - spread * 0.25, y + drop + height / levels * 0.35]);
    }
    for (let i = 0; i < right.length; i++) pen.lineTo(right[i][0], right[i][1]);
    pen.lineTo(x + height * 0.012, base);
    pen.lineTo(x - height * 0.012, base);
    for (let i = left.length - 1; i >= 0; i--) pen.lineTo(left[i][0], left[i][1]);
    pen.closePath();
    pen.fill();
    if (detail > 0) {
      pen.save();
      pen.clip();
      for (let i = 1; i < levels; i++) {
        const t = i / levels;
        const y = base - height + t * height * 0.9;
        const spread = height * (0.018 + 0.18 * Math.pow(t, 0.82));
        const center = x + lean * (1 - t);
        const branchColor = shade(detail > 1 ? '#34404a' : '#26343e', 0.2 + hash(i, seed, 21) * 0.22);
        line(center, y - height * 0.025, center - spread, y + height / levels * 0.4, branchColor, 0.65 + hash(i, seed, 22) * 1.2);
        line(center, y - height * 0.025, center + spread, y + height / levels * 0.4, branchColor, 0.65 + hash(i, seed, 23) * 1.2);
      }
      pen.restore();
      const needles = Math.floor(height / 9);
      for (let i = 0; i < needles; i++) {
        const t = 0.12 + hash(i, seed, 31) * 0.82;
        const side = hash(i, seed, 32) > 0.5 ? 1 : -1;
        const y = base - height + t * height * 0.91;
        const spread = height * (0.018 + 0.18 * Math.pow(t, 0.82)) * (0.75 + hash(i, seed, 33) * 0.45);
        const px = x + lean * (1 - t) + side * spread;
        const length = 3 + hash(i, seed, 34) * height * 0.018;
        line(px, y, px + side * length, y + length * (0.25 + hash(i, seed, 35) * 0.65), color, 0.55 + hash(i, seed, 36) * 1.25);
      }
    }
    line(x, base, x + lean, base - height, shade('#03070c', 0.7), Math.max(0.7, height * 0.009));
    pen.restore();
  }

  function pineRidge(base, amplitude, seed, color, alpha, count, size) {
    pen.save();
    pen.globalAlpha = alpha;
    for (let i = 0; i < count; i++) {
      const x = (i + hash(i, seed, 71) * 0.85) / count * WIDTH;
      const y = ridgeY(x, base, amplitude, seed) + 8 + hash(i, seed, 72) * 18;
      const height = size * (0.35 + hash(i, seed, 73) * 1.15);
      pine(x, y, height, color, seed + i * 13, 0);
    }
    pen.restore();
  }

  function paintMountain(base, amplitude, seed, topColor, bottomColor, alpha, trees) {
    const points = [];
    for (let x = -40; x <= WIDTH + 40; x += 16) points.push([x, ridgeY(x, base, amplitude, seed)]);
    pen.save();
    pen.globalAlpha = alpha;
    pen.beginPath();
    pen.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) pen.lineTo(points[i][0], points[i][1]);
    pen.lineTo(WIDTH + 40, HEIGHT);
    pen.lineTo(-40, HEIGHT);
    pen.closePath();
    const color = pen.createLinearGradient(0, base - amplitude, 0, HEIGHT);
    color.addColorStop(0, topColor);
    color.addColorStop(0.55, bottomColor);
    color.addColorStop(1, shade('#101b28', 0.94));
    pen.fillStyle = color;
    pen.fill();
    pen.save();
    pen.clip();
    for (let i = 0; i < 125; i++) {
      const point = points[Math.floor(hash(i, seed, 81) * (points.length - 1))];
      const length = 30 + hash(i, seed, 82) * 190;
      const dx = (hash(i, seed, 83) - 0.5) * 115;
      const light = hash(i, seed, 84) > 0.55;
      const facetColor = light ? '#a0a7b2' : '#07111e';
      const facetAlpha = 0.08 + hash(i, seed, 85) * 0.14;
      const facetWidth = 0.55 + hash(i, seed, 86) * 1.8;
      line(point[0], point[1], point[0] + dx, point[1] + length, shade(facetColor, facetAlpha), facetWidth);
    }
    pen.restore();
    polyline(points, shade('#a0a7b2', 0.16), 1.1);
    for (let i = 2; i < points.length; i += 3) {
      const point = points[i];
      const x2 = point[0] + (hash(i, seed, 87) - 0.5) * 28;
      const y2 = point[1] + 8 + hash(i, seed, 88) * 28;
      line(point[0], point[1], x2, y2, shade('#c0b4b0', 0.09), 0.7);
    }
    pen.restore();
    if (trees) pineRidge(base, amplitude, seed, trees[0], trees[1], trees[2], trees[3]);
  }

  function mist(y, seed, alpha) {
    pen.save();
    for (let i = 0; i < 52; i++) {
      const x = -120 + hash(i, seed, 91) * 1950;
      const py = y + (hash(i, seed, 92) - 0.5) * 100;
      const length = 130 + hash(i, seed, 93) * 420;
      const color = shade(i % 3 === 0 ? '#d0c1ad' : '#8999a4', alpha * (0.3 + hash(i, seed, 94) * 0.7));
      pen.strokeStyle = color;
      pen.lineWidth = 1 + hash(i, seed, 95) * 8;
      pen.beginPath();
      pen.moveTo(x, py);
      pen.bezierCurveTo(x + length * 0.25, py - 13, x + length * 0.65, py + 15, x + length, py + (hash(i, seed, 96) - 0.5) * 22);
      pen.stroke();
    }
    pen.restore();
  }

  function paintValley() {
    pen.beginPath();
    pen.moveTo(-30, groundY(-30));
    for (let x = 0; x <= WIDTH + 30; x += 24) pen.lineTo(x, groundY(x));
    pen.lineTo(WIDTH + 30, HEIGHT);
    pen.lineTo(-30, HEIGHT);
    pen.closePath();
    const ground = pen.createLinearGradient(0, 650, 0, HEIGHT);
    ground.addColorStop(0, '#29404a');
    ground.addColorStop(0.35, '#182e38');
    ground.addColorStop(0.72, '#0e1d27');
    ground.addColorStop(1, '#08121a');
    pen.fillStyle = ground;
    pen.fill();
    pen.save();
    for (let i = 0; i < 22; i++) {
      const x = hash(i, 1, 720) * WIDTH;
      const y = 735 + hash(i, 2, 720) * 300;
      const length = 180 + hash(i, 3, 720) * 480;
      pen.strokeStyle = shade(i % 2 ? '#597071' : '#07131d', 0.06 + hash(i, 4, 720) * 0.1);
      pen.lineWidth = 8 + hash(i, 5, 720) * 28;
      pen.beginPath();
      pen.moveTo(x, y);
      pen.bezierCurveTo(x + length * 0.3, y - 25, x + length * 0.7, y + 30, x + length, y + 10);
      pen.stroke();
    }
    for (let i = 0; i < 720; i++) {
      const x = hash(i, 1, 721) * WIDTH;
      const top = groundY(x);
      const y = top + hash(i, 2, 721) * Math.max(1, HEIGHT - top);
      const length = 4 + hash(i, 3, 721) * 30;
      const light = hash(i, 4, 721) > 0.58;
      const groundColor = light ? '#718078' : '#030b12';
      const groundAlpha = 0.05 + hash(i, 6, 721) * 0.14;
      const groundWidth = 0.45 + hash(i, 7, 721) * 1.2;
      const y2 = y + (hash(i, 5, 721) - 0.5) * 9;
      line(x, y, x + length, y2, shade(groundColor, groundAlpha), groundWidth);
    }
    pen.restore();
  }

  function riverSamples() {
    const controls = [
      [1435, 690], [1350, 730], [1250, 770], [1150, 820], [1040, 875],
      [920, 930], [790, 995], [665, 1070], [590, 1130]
    ];
    const samples = [];
    for (let i = 0; i < controls.length - 1; i++) {
      const p0 = controls[Math.max(0, i - 1)];
      const p1 = controls[i];
      const p2 = controls[i + 1];
      const p3 = controls[Math.min(controls.length - 1, i + 2)];
      for (let j = 0; j < 24; j++) {
        const t = j / 24;
        const t2 = t * t;
        const t3 = t2 * t;
        const xA = 2 * p1[0] + (-p0[0] + p2[0]) * t;
        const xB = (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2;
        const xC = (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3;
        const yA = 2 * p1[1] + (-p0[1] + p2[1]) * t;
        const yB = (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2;
        const yC = (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3;
        const x = 0.5 * (xA + xB + xC);
        const y = 0.5 * (yA + yB + yC);
        samples.push({ x: x, y: y, t: (i + t) / (controls.length - 1) });
      }
    }
    const last = controls[controls.length - 1];
    samples.push({ x: last[0], y: last[1], t: 1 });
    return samples;
  }

  function riverWidth(t) {
    return 9 + Math.pow(t, 1.35) * 88;
  }

  function ribbonPoints(samples, extra) {
    const left = [];
    const right = [];
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      const before = samples[Math.max(0, i - 1)];
      const after = samples[Math.min(samples.length - 1, i + 1)];
      const dx = after.x - before.x;
      const dy = after.y - before.y;
      const length = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / length;
      const ny = dx / length;
      const width = Math.max(3, riverWidth(p.t) + extra) * (0.82 + noise(i * 0.37, 2, 901) * 0.35);
      const skew = (noise(i * 0.21, 5, 902) - 0.5) * width * 0.18;
      left.push([p.x + nx * (width * 0.5 + skew), p.y + ny * (width * 0.5 + skew)]);
      right.push([p.x - nx * (width * 0.5 - skew), p.y - ny * (width * 0.5 - skew)]);
    }
    return { left: left, right: right };
  }

  function traceRibbon(points) {
    pen.beginPath();
    pen.moveTo(points.left[0][0], points.left[0][1]);
    for (let i = 1; i < points.left.length; i++) pen.lineTo(points.left[i][0], points.left[i][1]);
    for (let i = points.right.length - 1; i >= 0; i--) pen.lineTo(points.right[i][0], points.right[i][1]);
    pen.closePath();
  }

  function paintRiver() {
    const samples = riverSamples();
    traceRibbon(ribbonPoints(samples, 22));
    pen.fillStyle = '#07131b';
    pen.fill();
    traceRibbon(ribbonPoints(samples, 0));
    const water = pen.createLinearGradient(1435, 690, 590, 1130);
    water.addColorStop(0, '#b08a72');
    water.addColorStop(0.22, '#53616a');
    water.addColorStop(0.58, '#263f50');
    water.addColorStop(1, '#102b3b');
    pen.fillStyle = water;
    pen.fill();
    const banks = ribbonPoints(samples, 0);
    polyline(banks.left, shade('#81908c', 0.24), 2.2);
    polyline(banks.right, shade('#03101a', 0.72), 4);
    pen.save();
    pen.globalCompositeOperation = 'screen';
    for (let i = 4; i < samples.length - 2; i += 2) {
      const p = samples[i];
      const before = samples[i - 1];
      const after = samples[i + 1];
      const dx = after.x - before.x;
      const dy = after.y - before.y;
      const length = Math.max(1, Math.hypot(dx, dy));
      const nx = -dy / length;
      const ny = dx / length;
      const width = riverWidth(p.t);
      for (let j = 0; j < 3; j++) {
        const offset = (hash(i, j, 1001) - 0.5) * width * 0.68;
        const gx = p.x + nx * offset;
        const gy = p.y + ny * offset;
        const glint = 3 + hash(i, j, 1002) * (10 + p.t * 24);
        const warm = p.t < 0.42;
        const alpha = (0.12 + hash(i, j, 1003) * 0.36) * (p.t < 0.5 ? 0.85 : 0.58);
        const glintColor = warm ? '#ffd29a' : '#b8d0d1';
        const glintWidth = 0.7 + hash(i, j, 1004) * 1.8;
        line(gx - glint * 0.5, gy + 1.5, gx + glint * 0.5, gy - 1.5, shade(glintColor, alpha), glintWidth);
      }
    }
    pen.restore();
    for (let i = 12; i < samples.length - 5; i += 13) {
      const p = samples[i];
      const side = i % 2 ? 1 : -1;
      const width = riverWidth(p.t);
      rock(p.x + side * width * 0.62, p.y + 5, 12 + hash(i, 1, 1010) * 24, 7 + hash(i, 2, 1010) * 14, 1020 + i);
    }
  }

  function traceJagged(points, seed) {
    pen.beginPath();
    pen.moveTo(points[0][0], points[0][1]);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const steps = Math.max(1, Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / 34));
      for (let j = 1; j <= steps; j++) {
        const t = j / steps;
        const jitter = (hash(i * 31 + j, seed, 1101) - 0.5) * 18;
        pen.lineTo(a[0] + (b[0] - a[0]) * t + jitter, a[1] + (b[1] - a[1]) * t + jitter * 0.35);
      }
    }
    pen.closePath();
  }

  function formation(points, seed, topColor, bottomColor) {
    let minX = WIDTH;
    let maxX = 0;
    let minY = HEIGHT;
    let maxY = 0;
    for (const point of points) {
      minX = Math.min(minX, point[0]);
      maxX = Math.max(maxX, point[0]);
      minY = Math.min(minY, point[1]);
      maxY = Math.max(maxY, point[1]);
    }
    pen.save();
    traceJagged(points, seed);
    const color = pen.createLinearGradient(minX, minY, maxX, maxY);
    color.addColorStop(0, topColor);
    color.addColorStop(0.55, bottomColor);
    color.addColorStop(1, '#050a11');
    pen.fillStyle = color;
    pen.fill();
    pen.save();
    traceJagged(points, seed);
    pen.clip();
    for (let i = 0; i < 105; i++) {
      const x = minX + hash(i, seed, 1102) * (maxX - minX);
      const y = minY + hash(i, seed, 1103) * (maxY - minY);
      const length = 18 + hash(i, seed, 1104) * 150;
      const light = hash(i, seed, 1105) > 0.62;
      const x2 = x + length * (0.3 + hash(i, seed, 1106) * 0.7);
      const y2 = y + length * (hash(i, seed, 1107) - 0.35);
      const rockColor = light ? '#8b7569' : '#02070d';
      const rockAlpha = 0.08 + hash(i, seed, 1108) * 0.2;
      const rockWidth = 0.55 + hash(i, seed, 1109) * 2.4;
      line(x, y, x2, y2, shade(rockColor, rockAlpha), rockWidth);
    }
    for (let i = 0; i < 24; i++) {
      const x = minX + hash(i, seed, 1110) * (maxX - minX);
      const y = minY + hash(i, seed, 1111) * (maxY - minY);
      pen.strokeStyle = shade('#02070c', 0.35);
      pen.lineWidth = 1 + hash(i, seed, 1112) * 2;
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x + (hash(i, seed, 1113) - 0.5) * 35, y + 25 + hash(i, seed, 1114) * 70);
      pen.lineTo(x + (hash(i, seed, 1115) - 0.5) * 55, y + 65 + hash(i, seed, 1116) * 90);
      pen.stroke();
    }
    pen.restore();
    traceJagged(points, seed);
    pen.strokeStyle = shade('#02070c', 0.8);
    pen.lineWidth = 3;
    pen.stroke();
    pen.restore();
  }

  function paintLeftSlope() {
    formation([
      [-50, 1100], [-50, 790], [50, 760], [130, 820], [220, 790], [300, 870],
      [390, 900], [470, 1010], [540, 1100]
    ], 1201, '#26333b', '#0a131c');
  }

  function paintCrag() {
    formation([
      [1110, 1100], [1140, 980], [1180, 900], [1210, 820], [1260, 760], [1300, 700],
      [1350, 650], [1410, 610], [1460, 625], [1510, 590], [1570, 635], [1630, 660],
      [1680, 720], [1740, 745], [1810, 790], [1810, 1100]
    ], 1202, '#35404a', '#0a111a');
    pen.save();
    for (let i = 0; i < 42; i++) {
      const t = i / 42;
      const x = 1410 + t * 390;
      const y = 615 + t * 190 + (hash(i, 1, 1203) - 0.5) * 25;
      const x2 = x + 15 + hash(i, 2, 1203) * 45;
      const y2 = y + 8 + hash(i, 3, 1203) * 30;
      const rimAlpha = 0.08 + hash(i, 4, 1203) * 0.22;
      const rimWidth = 0.8 + hash(i, 5, 1203) * 1.8;
      line(x, y, x2, y2, shade('#e0a078', rimAlpha), rimWidth);
    }
    pen.restore();
  }

  function masonry(x, y, width, height, seed, count) {
    const courses = Math.max(3, Math.floor(height / 24));
    for (let i = 0; i < courses; i++) {
      const py = y + (i + 0.5) / courses * height;
      pen.strokeStyle = shade('#03070d', 0.46);
      pen.lineWidth = 1;
      pen.beginPath();
      pen.moveTo(x - width * 0.65, py);
      pen.quadraticCurveTo(x, py + (hash(i, seed, 1301) - 0.5) * 5, x + width * 0.65, py + (hash(i, seed, 1302) - 0.5) * 4);
      pen.stroke();
      line(x - width * 0.6, py + 1.5, x + width * 0.6, py + 1.5, shade('#a27763', 0.08), 0.65);
    }
    for (let i = 0; i < count; i++) {
      const px = x - width * 0.6 + hash(i, seed, 1303) * width * 1.2;
      const py = y + hash(i, seed, 1304) * height;
      const length = 3 + hash(i, seed, 1305) * width * 0.15;
      const light = hash(i, seed, 1306) > 0.7;
      const stoneColor = light ? '#b58a70' : '#02070d';
      const stoneAlpha = 0.1 + hash(i, seed, 1308) * 0.2;
      const stoneWidth = 0.55 + hash(i, seed, 1309) * 1.1;
      const y2 = py + (hash(i, seed, 1307) - 0.5) * 4;
      line(px, py, px + length, y2, shade(stoneColor, stoneAlpha), stoneWidth);
    }
  }

  function crenels(x, top, width, seed) {
    const count = Math.max(3, Math.floor(width / 24));
    for (let i = 0; i < count; i++) {
      const px = x - width / 2 + (i + 0.12) * width / count;
      const mw = width / count * (0.45 + hash(i, seed, 1401) * 0.18);
      const mh = 9 + hash(i, seed, 1402) * 10;
      pen.beginPath();
      pen.moveTo(px, top + 5);
      pen.lineTo(px + hash(i, seed, 1403) * 2, top - mh);
      pen.lineTo(px + mw, top - mh + (hash(i, seed, 1404) - 0.5) * 3);
      pen.lineTo(px + mw, top + 5);
      pen.closePath();
      pen.fillStyle = '#111824';
      pen.fill();
      pen.strokeStyle = 'rgba(202,133,91,.22)';
      pen.lineWidth = 1;
      pen.stroke();
    }
  }

  function traceWall(left, right, base, top, seed) {
    pen.beginPath();
    pen.moveTo(left, base);
    pen.lineTo(left + 2, top + 8);
    for (let x = left + 20; x < right; x += 32) pen.lineTo(x, top + (hash(x, seed, 1501) - 0.5) * 8);
    pen.lineTo(right, top + 5);
    pen.lineTo(right, base);
    pen.closePath();
  }

  function wall(left, right, base, top, seed) {
    const width = right - left;
    const center = (left + right) / 2;
    pen.save();
    traceWall(left, right, base, top, seed);
    const color = pen.createLinearGradient(0, top, 0, base);
    color.addColorStop(0, '#252733');
    color.addColorStop(0.5, '#151c28');
    color.addColorStop(1, '#080e17');
    pen.fillStyle = color;
    pen.fill();
    pen.save();
    traceWall(left, right, base, top, seed);
    pen.clip();
    masonry(center, top, width, base - top, seed, 90);
    pen.restore();
    traceWall(left, right, base, top, seed);
    pen.strokeStyle = '#070c14';
    pen.lineWidth = 3;
    pen.stroke();
    crenels(center, top, width, seed + 1);
    const count = Math.max(1, Math.floor(width / 105));
    for (let i = 0; i < count; i++) {
      const bx = left + (i + 0.5) / count * width;
      pen.beginPath();
      pen.moveTo(bx - 11, base);
      pen.lineTo(bx - 7, top + 32);
      pen.lineTo(bx + 5, top + 25);
      pen.lineTo(bx + 13, base);
      pen.closePath();
      pen.fillStyle = '#101722';
      pen.fill();
      pen.strokeStyle = 'rgba(213,143,96,.22)';
      pen.lineWidth = 1;
      pen.stroke();
    }
    line(right - 2, top + 12, right - 2, base - 4, shade('#e0a078', 0.32), 1.5);
    pen.restore();
  }

  function towerBody(x, base, width, height, seed) {
    const half = width / 2;
    const top = base - height;
    pen.beginPath();
    pen.moveTo(x - half, base);
    pen.quadraticCurveTo(x - half * 0.94, base - height * 0.45, x - half * 0.82, top + 8);
    pen.lineTo(x - half * 0.72, top);
    pen.quadraticCurveTo(x, top - 4 - hash(seed, 1, 1601) * 4, x + half * 0.72, top);
    pen.lineTo(x + half * 0.84, top + 10);
    pen.quadraticCurveTo(x + half * 0.96, base - height * 0.45, x + half, base);
    pen.closePath();
  }

  function spireRoof(x, top, width, roofHeight, seed) {
    const half = width * 0.62;
    const tip = top - roofHeight;
    pen.beginPath();
    pen.moveTo(x - half, top + 4);
    pen.quadraticCurveTo(x - half * 0.55, top - roofHeight * 0.35, x, tip);
    pen.quadraticCurveTo(x + half * 0.55, top - roofHeight * 0.35, x + half, top + 4);
    pen.lineTo(x + half * 0.7, top + 9);
    pen.lineTo(x - half * 0.72, top + 8);
    pen.closePath();
    const color = pen.createLinearGradient(x - half, 0, x + half, 0);
    color.addColorStop(0, '#080e18');
    color.addColorStop(0.55, '#171c28');
    color.addColorStop(1, '#51372f');
    pen.fillStyle = color;
    pen.fill();
    pen.save();
    pen.beginPath();
    pen.moveTo(x - half, top + 4);
    pen.quadraticCurveTo(x - half * 0.55, top - roofHeight * 0.35, x, tip);
    pen.quadraticCurveTo(x + half * 0.55, top - roofHeight * 0.35, x + half, top + 4);
    pen.lineTo(x + half * 0.7, top + 9);
    pen.lineTo(x - half * 0.72, top + 8);
    pen.closePath();
    pen.clip();
    for (let i = 1; i < 15; i++) {
      const t = i / 15;
      const y = top - roofHeight * t;
      const spread = half * (1 - t) * 0.92;
      pen.strokeStyle = shade(i % 2 ? '#a06b55' : '#03070d', 0.13 + hash(i, seed, 1701) * 0.16);
      pen.lineWidth = 0.7 + hash(i, seed, 1702) * 1.2;
      pen.beginPath();
      pen.moveTo(x - spread, y + 5);
      pen.quadraticCurveTo(x, y - 4, x + spread, y + 5);
      pen.stroke();
    }
    for (let i = 0; i < 22; i++) {
      const t = hash(i, seed, 1703);
      const y = tip + roofHeight * t;
      const spread = half * t;
      line(x, tip, x + (hash(i, seed, 1704) - 0.5) * spread * 1.6, y + 12, shade('#02070d', 0.2), 0.65);
    }
    pen.restore();
    pen.beginPath();
    pen.moveTo(x - half, top + 4);
    pen.quadraticCurveTo(x - half * 0.55, top - roofHeight * 0.35, x, tip);
    pen.quadraticCurveTo(x + half * 0.55, top - roofHeight * 0.35, x + half, top + 4);
    pen.strokeStyle = '#070c14';
    pen.lineWidth = 2.5;
    pen.stroke();
    pen.beginPath();
    pen.moveTo(x, tip);
    pen.quadraticCurveTo(x + half * 0.55, top - roofHeight * 0.35, x + half, top + 4);
    pen.strokeStyle = shade('#efad78', 0.55);
    pen.lineWidth = 1.5;
    pen.stroke();
  }

  function amberWindow(x, y, width, height, seed) {
    const radius = Math.max(14, width * 5);
    const glow = pen.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, 'rgba(255,190,93,.48)');
    glow.addColorStop(0.35, 'rgba(238,132,60,.18)');
    glow.addColorStop(1, 'rgba(238,132,60,0)');
    pen.save();
    pen.globalCompositeOperation = 'screen';
    pen.fillStyle = glow;
    pen.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    pen.restore();
    pen.save();
    pen.shadowColor = '#e99a52';
    pen.shadowBlur = 10;
    pen.beginPath();
    pen.moveTo(x - width / 2, y + height / 2);
    pen.lineTo(x - width / 2, y - height * 0.12);
    pen.quadraticCurveTo(x - width / 2, y - height * 0.55, x, y - height * 0.55);
    pen.quadraticCurveTo(x + width / 2, y - height * 0.55, x + width / 2, y - height * 0.12);
    pen.lineTo(x + width / 2, y + height / 2);
    pen.closePath();
    const color = pen.createLinearGradient(0, y - height / 2, 0, y + height / 2);
    color.addColorStop(0, '#ffe3a0');
    color.addColorStop(0.45, '#e99a4e');
    color.addColorStop(1, '#7c3328');
    pen.fillStyle = color;
    pen.fill();
    pen.restore();
    line(x, y - height * 0.42, x, y + height * 0.42, shade('#4b2525', 0.72), Math.max(0.7, width * 0.12));
    line(x - width * 0.32, y + height * 0.05, x + width * 0.32, y + height * 0.05, shade('#ffd28a', 0.45), 0.65);
  }

  function pennant(x, y, seed) {
    const direction = hash(seed, 1, 1801) > 0.5 ? 1 : -1;
    const length = 18 + hash(seed, 2, 1801) * 18;
    line(x, y + 23, x, y - 13, '#070c13', 2);
    pen.beginPath();
    pen.moveTo(x, y - 11);
    pen.bezierCurveTo(x + direction * length * 0.35, y - 20, x + direction * length * 0.7, y - 2, x + direction * length, y - 9);
    pen.lineTo(x + direction * length * 0.78, y + 3);
    pen.lineTo(x + direction * length * 0.42, y - 1);
    pen.lineTo(x, y + 4);
    pen.closePath();
    pen.fillStyle = '#652f35';
    pen.fill();
    pen.strokeStyle = shade('#e4a06e', 0.52);
    pen.lineWidth = 1;
    pen.stroke();
    line(x + 1, y - 10, x + direction * length * 0.8, y - 8, shade('#f2bd83', 0.35), 0.8);
  }

  function tower(x, base, width, height, roofHeight, seed, options) {
    const opts = options || {};
    const top = base - height;
    const half = width / 2;
    pen.save();
    towerBody(x, base, width, height, seed);
    const body = pen.createLinearGradient(x - half, 0, x + half, 0);
    body.addColorStop(0, '#080e17');
    body.addColorStop(0.45, '#141c28');
    body.addColorStop(0.78, '#252631');
    body.addColorStop(1, '#49332f');
    pen.fillStyle = body;
    pen.fill();
    pen.save();
    towerBody(x, base, width, height, seed);
    pen.clip();
    masonry(x, top, width, height, seed, 48);
    pen.restore();
    towerBody(x, base, width, height, seed);
    pen.strokeStyle = '#060b13';
    pen.lineWidth = 2.5;
    pen.stroke();
    if (roofHeight > 0) spireRoof(x, top, width, roofHeight, seed);
    else crenels(x, top, width, seed);
    pen.beginPath();
    pen.moveTo(x + half * 0.84, base - 5);
    pen.quadraticCurveTo(x + half * 0.94, base - height * 0.45, x + half * 0.76, top + 9);
    pen.strokeStyle = shade('#e5a06c', 0.42);
    pen.lineWidth = 1.35;
    pen.stroke();
    pen.beginPath();
    pen.moveTo(x - half * 0.82, top + 12);
    pen.quadraticCurveTo(x - half * 0.94, base - height * 0.45, x - half, base - 4);
    pen.strokeStyle = shade('#71819a', 0.18);
    pen.lineWidth = 1;
    pen.stroke();
    const rows = opts.rows || 3;
    for (let i = 0; i < rows; i++) {
      if (hash(i, seed, 1902) < 0.12) continue;
      const wy = top + height * (0.22 + i * 0.18);
      const wx = x + (hash(i, seed, 1903) - 0.5) * width * 0.34;
      amberWindow(wx, wy, Math.max(3.5, width * 0.075), Math.max(11, height * 0.085), seed + i);
    }
    if (opts.flag) pennant(x, top - roofHeight - 18, seed);
    pen.restore();
  }

  function paintFortress() {
    tower(1525, 615, 52, 155, 112, 201, { rows: 2, flag: true });
    tower(1385, 625, 48, 170, 128, 202, { rows: 3 });
    wall(1300, 1650, 665, 535, 203);
    tower(1450, 665, 146, 178, 82, 204, { rows: 4 });
    tower(1465, 645, 66, 230, 142, 205, { rows: 4, flag: true });
    tower(1288, 690, 88, 185, 102, 206, { rows: 3, flag: true });
    tower(1610, 700, 94, 202, 116, 207, { rows: 4, flag: true });
    wall(1190, 1370, 750, 615, 208);
    wall(1570, 1745, 755, 600, 209);
    tower(1225, 770, 48, 110, 62, 210, { rows: 2 });
    tower(1700, 770, 54, 122, 72, 211, { rows: 2 });
    amberWindow(1350, 625, 6, 22, 212);
    amberWindow(1550, 620, 6, 24, 213);
    amberWindow(1450, 690, 12, 30, 214);
    pen.save();
    pen.beginPath();
    pen.moveTo(1408, 748);
    pen.lineTo(1408, 704);
    pen.quadraticCurveTo(1408, 670, 1450, 670);
    pen.quadraticCurveTo(1492, 670, 1492, 704);
    pen.lineTo(1492, 748);
    pen.closePath();
    pen.fillStyle = '#050a11';
    pen.fill();
    pen.strokeStyle = shade('#d68e62', 0.38);
    pen.lineWidth = 2;
    pen.stroke();
    for (let i = 0; i < 7; i++) line(1415 + i * 11, 704, 1415 + i * 11, 746, shade('#26303a', 0.65), 1.2);
    pen.restore();
  }

  function rock(cx, cy, width, height, seed) {
    const points = [];
    for (let i = 0; i < 18; i++) {
      const angle = i / 18 * Math.PI * 2;
      const radius = 0.78 + hash(i, seed, 2001) * 0.28;
      points.push([cx + Math.cos(angle) * width * 0.5 * radius, cy + Math.sin(angle) * height * 0.5 * radius]);
    }
    pen.save();
    traceJagged(points, seed);
    const color = pen.createLinearGradient(cx - width / 2, cy - height / 2, cx + width / 2, cy + height / 2);
    color.addColorStop(0, '#26313a');
    color.addColorStop(0.5, '#111a23');
    color.addColorStop(1, '#050a11');
    pen.fillStyle = color;
    pen.fill();
    pen.save();
    traceJagged(points, seed);
    pen.clip();
    for (let i = 0; i < 30; i++) {
      const x = cx - width * 0.5 + hash(i, seed, 2002) * width;
      const y = cy - height * 0.5 + hash(i, seed, 2003) * height;
      const x2 = x + (hash(i, seed, 2004) - 0.5) * width * 0.4;
      const y2 = y + 8 + hash(i, seed, 2005) * height * 0.35;
      const rockColor = i % 3 ? '#02070c' : '#8b7566';
      const rockAlpha = 0.12 + hash(i, seed, 2006) * 0.2;
      const rockWidth = 0.6 + hash(i, seed, 2007) * 1.5;
      line(x, y, x2, y2, shade(rockColor, rockAlpha), rockWidth);
    }
    pen.restore();
    polyline(points.slice(8, 15), shade('#d19a73', 0.25), 1.2);
    pen.restore();
  }

  function twig(x, y, angle, length, width, seed, depth) {
    const ex = x + Math.cos(angle) * length;
    const ey = y + Math.sin(angle) * length;
    const bend = (hash(seed, 1, 2101) - 0.5) * length * 0.35;
    pen.strokeStyle = '#050a10';
    pen.lineWidth = width;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.quadraticCurveTo((x + ex) * 0.5 + bend, (y + ey) * 0.5 - bend * 0.3, ex, ey);
    pen.stroke();
    for (let i = 0; i < 5; i++) {
      const t = 0.25 + hash(i, seed, 2102) * 0.7;
      const px = x + (ex - x) * t;
      const py = y + (ey - y) * t;
      const side = hash(i, seed, 2103) > 0.5 ? 1 : -1;
      const needle = 3 + hash(i, seed, 2104) * 10;
      const x2 = px + Math.cos(angle + side * 1.1) * needle;
      const y2 = py + Math.sin(angle + side * 1.1) * needle;
      const needleWidth = 0.65 + hash(i, seed, 2105) * 0.8;
      line(px, py, x2, y2, '#050a10', needleWidth);
    }
    if (depth > 0) {
      twig(ex, ey, angle - 0.35 - hash(seed, 2, 2106) * 0.3, length * 0.58, width * 0.62, seed + 11, depth - 1);
      twig(ex, ey, angle + 0.35 + hash(seed, 3, 2106) * 0.3, length * 0.55, width * 0.6, seed + 23, depth - 1);
    }
  }

  function limb(x0, y0, x1, y1, x2, y2, x3, y3, width, seed) {
    pen.save();
    pen.strokeStyle = '#050a10';
    pen.lineWidth = width;
    pen.beginPath();
    pen.moveTo(x0, y0);
    pen.bezierCurveTo(x1, y1, x2, y2, x3, y3);
    pen.stroke();
    pen.strokeStyle = shade('#26303a', 0.35);
    pen.lineWidth = Math.max(1, width * 0.22);
    pen.beginPath();
    pen.moveTo(x0 + 2, y0 - 2);
    pen.bezierCurveTo(x1 + 2, y1 - 2, x2 + 2, y2 - 2, x3 + 2, y3 - 2);
    pen.stroke();
    pen.restore();
    twig(x1, y1, 0.15, 82, width * 0.42, seed + 1, 3);
    twig(x2, y2, 0.55, 72, width * 0.36, seed + 2, 3);
    twig(x3, y3, -0.2, 62, width * 0.3, seed + 3, 2);
  }

  function paintQuietCenter() {
    const quiet = pen.createRadialGradient(900, 555, 90, 900, 555, 610);
    quiet.addColorStop(0, 'rgba(4,8,15,.48)');
    quiet.addColorStop(0.58, 'rgba(4,8,15,.29)');
    quiet.addColorStop(1, 'rgba(4,8,15,0)');
    pen.fillStyle = quiet;
    pen.fillRect(0, 0, WIDTH, HEIGHT);
  }

  function paintForeground() {
    rock(85, 1030, 340, 180, 2201);
    rock(1690, 1020, 300, 200, 2202);
    rock(500, 1060, 190, 110, 2203);
    rock(1480, 1060, 170, 100, 2204);
    pine(-20, 1120, 680, '#040a11', 301, 2);
    pine(90, 1120, 790, '#050b12', 302, 2);
    pine(245, 1115, 610, '#07101a', 303, 2);
    pine(355, 1110, 430, '#09131b', 304, 2);
    pine(470, 1110, 300, '#0a141b', 305, 1);
    pine(1760, 1120, 760, '#050b12', 311, 2);
    pine(1640, 1120, 520, '#07101a', 312, 2);
    pine(1825, 1120, 850, '#040a11', 313, 2);
    pine(1540, 1110, 340, '#09131b', 314, 1);
    limb(-40, 80, 120, 120, 260, 210, 390, 330, 18, 401);
    limb(1840, 60, 1690, 120, 1580, 230, 1490, 350, 16, 402);
    for (let i = 0; i < 170; i++) {
      const x = hash(i, 1, 2301) * WIDTH;
      const y = 920 + hash(i, 2, 2301) * 180;
      const height = 8 + hash(i, 3, 2301) * 42;
      const color = shade(i % 4 === 0 ? '#35433e' : '#050c12', 0.25 + hash(i, 4, 2301) * 0.45);
      line(x, y, x + (hash(i, 5, 2301) - 0.5) * 18, y - height, color, 0.6 + hash(i, 6, 2301) * 1.2);
    }
  }

  function paintVignette() {
    const vignette = pen.createRadialGradient(900, 520, 240, 900, 520, 1080);
    vignette.addColorStop(0, 'rgba(2,5,12,0)');
    vignette.addColorStop(0.62, 'rgba(2,5,12,.1)');
    vignette.addColorStop(1, 'rgba(2,4,10,.7)');
    pen.fillStyle = vignette;
    pen.fillRect(0, 0, WIDTH, HEIGHT);
    const left = pen.createLinearGradient(0, 0, 280, 0);
    left.addColorStop(0, 'rgba(2,5,11,.32)');
    left.addColorStop(1, 'rgba(2,5,11,0)');
    pen.fillStyle = left;
    pen.fillRect(0, 0, 280, HEIGHT);
    const right = pen.createLinearGradient(WIDTH, 0, WIDTH - 240, 0);
    right.addColorStop(0, 'rgba(2,5,11,.25)');
    right.addColorStop(1, 'rgba(2,5,11,0)');
    pen.fillStyle = right;
    pen.fillRect(WIDTH - 240, 0, 240, HEIGHT);
  }

  function paintGrain() {
    if (typeof pen.getImageData !== 'function' || typeof pen.putImageData !== 'function') return;
    try {
      const image = pen.getImageData(0, 0, WIDTH, HEIGHT);
      const data = image.data;
      for (let y = 0; y < HEIGHT; y += 2) {
        for (let x = 0; x < WIDTH; x += 2) {
          const delta = Math.round((hash(x, y, 991) - 0.5) * 12);
          for (let yy = 0; yy < 2; yy++) {
            for (let xx = 0; xx < 2; xx++) {
              const px = x + xx;
              const py = y + yy;
              if (px >= WIDTH || py >= HEIGHT) continue;
              const index = (py * WIDTH + px) * 4;
              data[index] += delta;
              data[index + 1] += delta;
              data[index + 2] += delta;
            }
          }
        }
      }
      pen.putImageData(image, 0, 0);
    } catch (error) {
      /* Grain is a finishing touch; restricted canvas contexts may omit it. */
    }
  }

  function paint() {
    if (!pen) return;
    pen.save();
    pen.clearRect(0, 0, WIDTH, HEIGHT);
    pen.lineCap = 'round';
    pen.lineJoin = 'round';
    paintSky();
    paintStars();
    paintSun();
    paintClouds();
    paintMountain(560, 190, 11, '#687486', '#3b4b5e', 0.58, ['#536276', 0.42, 190, 25]);
    mist(545, 71, 0.16);
    paintMountain(650, 220, 23, '#405469', '#243a4d', 0.78, ['#2b4152', 0.66, 175, 52]);
    mist(635, 72, 0.17);
    paintMountain(760, 170, 37, '#263b4c', '#172b3b', 0.9, ['#172c3b', 0.82, 155, 82]);
    mist(720, 73, 0.12);
    paintValley();
    mist(735, 74, 0.08);
    paintRiver();
    paintLeftSlope();
    paintCrag();
    paintFortress();
    paintQuietCenter();
    paintForeground();
    paintVignette();
    paintGrain();
    pen.restore();
  }

  function init() {
    if (canvas || typeof document === 'undefined') return;
    const title = document.getElementById('title');
    if (!title) return;
    title.style.position = 'relative';
    title.style.isolation = 'isolate';
    canvas = document.createElement('canvas');
    canvas.id = 'titleArt';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    canvas.style.position = 'absolute';
    canvas.style.inset = '0';
    canvas.style.top = '0';
    canvas.style.right = '0';
    canvas.style.bottom = '0';
    canvas.style.left = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.zIndex = '-1';
    canvas.style.pointerEvents = 'none';
    /* Keep the fixed bitmap intact; cover crops instead of stretching it. */
    canvas.style.objectFit = 'cover';
    canvas.style.objectPosition = 'center';
    canvas.style.display = 'block';
    if (typeof title.prepend === 'function') title.prepend(canvas);
    else title.insertBefore(canvas, title.firstChild);
    if (typeof canvas.getContext === 'function') pen = canvas.getContext('2d');
    paint();
  }

  function draw() {
    if (!canvas) init();
    else paint();
  }

  if (typeof document !== 'undefined') {
    if (document.getElementById('title')) init();
    else if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
    else init();
  }

  return { init: init, draw: draw };
})();
