'use strict';

const Sheet = (() => {
  let active = null;

  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const array = value => Array.isArray(value) ? value : [];
  const dialogNode = () => typeof document === 'undefined' ? null : document.getElementById('dialog');
  const heroName = hero => hero && hero.name ? hero.name : 'Hero';
  const itemName = ref => {
    const definition = item(ref);
    return definition && definition.name ? definition.name : String(ref);
  };
  const dead = hero => !!hero && (!!hero.dead || num(hero.hp, 0) <= -10);
  const slotNames = {
    melee: 'Melee', missile: 'Missile', armor: 'Armor', shield: 'Shield',
    ring1: 'Ring 1', ring2: 'Ring 2', cloak: 'Cloak', boots: 'Boots',
    gloves: 'Gloves', belt: 'Belt', neck: 'Neck', charm: 'Charm'
  };
  const abilityNames = {
    str: 'Strength', dex: 'Dexterity', con: 'Constitution',
    int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma'
  };
  const saveNames = [
    'Paralysis / poison / death', 'Rod / staff / wand', 'Petrification / polymorph', 'Breath', 'Spell'
  ];
  const skillNames = { ol: 'Open locks', ft: 'Find traps', ms: 'Move silently', hs: 'Hide in shadows', hn: 'Hear noise' };

  function battleActive() {
    if (typeof Battle !== 'undefined' && Battle && Battle.b && !Battle.b.result) return true;
    return typeof BattleView !== 'undefined' && BattleView && !!BattleView.active;
  }

  function refreshPlay() {
    try {
      if (typeof Play !== 'undefined' && Play && typeof Play.refresh === 'function') Play.refresh();
      if (typeof Screens !== 'undefined' && Screens && Screens.now === 'assembly' &&
        typeof Screens.assembly === 'function') Screens.assembly();
    } catch (error) {
      /* The sheet remains usable if the playing screen is not present. */
    }
  }

  function close(session, value = null) {
    if (!session || session.closed) return;
    session.closed = true;
    if (active === session) active = null;
    const dialog = dialogNode();
    if (dialog) {
      dialog.classList.remove('sheet-open');
      dialog.removeAttribute('data-sheet-hero');
      dialog.removeAttribute('role');
      dialog.removeAttribute('aria-label');
      dialog.replaceChildren();
      dialog.hidden = true;
    }
    if (typeof Dialog !== 'undefined' && Dialog) Dialog.open = false;
    session.resolve(value);
    refreshPlay();
  }

  function section(parent, title, className = '') {
    const node = make('section', '', { class: 'sheet-section ' + className });
    if (title) node.append(make('h3', title, { class: 'sheet-heading' }));
    parent.append(node);
    return node;
  }

  function refuse(session, why) {
    session.message = why || 'That action cannot be completed.';
    session.messageKind = 'bad';
  }

  function commit(session, text, kind = 'good') {
    session.message = text;
    session.messageKind = kind;
    try {
      const answer = Game.save('auto');
      if (answer && answer.ok === false) session.message += ' ' + answer.why;
    } catch (error) {
      /* Saving is optional; the sheet still reflects the changed hero. */
    }
  }

  function mutable(session) {
    session.readOnly = battleActive();
    if (session.readOnly) {
      refuse(session, 'In battle the sheet is read-only; nothing can be changed.');
      return false;
    }
    return true;
  }

  function currentHero(session) {
    return G && typeof Game !== 'undefined' && Game ? Game.hero(session.heroId) : null;
  }

  async function ask(session, title, text, buttons) {
    if (typeof Dialog === 'undefined' || !Dialog || typeof Dialog.ask !== 'function') return null;
    session.nested = true;
    try {
      return await Dialog.ask(title, text, buttons);
    } finally {
      session.nested = false;
    }
  }

  function makeButton(session, label, action, handler, options = {}) {
    const attributes = { type: 'button', 'data-sheet-action': action };
    for (const [key, value] of Object.entries(options.data || {})) {
      const name = key.startsWith('data-') || key.startsWith('aria-') ? key : 'data-' + key;
      attributes[name] = String(value);
    }
    const button = make('button', label, attributes);
    button.disabled = !!options.disabled || (session.readOnly && !options.always);
    if (options.aria) button.setAttribute('aria-label', options.aria);
    if (options.why) {
      button.title = options.why;
      if (!options.aria) button.setAttribute('aria-label', label + ': ' + options.why);
    }
    button.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      if (session.busy || session.closed || button.disabled) return;
      session.readOnly = battleActive();
      if (session.readOnly && !options.always) {
        refuse(session, 'In battle the sheet is read-only; nothing can be changed.');
        draw(session);
        return;
      }
      session.busy = true;
      const dialog = dialogNode();
      if (dialog) for (const other of dialog.querySelectorAll('button')) other.disabled = true;
      let result;
      try {
        result = handler();
      } catch (error) {
        refuse(session, error && error.message ? error.message : 'That action could not be completed.');
      }
      Promise.resolve(result).catch(error => {
        refuse(session, error && error.message ? error.message : 'That action could not be completed.');
      }).finally(() => {
        const redraw = !session.closed && active === session;
        session.busy = redraw;
        if (redraw) {
          refreshPlay();
          session.busy = false;
          draw(session);
        } else session.busy = false;
      });
    });
    return button;
  }

  function actionButton(session, container, label, action, handler, options = {}) {
    const button = makeButton(session, label, action, handler, options);
    container.append(button);
    if (options.why) container.append(make('span', options.why, { class: 'sheet-reason bad' }));
    return button;
  }

  function drawFigure(canvas, hero) {
    try {
      const pen = canvas.getContext && canvas.getContext('2d');
      if (!pen || typeof View === 'undefined' || !View || typeof View.figure !== 'function') return;
      const figure = Object.assign({ shape: 'humanoid' }, hero);
      View.figure(pen, figure, canvas.width / 2, canvas.height - 10, canvas.height - 20);
    } catch (error) {
      /* The written name and statistics remain available without a portrait. */
    }
  }

  function nextLevelText(hero) {
    const table = CORE.XP[hero.cls] || [], level = Math.max(1, Math.floor(num(hero.lvl, 1)));
    const next = Number(table[level]);
    if (!Number.isFinite(next)) return 'No further level';
    const remaining = Math.max(0, next - num(hero.xp));
    return 'Next level needs ' + next + ' XP (' + remaining + ' more)';
  }

  function abilityText(hero, key) {
    if (key !== 'str') return String(num(hero[key], 0));
    const score = Math.floor(num(hero.str, 0)), extra = Math.floor(num(hero.strx));
    if (score === 18 && extra > 0) return '18/' + (extra === 100 ? '00' : String(extra).padStart(2, '0'));
    return String(score);
  }

  function signed(value) {
    const n = num(value);
    return n > 0 ? '+' + n : String(n);
  }

  function attackText(value) {
    const n = Math.max(0, Math.floor(num(value, 2)));
    return n % 2 ? n + '/2' : String(n / 2);
  }

  function drawHead(parent, hero) {
    const head = section(parent, '', 'sheet-head');
    const canvas = make('canvas', '', {
      width: '120', height: '150', class: 'sheet-figure', role: 'img',
      'aria-label': heroName(hero) + ' figure'
    });
    const identity = make('div', '', { class: 'sheet-identity' });
    const race = CORE.RACES[hero.race] || {}, cls = CORE.CLASSES[hero.cls] || {};
    const alignment = CORE.ALIGNMENTS[hero.align] || hero.align || 'Unknown';
    identity.append(make('h3', heroName(hero), { class: 'sheet-name' }));
    identity.append(make('p', (race.name || hero.race || 'Unknown race') + ' · ' +
      (cls.name || hero.cls || 'Unknown class'), { class: 'sheet-kind' }));
    identity.append(make('p', 'Level ' + num(hero.lvl) + ' · ' + alignment + ' (' + (hero.align || '—') + ')', {
      class: 'sheet-level'
    }));
    identity.append(make('p', 'Experience: ' + num(hero.xp) + ' · ' + nextLevelText(hero), { class: 'sheet-experience' }));
    head.append(canvas, identity);
    drawFigure(canvas, hero);
  }

  function stat(parent, label, value, key) {
    const row = make('div', '', { class: 'sheet-stat', 'data-stat': key, 'data-value': String(value) });
    row.append(make('span', label + ' ', { class: 'sheet-label' }), make('strong', String(value), { class: 'sheet-value' }));
    parent.append(row);
  }

  function drawNumbers(parent, hero) {
    const numbers = section(parent, 'Numbers', 'sheet-numbers');
    const abilities = make('div', '', { class: 'sheet-abilities' });
    for (const key of CORE.ABILITIES) {
      const value = abilityText(hero, key);
      const row = make('div', '', { class: 'sheet-ability', 'data-ability': key, 'data-value': value });
      row.append(make('span', (abilityNames[key] || key) + ' ', { class: 'sheet-label' }),
        make('strong', value, { class: 'sheet-value' }));
      abilities.append(row);
    }
    numbers.append(abilities);
    const stats = make('div', '', { class: 'sheet-stats' });
    const sheet = Rules.sheet(hero), dice = array(sheet.dice);
    stat(stats, 'Hit points', num(hero.hp) + ' / ' + num(hero.maxhp), 'hp');
    stat(stats, 'AC', sheet.ac, 'ac');
    stat(stats, 'THAC0', sheet.thac0, 'thac0');
    stat(stats, 'To hit', signed(sheet.hit), 'hit');
    stat(stats, 'Damage', signed(sheet.dmg) + ' · ' + (dice[0] || '1d2') + ' / ' + (dice[1] || dice[0] || '1d2'), 'damage');
    stat(stats, 'Attacks', attackText(sheet.attacks), 'attacks');
    stat(stats, 'Movement', sheet.move, 'move');
    stat(stats, 'Force door', 'd20 ≤ ' + sheet.force, 'force');
    numbers.append(stats);
    const saves = make('div', '', { class: 'sheet-saves' });
    for (let i = 0; i < 5; i++) {
      const row = make('div', '', { class: 'sheet-save', 'data-save': String(i), 'data-value': String(sheet.saves[i]) });
      row.append(make('span', saveNames[i] + ' ', { class: 'sheet-label' }),
        make('strong', String(sheet.saves[i]), { class: 'sheet-value' }));
      saves.append(row);
    }
    numbers.append(saves);
    const skills = section(numbers, 'Thief skills', 'sheet-skills');
    if (!sheet.skills) {
      skills.append(make('p', 'Not a thief.', { class: 'quiet' }));
    } else {
      const list = make('div', '', { class: 'sheet-skill-list' });
      for (const key of ['ol', 'ft', 'ms', 'hs', 'hn']) {
        const row = make('div', '', { class: 'sheet-skill', 'data-skill': key, 'data-value': String(sheet.skills[key]) });
        row.append(make('span', skillNames[key] + ' ', { class: 'sheet-label' }),
          make('strong', sheet.skills[key] + '%', { class: 'sheet-value' }));
        list.append(row);
      }
      skills.append(list);
    }
    if (sheet.missile) {
      const missile = section(numbers, 'Missile', 'sheet-missile');
      const range = array(sheet.missile.range);
      missile.append(make('p', 'To hit ' + signed(sheet.missile.hit) + ' · damage ' + signed(sheet.missile.dmg) +
        ' · attacks ' + attackText(sheet.missile.attacks) + ' · range ' +
        (range[0] || 0) + '/' + (range[1] || 0) + '/' + (range[2] || 0) + ' squares', { class: 'quiet' }));
    }
  }

  function equipReason(hero, ref, definition) {
    if (!definition) return 'That item is not available.';
    const answer = Rules.canUse(hero, ref);
    if (!answer.ok) return answer.why;
    const eq = hero.eq || {};
    if (definition.t === 'g' && eq.ring1 && eq.ring2) return 'Both ring slots are full.';
    if (definition.t === 'w' && definition.two && eq.shield) return 'Put away the two-handed weapon first.';
    if (definition.t === 'm' && !CORE.SLOTS.includes(definition.slot)) return 'That item has no equipment slot.';
    return '';
  }

  function scrollAllowed(hero, spell) {
    return !!hero && !!spell && hero.cls === spell.c;
  }

  function campIds(hero, ref, definition) {
    if (!definition) return [];
    if (definition.t === 'x') {
      const spell = CORE.SPELLS[definition.spell];
      if (!spell || !spell.camp) return [];
      if (typeof Spells !== 'undefined' && Spells && typeof Spells.itemAnswer === 'function') {
        return Spells.itemAnswer(hero, ref, definition.spell, true).ok ? [definition.spell] : [];
      }
      return scrollAllowed(hero, spell, definition.spell) ? [definition.spell] : [];
    }
    if (definition.t !== 'd' || !definition.use || definition.use.k !== 'cast' || definition.use.camp === false) return [];
    return array(definition.use.spells).filter(id => {
      const spell = CORE.SPELLS[id];
      if (!spell || !spell.camp) return false;
      if (typeof Spells !== 'undefined' && Spells && typeof Spells.itemAnswer === 'function') {
        return Spells.itemAnswer(hero, ref, id, true).ok;
      }
      return true;
    });
  }

  function useReason(hero, ref, definition) {
    if (!definition) return 'That item is not available.';
    if (dead(hero)) return 'This hero is dead.';
    if (definition.t === 'p') return definition.use ? '' : 'This potion has no use.';
    if (definition.t === 'd' || definition.t === 'x') {
      const allowed = Rules.canUse(hero, ref);
      if (!allowed.ok) return allowed.why;
      if (definition.t === 'x') {
        const spell = CORE.SPELLS[definition.spell];
        if (!spell) return 'This scroll has no spell to cast.';
        if (!scrollAllowed(hero, spell, definition.spell)) return 'Only a mage or cleric can read that scroll.';
      }
      if (definition.t === 'd' && chargesLeft(ref) <= 0) return 'The device has no charges left.';
      if (!campIds(hero, ref, definition).length) return 'Only spells with camp can be used outside battle.';
      return '';
    }
    return 'This item cannot be used here.';
  }

  function learningChance(hero) {
    return Math.min(95, 35 + 5 * Math.max(0, Math.floor(num(hero.int, 0)) - 9));
  }

  function learnReason(hero, definition) {
    if (!definition || definition.t !== 'x') return 'Only a scroll can be learned.';
    if (hero.cls !== 'M') return 'Only a mage can learn a scroll.';
    const spell = CORE.SPELLS[definition.spell];
    if (!spell || spell.c !== 'M') return 'Only a wizard spell can be learned.';
    if (array(hero.book).includes(definition.spell)) return 'That spell is already in the book.';
    return '';
  }

  function drawEquipment(parent, session, hero) {
    const gear = section(parent, 'Gear', 'sheet-gear');
    const list = make('div', '', { class: 'sheet-equipment-list' });
    for (const slot of CORE.SLOTS) {
      const ref = hero.eq && hero.eq[slot] ? hero.eq[slot] : null, definition = item(ref);
      const row = make('div', '', { class: 'sheet-equipment', 'data-slot': slot });
      row.append(make('span', slotNames[slot] || slot, { class: 'sheet-label' }));
      row.append(make('span', ref ? itemName(ref) : 'Empty', { class: 'sheet-item-name' }));
      if (definition && definition.desc) row.append(make('span', definition.desc, { class: 'sheet-description quiet' }));
      const controls = make('div', '', { class: 'sheet-controls' });
      actionButton(session, controls, 'Take off', 'take-off', () => takeOff(session, slot), {
        disabled: !ref, why: ref ? '' : 'That equipment slot is empty.', data: { slot }
      });
      row.append(controls);
      list.append(row);
    }
    gear.append(list);
  }

  function drawPack(parent, session, hero) {
    const pack = section(parent, 'Pack', 'sheet-pack');
    const inventory = array(hero.inv);
    if (!inventory.length) {
      pack.append(make('p', 'The pack is empty.', { class: 'quiet' }));
      return;
    }
    inventory.forEach((ref, index) => {
      const definition = item(ref), row = make('article', '', {
        class: 'sheet-pack-item', 'data-index': String(index), 'data-item': String(ref)
      });
      const heading = make('div', '', { class: 'sheet-item-heading' });
      let name = definition && definition.name ? definition.name : String(ref);
      if (definition && definition.t === 'd') name += ' · ' + chargesLeft(ref) + ' charges';
      heading.append(make('h4', name, { class: 'sheet-item-name' }));
      row.append(heading);
      row.append(make('p', definition && definition.desc ? definition.desc : 'No description.', { class: 'sheet-description' }));
      if (definition && definition.t === 'x' && hero.cls === 'M' && !learnReason(hero, definition)) {
        row.append(make('p', 'Learning chance: ' + learningChance(hero) + '%', { class: 'quiet sheet-chance' }));
      }
      const controls = make('div', '', { class: 'sheet-controls' });
      if (definition && ['w', 'r', 'a', 's', 'g', 'm'].includes(definition.t)) {
        const why = equipReason(hero, ref, definition);
        actionButton(session, controls, 'Equip', 'equip', () => equipItem(session, index), {
          why, data: { index, item: ref }
        });
      }
      if (definition && ['p', 'd', 'x'].includes(definition.t)) {
        const why = useReason(hero, ref, definition);
        actionButton(session, controls, 'Use', 'use', () => useItem(session, index), {
          why, data: { index, item: ref }
        });
      }
      if (definition && definition.t === 'x') {
        const why = learnReason(hero, definition);
        actionButton(session, controls, 'Learn', 'learn', () => learnScroll(session, index), {
          why, data: { index, item: ref }
        });
      }
      const others = array(G.roster).filter(other => other && other.id !== hero.id);
      actionButton(session, controls, 'Give to another hero', 'give', () => giveItem(session, index), {
        why: others.length ? '' : 'There is no other hero in the roster.', data: { index, item: ref }
      });
      const dropWhy = definition && definition.t === 'q' ? 'Quest items cannot be dropped.' : '';
      actionButton(session, controls, 'Drop', 'drop', () => dropItem(session, index), {
        why: dropWhy, data: { index, item: ref }
      });
      row.append(controls);
      pack.append(row);
    });
  }

  function preparedUsed(hero, level) {
    let used = 0;
    for (const id of Object.keys(hero.prep && typeof hero.prep === 'object' ? hero.prep : {})) {
      const spell = CORE.SPELLS[id];
      if (spell && spell.l === level) used += Math.max(0, Math.floor(num(hero.prep[id])));
    }
    return used;
  }

  function drawSpells(parent, session, hero) {
    const spells = section(parent, 'Spells', 'sheet-spells');
    const slots = array(Rules.sheet(hero).slots), known = [...new Set(Rules.known(hero))];
    if (!slots.length) {
      spells.append(make('p', 'No spell slots.', { class: 'quiet' }));
      return;
    }
    for (let level = 1; level <= slots.length; level++) {
      const limit = Math.max(0, Math.floor(num(slots[level - 1])));
      if (limit <= 0) continue;
      const ids = known.filter(id => CORE.SPELLS[id] && CORE.SPELLS[id].l === level);
      const levelSection = section(spells, 'Spell level ' + level + ' — ' + limit + ' slot' + (limit === 1 ? '' : 's'),
        'sheet-spell-level');
      levelSection.append(make('p', 'Prepared: ' + preparedUsed(hero, level) + ' / ' + limit, { class: 'quiet' }));
      if (!ids.length) levelSection.append(make('p', 'No known spells at this level.', { class: 'quiet' }));
      for (const id of ids) {
        const spell = CORE.SPELLS[id], prep = hero.prep && typeof hero.prep === 'object' ? hero.prep : {};
        const ready = Math.max(0, Math.floor(num(hero.mem && hero.mem[id]))), count = Math.max(0, Math.floor(num(prep[id])));
        const row = make('div', '', { class: 'sheet-spell', 'data-spell': id, 'data-level': String(level) });
        row.append(make('span', spell.name, { class: 'sheet-item-name' }));
        row.append(make('span', 'Prepared: ' + count, { class: 'sheet-prepared', 'data-prepared': String(count) }));
        row.append(make('span', 'Ready now: ' + ready, { class: 'sheet-ready', 'data-ready': String(ready) }));
        const controls = make('div', '', { class: 'sheet-controls' });
        actionButton(session, controls, '−', 'prep-minus', () => changePrep(session, id, -1), {
          disabled: count <= 0, why: count <= 0 ? 'No prepared copies to remove.' : '',
          aria: 'Remove one prepared ' + spell.name, data: { spell: id, level }
        });
        const full = preparedUsed(hero, level) >= limit;
        actionButton(session, controls, '+', 'prep-plus', () => changePrep(session, id, 1), {
          why: full ? 'No free level ' + level + ' spell slots.' : '',
          aria: 'Add one prepared ' + spell.name, data: { spell: id, level }
        });
        if (spell.camp) {
          actionButton(session, controls, 'Cast', 'cast', () => castSpell(session, id), {
            why: ready <= 0 ? 'No copy of that spell is ready now.' : '', data: { spell: id }
          });
        }
        row.append(controls);
        levelSection.append(row);
      }
    }
  }

  function drawScrollDevices(parent, session, hero) {
    const entries = array(hero.inv).map((ref, index) => ({ ref, index, definition: item(ref) })).filter(entry => {
      const definition = entry.definition;
      return definition && (definition.t === 'x' && definition.spell || definition.t === 'd' && definition.use &&
        definition.use.k === 'cast');
    });
    if (!entries.length) return;
    const list = section(parent, 'Scrolls and devices', 'sheet-scroll-devices');
    for (const entry of entries) {
      const ref = entry.ref, definition = entry.definition, index = entry.index;
      const row = make('article', '', { class: 'sheet-scroll-item', 'data-index': String(index), 'data-item': ref });
      let name = definition.name || String(ref);
      if (definition.t === 'd') name += ' · ' + chargesLeft(ref) + ' charges';
      row.append(make('h4', name, { class: 'sheet-item-name' }));
      const ids = definition.t === 'x' ? [definition.spell] : array(definition.use.spells);
      const spells = ids.map(id => CORE.SPELLS[id] && CORE.SPELLS[id].name).filter(Boolean).join(', ');
      const description = (definition.desc || 'No description.') + (spells ? ' Spells: ' + spells + '.' : '');
      row.append(make('p', description, { class: 'sheet-description' }));
      const controls = make('div', '', { class: 'sheet-controls' });
      actionButton(session, controls, 'Cast', 'cast-item', () => useItem(session, index), {
        why: useReason(hero, ref, definition), data: { index, item: ref }
      });
      row.append(controls);
      list.append(row);
    }
  }

  function drawOrder(parent, session, hero) {
    const order = section(parent, 'Marching order', 'sheet-order');
    const party = Game.party(), at = party.findIndex(entry => entry.id === hero.id);
    order.append(make('p', at < 0 ? 'This hero is not in the marching party.' :
      'Position ' + (at + 1) + ' of ' + party.length + ' · ' + (at < 3 ? 'front' : 'reserve'), { class: 'quiet' }));
    const list = make('div', '', { class: 'sheet-order-list' });
    party.forEach((entry, index) => {
      list.append(make('p', (index + 1) + '. ' + heroName(entry) + (index < 3 ? ' — front' : ' — reserve') +
        (entry.id === hero.id ? ' (this sheet)' : ''), { class: entry.id === hero.id ? 'sheet-current' : '' }));
    });
    order.append(list);
    const controls = make('div', '', { class: 'sheet-controls' });
    actionButton(session, controls, 'Move up', 'move-up', () => moveHero(session, -1), {
      disabled: at <= 0, why: at < 0 ? 'This hero is not in the party.' : at === 0 ? 'This hero is already first.' : '',
      data: { hero: hero.id }
    });
    actionButton(session, controls, 'Move down', 'move-down', () => moveHero(session, 1), {
      disabled: at < 0 || at >= party.length - 1,
      why: at < 0 ? 'This hero is not in the party.' : at === party.length - 1 ? 'This hero is already last.' : '',
      data: { hero: hero.id }
    });
    order.append(controls);
  }

  function takeOff(session, slot) {
    if (!mutable(session)) return;
    const hero = currentHero(session), ref = hero && hero.eq && hero.eq[slot];
    const answer = Rules.unequip(hero, slot);
    if (!answer || answer.ok === false) return refuse(session, answer && answer.why ? answer.why : 'That equipment slot is empty.');
    commit(session, heroName(hero) + ' takes off ' + itemName(ref) + '.');
  }

  function equipItem(session, index) {
    if (!mutable(session)) return;
    const hero = currentHero(session), pack = array(hero.inv), ref = pack[index];
    const answer = Rules.equip(hero, index);
    if (!answer || answer.ok === false) return refuse(session, answer && answer.why ? answer.why : 'That item cannot be equipped.');
    commit(session, heroName(hero) + ' equips ' + itemName(ref) + '.');
  }

  function dropItem(session, index) {
    if (!mutable(session)) return;
    const hero = currentHero(session), pack = array(hero.inv), ref = pack[index], definition = item(ref);
    if (!definition) return refuse(session, 'That item is not available.');
    if (definition.t === 'q') return refuse(session, 'Quest items cannot be dropped.');
    if (!hero || !Array.isArray(hero.inv) || index < 0 || index >= hero.inv.length || hero.inv[index] !== ref) {
      return refuse(session, 'Choose an item from the pack.');
    }
    hero.inv.splice(index, 1);
    if (!G.ground) G.ground = {};
    if (!G.ground[G.map]) G.ground[G.map] = {};
    const square = G.x + ',' + G.y;
    if (!Array.isArray(G.ground[G.map][square])) G.ground[G.map][square] = [];
    G.ground[G.map][square].push(ref);
    commit(session, heroName(hero) + ' drops ' + itemName(ref) + ' at ' + square + '.');
  }

  async function giveItem(session, index) {
    if (!mutable(session)) return;
    const hero = currentHero(session), pack = array(hero.inv), ref = pack[index];
    if (!hero || !Array.isArray(hero.inv) || index < 0 || index >= hero.inv.length || hero.inv[index] !== ref) {
      return refuse(session, 'Choose an item from the pack.');
    }
    const others = array(G.roster).filter(other => other && other.id !== hero.id);
    const target = await chooseHero(session, 'Give to another hero', others, 'Choose who receives ' + itemName(ref) + '.');
    if (!target) return;
    if (!mutable(session)) return;
    if (!Array.isArray(hero.inv) || hero.inv[index] !== ref) return refuse(session, 'The pack has changed; choose the item again.');
    hero.inv.splice(index, 1);
    if (!Array.isArray(target.inv)) target.inv = [];
    target.inv.push(ref);
    commit(session, heroName(hero) + ' gives ' + itemName(ref) + ' to ' + heroName(target) + '.');
  }

  async function chooseHero(session, title, heroes, prompt) {
    if (!heroes.length) {
      refuse(session, 'There is no eligible companion.');
      return null;
    }
    const buttons = heroes.map(hero => [heroName(hero) + ' — level ' + num(hero.lvl), hero.id]);
    buttons.push(['Cancel', null]);
    const choice = await ask(session, title, prompt, buttons);
    if (!choice) {
      session.message = 'No change was made.';
      session.messageKind = '';
      return null;
    }
    const target = Game.hero(choice) || heroes.find(hero => hero.name === choice);
    if (!target) {
      refuse(session, 'That companion is no longer available.');
      return null;
    }
    return target;
  }

  async function chooseSpell(session, ids) {
    if (ids.length === 1) return ids[0];
    const buttons = ids.map(id => {
      const spell = CORE.SPELLS[id];
      return [spell.name + ' — level ' + spell.l, id];
    });
    buttons.push(['Cancel', null]);
    const choice = await ask(session, 'Cast from item', 'Choose a spell.', buttons);
    if (!choice || !ids.includes(choice)) {
      session.message = 'No spell was cast.';
      session.messageKind = '';
      return null;
    }
    return choice;
  }

  async function targetForSpell(session, hero, id) {
    const spell = CORE.SPELLS[id] || {}, effect = typeof Spells !== 'undefined' && Spells && Spells.TABLE ? Spells.TABLE[id] : {};
    const raising = id === 'raisedead' || id === 'resurrection' || effect && (effect.kind === 'raise' || effect.kind === 'resurrect');
    const targets = array(G.roster).filter(target => raising ? dead(target) : !dead(target));
    return chooseHero(session, spell.name || 'Cast', targets, 'Choose a companion for ' + (spell.name || 'the spell') + '.');
  }

  function applyBuff(hero, effect) {
    if (!hero.fx || typeof hero.fx !== 'object' || Array.isArray(hero.fx)) hero.fx = {};
    if (!hero.fx.potions || typeof hero.fx.potions !== 'object' || Array.isArray(hero.fx.potions)) hero.fx.potions = {};
    const current = hero.fx.potions[effect] && typeof hero.fx.potions[effect] === 'object' ? hero.fx.potions[effect] : {};
    const buff = Object.assign({}, current, { battle: true, potion: true, until: null });
    if (effect === 'strength') {
      buff.base = { str: num(hero.str, 10), strx: num(hero.strx) };
      buff.str = 19;
      buff.strx = 0;
    }
    /* Pending potion data must not be mistaken for an active strength spell. */
    hero.fx.potions[effect] = buff;
    if (effect === 'strength') {
      if (!hero.fx.strength || typeof hero.fx.strength !== 'object') hero.fx.strength = true;
    } else hero.fx[effect] = buff;
  }

  function usePotion(session, hero, index, ref, definition) {
    const use = definition.use || {};
    if (dead(hero)) return refuse(session, 'This hero is dead.');
    let text = '';
    if (use.k === 'heal') {
      const rolled = Math.max(0, Rules.roll(use.dice || '1d2')), before = num(hero.hp);
      const maximum = Math.max(before, num(hero.maxhp, before)), healed = Math.max(0, Math.min(maximum - before, rolled));
      hero.hp = before + healed;
      if (hero.hp > 0) {
        hero.dead = false;
        hero.stable = false;
      }
      text = heroName(hero) + ' drinks ' + itemName(ref) + ' and heals ' + healed + ' hit point' + (healed === 1 ? '' : 's') +
        ' (' + rolled + ' rolled).';
    } else if (use.k === 'antidote') {
      const had = !!(hero.poison || hero.poisoned);
      hero.poison = null;
      hero.poisoned = false;
      if (hero.status && typeof hero.status === 'object') {
        delete hero.status.poison;
        delete hero.status.poisoned;
      }
      text = had ? heroName(hero) + ' is no longer poisoned.' : heroName(hero) + ' drinks the antivenom; no poison was working.';
    } else if (use.k === 'buff') {
      applyBuff(hero, use.fx);
      text = heroName(hero) + ' drinks ' + itemName(ref) + '; ' + use.fx + ' will count in the next battle.';
    } else return refuse(session, 'This potion cannot be used.');
    if (!Array.isArray(hero.inv) || hero.inv[index] !== ref) return refuse(session, 'The pack has changed; choose the potion again.');
    hero.inv.splice(index, 1);
    commit(session, text);
  }

  async function useItem(session, index) {
    if (!mutable(session)) return;
    const hero = currentHero(session), pack = array(hero.inv), ref = pack[index], definition = item(ref);
    if (!hero || !definition) return refuse(session, 'That item is not available.');
    const allowed = Rules.canUse(hero, ref);
    if (!allowed.ok) return refuse(session, allowed.why);
    if (definition.t === 'p') return usePotion(session, hero, index, ref, definition);
    if (definition.t !== 'd' && definition.t !== 'x') return refuse(session, 'This item cannot be used here.');
    if (dead(hero)) return refuse(session, 'This hero is dead.');
    const ids = campIds(hero, ref, definition);
    if (!ids.length) return refuse(session, 'Only spells with camp can be used outside battle.');
    if (definition.t === 'd' && chargesLeft(ref) <= 0) return refuse(session, 'The device has no charges left.');
    let id;
    if (definition.t === 'd' && definition.use.random) {
      const at = Math.max(0, Math.min(ids.length - 1, Math.floor(Rules.random() * ids.length)));
      id = ids[at];
    }
    else id = await chooseSpell(session, ids);
    if (!id) return;
    const target = await targetForSpell(session, hero, id);
    if (!target || !mutable(session)) return;
    if (!Array.isArray(hero.inv) || hero.inv[index] !== ref) return refuse(session, 'The pack has changed; choose the item again.');
    if (typeof Spells === 'undefined' || !Spells || typeof Spells.camp !== 'function') {
      return refuse(session, 'That spell cannot be cast here.');
    }
    let answer;
    if (typeof Spells.campItem === 'function') {
      try {
        answer = Spells.campItem(hero, ref, id, target, index);
      } catch (error) {
        return refuse(session, error && error.message ? error.message : 'That spell could not be cast.');
      }
    } else {
      const spell = CORE.SPELLS[id], level = definition.t === 'x' ? Math.max(6, num(spell.l, 1)) :
        Math.max(1, num(definition.use.lvl, num(hero.lvl, 1)));
      const caster = Object.assign({}, hero, { lvl: level, mem: Object.assign({}, hero.mem || {}, { [id]: 1 }) });
      try {
        answer = Spells.camp(caster, id, target);
      } catch (error) {
        return refuse(session, error && error.message ? error.message : 'That spell could not be cast.');
      }
      if (answer && answer.ok) {
        if (definition.t === 'x') hero.inv.splice(index, 1);
        else {
          const left = chargesLeft(ref) - 1;
          if (left <= 0) hero.inv.splice(index, 1);
          else hero.inv[index] = String(ref).split('#')[0] + '#' + left;
        }
      }
    }
    if (!answer || answer.ok === false) return refuse(session, answer && answer.why ? answer.why : 'That spell could not be cast.');
    commit(session, heroName(hero) + ' uses ' + itemName(ref) + ' to cast ' + CORE.SPELLS[id].name + ' on ' + heroName(target) + '.');
  }

  function learnScroll(session, index) {
    if (!mutable(session)) return;
    const hero = currentHero(session), pack = array(hero.inv), ref = pack[index], definition = item(ref);
    const why = learnReason(hero, definition);
    if (why) return refuse(session, why);
    if (!Array.isArray(hero.inv) || hero.inv[index] !== ref) return refuse(session, 'Choose a scroll from the pack.');
    const chance = learningChance(hero), success = Rules.d(100) <= chance;
    hero.inv.splice(index, 1);
    if (success) {
      if (!Array.isArray(hero.book)) hero.book = [];
      if (!hero.book.includes(definition.spell)) hero.book.push(definition.spell);
    }
    commit(session, heroName(hero) + ' tries to learn ' + CORE.SPELLS[definition.spell].name + ' (' + chance + '%): ' +
      (success ? 'the spell is added to the book.' : 'the scroll crumbles; the spell is not learned.'), success ? 'good' : 'bad');
  }

  async function castSpell(session, id) {
    if (!mutable(session)) return;
    const hero = currentHero(session), spell = CORE.SPELLS[id];
    if (!hero || dead(hero)) return refuse(session, 'This hero is dead.');
    if (!spell || !spell.camp) return refuse(session, 'That spell cannot be cast outside battle.');
    if (num(hero.mem && hero.mem[id]) <= 0) return refuse(session, 'No copy of that spell is ready now.');
    const target = await targetForSpell(session, hero, id);
    if (!target || !mutable(session)) return;
    if (typeof Spells === 'undefined' || !Spells || typeof Spells.camp !== 'function') {
      return refuse(session, 'That spell cannot be cast here.');
    }
    let answer;
    try {
      answer = Spells.camp(hero, id, target);
    } catch (error) {
      return refuse(session, error && error.message ? error.message : 'That spell could not be cast.');
    }
    if (!answer || answer.ok === false) return refuse(session, answer && answer.why ? answer.why : 'That spell could not be cast.');
    commit(session, heroName(hero) + ' casts ' + spell.name + ' on ' + heroName(target) + '.');
  }

  function changePrep(session, id, delta) {
    if (!mutable(session)) return;
    const hero = currentHero(session), spell = CORE.SPELLS[id];
    if (!spell || !Rules.known(hero).includes(id)) return refuse(session, 'That spell is not known.');
    if (!hero.prep || typeof hero.prep !== 'object' || Array.isArray(hero.prep)) hero.prep = {};
    const count = Math.max(0, Math.floor(num(hero.prep[id]))), level = spell.l;
    if (delta < 0) {
      if (count <= 0) return refuse(session, 'No prepared copies to remove.');
      if (count === 1) delete hero.prep[id];
      else hero.prep[id] = count - 1;
    } else {
      const slots = array(Rules.sheet(hero).slots), limit = Math.max(0, Math.floor(num(slots[level - 1])));
      if (preparedUsed(hero, level) >= limit) return refuse(session, 'No free level ' + level + ' spell slots.');
      hero.prep[id] = count + 1;
    }
    commit(session, spell.name + ' preparation changed; ready spells change at the next rest.', '');
  }

  function moveHero(session, direction) {
    if (!mutable(session)) return;
    const hero = currentHero(session), party = array(G.party).slice(), at = party.indexOf(hero.id);
    if (at < 0) return refuse(session, 'This hero is not in the marching party.');
    const destination = at + direction;
    if (destination < 0 || destination >= party.length) return refuse(session, 'This hero is already at that end of the party.');
    party[at] = party[destination];
    party[destination] = hero.id;
    G.party = party;
    commit(session, heroName(hero) + ' moves to position ' + (destination + 1) + '.');
  }

  async function exportHero(session) {
    if (!mutable(session)) return;
    const hero = currentHero(session);
    if (typeof Library === 'undefined' || !Library || typeof Library.offer !== 'function' ||
      typeof Exchange === 'undefined' || !Exchange || typeof Exchange.heroesOut !== 'function') {
      return refuse(session, 'The hero export is not available.');
    }
    session.nested = true;
    try {
      await Library.offer(Exchange.heroesOut(G, [hero.id]), hero.name);
      session.message = 'Export closed.';
      session.messageKind = '';
    } finally {
      session.nested = false;
    }
  }

  function draw(session) {
    if (!session || session.closed || active !== session) return;
    const hero = currentHero(session);
    if (!hero || !G) return close(session, null);
    session.readOnly = battleActive();
    const dialog = dialogNode();
    if (!dialog) return;
    dialog.classList.add('sheet-open');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-label', heroName(hero) + ' character sheet');
    dialog.setAttribute('data-sheet-hero', hero.id);
    dialog.replaceChildren();
    dialog.append(make('h2', heroName(hero) + ' — Character sheet'));
    const content = make('div', '', { class: 'sheet-content sheet-dialog', 'data-hero': hero.id });
    drawHead(content, hero);
    if (session.readOnly) content.append(make('p', 'In battle the sheet is read-only; nothing can be changed.', {
      class: 'sheet-readonly bad'
    }));
    if (session.message) content.append(make('p', session.message, { class: 'sheet-message ' + (session.messageKind || '') }));
    drawNumbers(content, hero);
    drawEquipment(content, session, hero);
    drawPack(content, session, hero);
    drawSpells(content, session, hero);
    drawScrollDevices(content, session, hero);
    drawOrder(content, session, hero);
    const actions = make('div', '', { class: 'dialog-actions sheet-actions' });
    actions.append(makeButton(session, 'Export', 'export', () => exportHero(session)));
    actions.append(makeButton(session, 'Close', 'close', () => close(session, null), {
      always: true, data: { act: 'ok' }
    }));
    dialog.append(content, actions);
    dialog.hidden = false;
    if (typeof Dialog !== 'undefined' && Dialog) Dialog.open = true;
    if (session.needsFocus) {
      const closeButton = dialog.querySelector('[data-sheet-action="close"]');
      if (closeButton) closeButton.focus({ preventScroll: true });
      session.needsFocus = false;
    }
  }

  function refresh() {
    if (!active || active.closed || active.busy || active.nested) return;
    try {
      draw(active);
    } catch (error) {
      /* A later playing-screen refresh will try again. */
    }
  }

  function open(heroId) {
    const hero = typeof G !== 'undefined' && G && typeof Game !== 'undefined' && Game ? Game.hero(heroId) : null;
    if (!hero) {
      if (active && !active.closed) {
        if (active.busy || active.nested) return active.promise;
        refuse(active, 'That hero is not available.');
        draw(active);
        return active.promise;
      }
      if (typeof Dialog !== 'undefined' && Dialog && Dialog.open) return Promise.resolve(null);
      if (typeof Dialog !== 'undefined' && Dialog && typeof Dialog.tell === 'function') {
        return Dialog.tell('Character sheet', 'That hero is not available.');
      }
      return Promise.resolve(null);
    }
    if (active && !active.closed) {
      if (active.busy || active.nested) return active.promise;
      if (active.heroId === hero.id) {
        draw(active);
        return active.promise;
      }
      close(active, null);
    }
    if (typeof Dialog !== 'undefined' && Dialog && Dialog.open) return Promise.resolve(null);
    const dialog = dialogNode();
    if (!dialog || typeof make !== 'function') return Promise.resolve(null);
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    const session = {
      heroId: hero.id, resolve, promise, closed: false, busy: false, nested: false,
      message: '', messageKind: '', readOnly: false, needsFocus: true
    };
    active = session;
    dialog.hidden = false;
    if (typeof Dialog !== 'undefined' && Dialog) Dialog.open = true;
    draw(session);
    return promise;
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('keydown', event => {
      if (!active || active.closed || active.busy || active.nested) return;
      if (String(event.key || '').toLowerCase() !== 'escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close(active, null);
    });
  }

  return { open, refresh };
})();
