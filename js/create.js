'use strict';

const Create = (() => {
  const ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  const ABILITY_NAMES = { str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA' };
  const MAGE_BOOK = ['magicmissile', 'sleep', 'armor', 'burninghands', 'shield'];
  const FOES = ['goblin', 'orc', 'kobold', 'undead', 'giant', 'troll'];
  const COLORS = ['#3f6fb5', '#b8433a', '#3e8a4e', '#8a5a3a', '#7a4fa8', '#c08a2e'];
  let session = null;

  const own = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const nameLength = value => Array.from(String(value || '')).length;

  function battleActive() {
    if (typeof Battle !== 'undefined' && Battle && Battle.b && !Battle.b.result) return true;
    return typeof BattleView !== 'undefined' && BattleView && !!BattleView.active;
  }

  function raceOf(id) {
    return own(CORE.RACES, id) ? CORE.RACES[id] : null;
  }

  function classOf(id) {
    return own(CORE.CLASSES, id) ? CORE.CLASSES[id] : null;
  }

  function adjusted(raw, race, ability) {
    return num(raw[ability]) + num(race && race.adj && race.adj[ability]);
  }

  function rawFits(raw, race, cls) {
    for (const ability of ABILITIES) {
      const value = num(raw[ability]);
      const limit = race && race.lim && race.lim[ability];
      if (limit && (value < num(limit[0], 3) || value > num(limit[1], 18))) return false;
      const final = adjusted(raw, race, ability);
      const minimum = cls && cls.min && cls.min[ability] !== undefined ? num(cls.min[ability]) : 3;
      if (final < Math.max(3, minimum) || final > 19) return false;
    }
    return true;
  }

  function oneRoll() {
    const raw = {};
    for (const ability of ABILITIES) {
      const dice = [Rules.d(6), Rules.d(6), Rules.d(6), Rules.d(6)];
      dice.sort((a, b) => a - b);
      raw[ability] = dice[1] + dice[2] + dice[3];
    }
    return raw;
  }

  function repair(raw, race, cls) {
    const scores = {};
    for (const ability of ABILITIES) {
      const limit = race && race.lim && race.lim[ability];
      let value = num(raw[ability], 10);
      if (limit) value = clamp(value, num(limit[0], 3), num(limit[1], 18));
      let final = value + num(race && race.adj && race.adj[ability]);
      const minimum = cls && cls.min && cls.min[ability] !== undefined ? num(cls.min[ability]) : 3;
      const needed = Math.max(3, minimum);
      if (final < needed) {
        value += needed - final;
        final = value + num(race && race.adj && race.adj[ability]);
      }
      if (final < needed) final = needed;
      if (final > 19) {
        value -= final - 19;
        final = 19;
      }
      scores[ability] = clamp(final, 3, 19);
    }
    return scores;
  }

  function rollScores(raceId, classId) {
    const race = raceOf(raceId), cls = classOf(classId);
    if (!race || !cls) return null;
    let raw = oneRoll(), attempts = 1;
    while (!rawFits(raw, race, cls) && attempts < 500) {
      raw = oneRoll();
      attempts++;
    }
    const fits = rawFits(raw, race, cls);
    const scores = fits ? {} : repair(raw, race, cls);
    if (fits) for (const ability of ABILITIES) scores[ability] = adjusted(raw, race, ability);
    let strx = 0;
    if (cls.group === 'war' && scores.str === 18) strx = Rules.d(100);
    return { raw, scores, strx, attempts, repaired: !fits };
  }

  function hitPoints(classId, con) {
    const cls = classOf(classId) || {};
    const score = clamp(Math.round(num(con, 10)), 3, 19);
    let bonus = num(CORE.CONSTITUTION[score]);
    if (cls.group !== 'war' && cls.group !== 'pri') bonus = Math.min(2, bonus);
    return Math.max(1, num(cls.hd, 1) + bonus);
  }

  function weaponChoices(raceId) {
    const small = ['dwarf', 'gnome', 'halfling'].includes(raceId);
    return Object.keys(CORE.ITEMS).filter(id => {
      const definition = CORE.ITEMS[id];
      return definition && definition.t === 'w' && definition.base === id && !(small && definition.large);
    });
  }

  function canUse(record, ref) {
    if (typeof Rules === 'undefined' || !Rules || typeof Rules.canUse !== 'function') return true;
    const answer = Rules.canUse(record, ref);
    return !answer || answer.ok !== false;
  }

  function makeRecord(session) {
    const fields = session.fields;
    const race = raceOf(fields.race.value), cls = classOf(fields.cls.value);
    if (!race || !cls || !race.cls.includes(fields.cls.value)) return null;
    const name = fields.name.value.trim();
    if (!name || nameLength(name) < 1 || nameLength(name) > 20) return null;
    if (!session.scores) return null;
    if (session.raceId && (session.raceId !== fields.race.value || session.classId !== fields.cls.value)) return null;
    const align = fields.align.value;
    if (!own(CORE.ALIGNMENTS, align) || !cls.align.includes(align)) return null;
    const color = fields.color.value;
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) return null;
    const record = {
      name,
      race: fields.race.value,
      cls: fields.cls.value,
      align,
      color,
      strx: num(session.strx),
      lvl: 1,
      xp: 0,
      maxhp: hitPoints(fields.cls.value, session.scores.con),
      eq: {},
      inv: ['dagger'],
      book: fields.cls.value === 'M' ? MAGE_BOOK.slice() : [],
      prep: {}
    };
    for (const ability of ABILITIES) {
      const value = num(session.scores[ability]);
      const minimum = cls.min && cls.min[ability] !== undefined ? num(cls.min[ability]) : 3;
      if (!Number.isInteger(value) || value < Math.max(3, minimum) || value > 19) return null;
      record[ability] = value;
    }
    if (fields.cls.value === 'F') {
      const spec = fields.spec.value;
      if (!weaponChoices(record.race).includes(spec) || !canUse(record, spec)) return null;
      record.spec = spec;
      record.eq.melee = spec;
    }
    if (fields.cls.value === 'R') {
      if (!FOES.includes(fields.foe.value)) return null;
      record.foe = fields.foe.value;
    }
    if (!record.eq.melee && canUse(record, 'dagger')) record.eq.melee = 'dagger';
    return record;
  }

  function fillSelect(select, entries, selected) {
    select.replaceChildren();
    for (const [value, label] of entries) {
      const option = make('option', label, { value });
      select.append(option);
    }
    if (entries.some(entry => entry[0] === selected)) select.value = selected;
    else if (entries.length) select.value = entries[0][0];
  }

  function syncChoices(current, reroll) {
    const race = raceOf(current.fields.race.value) || CORE.RACES[Object.keys(CORE.RACES)[0]];
    const raceId = Object.keys(CORE.RACES).find(id => CORE.RACES[id] === race) || Object.keys(CORE.RACES)[0];
    current.fields.race.value = raceId;
    const classes = Object.keys(CORE.CLASSES).filter(id => race.cls.includes(id)).map(id => [id, CORE.CLASSES[id].name]);
    fillSelect(current.fields.cls, classes, current.fields.cls.value);
    const cls = classOf(current.fields.cls.value) || CORE.CLASSES[classes[0][0]];
    const aligns = cls.align.filter(id => own(CORE.ALIGNMENTS, id)).map(id => [id, CORE.ALIGNMENTS[id]]);
    fillSelect(current.fields.align, aligns, current.fields.align.value);
    const weapons = weaponChoices(raceId).map(id => [id, (CORE.ITEMS[id] || {}).name || id]);
    fillSelect(current.fields.spec, weapons, current.fields.spec.value);
    fillSelect(current.fields.foe, FOES.map(id => [id, id[0].toUpperCase() + id.slice(1)]), current.fields.foe.value);
    current.fields.specRow.hidden = current.fields.cls.value !== 'F';
    current.fields.foeRow.hidden = current.fields.cls.value !== 'R';
    if (reroll) roll(current);
    else preview(current);
  }

  function drawPreview(current, record) {
    const canvas = current.previewCanvas;
    if (!canvas || typeof View === 'undefined' || !View || typeof View.figure !== 'function') return;
    try {
      const pen = canvas.getContext && canvas.getContext('2d');
      if (!pen) return;
      pen.clearRect(0, 0, canvas.width, canvas.height);
      const figure = Object.assign({ shape: 'humanoid' }, record || {});
      View.figure(pen, figure, canvas.width / 2, canvas.height - 10, canvas.height - 20);
    } catch (error) {
      /* The written preview remains available if a portrait cannot be drawn. */
    }
  }

  function preview(current) {
    if (!current || current.closed) return;
    const record = makeRecord(current) || {
      name: current.fields.name.value.trim() || 'Unnamed hero',
      race: current.fields.race.value,
      cls: current.fields.cls.value,
      align: current.fields.align.value,
      color: current.fields.color.value,
      strx: num(current.strx),
      lvl: 1,
      maxhp: current.scores ? hitPoints(current.fields.cls.value, current.scores.con) : 1,
      eq: {},
      inv: ['dagger'],
      spec: current.fields.cls.value === 'F' ? current.fields.spec.value : undefined,
      foe: current.fields.cls.value === 'R' ? current.fields.foe.value : undefined,
      book: current.fields.cls.value === 'M' ? MAGE_BOOK.slice() : []
    };
    if (current.scores) for (const ability of ABILITIES) record[ability] = num(current.scores[ability]);
    const race = raceOf(record.race) || {}, cls = classOf(record.cls) || {};
    current.previewName.textContent = record.name;
    current.previewKind.textContent = (race.name || record.race) + ' ' + (cls.name || record.cls) + ' · ' +
      (CORE.ALIGNMENTS[record.align] || record.align);
    current.previewStats.replaceChildren();
    for (const ability of ABILITIES) {
      const exceptional = num(record.strx) === 100 ? '00' : String(num(record.strx));
      const value = num(record[ability], 0) + (ability === 'str' && num(record.strx) > 0 ? '/' + exceptional : '');
      current.previewStats.append(make('span', ABILITY_NAMES[ability] + ' ' + value, {
        class: 'create-stat', 'data-ability': ability
      }));
    }
    const specialty = record.spec ? ' · Specialty ' + ((CORE.ITEMS[record.spec] || {}).name || record.spec) :
      record.foe ? ' · Enemy ' + record.foe : '';
    current.previewDetail.textContent = 'Level 1 · ' + num(record.maxhp, 1) + ' hit points · Dagger' + specialty +
      (record.book && record.book.length ? ' · ' + record.book.map(id => (CORE.SPELLS[id] || {}).name || id).join(', ') : '');
    current.previewGold.textContent = 'Starting gold: ' + (cls.gold || '0') + ' × 10, added to the shared purse.';
    drawPreview(current, record);
  }

  function roll(current) {
    if (!current || current.closed) return null;
    const result = rollScores(current.fields.race.value, current.fields.cls.value);
    if (!result) {
      current.message.textContent = 'Choose a legal race and class first.';
      current.message.className = 'create-message bad';
      return null;
    }
    current.scores = result.scores;
    current.raw = result.raw;
    current.strx = result.strx;
    current.attempts = result.attempts;
    current.raceId = current.fields.race.value;
    current.classId = current.fields.cls.value;
    current.message.textContent = result.repaired ? 'The last roll was raised to meet the class minimum.' : '';
    current.message.className = 'create-message' + (result.repaired ? ' quiet' : '');
    preview(current);
    return result;
  }

  function close(current, value) {
    if (!current || current.closed) return;
    current.closed = true;
    if (session === current) session = null;
    const dialog = document.getElementById('dialog');
    if (dialog) {
      dialog.classList.remove('create-open');
      dialog.removeAttribute('role');
      dialog.removeAttribute('aria-label');
      dialog.replaceChildren();
      dialog.hidden = true;
    }
    if (typeof Dialog !== 'undefined' && Dialog) Dialog.open = false;
    current.resolve(value);
  }

  function refreshAfterCreate(hero) {
    if (typeof Screens !== 'undefined' && Screens && Screens.now === 'assembly' && typeof Screens.assembly === 'function') {
      Screens.assembly();
    } else if (typeof Play !== 'undefined' && Play && typeof Play.refresh === 'function') Play.refresh();
    return hero;
  }

  function commit(current) {
    if (!current || current.closed || current.busy) return null;
    if (!G || !Array.isArray(G.roster)) {
      current.message.textContent = 'Assemble or load a company before creating a hero.';
      current.message.className = 'create-message bad';
      return null;
    }
    if (battleActive()) {
      current.message.textContent = 'A new hero cannot be created during a battle.';
      current.message.className = 'create-message bad';
      return null;
    }
    const record = makeRecord(current);
    if (!record) {
      current.message.textContent = 'Enter a name of 1 to 20 characters and choose legal options.';
      current.message.className = 'create-message bad';
      return null;
    }
    if (G.roster.length >= 60) {
      current.message.textContent = 'The roster already holds sixty heroes.';
      current.message.className = 'create-message bad';
      return null;
    }
    current.busy = true;
    let ready = null, oldGold = num(G.gold), goldAdded = false;
    try {
      ready = Exchange.readyHero(record);
      G.roster.push(ready);
      Game.prepare(ready);
      const file = Exchange.heroesOut(G, [ready.id]);
      const checked = ExchangeCheck.inspect(JSON.stringify(file));
      if (!checked.ok || !file.heroes.length) {
        const at = G.roster.indexOf(ready);
        if (at >= 0) G.roster.splice(at, 1);
        ready = null;
        current.message.textContent = 'The hero could not be exported: ' + (checked.errors[0] || 'invalid hero file.');
        current.message.className = 'create-message bad';
        return null;
      }
      const gold = Math.max(0, Rules.roll((CORE.CLASSES[record.cls] || {}).gold || '0') * 10);
      G.gold = num(G.gold) + gold;
      goldAdded = true;
      Game.say(record.name + ' joins the roster with a dagger and ' + gold + ' gold for the company.', 'good');
      close(current, refreshAfterCreate(ready));
      return ready;
    } catch (error) {
      if (ready && G && Array.isArray(G.roster)) {
        const at = G.roster.indexOf(ready);
        if (at >= 0) G.roster.splice(at, 1);
      }
      if (goldAdded) G.gold = oldGold;
      current.message.textContent = 'The hero could not be created: ' + (error && error.message ? error.message : 'unknown error.');
      current.message.className = 'create-message bad';
      return null;
    } finally {
      current.busy = false;
    }
  }

  function field(labelText, control, className) {
    const label = make('label', '', { class: className || 'create-field' });
    label.append(make('span', labelText, { class: 'create-label' }), control);
    return label;
  }

  function open() {
    if (session && !session.closed) return Promise.resolve(null);
    if (typeof document === 'undefined' || !G || battleActive()) return Promise.resolve(null);
    if (typeof Dialog !== 'undefined' && Dialog && Dialog.open) return Promise.resolve(null);
    const dialog = document.getElementById('dialog');
    if (!dialog) return Promise.resolve(null);
    let resolve;
    const promise = new Promise(done => {
      resolve = done;
    });
    const current = {
      dialog, resolve, closed: false, busy: false, scores: null, raw: null, strx: 0, attempts: 0,
      fields: {}, message: null, previewName: null, previewKind: null, previewStats: null,
      previewDetail: null, previewGold: null, previewCanvas: null
    };
    session = current;
    dialog.classList.add('create-open');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-label', 'Create a new hero');
    dialog.replaceChildren();
    dialog.append(make('h2', 'New Hero'));
    const form = make('form', '', { class: 'create-form' });
    const name = make('input', '', {
      type: 'text', name: 'name', autocomplete: 'off', placeholder: 'Hero name', required: 'required',
      'aria-label': 'Hero name', 'aria-required': 'true'
    });
    const race = make('select', '', { name: 'race', 'aria-label': 'Race' });
    const cls = make('select', '', { name: 'cls', 'aria-label': 'Class' });
    const align = make('select', '', { name: 'align', 'aria-label': 'Alignment' });
    const color = make('input', '', { type: 'color', name: 'color', value: COLORS[0], 'aria-label': 'Color' });
    const spec = make('select', '', { name: 'spec', 'aria-label': 'Fighter weapon specialty' });
    const foe = make('select', '', { name: 'foe', 'aria-label': 'Ranger enemy' });
    current.fields = { name, race, cls, align, color, spec, foe };
    const specRow = field('Fighter weapon', spec, 'create-field create-special');
    const foeRow = field('Ranger enemy', foe, 'create-field create-special');
    current.fields.specRow = specRow;
    current.fields.foeRow = foeRow;
    form.append(
      field('Name (1–20 characters)', name),
      field('Race', race),
      field('Class', cls),
      field('Alignment', align),
      field('Color', color),
      specRow,
      foeRow
    );
    const previewPanel = make('section', '', { class: 'create-preview', 'aria-live': 'polite' });
    const canvas = make('canvas', '', {
      width: '120', height: '150', class: 'create-figure', role: 'img', 'aria-label': 'Hero preview'
    });
    current.previewCanvas = canvas;
    current.previewName = make('h3', 'Unnamed hero', { class: 'create-preview-name' });
    current.previewKind = make('p', '', { class: 'create-preview-kind quiet' });
    current.previewStats = make('div', '', { class: 'create-preview-stats' });
    current.previewDetail = make('p', '', { class: 'create-preview-detail' });
    current.previewGold = make('p', '', { class: 'create-preview-gold quiet' });
    previewPanel.append(canvas, make('div', '', { class: 'create-preview-copy' }, [
      current.previewName, current.previewKind, current.previewStats, current.previewDetail, current.previewGold
    ]));
    current.message = make('p', '', { class: 'create-message', role: 'status' });
    const actions = make('div', '', { class: 'dialog-actions create-actions' });
    const rollButton = make('button', 'Roll', { type: 'button', 'data-act': 'roll', 'data-create-action': 'roll' });
    const createButton = make('button', 'Create Hero', { type: 'button', 'data-act': 'ok', 'data-create-action': 'create' });
    const cancelButton = make('button', 'Cancel', { type: 'button', 'data-create-action': 'cancel' });
    rollButton.addEventListener('click', () => roll(current));
    createButton.addEventListener('click', () => commit(current));
    cancelButton.addEventListener('click', () => close(current, null));
    name.addEventListener('input', () => preview(current));
    color.addEventListener('input', () => preview(current));
    race.addEventListener('change', () => syncChoices(current, true));
    cls.addEventListener('change', () => syncChoices(current, true));
    align.addEventListener('change', () => preview(current));
    spec.addEventListener('change', () => preview(current));
    foe.addEventListener('change', () => preview(current));
    form.addEventListener('submit', event => {
      event.preventDefault();
      commit(current);
    });
    actions.append(rollButton, createButton, cancelButton);
    dialog.append(form, previewPanel, current.message, actions);
    dialog.hidden = false;
    Dialog.open = true;
    fillSelect(race, Object.keys(CORE.RACES).map(id => [id, CORE.RACES[id].name]), 'human');
    syncChoices(current, false);
    roll(current);
    name.focus({ preventScroll: true });
    return promise;
  }

  const api = { open, roll: rollScores, record: makeRecord, hitPoints, repair };
  return api;
})();
