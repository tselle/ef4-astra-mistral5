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
    if (!G || typeof document === 'undefined' || !document || typeof document.getElementById !== 'function') return;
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

  function dialogTell(title, text) {
    if (typeof Dialog === 'undefined' || !Dialog || typeof Dialog.tell !== 'function') return Promise.resolve(null);
    return Dialog.tell(title, text);
  }

  function dialogAsk(title, text, buttons, fallback = buttons[0][1]) {
    if (typeof Dialog === 'undefined' || !Dialog || typeof Dialog.ask !== 'function') return Promise.resolve(fallback);
    return Dialog.ask(title, text, buttons);
  }

  function monsterDef(id) {
    return typeof WORLD !== 'undefined' && WORLD && WORLD.monsters ? WORLD.monsters[id] || null : null;
  }

  function monsterName(id) {
    const def = monsterDef(id);
    return def && def.name ? def.name : String(id);
  }

  function markFightSeen(groups) {
    if (!G) return;
    if (!G.bestiary) G.bestiary = {};
    const ids = new Set();
    for (const group of Array.isArray(groups) ? groups : []) {
      if (!group || !group[0] || ids.has(group[0])) continue;
      const id = group[0];
      ids.add(id);
      const old = G.bestiary[id] && typeof G.bestiary[id] === 'object' ? G.bestiary[id] : {};
      G.bestiary[id] = Object.assign({}, old, { seen: old.seen || 1, fought: num(old.fought) + 1, slain: num(old.slain) });
    }
  }

  function fightContent(groups) {
    const list = Array.isArray(groups) ? groups : [];
    const summary = list.map(group => {
      const raw = group && group.length > 1 ? group[1] : '?';
      return monsterName(group && group[0]) + ' × ' + String(raw === undefined || raw === null ? '?' : raw);
    }).join('; ');
    if (typeof document === 'undefined' || !document || typeof make !== 'function') return summary || 'Monsters appear.';
    const content = make('div', '', { class: 'fight-enemies' });
    for (const group of list) {
      const id = group && group[0], def = monsterDef(id), raw = group && group.length > 1 ? group[1] : '?';
      const count = String(raw === undefined || raw === null ? '?' : raw), name = monsterName(id);
      const row = make('div', '', { class: 'fight-enemy', 'data-monster': String(id) });
      const canvas = make('canvas', '', {
        width: '120', height: '140', class: 'fight-figure', role: 'img', 'aria-label': name + ' figure',
        'data-monster': String(id)
      });
      let pen = null;
      try { pen = canvas.getContext && canvas.getContext('2d'); } catch (error) { pen = null; }
      if (pen && typeof View !== 'undefined' && View && typeof View.figure === 'function') {
        const fig = Object.assign({ shape: 'humanoid', tall: 6, colors: { main: '#8a6a52', second: '#4a3a32' } },
          def && def.fig ? def.fig : {}, { monster: id });
        const tall = Math.max(48, Math.min(96, num(fig.tall, 6) * 18));
        try { View.figure(pen, fig, 60, 130, tall); } catch (error) { /* The name and count remain readable. */ }
      }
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
    await dialogTell('Encounter', event.text || describeResult(result));
    const options = await prepareFight({ arena: event.arena || (m && m.arena) || 'dungeon' }, event);
    if (!options) return null;
    return api.fight(event.mons, options, result.letter);
  }

  async function wanderingFight(groups, options) {
    const group = groups && !Array.isArray(groups) && groups.mons ? groups.mons : groups;
    if (!group) return null;
    const prepared = await prepareFight(options, null);
    if (!prepared) return null;
    return api.fight(group, prepared, null);
  }

  async function afterStep() {
    applyPoison();
    const groups = Adventure.wander();
    if (!G || !Game.able().length) {
      if (G) await showDefeat();
      return;
    }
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
      options = options || {};
      markFightSeen(groups);
      api.refresh();
      await dialogTell('Fight', fightContent(groups));
      const end = await BattleView.run(groups, options);
      if (!end) return end;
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

  Object.assign(api, {
    start, refresh, key, happen, fight, hold, release, releaseAll: stopHold, held,
    map: showMap, journal, menu, search, camp, drawMap
  });
  return api;
})();
