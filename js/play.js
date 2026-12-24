'use strict';

const Play = (() => {
  const api = { busy: false };
  const WALL_LINE = 'A wall blocks the way.';
  const MOVE_KEYS = {
    w: 'forward', arrowup: 'forward', s: 'back', arrowdown: 'back',
    q: 'left', e: 'right'
  };
  const TURN_KEYS = { a: -1, arrowleft: -1, d: 1, arrowright: 1 };
  const HOLD_KEYS = new Set(['w', 'arrowup', 's', 'arrowdown', 'q', 'e', 'z', 'c', 'a', 'arrowleft', 'd', 'arrowright']);
  const WILD_KEYS = {
    w: [0, -1], arrowup: [0, -1], a: [-1, 0], arrowleft: [-1, 0],
    s: [0, 1], arrowdown: [0, 1], d: [1, 0], arrowright: [1, 0],
    q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1]
  };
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

  function overland() {
    const m = typeof World !== 'undefined' && World && typeof World.map === 'function' ? World.map() : null;
    return !!(m && m.overland);
  }

  function terrainName(letter) {
    const names = { '.': 'grass', '=': 'road', '+': 'bridge', T: 'forest', n: 'hills', '%': 'fen', '^': 'mountain', '~': 'river' };
    return names[letter] || 'grass';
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

  function battleActive() {
    if (typeof Battle !== 'undefined' && Battle && Battle.b && !Battle.b.result) return true;
    return typeof BattleView !== 'undefined' && BattleView && !!BattleView.active;
  }

  function openSheet(heroId) {
    if (!G || !heroId || dialogOpen()) return null;
    if (api.busy && !battleActive()) return null;
    if (typeof Sheet === 'undefined' || !Sheet || typeof Sheet.open !== 'function') return null;
    stopHold();
    return Sheet.open(heroId);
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
    if (!overland() && (key === 'z' || key === 'c')) return false;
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
    if (!bar || bar.getAttribute('aria-label') === 'Battle commands') return;
    const wild = overland(), mode = wild ? 'wild' : 'local';
    if (bar.dataset.playMode === mode) return;
    const commands = wild ? [
      ['North', 'w', 'move'], ['Northwest', 'q', 'move'], ['Northeast', 'e', 'move'],
      ['West', 'a', 'move'], ['East', 'd', 'move'], ['Southwest', 'z', 'move'],
      ['South', 's', 'move'], ['Southeast', 'c', 'move'], ['Visit', 'enter', 'action'],
      ['Camp', 'r', 'action'], ['Map', 'm', 'action'], ['Journal', 'j', 'action'], ['Menu', 'escape', 'action']
    ] : [
      ['Turn left', 'a', 'turn'], ['Forward', 'w', 'move'], ['Turn right', 'd', 'turn'],
      ['Left', 'q', 'move'], ['Back', 's', 'move'], ['Right', 'e', 'move'],
      ['Search', 'f', 'action'], ['Camp', 'r', 'action'], ['Map', 'm', 'action'],
      ['Journal', 'j', 'action'], ['Menu', 'escape', 'action']
    ];
    bar.replaceChildren();
    bar.setAttribute('aria-label', 'Game commands');
    for (const [label, key, kind] of commands) bar.append(commandButton(label, key, kind));
    bar.dataset.playMode = mode;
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
    const wild = !!(m && m.overland);
    const here = wild && typeof Wild !== 'undefined' && Wild && typeof Wild.site === 'function' ? Wild.site(G.x, G.y) : null;
    const place = here && here.name ? here.name : (m && m.name ? m.name : G.map);
    const facing = World.FACING[dir] || 'north';
    const letter = wild && typeof Wild !== 'undefined' && Wild && typeof Wild.at === 'function' ? Wild.at(G.x, G.y) : World.at(G.x, G.y);
    const children = [
      make('span', place, { class: 'hud-place' }),
      make('span', ' · ', { class: 'hud-separator', 'aria-hidden': 'true' }),
      make('span', wild ? terrainName(letter) : 'facing ' + facing, { class: wild ? 'hud-terrain' : 'hud-facing' }),
      make('span', ' · ', { class: 'hud-separator', 'aria-hidden': 'true' }),
      make('span', Game.clock(num(G.time)), { class: 'hud-clock' }),
      make('span', ' · ', { class: 'hud-separator', 'aria-hidden': 'true' }),
      make('span', num(G.gold) + ' gold', { class: 'hud-gold' })
    ];
    if (wild && num(G.march) >= 600) {
      children.push(make('span', ' · ', { class: 'hud-separator', 'aria-hidden': 'true' }),
        make('span', 'weary', { class: 'hud-weary bad' }));
    }
    for (const hero of Game.party()) {
      const hp = num(hero.hp), max = Math.max(1, num(hero.maxhp, hp));
      const percent = Math.max(0, Math.min(100, hp * 100 / max));
      const health = make('div', '', {
        class: 'health-bar' + (hero.dead || hp <= 0 ? ' is-dead' : ''),
        'data-hero': hero.id || '', 'data-sheet-hero': hero.id || '', role: 'meter',
        'aria-label': (hero.name || 'Hero') + ' health', tabindex: '0',
        title: 'Open ' + (hero.name || 'Hero') + ' character sheet',
        'aria-valuemin': '0', 'aria-valuemax': String(max), 'aria-valuenow': String(Math.max(0, hp))
      });
      const fill = make('span', '', { class: 'health-fill' });
      fill.style.width = percent + '%';
      health.append(
        make('span', hero.name || 'Hero', { class: 'health-name' }),
        make('span', '', { class: 'health-track' }, [fill]),
        make('span', hp + ' / ' + max, { class: 'health-value' })
      );
      health.addEventListener('click', () => openSheet(hero.id));
      health.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        openSheet(hero.id);
      });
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
    return groups.some(group => {
      const state = group && bestiary[group[0]];
      if (!state) return false;
      if (typeof state !== 'object') return state === true || num(state) > 0;
      return !!(state.seen || state.fought || state.slain);
    });
  }

  function drawMarker(pen, event, px, py, tile) {
    if (!event || event.hidden) return;
    let color = null;
    if (event.t === 'chest') color = COLORS.chest;
    else if (event.t === 'enc') {
      const watched = typeof Watch !== 'undefined' && Watch && typeof Watch.remembered === 'function';
      if (watched ? Watch.remembered(event) : knownMonster(event)) color = COLORS.monster;
    }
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
    if (!m.overland && watchAvailable() && typeof Watch.scan === 'function') Watch.scan();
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
        const letter = m.overland && typeof Wild !== 'undefined' && Wild && typeof Wild.at === 'function' ? Wild.at(x, y) : World.at(x, y);
        const px = originX + x * tile, py = originY + y * tile;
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
    if (!G || typeof document === 'undefined' || !document || typeof document.getElementById !== 'function') return;
    ensureCommands();
    const m = World.map(), dir = direction();
    if (m && m.overland && typeof Wild !== 'undefined' && Wild && typeof Wild.look === 'function') Wild.look();
    if (!m || !m.overland) {
      if (typeof Watch !== 'undefined' && Watch && typeof Watch.scan === 'function') Watch.scan();
    }
    refreshHud(m, dir);
    refreshLog();
    const minimap = document.getElementById('minimap');
    if (minimap) drawMap(minimap, 10);
    const view = document.getElementById('view3d'), over = document.getElementById('overCanvas');
    const overland = !!(m && m.overland);
    if (view) view.hidden = overland;
    if (over) over.hidden = !overland;
    if (overland) {
      wireOverlandClick();
      if (typeof WildView !== 'undefined' && WildView && typeof WildView.draw === 'function') WildView.draw();
    } else if (typeof View !== 'undefined' && View && typeof View.draw === 'function') View.draw();
    if (typeof Sheet !== 'undefined' && Sheet && typeof Sheet.refresh === 'function') Sheet.refresh();
    updateCommands();
  }

  function wildPlace(letter) {
    const m = World.map();
    if (!m || !m.overland) return null;
    const here = letter || (typeof Wild !== 'undefined' && Wild && typeof Wild.at === 'function' ? Wild.at(G.x, G.y) : World.at(G.x, G.y));
    const place = m.sites && own(m.sites, here) ? m.sites[here] : null;
    return place ? Object.assign({}, place, { letter: here }) : null;
  }

  function currentWildPlace() {
    return wildPlace();
  }

  function siteKey(letter) {
    return typeof Wild !== 'undefined' && Wild && typeof Wild.key === 'function' ? Wild.key(letter) : 'site:' + G.map + ':' + letter;
  }

  function setFlag(key, value = true) {
    if (!G) return;
    if (!G.flags) G.flags = {};
    G.flags[key] = value;
  }

  function healKey(letter) {
    return 'heal:' + G.map + ':' + letter;
  }

  function healAvailable(place) {
    if (!G || !place || !place.heal) return false;
    const key = healKey(place.letter);
    if (!G.flags || !own(G.flags, key)) return true;
    const last = Number(G.flags[key]);
    if (!Number.isFinite(last)) return true;
    return num(G.time) - last >= 7 * 1440;
  }

  function siteText(place) {
    let finished = !!(G.flags && G.flags[siteKey(place.letter)]);
    const ref = place && place.reveal;
    if (Array.isArray(ref) && ref.length >= 2) {
      const id = String(ref[0]), letter = String(ref[1]);
      const target = WORLD.maps[id], revealed = target && target.sites && target.sites[letter];
      /* Marking a map does not finish a fight at the place it reveals. */
      if (revealed && revealed.fight) finished = !!(G.flags && G.flags['site:' + id + ':' + letter]);
    }
    const original = place.text || (place.fight && place.fight.text) || (place.cache && place.cache.text) || '';
    if (finished && place.after) return place.after;
    if (place.heal && !healAvailable(place) && place.done) return place.done;
    return original;
  }

  function siteContent(place, text, message) {
    if (typeof document === 'undefined' || typeof make !== 'function') return text || '';
    const content = make('div', '', { class: 'site-dialog' });
    if (message) content.append(make('p', message, { class: 'site-message' }));
    content.append(make('p', text || 'There is nothing more to do here.'));
    return content;
  }

  function revealPlace(place) {
    const ref = place && place.reveal;
    if (!Array.isArray(ref) || ref.length < 2 || !G) return false;
    const id = String(ref[0]), letter = String(ref[1]), target = WORLD.maps[id];
    if (!target || !Array.isArray(target.grid)) return false;
    if (!G.seen) G.seen = {};
    const width = String(target.grid[0] || '').length, height = target.grid.length;
    if (!Array.isArray(G.seen[id]) || G.seen[id].length !== width * height) G.seen[id] = new Array(width * height).fill(0);
    let found = false;
    for (let y = 0; y < height; y++) {
      const row = String(target.grid[y] || '');
      for (let x = 0; x < row.length; x++) {
        const mods = G.mods && G.mods[id], changed = mods && mods[x + ',' + y];
        if (row[x] !== letter && changed !== letter) continue;
        G.seen[id][y * width + x] = 1;
        found = true;
      }
    }
    return found;
  }

  function blessSite(place) {
    if (!G || !place || !place.holy) return { ok: false, why: 'There is no blessing here.' };
    if (G.flags && G.flags[siteKey(place.letter)]) return { ok: false, why: 'The blessing has already been received.' };
    const xp = Math.max(0, Math.floor(num(place.xp))), heroes = Adventure.living();
    for (const hero of heroes) Rules.award(hero, xp);
    setFlag(siteKey(place.letter));
    const message = 'The blessing grants ' + xp + ' experience to each living marcher.';
    Game.say(message, 'good');
    Game.save('auto');
    return { ok: true, text: message };
  }

  function healSite(place) {
    if (!G || !place || !place.heal) return { ok: false, why: 'There is no healer here.' };
    if (!healAvailable(place)) return { ok: false, why: place.done || 'The healer will return in seven days.' };
    for (const hero of Game.party()) {
      hero.poison = null;
      hero.poisoned = false;
      if (hero.dead) continue;
      hero.hp = Math.max(1, num(hero.maxhp, num(hero.hp)));
      hero.dead = false;
    }
    setFlag(healKey(place.letter), num(G.time));
    const message = 'Everyone is healed, and poison leaves their blood.';
    Game.say(message, 'good');
    Game.save('auto');
    return { ok: true, text: message };
  }

  function siteRumor() {
    const mod = Adventure.module() || {}, rumors = Array.isArray(mod.rumors) ? mod.rumors : [];
    if (!rumors.length) return { ok: false, why: 'There are no rumors to hear.' };
    if (num(G.gold) < 2) return { ok: false, why: 'A rumor costs 2 gold.' };
    if (!G.rumors || typeof G.rumors !== 'object') G.rumors = {};
    if (Array.isArray(G.rumors)) {
      const old = G.rumors.slice();
      G.rumors = {};
      old.forEach((text, i) => { G.rumors[i] = text; });
    }
    const index = Object.keys(G.rumors).length, rumor = rumors[index % rumors.length];
    G.rumors[index] = rumor;
    G.gold = num(G.gold) - 2;
    Game.note(rumor);
    Game.say(rumor, 'magic');
    Game.save('auto');
    return { ok: true, text: rumor };
  }

  function campaignDestinations() {
    let campaign = null;
    if (typeof Exchange !== 'undefined' && Exchange && typeof Exchange.campaignOf === 'function') campaign = Exchange.campaignOf(G.module);
    if (!campaign && typeof WORLD !== 'undefined' && Array.isArray(WORLD.campaigns)) {
      campaign = WORLD.campaigns.find(c => c && Array.isArray(c.order) && c.order.includes(G.module));
    }
    const mod = Adventure.module() || {}, order = campaign && Array.isArray(campaign.order) ? campaign.order : (mod.next ? [mod.next] : []);
    const out = [];
    for (const id of order) if (id !== G.module && own(WORLD.modules, id) && !out.includes(id)) out.push(id);
    return out;
  }

  async function travelDialog() {
    const destinations = campaignDestinations();
    if (!destinations.length) {
      const text = 'There are no other adventures in this campaign to travel to.';
      Game.say(text);
      await dialogTell('Travel', text);
      return null;
    }
    const buttons = destinations.map(id => {
      const mod = WORLD.modules[id] || {};
      return ['Travel to ' + (mod.name || id), id];
    });
    buttons.push(['Stay here', 'stay']);
    const choice = await dialogAsk('Travel', 'Choose another adventure of this campaign.', buttons, 'stay');
    if (!destinations.includes(choice)) return null;
    const answer = Adventure.travel(choice) || { ok: false, why: 'That road is closed.' };
    if (answer && answer.ok !== false && watchAvailable() && typeof Watch.enter === 'function') Watch.enter();
    if (answer.ok === false) {
      Game.say(answer.why || 'That road is closed.', 'bad');
      await dialogTell('Travel', answer.why || 'That road is closed.');
      return answer;
    }
    const mod = WORLD.modules[choice] || {};
    Game.say('The company travels to ' + (mod.name || choice) + '.', 'good');
    Game.save('auto');
    api.refresh();
    return answer;
  }

  function safeTown() {
    const m = World.map();
    if (!m) return false;
    if (!m.overland) return !!m.safe;
    const place = currentWildPlace();
    return !!(place && (place.home || place.hamlet || place.bed));
  }

  function afterWildMove(dx, dy) {
    const result = Wild.move(dx, dy);
    lastWasWall = false;
    if (result.type === 'blocked') {
      stopHold();
      Game.say('The way is blocked.', 'bad');
      api.refresh();
      return result;
    }
    if (result.type !== 'step') applyPoison();
    let pending;
    try {
      pending = api.happen(result);
    } catch (error) {
      api.refresh();
      throw error;
    }
    api.refresh();
    if (pending && typeof pending.then === 'function') {
      return pending.then(() => api.refresh(), error => {
        Game.say(error && error.message ? error.message : 'That could not be completed.', 'bad');
        api.refresh();
      });
    }
    return pending;
  }

  function wireOverlandClick() {
    if (typeof document === 'undefined') return;
    const canvas = document.getElementById('overCanvas');
    if (!canvas || canvas.dataset.playClick === 'true') return;
    canvas.dataset.playClick = 'true';
    canvas.addEventListener('click', event => {
      if (!G || !overland() || !gameShowing() || dialogOpen() || api.busy || canvas.hidden) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = (event.clientX - rect.left) * canvas.width / rect.width;
      const py = (event.clientY - rect.top) * canvas.height / rect.height;
      const tile = num(canvas.dataset.tile, 44);
      let originX = Number(canvas.dataset.originX), originY = Number(canvas.dataset.originY);
      if (!Number.isFinite(originX)) originX = canvas.width / 2 - (G.x + 0.5) * tile;
      if (!Number.isFinite(originY)) originY = canvas.height / 2 - (G.y + 0.5) * tile;
      const tx = Math.floor((px - originX) / tile), ty = Math.floor((py - originY) / tile);
      const dx = Math.sign(tx - G.x), dy = Math.sign(ty - G.y);
      if (dx || dy) afterWildMove(dx, dy);
    });
  }

  function visitHere() {
    if (!overland()) return null;
    const place = currentWildPlace();
    if (!place) {
      Game.say('There is no place here to visit.');
      return null;
    }
    return api.happen({ type: 'site', letter: place.letter });
  }

  function groupDescription(groups) {
    const list = Array.isArray(groups) ? groups : [];
    if (!list.length) return 'Monsters appear.';
    return list.map(group => {
      const raw = group && group.length > 1 ? group[1] : '?';
      return monsterName(group && group[0]) + ' × ' + String(raw === undefined || raw === null ? '?' : raw);
    }).join('; ');
  }

  function slowestOwnMove() {
    const moves = Game.able().map(hero => Rules.sheet(hero).move).filter(Number.isFinite);
    return moves.length ? Math.min(...moves) : 12;
  }

  function slowestFoeMove(groups) {
    const moves = [];
    for (const group of Array.isArray(groups) ? groups : []) {
      const def = monsterDef(group && group[0]);
      const move = def && (def.mv !== undefined ? def.mv : def.move);
      if (Number.isFinite(Number(move))) moves.push(Number(move));
    }
    return moves.length ? Math.min(...moves) : 12;
  }

  function evadeChance(result) {
    let chance = 50 + 6 * (slowestOwnMove() - slowestFoeMove(result && result.mons));
    const arena = result && result.arena, letter = Wild.at(G.x, G.y);
    if (arena === 'forest' || arena === 'hills' || letter === 'T' || letter === 'n') chance += 10;
    if (Game.able().some(hero => hero.cls === 'R')) chance += 10;
    return Math.max(5, Math.min(95, Math.round(chance)));
  }

  async function meeting(result) {
    const groups = result && Array.isArray(result.mons) ? result.mons : [];
    markSeen(groups);
    if (result && result.pass) {
      const text = groupDescription(groups) + '. They wave the company on and wish it a safe road. There is no fight.';
      Game.say(text, 'good');
      await dialogTell('Meeting', text);
      return { result: 'passed' };
    }
    const chance = evadeChance(result), options = { arena: (result && result.arena) || 'plains' };
    let message = groupDescription(groups) + '. They have seen the company.';
    while (G) {
      const buttons = [['Fight', 'fight'], ['Evade (' + chance + '%)', 'evade']];
      if (result && result.toll) buttons.push(['Pay 5 gold', 'pay']);
      buttons.push(['Leave', 'leave']);
      const choice = await dialogAsk('Meeting', message, buttons, 'leave');
      if (choice === 'fight') return api.fight(groups, options, null);
      if (choice === 'evade') {
        G.time = num(G.time) + 30;
        G.march = num(G.march) + 30;
        applyPoison();
        if (!Game.able().length) {
          await showDefeat();
          return null;
        }
        const escaped = Rules.d(100) <= chance;
        Game.save('auto');
        if (escaped) {
          const text = 'The company slips away after thirty minutes.';
          Game.say(text, 'good');
          return { result: 'evaded' };
        }
        message = 'They catch the company. There is no way past but through.';
        Game.say(message, 'bad');
        return api.fight(groups, options, null);
      }
      if (choice === 'pay' && result && result.toll) {
        if (num(G.gold) < 5) {
          message = 'They want 5 gold, and the purse is short.';
          Game.say(message, 'bad');
          continue;
        }
        G.gold = num(G.gold) - 5;
        const text = 'The company pays 5 gold and passes without a fight.';
        Game.say(text, 'good');
        Game.save('auto');
        await dialogTell('Toll', text);
        return { result: 'paid' };
      }
      Game.say('The company leaves the meeting behind.');
      return null;
    }
    return null;
  }

  function chooseWildMeeting(letter, dark) {
    const m = World.map(), ground = letter === '+' ? '=' : letter;
    const table = m && m.enc && (m.enc[ground] || m.enc['.']);
    if (!Array.isArray(table)) return null;
    const eligible = table.filter(entry => entry && !(entry.night && !dark) && !(entry.day && dark));
    const total = eligible.reduce((sum, entry) => sum + Math.max(0, num(entry.w)), 0);
    if (total <= 0) return null;
    let roll = Rules.random() * total;
    for (const entry of eligible) {
      roll -= Math.max(0, num(entry.w));
      if (roll < 0) return entry;
    }
    return eligible[eligible.length - 1] || null;
  }

  async function wildCamp() {
    stopHold();
    if (!G) return null;
    if (!Game.able().length) return defeatWithBusy();
    const oldBusy = api.busy, poisonBefore = poisonSnapshot(), place = currentWildPlace();
    const holy = !!(place && place.holy);
    api.busy = true;
    let answer = { ok: true };
    try {
      api.refresh();
      G.time = num(G.time) + 480;
      G.march = num(G.march) + 480;
      applyPoison(poisonBefore);
      if (!Game.able().length) {
        await showDefeat();
        return null;
      }
      const chosen = !holy && Rules.d(100) <= 35 ? chooseWildMeeting(Wild.at(G.x, G.y), Wild.night()) : null;
      if (chosen && Array.isArray(chosen.mons)) {
        const ground = (Wild.GROUND && (Wild.GROUND[Wild.at(G.x, G.y)] || Wild.GROUND['.'])) || {};
        Game.say('Something finds the camp.', 'bad');
        answer = { ok: false, why: 'Something attacks the camp.', mons: chosen.mons };
        await meeting({ type: 'meet', mons: chosen.mons, toll: !!chosen.toll, pass: !!chosen.pass,
          arena: ground.arena || 'plains', minutes: 480 });
        Game.save('auto');
      } else {
        G.march = 0;
        const healed = [];
        for (const hero of Adventure.living()) {
          const before = num(hero.hp), maximum = Math.max(before, num(hero.maxhp, before));
          hero.hp = Math.min(maximum, before + 1);
          Rules.fillPrep(hero);
          Rules.ready(hero);
          if (hero.hp > before) {
            const gain = hero.hp - before;
            healed.push(hero.name + ' heals ' + gain + ' hit point' + (gain === 1 ? '' : 's') + '.');
          }
        }
        Game.say('You sleep for eight hours.', 'good');
        if (healed.length) for (const line of healed) Game.say(line, 'good');
        else Game.say('The company rests; nobody needed healing.');
        Game.save('auto');
      }
    } catch (error) {
      Game.say(error && error.message ? error.message : 'The camp could not be completed.', 'bad');
    } finally {
      api.busy = oldBusy;
      api.refresh();
    }
    return answer;
  }

  async function fightWildSite(place) {
    markSeen(place.fight.mons);
    const scout = place.fight.scout || place.fight.text || 'The enemy is ready.';
    const choice = await dialogAsk(place.name || 'Lair', scout, [['Fight', 'fight'], ['Leave', 'leave']], 'leave');
    if (choice !== 'fight') return null;
    /* A null letter awards monster rewards; Wild.collect pays the place once. */
    const end = await api.fight(place.fight.mons, { arena: place.fight.arena || 'plains' }, null);
    if (!wonBattle(end)) return end;
    const got = Wild.collect(place.letter) || { gold: 0, items: [] };
    const reward = rewardText(got, 'The lair is empty.');
    Game.say(reward, num(got.gold) > 0 || (got.items && got.items.length) ? 'good' : '');
    reportDeed(place.fight);
    Game.save('auto');
    return end;
  }

  async function wildSite(result) {
    const place = wildPlace(result && result.letter);
    if (!place) {
      Game.say('There is no such place here.', 'bad');
      return;
    }
    const letter = place.letter, mapId = G.map;
    let message = '';
    while (G && G.map === mapId) {
      const done = !!(G.flags && G.flags[siteKey(letter)]), buttons = [];
      if (place.enter || place.home) buttons.push([place.home ? 'Enter ' + place.name : 'Enter', 'enter']);
      if (place.fight && !done) buttons.push(['Fight', 'fight']);
      if (place.cache && !done) buttons.push(['Take the cache', 'cache']);
      if (place.holy && !done) buttons.push(['Receive the blessing', 'holy']);
      if (place.heal && healAvailable(place)) buttons.push(['Heal the company', 'heal']);
      if (place.hamlet || place.bed) {
        buttons.push(['Stay at the inn', 'inn'], ['Hear a rumor', 'rumor'], ['Save', 'save']);
      }
      if (place.reveal && !done) buttons.push(['Ask what lies ahead', 'reveal']);
      if (place.road) buttons.push(['Travel by road', 'road']);
      if (place.shop) buttons.push(['Visit the shop', 'shop']);
      buttons.push(['Leave', 'leave']);
      const choice = await dialogAsk(place.name || 'Place', siteContent(place, siteText(place), message), buttons, 'leave');
      message = '';
      if (!choice || choice === 'leave' || choice === 'Leave') return;
      if (choice === 'enter') {
        const answer = Wild.enter(letter) || { ok: false, why: 'There is no way in.' };
        if (answer.ok === false) {
          message = answer.why || 'There is no way in.';
          Game.say(message, 'bad');
          continue;
        }
        if (watchAvailable() && typeof Watch.enter === 'function') Watch.enter();
        Game.say('You enter ' + (place.name || 'the place') + '.', 'good');
        Game.save('auto');
        api.refresh();
        return;
      }
      if (choice === 'fight' && place.fight) {
        const end = await fightWildSite(place);
        if (end && end.result === 'fled') message = 'You step back; the lair remains.';
        continue;
      }
      if (choice === 'cache' && place.cache) {
        const got = Wild.collect(letter) || { gold: 0, items: [] }, reward = rewardText(got, 'The cache is empty.');
        Game.say(reward, num(got.gold) > 0 || (got.items && got.items.length) ? 'good' : '');
        reportDeed(place.cache);
        Game.save('auto');
        message = reward;
        continue;
      }
      if (choice === 'holy' && place.holy) {
        const answer = blessSite(place);
        message = answer.text || answer.why || '';
        if (answer.ok === false) Game.say(message, 'bad');
        continue;
      }
      if (choice === 'heal' && place.heal) {
        const answer = healSite(place);
        message = answer.text || answer.why || '';
        if (answer.ok === false) Game.say(message, 'bad');
        continue;
      }
      if (choice === 'inn' && (place.hamlet || place.bed)) {
        const answer = Adventure.inn();
        message = answer && answer.ok !== false ? 'A night passes at the inn.' : (answer && answer.why) || 'There is no bed available.';
        Game.say(message, answer && answer.ok !== false ? 'good' : 'bad');
        if (answer && answer.ok !== false) Game.save('auto');
        continue;
      }
      if (choice === 'rumor' && (place.hamlet || place.bed)) {
        const answer = siteRumor();
        message = answer.text || answer.why || '';
        if (answer.ok === false) Game.say(message, 'bad');
        continue;
      }
      if (choice === 'save' && (place.hamlet || place.bed)) {
        const answer = Game.save('auto'), text = answer && answer.ok === false ? answer.why : 'Journey saved.';
        Game.say(text, answer && answer.ok === false ? 'bad' : 'good');
        message = text;
        continue;
      }
      if (choice === 'reveal' && place.reveal) {
        const found = revealPlace(place);
        if (found) {
          setFlag(siteKey(letter));
          message = 'The place is marked on the map.';
          Game.say(message, 'good');
          Game.save('auto');
        } else message = 'No place by that name can be found.';
        continue;
      }
      if (choice === 'road' && place.road) {
        await travelDialog();
        return;
      }
      if (choice === 'shop' && place.shop && typeof Town !== 'undefined' && Town && typeof Town.visit === 'function') {
        await Town.visit(place.shop);
        return;
      }
    }
  }

  function describeResult(result) {
    if (result.text) return String(result.text);
    const type = result.type;
    if (type === 'blocked') return 'The way is blocked.';
    if (type === 'step' && overland()) return 'You step onto ' + terrainName(Wild.at(G.x, G.y)) + '.';
    if (type === 'meet') return groupDescription(result.mons) + '.';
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

  function dialogTell(title, text) {
    if (typeof Dialog === 'undefined' || !Dialog || typeof Dialog.tell !== 'function') return Promise.resolve(null);
    return Dialog.tell(title, text);
  }

  function dialogAsk(title, text, buttons, fallback = buttons[0][1]) {
    if (typeof Dialog === 'undefined' || !Dialog || typeof Dialog.ask !== 'function') return Promise.resolve(fallback);
    return Promise.resolve(Dialog.ask(title, text, buttons)).then(choice => {
      const match = buttons.find(entry => entry && entry[0] === choice);
      return match ? match[1] : choice;
    });
  }

  function watchAvailable() {
    return typeof Watch !== 'undefined' && !!Watch;
  }

  function watchHooks() {
    return {
      ask: dialogAsk, tell: dialogTell, preview: fightContent,
      fight: (groups, options, letter) => api.fight(groups, options, letter)
    };
  }

  function rollFightGroups(groups) {
    const list = Array.isArray(groups) ? groups : [];
    return list.map(group => {
      if (!Array.isArray(group)) return [String(group && group[0] || ''), 0];
      const raw = group[1], count = typeof raw === 'number' ? raw : Rules.roll(raw);
      return [group[0], Math.max(0, Math.floor(num(count)))];
    });
  }

  function resolveFightGroups(groups, letter) {
    if (watchAvailable() && typeof Watch.resolve === 'function') {
      const context = letter === null || letter === undefined ? null : { letter, map: G.map };
      return Watch.resolve(groups, context);
    }
    return rollFightGroups(groups);
  }

  function monsterDef(id) {
    return typeof WORLD !== 'undefined' && WORLD && WORLD.monsters ? WORLD.monsters[id] || null : null;
  }

  function monsterName(id) {
    const def = monsterDef(id);
    return def && def.name ? def.name : String(id);
  }

  function markSeen(groups) {
    if (!G) return;
    if (!G.bestiary) G.bestiary = {};
    const ids = new Set();
    for (const group of Array.isArray(groups) ? groups : []) {
      if (!group || !group[0] || ids.has(group[0])) continue;
      const id = group[0];
      ids.add(id);
      const old = G.bestiary[id] && typeof G.bestiary[id] === 'object' ? G.bestiary[id] : {};
      G.bestiary[id] = Object.assign({}, old, {
        seen: Math.max(1, num(old.seen)), fought: num(old.fought), slain: num(old.slain)
      });
    }
  }

  function markFought(groups) {
    if (!G) return;
    if (!G.bestiary) G.bestiary = {};
    const ids = new Set();
    for (const group of Array.isArray(groups) ? groups : []) {
      if (!group || !group[0] || ids.has(group[0])) continue;
      const id = group[0];
      ids.add(id);
      const old = G.bestiary[id] && typeof G.bestiary[id] === 'object' ? G.bestiary[id] : {};
      G.bestiary[id] = Object.assign({}, old, {
        seen: Math.max(1, num(old.seen)), fought: num(old.fought) + 1, slain: num(old.slain)
      });
    }
  }

  function previewShadow(pen, x, y, rx, ry) {
    pen.beginPath();
    if (typeof pen.ellipse === 'function') pen.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    else pen.arc(x, y, Math.max(rx, ry), 0, Math.PI * 2);
    pen.fillStyle = 'rgba(0,0,0,.28)';
    pen.fill();
  }

  function fightContent(groups) {
    const list = Array.isArray(groups) ? groups : [];
    markSeen(list);
    const summary = list.map(group => {
      const raw = group && group.length > 1 ? group[1] : '?';
      return monsterName(group && group[0]) + ' × ' + String(raw === undefined || raw === null ? '?' : raw);
    }).join('; ');
    if (typeof document === 'undefined' || !document || typeof make !== 'function') return summary || 'Monsters appear.';
    const content = make('div', '', { class: 'fight-enemies', 'aria-label': 'Encounter preview' });
    content.style.maxHeight = '38vh';
    content.style.overflowY = 'auto';
    content.style.paddingRight = '4px';
    for (const group of list) {
      const id = group && group[0], def = monsterDef(id), raw = group && group.length > 1 ? group[1] : '?';
      const numeric = typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : null;
      const count = String(raw === undefined || raw === null ? '?' : raw), name = monsterName(id);
      const figures = numeric === null ? 1 : numeric, many = figures > 24;
      const shape = String(def && def.fig && def.fig.shape || '').toLowerCase();
      const wide = ['bird', 'hydra', 'dragon', 'serpent', 'spider', 'centipede', 'insect'].includes(shape) ||
        (shape === 'quadruped' && id !== 'rat');
      const columns = Math.max(1, Math.min(figures, many ? 8 : figures > 12 ? 6 : figures > 4 ? 4 : figures));
      const rows = Math.max(1, Math.ceil(figures / columns)), cellW = many ? (wide ? 72 : 54) : (wide ? 124 : 76);
      const tall = many ? 44 : (wide ? 64 : 72), rowH = tall + 24;
      const canvas = make('canvas', '', {
        width: String(Math.max(96, columns * cellW + 12)), height: String(rows * rowH + 8),
        class: 'fight-figure', role: 'img', 'aria-label': name + ', ' + count + ' figures',
        'data-monster': String(id), 'data-count': count, 'data-figures': String(figures), 'data-preview': 'true'
      });
      canvas.style.display = 'block';
      canvas.style.maxWidth = '100%';
      canvas.style.height = 'auto';
      let pen = null;
      try { pen = canvas.getContext && canvas.getContext('2d'); } catch (error) { pen = null; }
      if (pen && typeof View !== 'undefined' && View && typeof View.figure === 'function') {
        const fig = Object.assign({ shape: 'humanoid', tall: 6, colors: { main: '#8a6a52', second: '#4a3a32' } },
          def && def.fig ? def.fig : {}, { monster: id });
        for (let n = 0; n < figures; n++) {
          const rowIndex = Math.floor(n / columns), col = n % columns;
          const x = 6 + col * cellW + cellW / 2 + (rowIndex % 2 ? cellW * 0.16 : 0);
          const groundY = 8 + rowIndex * rowH + rowH - 10;
          try {
            previewShadow(pen, x, groundY + 2, Math.max(10, cellW * 0.22), 4);
            View.figure(pen, fig, x, groundY, tall);
          } catch (error) { /* The name and count remain readable. */ }
        }
      }
      const row = make('div', '', { class: 'fight-enemy', 'data-monster': String(id) });
      row.style.display = 'flex';
      row.style.alignItems = 'center';
      row.style.flexWrap = 'wrap';
      row.style.gap = '8px';
      row.append(canvas, make('p', name + ' × ' + count, { class: 'fight-count' }));
      content.append(row);
    }
    if (!list.length) content.append(make('p', 'Monsters appear.'));
    return content;
  }

  function fightRewardLines(got) {
    const reward = got || {}, items = Array.isArray(reward.items) ? reward.items : [], lines = [];
    lines.push(num(reward.xp) + ' experience.');
    lines.push(num(reward.gold) + ' gold.');
    if (!items.length) lines.push('No items were recovered.');
    for (const entry of items) {
      const name = entry && entry.name ? entry.name : itemName(entry && entry.ref);
      const to = entry && entry.to ? entry.to : 'the ground';
      lines.push(to === 'the ground' ? name + ' remains on the ground.' : to + ' takes ' + name + '.');
    }
    const trainers = Game.party().filter(hero => typeof Rules.canTrain === 'function' && Rules.canTrain(hero));
    lines.push(trainers.length ? trainers.map(hero => hero.name || 'Hero').join(', ') + ' can train now.' :
      'Nobody can train now.');
    return lines;
  }

  function reportDeed(event) {
    if (!G || !event || !event.quest) return;
    const quest = typeof WORLD !== 'undefined' && WORLD.quests ? WORLD.quests[event.quest] : null;
    const name = quest && quest.name ? quest.name : event.quest;
    Game.say(name + ' is worth reporting in the hall.', 'good');
  }

  function eventForLetter(letter) {
    const m = World.map();
    return letter !== null && letter !== undefined && m && m.ev && m.ev[letter] ? m.ev[letter] : null;
  }

  function poisonSnapshot() {
    return Game.party().map(hero => ({
      hero, poison: hero.poison && typeof hero.poison === 'object' ? Object.assign({}, hero.poison) : hero.poison
    }));
  }

  function applyPoison(snapshot) {
    if (!G) return [];
    const prior = Array.isArray(snapshot) ? snapshot : [], lines = [];
    for (const hero of Game.party()) {
      let poison = hero.poison;
      if (!poison) {
        const old = prior.find(entry => entry && entry.hero === hero);
        if (old) poison = old.poison;
      }
      if (!poison || num(poison.at, Infinity) > num(G.time)) continue;
      if (!hero.dead && num(hero.hp) > -10) {
        Adventure.harm(hero, 20);
        lines.push((hero.name || 'Hero') + ' takes 20 hit points from poison.');
      }
      hero.poison = null;
      if (own(hero, 'poisoned')) hero.poisoned = false;
    }
    for (const line of lines) Game.say(line, 'bad');
    return lines;
  }

  function rollSurprise(event, options) {
    const e = event || {}, opts = Object.assign({}, options || {});
    const partyRoll = Rules.d(6), foeRoll = Rules.d(6);
    const partySurprised = e.hidden ? partyRoll <= 3 : partyRoll <= 2;
    /* A positive modifier makes the monsters easier for the company to surprise. */
    const foeSurprised = !e.hidden && foeRoll - num(e.surprise) <= 2;
    let surprise = null;
    if (partySurprised !== foeSurprised) surprise = partySurprised ? 'foe' : 'party';
    opts.surprise = surprise;
    return { options: opts, choice: !partySurprised && foeSurprised, partyRoll, foeRoll };
  }

  async function prepareFight(options, event) {
    const roll = rollSurprise(event, options);
    if (roll.choice) {
      const choice = await dialogAsk('Surprise', event ? 'You see them first. Attack or step back?' :
        'Monsters appear. Attack or step back?', [['Attack', 'attack'], ['Step back', 'step']]);
      if (choice === 'step' || choice === 'Step back' || choice === 'step back' || choice === 'Step Back' ||
        choice === 'back' || choice === 'Back' || choice === 'leave' || choice === 'Leave') {
        Game.say(event ? 'You step back; the encounter remains.' : 'You step back.', '');
        return null;
      }
    }
    if (roll.options.surprise === 'foe') Game.say('The company is surprised.', 'bad');
    else if (roll.options.surprise === 'party') Game.say('The company strikes first.', 'good');
    return roll.options;
  }

  async function encounter(result) {
    const m = World.map(), event = eventForLetter(result.letter);
    if (!event) {
      Game.say('The encounter is no longer there.', 'bad');
      return null;
    }
    markSeen(event.mons);
    if (watchAvailable() && typeof Watch.encounter === 'function') return Watch.encounter(result, watchHooks());
    await dialogTell('Encounter', event.text || describeResult(result));
    const options = await prepareFight({ arena: event.arena || (m && m.arena) || 'dungeon' }, event);
    if (!options) return null;
    return api.fight(event.mons, options, result.letter);
  }

  async function wanderingFight(groups, options) {
    const group = groups && !Array.isArray(groups) && groups.mons ? groups.mons : groups;
    if (!group) return null;
    markSeen(group);
    const prepared = await prepareFight(options, null);
    if (!prepared) return null;
    return api.fight(group, prepared, null);
  }

  async function afterStep() {
    applyPoison();
    if (!G || !Game.able().length) {
      if (G) await showDefeat();
      return;
    }
    if (!overland() && watchAvailable() && typeof Watch.afterStep === 'function') {
      const watched = await Watch.afterStep(watchHooks());
      if (watched && watched.handled) return watched;
    }
    const groups = overland() ? null : Adventure.wander();
    if (groups) {
      const m = World.map();
      await wanderingFight(groups, { arena: (m && m.arena) || 'dungeon' });
    }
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
    const choice = await dialogAsk('Defeat', text, [['Load', 'load'], ['Title', 'title']], null);
    if (choice === 'load' || choice === 'Load') {
      if (typeof Screens !== 'undefined' && Screens && typeof Screens.saves === 'function') await Screens.saves('load');
      else if (typeof Screens !== 'undefined' && Screens && typeof Screens.show === 'function') await loadLatest();
      else Game.say('There are no saved journeys to continue.', 'bad');
    } else if (choice === 'title' || choice === 'Title') {
      if (typeof Screens !== 'undefined' && Screens && typeof Screens.title === 'function') Screens.title();
      else Game.say('The company has fallen.', 'bad');
    } else Game.say('The company has fallen.', 'bad');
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

  function wonBattle(end) {
    return !!end && (end === true || end.result === 'win');
  }

  async function fight(groups, options, letter) {
    if (!G) return { result: null, slain: [] };
    if (letter === undefined) letter = null;
    const oldBusy = api.busy;
    api.busy = true;
    stopHold();
    try {
      options = Object.assign({}, options || {});
      groups = resolveFightGroups(groups, letter);
      markSeen(groups);
      markFought(groups);
      api.refresh();
      if (!options.skipPreview) await dialogTell('Fight', fightContent(groups));
      const battleOptions = Object.assign({}, options);
      delete battleOptions.skipPreview;
      const end = await BattleView.run(groups, battleOptions);
      if (!end) return end;
      if (end.result === 'fled' && letter !== null && watchAvailable() && typeof Watch.fled === 'function') Watch.fled(letter);
      if (end.result === 'win') {
        const got = Adventure.won(letter, end.slain || []), lines = fightRewardLines(got);
        for (const line of lines) Game.say(line, 'good');
        reportDeed(eventForLetter(letter));
        Game.save('auto');
        await dialogTell('Victory', lines.join(' '));
      } else if (end.result === 'lose') {
        await showDefeat();
      } else {
        Game.say(letter === null ? 'The company steps back.' : 'The company steps back; the encounter remains.', 'bad');
      }
      return end;
    } finally {
      api.busy = oldBusy;
      api.refresh();
    }
  }

  async function openChest(result) {
    const event = eventFor(result);
    let guardTried = false;
    while (G) {
      const choice = await dialogAsk('Chest', event.text || describeResult(result), [
        ['Open', 'open'], ['Leave it', 'leave']
      ]);
      const opening = choice === 'open' || choice === 'Open' || choice === 'yes' || choice === true;
      if (!opening) {
        Game.say('You leave the chest.');
        return;
      }
      if (watchAvailable() && typeof Watch.touch === 'function') {
        const hidden = Watch.touch(result.letter);
        if (hidden) {
          const end = await Watch.encounter({ type: 'fight', letter: hidden }, watchHooks(), { ambush: true });
          if (!wonBattle(end) || !G || !Game.able().length) return;
        }
      }
      const got = Adventure.open(result.letter) || { ok: false, why: 'The chest cannot be opened.' };
      if (got.ok === false) {
        const why = got.why || (got.guard ? 'Its guard is still standing.' : 'The chest cannot be opened.');
        Game.say(why, 'bad');
        if (got.guard) {
          if (guardTried) return;
          guardTried = true;
          const end = await encounter({ type: 'fight', letter: got.guard });
          if (!wonBattle(end) || !G || !Game.able().length) return;
          continue;
        }
        return;
      }
      const reward = rewardText(got, 'The chest is empty.');
      const kind = num(got.gold) > 0 || (Array.isArray(got.items) && got.items.length) ? 'good' : '';
      Game.say(reward, kind);
      const hurt = hurtLines(got.hurt, event.trap);
      for (const line of hurt) Game.say(line, 'bad');
      reportDeed(event);
      Game.save('auto');
      await dialogTell('Chest', [reward].concat(hurt).join(' '));
      if (G && !Game.able().length) await showDefeat();
      return;
    }
  }

  async function readEvent(result) {
    const event = eventFor(result);
    await dialogTell('Event', event.text || describeResult(result));
    const got = Adventure.collect(result.letter) || { gold: 0, items: [] };
    const reward = rewardText(got, 'Nothing was hidden here.');
    const kind = num(got.gold) > 0 || (Array.isArray(got.items) && got.items.length) ? 'good' : '';
    Game.say(reward, kind);
    reportDeed(event);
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
    if (watchAvailable() && typeof Watch.touchGround === 'function') {
      const hidden = Watch.touchGround();
      if (hidden) {
        const end = await Watch.encounter({ type: 'fight', letter: hidden }, watchHooks(), { ambush: true });
        if (!wonBattle(end) || !G || !Game.able().length) return;
      }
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
    if (result.type === 'wall' || result.type === 'blocked') {
      const lines = Game.lines, last = lines[lines.length - 1], text = result.type === 'blocked' ? 'The way is blocked.' : WALL_LINE;
      if (!(lastWasWall && last && last.text === text)) Game.say(text, 'bad');
      lastWasWall = true;
      return;
    }
    const watchAfter = !overland() && ['trap', 'chest', 'text'].includes(result.type) &&
      watchAvailable() && typeof Watch.afterStep === 'function';
    if (result.type !== 'step') stopHold();
    lastWasWall = false;
    if (result.type === 'stairs') {
      const id = result.map || G.map, m = WORLD.maps[id];
      if (watchAvailable() && typeof Watch.enter === 'function') Watch.enter(id);
      Game.say('You enter ' + (m && m.name ? m.name : id) + '.', 'good');
      Game.save('auto');
      return;
    }
    if (result.type === 'gate') {
      stopHold();
      api.busy = true;
      const from = World.map();
      try {
        const choice = await dialogAsk('Leave the gate?', 'Do you wish to leave ' +
          (from && from.name ? from.name : G.map) + '?', [['Leave', 'leave'], ['Stay', 'stay']], 'stay');
        if (choice === 'leave' || choice === 'Leave' || choice === 'yes' || choice === true) {
          World.leave();
          const destination = World.map();
          if (watchAvailable() && typeof Watch.enter === 'function') Watch.enter();
          Game.say('You leave ' + (from && from.name ? from.name : G.map) + ' for ' +
            (destination && destination.name ? destination.name : G.map) + '.', 'good');
          Game.save('auto');
        } else Game.say('You stay by the gate.');
      } catch (error) {
        Game.say('The gate could not be opened.', 'bad');
      } finally {
        api.busy = false;
        api.refresh();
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
      if (result.type === 'site') await wildSite(result);
      else if (result.type === 'road') await travelDialog();
      else if (result.type === 'meet') await meeting(result);
      else if (result.type === 'service') await Town.visit(result.service);
      else if (result.type === 'fight') await encounter(result);
      else if (result.type === 'chest') await openChest(result);
      else if (result.type === 'text') await readEvent(result);
      else if (result.type === 'trap') {
        const hurt = Adventure.spring(result.trap), lines = hurtLines(hurt, result.trap);
        if (lines.length) for (const line of lines) Game.say(line, 'bad');
        else Game.say('The ' + result.trap + ' trap springs, but nobody is hurt.', 'good');
        if (G && !Game.able().length) await showDefeat();
      } else if (result.type === 'locked') await openLocked(result);
      else if (result.type === 'step') {
        await takeGround(result);
        await afterStep();
      } else Game.say(describeResult(result));
      if (watchAfter) await Watch.afterStep(watchHooks());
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

  async function campAttack(result, poisonBefore) {
    const oldBusy = api.busy;
    api.busy = true;
    try {
      api.refresh();
      applyPoison(poisonBefore);
      if (G && !Game.able().length) {
        await showDefeat();
        return result;
      }
      const m = World.map();
      await wanderingFight(result.mons, { arena: (m && m.arena) || 'dungeon' });
    } catch (error) {
      Game.say(error && error.message ? error.message : 'The camp fight could not be completed.', 'bad');
    } finally {
      api.busy = oldBusy;
      api.refresh();
    }
    return result;
  }

  function camp() {
    stopHold();
    if (!G) return null;
    if (overland()) return wildCamp();
    if (!Game.able().length) return defeatWithBusy();
    const before = Game.party().map(hero => ({ hero, hp: num(hero.hp) })), started = num(G.time);
    const poisonBefore = poisonSnapshot(), result = Adventure.camp();
    if (result && result.mons) {
      Game.say(result.why || 'Something attacks the camp.', 'bad');
      return campAttack(result, poisonBefore);
    }
    if (!result || result.ok === false) {
      Game.say(result && result.why ? result.why : 'You cannot camp here.', 'bad');
      if (num(G.time) !== started) applyPoison(poisonBefore);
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
      applyPoison(poisonBefore);
      Game.save('auto');
    }
    api.refresh();
    if (G && !Game.able().length) return defeatWithBusy();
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
        const letter = m.overland && typeof Wild !== 'undefined' && Wild && typeof Wild.at === 'function' ? Wild.at(x, y) : row[x];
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

  function openRecordDialog(method) {
    if (!G || dialogOpen()) return null;
    stopHold();
    const oldBusy = api.busy;
    api.busy = true;
    api.refresh();
    let answer;
    try {
      answer = method();
    } catch (error) {
      api.busy = oldBusy;
      Game.say('The record could not be opened.', 'bad');
      api.refresh();
      return null;
    }
    api.refresh();
    return Promise.resolve(answer).catch(error => {
      Game.say(error && error.message ? error.message : 'The record could not be completed.', 'bad');
      return null;
    }).finally(() => {
      api.busy = oldBusy;
      api.refresh();
    });
  }

  function journal() {
    if (!G) return null;
    if (typeof Records !== 'undefined' && Records && typeof Records.journal === 'function') {
      return openRecordDialog(Records.journal);
    }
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

  function bestiaryFigure(canvas, id, definition) {
    if (!canvas || typeof View === 'undefined' || !View || typeof View.figure !== 'function') return;
    try {
      const pen = canvas.getContext && canvas.getContext('2d');
      if (!pen) return;
      const fig = Object.assign({ shape: 'humanoid', tall: 6, colors: { main: '#8a6a52', second: '#4a3a32' } },
        definition && definition.fig ? definition.fig : {}, { monster: id });
      const tall = Math.max(48, Math.min(96, num(fig.tall, 6) * 18));
      View.figure(pen, fig, canvas.width / 2, canvas.height - 10, tall);
    } catch (error) {
      /* The name and statistics remain readable without a figure. */
    }
  }

  function bestiaryContent() {
    const content = make('div', '', { class: 'bestiary-dialog' });
    const records = G.bestiary && typeof G.bestiary === 'object' ? G.bestiary : {};
    const ids = Object.keys(records);
    if (!ids.length) {
      content.append(make('p', 'No monsters have been met yet.', { class: 'quiet' }));
      return content;
    }
    for (const id of ids) {
      const state = records[id] && typeof records[id] === 'object' ? records[id] : { seen: num(records[id]) };
      const seen = num(state.seen) > 0, fought = num(state.fought) > 0 || num(state.slain) > 0;
      const definition = own(WORLD.monsters, id) ? WORLD.monsters[id] : null;
      const card = make('article', '', { class: 'bestiary-entry', 'data-monster': id });
      card.append(make('h3', seen && definition ? definition.name || id : 'Unseen monster'));
      if (seen && definition) {
        const canvas = make('canvas', '', {
          width: '120', height: '140', class: 'bestiary-figure', role: 'img', 'aria-label': (definition.name || id) + ' figure'
        });
        bestiaryFigure(canvas, id, definition);
        card.append(canvas);
        if (definition.lore) card.append(make('p', definition.lore, { class: 'bestiary-lore' }));
      } else card.append(make('p', 'Not yet seen.', { class: 'quiet' }));
      if (fought && definition) {
        const stats = [
          'HD ' + definition.hd, 'HP ' + definition.hp, 'AC ' + definition.ac, 'THAC0 ' + definition.thac0,
          'Attacks ' + (Array.isArray(definition.atk) ? definition.atk.join(', ') : '—'),
          'Move ' + definition.mv, 'Morale ' + definition.ml, 'XP ' + definition.xp
        ];
        if (definition.gold !== undefined) stats.push('Gold ' + definition.gold);
        card.append(make('p', stats.join(' · '), { class: 'bestiary-numbers' }));
        card.append(make('p', 'Fought ' + num(state.fought) + ' · Slain ' + num(state.slain), { class: 'quiet' }));
      }
      content.append(card);
    }
    return content;
  }

  function bestiary() {
    if (!G) return null;
    if (typeof Records !== 'undefined' && Records && typeof Records.bestiary === 'function') {
      return openRecordDialog(Records.bestiary);
    }
    return openDialog('Bestiary', bestiaryContent(), [['Close', null]]);
  }

  function exportCompany() {
    if (!G) return Dialog.tell('Export', 'There is no company to export.');
    const ids = Game.party().map(hero => hero.id);
    if (!ids.length) return Dialog.tell('Export', 'There are no marching heroes to export.');
    if (typeof Library === 'undefined' || !Library || typeof Library.offer !== 'function') {
      return Dialog.tell('Export', 'The company export is not available.');
    }
    return Library.offer(Exchange.heroesOut(G, ids), 'Company');
  }

  function exportCampaign() {
    if (!G) return Dialog.tell('Export', 'There is no campaign to export.');
    const campaign = typeof Exchange.campaignOf === 'function' ? Exchange.campaignOf(G.module) : null;
    const file = campaign ? Exchange.campaignOut(campaign.id) : null;
    if (!file) return Dialog.tell('Export', 'That campaign is not available.');
    if (typeof Library === 'undefined' || !Library || typeof Library.offer !== 'function') {
      return Dialog.tell('Export', 'The campaign export is not available.');
    }
    return Library.offer(file, campaign.title || campaign.id);
  }

  function exportJourney() {
    if (!G) return Dialog.tell('Export', 'There is no journey to export.');
    if (typeof Library === 'undefined' || !Library || typeof Library.offer !== 'function') {
      return Dialog.tell('Export', 'The journey export is not available.');
    }
    const map = own(WORLD.maps, G.map) ? WORLD.maps[G.map] : null;
    return Library.offer(Exchange.saveOut(G), (map && map.name) || G.module || 'Journey');
  }

  function exportMenu() {
    if (!G || dialogOpen()) return null;
    const content = make('div', '', { class: 'menu-dialog' });
    content.append(make('p', 'Choose what to write to a file.'));
    const dialog = openDialog('Export', content, [
      ['Company', 'company'], ['Campaign', 'campaign'], ['Journey', 'journey'], ['Back', null]
    ]);
    if (!dialog) return null;
    return dialog.then(choice => {
      if (choice === 'company') return exportCompany();
      if (choice === 'campaign') return exportCampaign();
      if (choice === 'journey') return exportJourney();
      return null;
    }).catch(error => {
      Game.say('The export could not be completed.', 'bad');
      api.refresh();
      return null;
    });
  }

  function howToPlay() {
    const keys = [
      'W or ↑ forward; S or ↓ back;',
      'A and D or ← and → turn; Q and E sidestep;',
      'F search; R camp; M map; J journal; Escape menu.'
    ];
    return Dialog.tell('How to Play', keys.join(' '));
  }

  function menu() {
    if (!G || dialogOpen()) return null;
    const content = make('div', '', { class: 'menu-dialog' });
    const instructions = overland() ? 'WASD and arrows walk; Q/E/Z/C walk diagonally. Click the map to step. Enter visits.' :
      'W/S walk, A/D turn, Q/E sidestep. F search, R camp, M map, J journal.';
    content.append(make('p', instructions));
    const buttons = [
      ['Map', 'map'], ['Journal', 'journal'], ['Bestiary', 'bestiary'],
      ['Save', 'save'], ['Load', 'load'], ['Export', 'export']
    ];
    if (safeTown()) buttons.push(['Travel', 'travel']);
    buttons.push(['How to Play', 'help'], ['Quit to Title', 'title'], ['Back', null]);
    const dialog = openDialog('Menu', content, buttons);
    if (!dialog) return null;
    return dialog.then(choice => {
      if (choice === 'map') return showMap();
      if (choice === 'journal') return journal();
      if (choice === 'bestiary') return bestiary();
      if (choice === 'save' || choice === 'load') {
        if (battleActive()) return Dialog.tell('Saves', 'Saving and loading are unavailable during a battle.');
        if (typeof Screens !== 'undefined' && Screens && typeof Screens.saves === 'function') return Screens.saves(choice);
        return Dialog.tell('Saves', 'The save dialog is not available.');
      }
      if (choice === 'export') return exportMenu();
      if (choice === 'travel') return safeTown() ? travelDialog() :
        Dialog.tell('Travel', 'Travel is only available in a safe town.');
      if (choice === 'help') return howToPlay();
      if (choice === 'title') {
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
    if (!key || !G || !gameShowing() || dialogOpen()) return null;
    if (/^[1-6]$/.test(key)) {
      if (api.busy && !battleActive()) return null;
      const id = G.party && G.party[Number(key) - 1];
      return id ? openSheet(id) : null;
    }
    if (api.busy) return null;
    if (!Game.able().length) return defeatWithBusy();
    if (HOLD_KEYS.has(key) && held(key) && !fromRepeat) return null;
    if (!HOLD_KEYS.has(key)) stopHold();
    if (overland()) {
      if (own(WILD_KEYS, key)) return afterWildMove(WILD_KEYS[key][0], WILD_KEYS[key][1]);
      if (key === 'enter') return visitHere();
    }
    if (own(MOVE_KEYS, key)) return afterMove(MOVE_KEYS[key]);
    if (own(TURN_KEYS, key)) {
      World.turn(TURN_KEYS[key]);
      api.refresh();
      return true;
    }
    if (key === 'f') return overland() ? null : search();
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
    if (m && !m.overland && watchAvailable() && typeof Watch.visit === 'function') Watch.visit();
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

  /* The inn rests through Adventure; keep delayed poison on the same rest clock. */
  if (typeof Adventure !== 'undefined' && Adventure && typeof Adventure.inn === 'function' && !Adventure.inn.playPoison) {
    const originalInn = Adventure.inn;
    const innWithPoison = function() {
      const snapshot = poisonSnapshot(), answer = originalInn.apply(this, arguments);
      if (answer && answer.ok) applyPoison(snapshot);
      return answer;
    };
    innWithPoison.playPoison = true;
    Adventure.inn = innWithPoison;
  }

  /* Town owns its dialog; add the creator without changing the town module. */
  let innVisit = null, innObserver = null;

  function addInnCreateButton() {
    const dialog = document.getElementById('dialog');
    if (!dialog || dialog.hidden) return;
    const actions = dialog.querySelector('.town-actions');
    if (!actions || actions.querySelector('[data-town-action="new-hero"]')) return;
    const button = make('button', 'New Hero', {
      type: 'button', 'data-town-action': 'new-hero', 'data-act': 'new-hero'
    });
    button.addEventListener('click', async () => {
      if (button.disabled || !innVisit) return;
      button.disabled = true;
      const waiting = innVisit;
      const leave = dialog.querySelector('[data-town-action="leave"]');
      if (leave) leave.click();
      try {
        await waiting;
        innVisit = null;
        if (typeof Create !== 'undefined' && Create && typeof Create.open === 'function' && !battleActive()) {
          await Create.open();
        }
        if (G && !battleActive()) innVisit = Town.visit('inn');
      } catch (error) {
        if (!dialogOpen()) await Dialog.tell('New Hero', 'The hero creator could not be opened.');
      }
    });
    actions.append(button);
  }

  function watchInn(service, promise) {
    if (innObserver) innObserver.disconnect();
    innVisit = promise;
    if (service !== 'inn' || typeof MutationObserver === 'undefined') {
      if (service === 'inn') addInnCreateButton();
      return;
    }
    const dialog = document.getElementById('dialog');
    if (!dialog) return;
    innObserver = new MutationObserver(() => {
      if (!dialog.hidden) addInnCreateButton();
    });
    innObserver.observe(dialog, { childList: true, subtree: true });
    addInnCreateButton();
  }

  if (typeof Town !== 'undefined' && Town && typeof Town.visit === 'function' && !Town.visit.createHero) {
    const originalTownVisit = Town.visit;
    const townWithCreate = function(service) {
      const promise = originalTownVisit.apply(this, arguments);
      watchInn(service, promise);
      return promise;
    };
    townWithCreate.createHero = true;
    Town.visit = townWithCreate;
  }

  /* BattleView captures keys on document; number keys still open a read-only sheet. */
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', event => {
      const pressed = normalize(event.key), target = event.target;
      if (!/^[1-6]$/.test(pressed) || !battleActive() || !gameShowing() || dialogOpen()) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (target && (target.isContentEditable || typeof target.matches === 'function' &&
        target.matches('input, textarea, select'))) return;
      const id = G && G.party && G.party[Number(pressed) - 1];
      if (!id) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      openSheet(id);
    }, true);
  }

  Object.assign(api, {
    start, refresh, key, happen, fight, hold, release, releaseAll: stopHold, held,
    map: showMap, journal, menu, bestiary, howToPlay, help: howToPlay,
    exportCompany, exportCampaign, exportJourney, exportMenu,
    search, camp, drawMap, fightPreview: fightContent
  });
  return api;
})();
