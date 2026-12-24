'use strict';

const Play = (() => {
  const api = { busy: false };
  const WALL_LINE = 'A wall blocks the way.';
  const MOVE_KEYS = {
    w: 'forward', arrowup: 'forward', s: 'back', arrowdown: 'back',
    q: 'left', e: 'right'
  };
  const TURN_KEYS = { a: -1, arrowleft: -1, d: 1, arrowright: 1 };
  const HOLD_KEYS = new Set(['w', 'arrowup', 's', 'arrowdown', 'q', 'e', 'a', 'arrowleft', 'd', 'arrowright']);
  const COLORS = {
    background: '#171922', wall: '#555762', floor: '#a89f8a', grass: '#66784f',
    door: '#b07a45', service: '#e3b54a', stairs: '#b9a5e2', gate: '#c8502c',
    chest: '#e3b54a', monster: '#d9584a', arrow: '#fff0bd', grid: '#0d0e13',
    water: '#42677a', forest: '#415f42', hill: '#807759', road: '#b39a6d'
  };
  let lastWasWall = false;
  let holdActive = false;
  let holdKey = '';
  let holdTimer = null;
  let holdToken = 0;

  function own(object, key) {
    return Object.prototype.hasOwnProperty.call(object || {}, key);
  }

  function num(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function normalize(key) {
    return String(key === undefined || key === null ? '' : key).toLowerCase();
  }

  function direction() {
    const value = Math.floor(num(G && G.dir, 0));
    return ((value % 4) + 4) % 4;
  }

  function gameShowing() {
    if (typeof document === 'undefined') return false;
    const screen = document.getElementById('game');
    if (!screen || screen.hidden) return false;
    if (typeof Screens !== 'undefined' && Screens && Screens.now) return Screens.now === 'game';
    return true;
  }

  function dialogOpen() {
    return typeof Dialog !== 'undefined' && !!Dialog.open;
  }

  function stopHold() {
    holdToken += 1;
    holdActive = false;
    holdKey = '';
    if (holdTimer !== null) clearTimeout(holdTimer);
    holdTimer = null;
  }

  function held(key) {
    return holdActive && holdKey === normalize(key);
  }

  function hold(key) {
    key = normalize(key);
    if (!HOLD_KEYS.has(key) || !G || !gameShowing() || dialogOpen() || api.busy) return false;
    if (held(key)) return true;
    stopHold();
    holdActive = true;
    holdKey = key;
    const token = holdToken;
    const tick = () => {
      if (token !== holdToken || !holdActive || holdKey !== key) return;
      if (!G || !gameShowing() || dialogOpen() || api.busy) {
        stopHold();
        return;
      }
      api.key(key, true);
      if (token === holdToken && holdActive && holdKey === key) holdTimer = setTimeout(tick, 120);
    };
    holdTimer = setTimeout(tick, 300);
    return true;
  }

  function release(key) {
    if (!key || holdKey === normalize(key)) stopHold();
  }

  function commandButton(label, key, kind) {
    const button = make('button', label, {
      type: 'button', 'data-key': key, class: 'cmd-button cmd-' + kind, 'aria-label': label
    });
    let pointerActive = false;
    let suppressClick = false;
    if (HOLD_KEYS.has(key)) {
      button.addEventListener('pointerdown', event => {
        if (event.button !== 0) return;
        pointerActive = true;
        suppressClick = true;
        api.key(key);
        api.hold(key);
      });
      const end = () => {
        if (!pointerActive) return;
        pointerActive = false;
        api.release(key);
        setTimeout(() => { suppressClick = false; }, 0);
      };
      button.addEventListener('pointerup', end);
      button.addEventListener('pointercancel', end);
      button.addEventListener('pointerleave', end);
    }
    button.addEventListener('click', () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      api.key(key);
    });
    return button;
  }

  function ensureCommands() {
    const bar = document.getElementById('cmdbar');
    if (!bar || bar.dataset.playReady === 'true') return;
    const commands = [
      ['Turn left', 'a', 'turn'], ['Forward', 'w', 'move'], ['Turn right', 'd', 'turn'],
      ['Left', 'q', 'move'], ['Back', 's', 'move'], ['Right', 'e', 'move'],
      ['Search', 'f', 'action'], ['Camp', 'r', 'action'], ['Map', 'm', 'action'],
      ['Journal', 'j', 'action'], ['Menu', 'escape', 'action']
    ];
    bar.replaceChildren();
    bar.setAttribute('aria-label', 'Game commands');
    for (const [label, key, kind] of commands) bar.append(commandButton(label, key, kind));
    bar.dataset.playReady = 'true';
  }

  function updateCommands() {
    const bar = document.getElementById('cmdbar');
    if (!bar) return;
    const disabled = !G || !gameShowing() || dialogOpen() || api.busy;
    for (const button of bar.querySelectorAll('button')) button.disabled = disabled;
  }

  function refreshHud(m, dir) {
    const hud = document.getElementById('hud');
    if (!hud) return;
    const place = m && m.name ? m.name : G.map;
    const facing = World.FACING[dir] || 'north';
    const children = [
      make('span', place, { class: 'hud-place' }),
      make('span', ' · ', { class: 'hud-separator', 'aria-hidden': 'true' }),
      make('span', 'facing ' + facing, { class: 'hud-facing' }),
      make('span', ' · ', { class: 'hud-separator', 'aria-hidden': 'true' }),
      make('span', Game.clock(num(G.time)), { class: 'hud-clock' }),
      make('span', ' · ', { class: 'hud-separator', 'aria-hidden': 'true' }),
      make('span', num(G.gold) + ' gold', { class: 'hud-gold' })
    ];
    for (const hero of Game.party()) {
      const hp = num(hero.hp), max = Math.max(1, num(hero.maxhp, hp));
      const percent = Math.max(0, Math.min(100, hp * 100 / max));
      const health = make('div', '', {
        class: 'health-bar' + (hero.dead || hp <= 0 ? ' is-dead' : ''),
        'data-hero': hero.id || '', role: 'meter', 'aria-label': (hero.name || 'Hero') + ' health',
        'aria-valuemin': '0', 'aria-valuemax': String(max), 'aria-valuenow': String(Math.max(0, hp))
      });
      const fill = make('span', '', { class: 'health-fill' });
      fill.style.width = percent + '%';
      health.append(
        make('span', hero.name || 'Hero', { class: 'health-name' }),
        make('span', '', { class: 'health-track' }, [fill]),
        make('span', hp + ' / ' + max, { class: 'health-value' })
      );
      children.push(health);
    }
    hud.replaceChildren(...children);
  }

  function refreshLog() {
    const log = document.getElementById('log');
    if (!log) return;
    const lines = Array.isArray(Game.lines) ? Game.lines : [];
    log.replaceChildren();
    log.setAttribute('role', 'log');
    log.setAttribute('aria-live', 'polite');
    for (const line of lines.slice(-20)) {
      const kind = line && ['good', 'bad', 'magic'].includes(line.kind) ? line.kind : '';
      const text = line && line.text !== undefined ? line.text : '';
      log.append(make('div', text, { class: 'log-line' + (kind ? ' ' + kind : ''), 'data-kind': kind }));
    }
    log.scrollTop = log.scrollHeight;
  }

  function squareColor(letter, m) {
    if (letter === 'G') return COLORS.gate;
    if (letter === '<' || letter === '>') return COLORS.stairs;
    if (/^[1-9]$/.test(letter)) return COLORS.service;
    if (letter === 'D' || letter === 'L') return COLORS.door;
    if (letter === 'S') return COLORS.wall;
    if (letter === '~') return COLORS.water;
    if (letter === 'T' && m && m.overland) return COLORS.forest;
    if (letter === 'n' && m && m.overland) return COLORS.hill;
    if (letter === '%' && m && m.overland) return COLORS.forest;
    if ((letter === '=' || letter === '+') && m && m.overland) return COLORS.road;
    if (letter === ',') return COLORS.grass;
    if (letter === '#' || letter === 'H' || letter === 'B' || letter === 'T' || letter === 'F' || letter === '^') return COLORS.wall;
    return COLORS.floor;
  }

  function eventAt(x, y, m, letter) {
    if (!m.overland) return World.event(x, y);
    const site = m.sites && m.sites[letter];
    if (!site || (G.flags && G.flags['site:' + G.map + ':' + letter])) return null;
    const out = Object.assign({}, site);
    out.letter = letter;
    out.t = site.fight ? 'enc' : (site.cache ? 'chest' : 'text');
    out.mons = site.fight && site.fight.mons;
    return out;
  }

  function knownMonster(event) {
    const bestiary = G.bestiary || {};
    const groups = event && Array.isArray(event.mons) ? event.mons : [];
    return groups.some(group => group && own(bestiary, group[0]));
  }

  function drawMarker(pen, event, px, py, tile) {
    if (!event || event.hidden) return;
    let color = null;
    if (event.t === 'chest') color = COLORS.chest;
    else if (event.t === 'enc' && knownMonster(event)) color = COLORS.monster;
    if (!color) return;
    const size = Math.max(3, tile * 0.48), x = px + (tile - size) / 2, y = py + (tile - size) / 2;
    pen.fillStyle = color;
    pen.fillRect(x, y, size, size);
    pen.strokeStyle = COLORS.grid;
    pen.lineWidth = 1;
    pen.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
  }

  function drawArrow(pen, x, y, dx, dy, tile) {
    const length = tile * 0.43, back = tile * 0.25, wide = tile * 0.22;
    const tipX = x + dx * length, tipY = y + dy * length;
    const baseX = x - dx * back, baseY = y - dy * back;
    const perpX = -dy, perpY = dx;
    pen.strokeStyle = COLORS.arrow;
    pen.lineWidth = Math.max(1, tile * 0.1);
    pen.lineCap = 'round';
    pen.beginPath();
    pen.moveTo(x - dx * tile * 0.28, y - dy * tile * 0.28);
    pen.lineTo(tipX, tipY);
    pen.stroke();
    pen.beginPath();
    pen.moveTo(tipX, tipY);
    pen.lineTo(baseX + perpX * wide, baseY + perpY * wide);
    pen.lineTo(baseX - perpX * wide, baseY - perpY * wide);
    pen.closePath();
    pen.fillStyle = COLORS.arrow;
    pen.fill();
    pen.beginPath();
    pen.arc(tipX, tipY, Math.max(1, tile * 0.08), 0, Math.PI * 2);
    pen.fill();
  }

  function drawMap(canvas, tile = 10, options = {}) {
    if (!canvas || !G) return;
    const m = World.map();
    if (!m || !Array.isArray(m.grid) || !m.grid.length) return;
    const pen = canvas.getContext && canvas.getContext('2d');
    if (!pen) return;
    const rows = m.grid.length, cols = String(m.grid[0] || '').length;
    const width = canvas.width || 250, height = canvas.height || 210;
    const full = !!options.full;
    const originX = full ? (width - cols * tile) / 2 : width / 2 - (G.x + 0.5) * tile;
    const originY = full ? (height - rows * tile) / 2 : height / 2 - (G.y + 0.5) * tile;
    let minX = full ? 0 : Math.max(0, Math.floor(-originX / tile));
    let maxX = full ? cols - 1 : Math.min(cols - 1, Math.ceil((width - originX) / tile));
    let minY = full ? 0 : Math.max(0, Math.floor(-originY / tile));
    let maxY = full ? rows - 1 : Math.min(rows - 1, Math.ceil((height - originY) / tile));
    pen.clearRect(0, 0, width, height);
    pen.fillStyle = COLORS.background;
    pen.fillRect(0, 0, width, height);
    pen.imageSmoothingEnabled = false;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (!World.seen(x, y)) continue;
        const letter = World.at(x, y), px = originX + x * tile, py = originY + y * tile;
        pen.fillStyle = squareColor(letter, m);
        pen.fillRect(px, py, tile, tile);
        pen.strokeStyle = COLORS.grid;
        pen.lineWidth = 1;
        pen.strokeRect(px + 0.5, py + 0.5, Math.max(0, tile - 1), Math.max(0, tile - 1));
        drawMarker(pen, eventAt(x, y, m, letter), px, py, tile);
        if (full && tile >= 16 && (/^[1-9]$/.test(letter) || letter === '<' || letter === '>')) {
          pen.fillStyle = COLORS.grid;
          pen.font = 'bold ' + Math.floor(tile * 0.55) + 'px Georgia, serif';
          pen.textAlign = 'center';
          pen.textBaseline = 'middle';
          pen.fillText(letter, px + tile / 2, py + tile / 2);
        }
      }
    }
    const dir = direction(), dx = World.DX[dir], dy = World.DY[dir];
    drawArrow(pen, originX + (G.x + 0.5) * tile, originY + (G.y + 0.5) * tile, dx, dy, tile);
    const facing = World.FACING[dir] || 'north';
    canvas.dataset.dir = String(dir);
    canvas.dataset.facing = facing;
    canvas.setAttribute('aria-label', (full ? 'Map' : 'Minimap') + ', facing ' + facing);
  }

  function refresh() {
    if (!G) return;
    ensureCommands();
    const m = World.map(), dir = direction();
    refreshHud(m, dir);
    refreshLog();
    const minimap = document.getElementById('minimap');
    if (minimap) drawMap(minimap, 10);
    const view = document.getElementById('view3d'), over = document.getElementById('overCanvas');
    const overland = !!(m && m.overland);
    if (view) view.hidden = overland;
    if (over) over.hidden = !overland;
    if (overland) {
      if (typeof WildView !== 'undefined' && WildView && typeof WildView.draw === 'function') WildView.draw();
    } else if (typeof View !== 'undefined' && View && typeof View.draw === 'function') View.draw();
    updateCommands();
  }

  function describeResult(result) {
    if (result.text) return String(result.text);
    const type = result.type;
    if (type === 'service') {
      const mod = WORLD.modules[G.module] || {}, names = mod.names || {};
      const service = result.service || 'service', name = names[service] || service;
      return 'The ' + name + ' door is here.';
    }
    if (type === 'locked') return 'A locked door bars the way.';
    if (type === 'chest') return 'A chest is here.';
    if (type === 'text') return 'Something to read is here.';
    if (type === 'trap') return 'A trap is here.';
    if (type === 'fight') {
      const m = World.map(), event = result.letter && m && m.ev ? m.ev[result.letter] : null;
      return event && event.hidden ? 'Something is here.' : 'Monsters are here.';
    }
    if (type === 'step') {
      const ground = G.ground && G.ground[G.map] && G.ground[G.map][G.x + ',' + G.y];
      if (Array.isArray(ground) && ground.length) return 'Something lies on the ground here.';
      return World.at(G.x, G.y) === ',' ? 'You step onto the grass.' : 'You step onto the floor.';
    }
    return 'You find something here.';
  }

  function eventFor(result) {
    const m = World.map(), base = result || {}, events = m && m.ev;
    const event = events && own(events, base.letter) ? events[base.letter] : base;
    return Object.assign({}, base, event);
  }

  function itemName(ref) {
    const definition = item(ref);
    return definition && definition.name ? definition.name : String(ref);
  }

  function groundAt() {
    const byMap = G && G.ground && G.ground[G.map];
    const list = byMap && byMap[G.x + ',' + G.y];
    return Array.isArray(list) ? list : [];
  }

  function rewardText(got, empty) {
    const reward = got || {}, gold = num(reward.gold), items = Array.isArray(reward.items) ? reward.items : [];
    if (!gold && !items.length) return empty;
    const parts = [gold + ' gold.'];
    for (const entry of items) {
      const name = entry && entry.name ? entry.name : itemName(entry && entry.ref);
      const to = entry && entry.to ? entry.to : 'the ground';
      if (to === 'the ground') parts.push(name + ' remains on the ground.');
      else parts.push(to + ' takes ' + name + '.');
    }
    return parts.join(' ');
  }

  function hurtLines(hurt, trap) {
    const list = Array.isArray(hurt) ? hurt : [], lines = [];
    for (const entry of list) {
      const name = entry && entry.name ? entry.name : 'Someone';
      const amount = num(entry && entry.n);
      lines.push(name + ' takes ' + amount + ' damage from the ' + (trap || 'trap') + '.');
    }
    return lines;
  }

  function lockButtons(result) {
    const m = World.map(), able = Game.able(), buttons = [];
    if (m && m.keyItem && Game.has(m.keyItem)) buttons.push(['Use the key', 'key']);
    let picker = null, best = -Infinity;
    for (const hero of able) {
      if (hero.cls !== 'T') continue;
      const skills = Rules.sheet(hero).skills;
      if (!skills || typeof skills.ol !== 'number' || skills.ol <= 0) continue;
      if (skills.ol > best) {
        picker = hero;
        best = skills.ol;
      }
    }
    if (picker) {
      const flag = 'pick:' + G.map + ':' + result.x + ',' + result.y + ':' + picker.id + ':' + picker.lvl;
      if (!(G.flags && G.flags[flag])) buttons.push(['Pick the lock', 'pick']);
    }
    const canForce = able.some(hero => {
      const force = Rules.sheet(hero).force;
      return typeof force === 'number' && force > 0;
    });
    if (canForce) buttons.push(['Force it', 'force']);
    buttons.push(['Leave', 'leave']);
    return buttons;
  }

  async function showDefeat() {
    const mod = Adventure.module();
    const text = mod && mod.lose ? mod.lose : 'The company can go no farther.';
    Game.say(text, 'bad');
    const choice = await Dialog.ask('Defeat', text, [['Load', 'load'], ['Title', 'title']]);
    if (choice === 'load' || choice === 'Load') {
      if (typeof Screens !== 'undefined' && typeof Screens.saves === 'function') await Screens.saves('load');
      else await loadLatest();
    } else if (choice === 'title' || choice === 'Title') Screens.title();
    else Game.say('The company has fallen.', 'bad');
  }

  async function defeatWithBusy() {
    if (!G || dialogOpen()) return null;
    stopHold();
    api.busy = true;
    try {
      api.refresh();
      await showDefeat();
    } catch (error) {
      Game.say('The defeat dialog could not be shown.', 'bad');
    } finally {
      api.busy = false;
      api.refresh();
    }
    return null;
  }

  async function openChest(result) {
    const event = eventFor(result);
    const choice = await Dialog.ask('Chest', event.text || describeResult(result), [
      ['Open', 'open'], ['Leave it', 'leave']
    ]);
    const opening = choice === 'open' || choice === 'Open' || choice === 'yes' || choice === true;
    if (!opening) {
      Game.say('You leave the chest.');
      return;
    }
    const got = Adventure.open(result.letter) || { ok: false, why: 'The chest cannot be opened.' };
    if (got.ok === false) {
      const why = got.why || (got.guard ? 'Its guard is still standing.' : 'The chest cannot be opened.');
      Game.say(why, 'bad');
      return;
    }
    const reward = rewardText(got, 'The chest is empty.');
    const kind = num(got.gold) > 0 || (Array.isArray(got.items) && got.items.length) ? 'good' : '';
    Game.say(reward, kind);
    const hurt = hurtLines(got.hurt, event.trap);
    for (const line of hurt) Game.say(line, 'bad');
    Game.save('auto');
    await Dialog.tell('Chest', [reward].concat(hurt).join(' '));
    if (G && !Game.able().length) await showDefeat();
  }

  async function readEvent(result) {
    const event = eventFor(result);
    await Dialog.tell('Event', event.text || describeResult(result));
    const got = Adventure.collect(result.letter) || { gold: 0, items: [] };
    const reward = rewardText(got, 'Nothing was hidden here.');
    const kind = num(got.gold) > 0 || (Array.isArray(got.items) && got.items.length) ? 'good' : '';
    Game.say(reward, kind);
    Game.save('auto');
  }

  async function openLocked(result) {
    const m = World.map(), original = result.text || (m && m.lockText) || describeResult(result);
    let text = original;
    while (G && World.at(result.x, result.y) === 'L') {
      const choice = await Dialog.ask('Locked door', text, lockButtons(result));
      const how = choice === 'Use the key' ? 'key' : choice === 'Pick the lock' ? 'pick' :
        choice === 'Force it' ? 'force' : choice;
      if (!choice || choice === 'leave' || !['key', 'pick', 'force'].includes(how)) {
        Game.say('You leave the door locked.');
        return;
      }
      const answer = World.unlock(result.x, result.y, how) || { ok: false, why: 'The door does not open.' };
      const why = answer.why || (answer.ok ? 'The door opens.' : 'The door does not open.');
      Game.say(why, answer.ok ? 'good' : 'bad');
      if (answer.ok) return;
      text = original + ' ' + why;
      if (!Game.able().length) {
        await showDefeat();
        return;
      }
    }
  }

  async function takeGround(result) {
    const ground = groundAt();
    if (!ground.length) {
      Game.say(describeResult(result));
      return;
    }
    const names = ground.map(ref => itemName(ref)), text = 'On the ground: ' + names.join(', ') + '.';
    Game.say(text);
    stopHold();
    const choice = await Dialog.ask('Ground', text, [['Take', 'take'], ['Leave', 'leave']]);
    const takeItems = choice === 'take' || choice === 'Take' || choice === 'yes' || choice === true;
    if (!takeItems) {
      Game.say('You leave the items on the ground.');
      return;
    }
    const byMap = G.ground && G.ground[G.map], key = G.x + ',' + G.y;
    const taking = Array.isArray(byMap && byMap[key]) ? byMap[key].slice() : ground.slice();
    if (byMap) byMap[key] = [];
    const lines = [];
    for (const ref of taking) {
      const to = Game.give(ref) || 'the ground', name = itemName(ref);
      lines.push(to === 'the ground' ? name + ' remains on the ground.' : to + ' takes ' + name + '.');
    }
    for (const line of lines) Game.say(line);
    if (!lines.length) Game.say('Nothing was taken.');
  }

  async function happen(result) {
    if (!result || !G) return;
    if (result.type === 'wall') {
      const lines = Game.lines, last = lines[lines.length - 1];
      if (!(lastWasWall && last && last.text === WALL_LINE)) Game.say(WALL_LINE, 'bad');
      lastWasWall = true;
      return;
    }
    if (result.type !== 'step') stopHold();
    lastWasWall = false;
    if (result.type === 'stairs') {
      const id = result.map || G.map, m = WORLD.maps[id];
      Game.say('You enter ' + (m && m.name ? m.name : id) + '.', 'good');
      Game.save('auto');
      return;
    }
    if (result.type === 'gate') {
      stopHold();
      api.busy = true;
      const moduleId = G.module, from = World.map();
      try {
        const choice = await Dialog.ask('Leave the gate?', 'Do you wish to leave ' +
          (from && from.name ? from.name : G.map) + '?', [['Leave', 'leave'], ['Stay', 'stay']]);
        if (choice === 'leave' || choice === 'yes' || choice === true) {
          World.leave();
          const destination = WORLD.maps[G.map];
          if (destination && destination.overland) {
            const mod = WORLD.modules[moduleId], hub = mod && WORLD.maps[mod.hub], start = hub && hub.start;
            if (mod && hub && start) World.go(mod.hub, start.x, start.y, start.dir);
            Game.say('The road is closed until step 18.', 'bad');
          } else {
            Game.say('You leave ' + (from && from.name ? from.name : G.map) + ' for ' +
              (destination && destination.name ? destination.name : G.map) + '.');
          }
        } else Game.say('You stay by the gate.');
      } catch (error) {
        Game.say('The gate could not be opened.', 'bad');
      } finally {
        api.busy = false;
      }
      return;
    }
    api.busy = true;
    try {
      api.refresh();
      if (!Game.able().length) {
        await showDefeat();
        return;
      }
      if (result.type === 'service') await Town.visit(result.service);
      else if (result.type === 'chest') await openChest(result);
      else if (result.type === 'text') await readEvent(result);
      else if (result.type === 'trap') {
        const hurt = Adventure.spring(result.trap), lines = hurtLines(hurt, result.trap);
        if (lines.length) for (const line of lines) Game.say(line, 'bad');
        else Game.say('The ' + result.trap + ' trap springs, but nobody is hurt.', 'good');
        if (G && !Game.able().length) await showDefeat();
      } else if (result.type === 'locked') await openLocked(result);
      else if (result.type === 'step') await takeGround(result);
      else Game.say(describeResult(result));
    } finally {
      api.busy = false;
      api.refresh();
    }
  }

  function afterMove(way) {
    const result = World.move(way);
    let pending;
    try {
      pending = api.happen(result);
    } catch (error) {
      api.refresh();
      throw error;
    }
    const waiting = dialogOpen() || api.busy;
    if (!waiting || result.type !== 'gate') api.refresh();
    if (pending && typeof pending.then === 'function') {
      return pending.then(() => {
        if (waiting) api.refresh();
      }, error => {
        Game.say(error && error.message ? error.message : 'That could not be completed.', 'bad');
        api.refresh();
      });
    }
    return pending;
  }

  function search() {
    stopHold();
    if (!G) return [];
    if (!Game.able().length) {
      defeatWithBusy();
      return [];
    }
    const found = World.search();
    if (Array.isArray(found) && found.length) Game.say('You find a hidden door.', 'good');
    else Game.say('Ten minutes pass. Nothing.');
    api.refresh();
    return found;
  }

  function camp() {
    stopHold();
    if (!G) return null;
    if (!Game.able().length) return defeatWithBusy();
    const before = Game.party().map(hero => ({ hero, hp: num(hero.hp) })), started = num(G.time);
    const result = Adventure.camp();
    if (!result || result.ok === false) {
      Game.say(result && result.why ? result.why : 'You cannot camp here.', 'bad');
    } else {
      const elapsed = Math.max(0, num(G.time) - started), slept = elapsed || 480;
      const duration = slept === 480 ? 'eight hours' : slept + ' minutes';
      Game.say('You sleep for ' + duration + '.', 'good');
      const healed = [];
      for (const entry of before) {
        const gain = num(entry.hero.hp) - entry.hp;
        if (gain > 0) healed.push(entry.hero.name + ' heals ' + gain + ' hit point' + (gain === 1 ? '' : 's') + '.');
      }
      if (healed.length) for (const line of healed) Game.say(line, 'good');
      else Game.say('The company rests; nobody needed healing.');
      Game.save('auto');
    }
    api.refresh();
    if (G && !Game.able().length) defeatWithBusy();
    return result;
  }

  function openDialog(title, content, buttons) {
    if (!G || dialogOpen()) return null;
    stopHold();
    api.busy = true;
    let answer;
    try {
      answer = Dialog.ask(title, content, buttons);
    } catch (error) {
      api.busy = false;
      Game.say('The dialog could not be opened.', 'bad');
      api.refresh();
      return null;
    }
    api.refresh();
    return Promise.resolve(answer).catch(error => {
      Game.say('The dialog could not be completed.', 'bad');
      return null;
    }).finally(() => {
      api.busy = false;
      api.refresh();
    });
  }

  function mapLabels(m) {
    const labels = [], mod = WORLD.modules[G.module] || {}, names = mod.names || {};
    for (let y = 0; y < m.grid.length; y++) {
      const row = String(m.grid[y] || '');
      for (let x = 0; x < row.length; x++) {
        if (!World.seen(x, y)) continue;
        const letter = row[x];
        if (/^[1-9]$/.test(letter)) {
          const service = m.locs && m.locs[letter], name = names[service] || service || 'service';
          labels.push(letter + ' — ' + name + ' (' + x + ', ' + y + ')');
        } else if ((letter === '<' || letter === '>') && m.stairs && m.stairs[letter]) {
          const destination = m.stairs[letter], dest = WORLD.maps[destination[0]];
          labels.push(letter + ' — ' + (dest && dest.name ? dest.name : destination[0]) + ' (' + x + ', ' + y + ')');
        } else if (m.overland && m.sites && m.sites[letter]) {
          labels.push(letter + ' — ' + (m.sites[letter].name || letter));
        }
      }
    }
    return labels;
  }

  function showMap() {
    if (!G) return null;
    const m = World.map();
    if (!m || !Array.isArray(m.grid) || !m.grid.length) return null;
    const rows = m.grid.length, cols = String(m.grid[0] || '').length;
    const tile = Math.max(12, Math.min(24, Math.floor(620 / Math.max(1, cols)), Math.floor(400 / Math.max(1, rows))));
    const canvas = make('canvas', '', {
      class: 'map-canvas', width: String(Math.max(240, cols * tile)), height: String(Math.max(240, rows * tile)),
      role: 'img', 'aria-label': 'Explored map of ' + (m.name || G.map)
    });
    drawMap(canvas, tile, { full: true });
    const content = make('div', '', { class: 'map-dialog' });
    content.append(canvas);
    const labels = mapLabels(m);
    if (labels.length) {
      const list = make('ul', '', { class: 'map-names' });
      for (const label of labels) list.append(make('li', label));
      content.append(list);
    } else content.append(make('p', 'No named doors or stairs have been explored.'));
    return openDialog('Map — ' + (m.name || G.map), content, [['Close', null]]);
  }

  function journalContent() {
    const content = make('div', '', { class: 'journal-dialog' });
    const commissions = make('section', '', { class: 'journal-commissions' });
    commissions.append(make('h3', 'Commissions'));
    const mod = WORLD.modules[G.module] || {}, ids = [];
    for (const id of (mod.quests || []).concat(mod.side || [])) if (!ids.includes(id)) ids.push(id);
    for (const id of Object.keys(G.quests || {})) if (!ids.includes(id) && WORLD.quests[id]) ids.push(id);
    if (!ids.length) commissions.append(make('p', 'No commissions yet.'));
    for (const id of ids) {
      const quest = WORLD.quests[id] || { name: id }, state = Adventure.state(id);
      const entry = make('article', '', { class: 'journal-entry' });
      entry.append(make('h4', (quest.name || id) + ' — ' + state));
      if (quest.goal) entry.append(make('p', quest.goal));
      if (quest.lead) entry.append(make('p', quest.lead, { class: 'quiet' }));
      commissions.append(entry);
    }
    content.append(commissions);
    const notes = make('section', '', { class: 'journal-notes' });
    notes.append(make('h3', 'Notes by day'));
    const byDay = new Map();
    for (const entry of (Array.isArray(G.journal) ? G.journal : [])) {
      const time = num(entry && entry.time, num(G.time)), day = 1 + Math.floor(time / 1440);
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push({ entry, time });
    }
    const days = [...byDay.keys()].sort((a, b) => a - b);
    if (!days.length) notes.append(make('p', 'No notes yet.'));
    for (const day of days) {
      const section = make('section', '', { class: 'journal-day' });
      section.append(make('h4', 'Day ' + day));
      for (const item of byDay.get(day)) {
        const entry = item.entry || {};
        section.append(make('p', Game.clock(item.time) + ' — ' + (entry.text || '')));
      }
      notes.append(section);
    }
    content.append(notes);
    return content;
  }

  function journal() {
    if (!G) return null;
    return openDialog('Journal', journalContent(), [['Close', null]]);
  }

  function loadLatest() {
    const slots = Game.slots().filter(entry => entry.meta);
    if (!slots.length) return Dialog.tell('Load', 'There are no saved journeys to continue.');
    slots.sort((a, b) => num(b.meta.ts) - num(a.meta.ts));
    const answer = Game.load(slots[0].slot);
    if (!answer || !answer.ok) {
      return Dialog.tell('Load', answer && answer.why ? answer.why : 'That journey could not be loaded.');
    }
    Screens.show('game');
    Game.say('Journey loaded.', 'good');
    api.refresh();
  }

  function menu() {
    if (!G) return null;
    const content = make('div', '', { class: 'menu-dialog' });
    content.append(make('p', 'W/S walk, A/D turn, Q/E sidestep. F search, R camp, M map, J journal.'));
    const dialog = openDialog('Menu', content, [
      ['Resume', null], ['Save', 'save'], ['Load', 'load'], ['Title', 'title']
    ]);
    if (!dialog) return null;
    return dialog.then(choice => {
      if (choice === 'save') {
        const answer = Game.save('auto');
        Game.say(answer && answer.ok === false ? answer.why : 'Journey saved.', answer && answer.ok === false ? 'bad' : 'good');
        api.refresh();
      } else if (choice === 'load') loadLatest();
      else if (choice === 'title') {
        stopHold();
        Screens.title();
      }
      return choice;
    }).catch(error => {
      Game.say('The menu could not be completed.', 'bad');
      api.refresh();
      return null;
    });
  }

  function key(key, fromRepeat = false) {
    key = normalize(key);
    if (!key || !G || !gameShowing() || dialogOpen() || api.busy) return null;
    if (!Game.able().length) return defeatWithBusy();
    if (HOLD_KEYS.has(key) && held(key) && !fromRepeat) return null;
    if (!HOLD_KEYS.has(key)) stopHold();
    if (own(MOVE_KEYS, key)) return afterMove(MOVE_KEYS[key]);
    if (own(TURN_KEYS, key)) {
      World.turn(TURN_KEYS[key]);
      api.refresh();
      return true;
    }
    if (key === 'f') return search();
    if (key === 'r') return camp();
    if (key === 'm') return showMap();
    if (key === 'j') return journal();
    if (key === 'escape') return menu();
    return null;
  }

  async function start(isNew) {
    stopHold();
    Screens.show('game');
    if (!G) return;
    const m = World.map();
    if (m && m.overland && typeof Wild !== 'undefined' && Wild && typeof Wild.look === 'function') Wild.look();
    else if (m) World.look();
    lastWasWall = false;
    if (isNew) {
      const mod = WORLD.modules[G.module] || {};
      if (mod.hint) Game.say(mod.hint);
      api.refresh();
      if (mod.intro) {
        api.busy = true;
        api.refresh();
        try {
          await Dialog.tell(mod.name || 'Adventure', mod.intro);
        } catch (error) {
          Game.say('The introduction could not be shown.', 'bad');
        } finally {
          api.busy = false;
        }
      }
      Game.save('auto');
    }
    api.refresh();
  }

  Object.assign(api, {
    start, refresh, key, happen, hold, release, releaseAll: stopHold, held,
    map: showMap, journal, menu, search, camp, drawMap
  });
  return api;
})();
