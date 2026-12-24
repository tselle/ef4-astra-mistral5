'use strict';

const Records = (() => {
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const list = value => Array.isArray(value) ? value : [];
  const text = (value, fallback = 'Not recorded') => value === undefined || value === null || value === '' ? fallback : String(value);

  function currentModule() {
    if (typeof Adventure !== 'undefined' && Adventure && typeof Adventure.module === 'function') {
      const mod = Adventure.module();
      if (mod) return mod;
    }
    if (typeof G === 'undefined' || !G || typeof WORLD === 'undefined') return null;
    return WORLD.modules[G.module] || null;
  }

  function questIds(mod) {
    const ids = [];
    const add = id => {
      if (typeof id !== 'string' || !own(WORLD.quests, id) || ids.includes(id)) return;
      ids.push(id);
    };
    for (const id of list(mod && mod.quests).concat(list(mod && mod.side))) add(id);
    if (typeof G !== 'undefined' && G && G.quests && typeof G.quests === 'object') {
      for (const id of Object.keys(G.quests)) add(id);
    }
    return ids;
  }

  function questState(id) {
    if (typeof Adventure !== 'undefined' && Adventure && typeof Adventure.state === 'function') {
      const state = Adventure.state(id);
      if (['offer', 'taken', 'ready', 'paid'].includes(state)) return state;
    }
    const quests = typeof G !== 'undefined' && G && G.quests ? G.quests : {};
    const status = quests[id];
    if (status === 'paid') return 'paid';
    const quest = own(WORLD.quests, id) ? WORLD.quests[id] : null;
    let deed = !!(typeof G !== 'undefined' && G && G.flags && G.flags['q:' + id]);
    if (quest && quest.needItem && typeof Game !== 'undefined' && Game && typeof Game.has === 'function') deed = Game.has(quest.needItem);
    if (deed) return 'ready';
    return status === 'taken' ? 'taken' : 'offer';
  }

  function moduleForQuest(id, current) {
    const belongs = mod => list(mod && mod.quests).concat(list(mod && mod.side)).includes(id);
    if (current && belongs(current)) return current;
    if (typeof WORLD !== 'undefined' && WORLD.modules) {
      for (const key of Object.keys(WORLD.modules)) {
        if (belongs(WORLD.modules[key])) return WORLD.modules[key];
      }
    }
    return current;
  }

  function reportText(id, current) {
    const mod = moduleForQuest(id, current) || {}, names = mod.names || {};
    const hub = typeof WORLD !== 'undefined' && WORLD.maps ? WORLD.maps[mod.hub] : null;
    const place = names.place || (hub && hub.name) || mod.name || mod.hub || 'this adventure';
    const hall = names.hall || 'the hall';
    if (names.giver) return 'Report to ' + names.giver + ' at ' + hall + ' in ' + place + '.';
    return 'Report at ' + hall + ' in ' + place + '.';
  }

  function rewardText(quest) {
    return 'Reward: ' + num(quest.gold) + ' gold and ' + num(quest.xp) + ' experience.';
  }

  function questCard(id, group, current) {
    const quest = WORLD.quests[id] || {}, state = questState(id);
    const labels = { ready: 'ready to report', taken: 'open', offer: 'offered', paid: 'paid' };
    const card = make('article', '', {
      class: 'journal-entry journal-entry-' + group, 'data-quest': id, 'data-state': state
    });
    card.append(make('h4', (quest.name || id) + ' — ' + (labels[state] || state)));
    card.append(make('p', 'Goal: ' + text(quest.goal), { class: 'journal-goal' }));
    card.append(make('p', 'Lead: ' + text(quest.lead), { class: 'journal-lead quiet' }));
    card.append(make('p', rewardText(quest), { class: 'journal-reward' }));
    card.append(make('p', reportText(id, current), { class: 'journal-report' }));
    if (state === 'paid' && quest.done) card.append(make('p', quest.done, { class: 'journal-done quiet' }));
    return card;
  }

  function notesByDay() {
    const entries = [];
    const source = typeof G !== 'undefined' && G && Array.isArray(G.journal) ? G.journal : [];
    source.forEach((entry, index) => {
      const object = entry && typeof entry === 'object' ? entry : { text: entry };
      const time = num(object.time, num(typeof G !== 'undefined' && G ? G.time : 0));
      entries.push({ entry: object, time, index, day: 1 + Math.floor(time / 1440) });
    });
    entries.sort((a, b) => b.day - a.day || b.time - a.time || b.index - a.index);
    const days = new Map();
    for (const item of entries) {
      if (!days.has(item.day)) days.set(item.day, []);
      days.get(item.day).push(item);
    }
    return days;
  }

  function journalContent() {
    const content = make('div', '', { class: 'journal-dialog' });
    const commissions = make('section', '', { class: 'journal-commissions' });
    commissions.append(make('h3', 'Commissions'));
    const mod = currentModule(), ids = questIds(mod);
    if (!ids.length) commissions.append(make('p', 'No commissions yet.'));
    const groups = [
      { key: 'ready', title: 'Report first', states: ['ready'] },
      { key: 'open', title: 'Open', states: ['taken', 'offer'] },
      { key: 'paid', title: 'Paid', states: ['paid'] }
    ];
    for (const group of groups) {
      const shown = ids.filter(id => group.states.includes(questState(id)));
      if (!shown.length) continue;
      const section = make('section', '', { class: 'journal-group journal-group-' + group.key });
      section.append(make('h4', group.title));
      for (const id of shown) section.append(questCard(id, group.key, mod));
      commissions.append(section);
    }
    content.append(commissions);

    const notes = make('section', '', { class: 'journal-notes' });
    notes.append(make('h3', 'Notes by day'));
    const days = notesByDay();
    if (!days.size) notes.append(make('p', 'No notes yet.'));
    for (const [day, entries] of days) {
      const section = make('section', '', { class: 'journal-day', 'data-day': String(day) });
      section.append(make('h4', 'Day ' + day));
      for (const item of entries) {
        const entry = item.entry || {};
        const clock = typeof Game !== 'undefined' && Game && typeof Game.clock === 'function' ? Game.clock(item.time) : 'Day ' + day;
        section.append(make('p', clock + ' — ' + text(entry.text, ''), { class: 'journal-note' }));
      }
      notes.append(section);
    }
    content.append(notes);
    return content;
  }

  function journal() {
    if (typeof G === 'undefined' || !G) return null;
    if (typeof Dialog === 'undefined' || !Dialog || typeof Dialog.ask !== 'function' || Dialog.open) return null;
    return Dialog.ask('Journal', journalContent(), [['Close', null]]);
  }

  function monsterDefinition(id) {
    return typeof WORLD !== 'undefined' && WORLD.monsters && own(WORLD.monsters, id) ? WORLD.monsters[id] : null;
  }

  function bestiaryState(raw) {
    const state = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : { seen: num(raw) };
    const fought = num(state.fought), slain = num(state.slain);
    const seen = num(state.seen) > 0 || fought > 0 || slain > 0 || raw === true;
    return { state, seen, fought, slain };
  }

  function figure(canvas, id, definition) {
    if (!canvas || typeof View === 'undefined' || !View || typeof View.figure !== 'function') return;
    try {
      const pen = canvas.getContext && canvas.getContext('2d');
      if (!pen) return;
      const fig = Object.assign({ shape: 'humanoid', tall: 6, colors: { main: '#8a6a52', second: '#4a3a32' } },
        definition && definition.fig ? definition.fig : {}, { monster: id });
      const tall = Math.max(42, Math.min(128, num(fig.tall, 6) * 18));
      View.figure(pen, fig, canvas.width / 2, canvas.height - 12, tall);
    } catch (error) {
      /* The name, size and lore remain readable without a figure. */
    }
  }

  function sizeText(definition) {
    const raw = text(definition.size, 'Unknown'), sizes = { S: 'Small', M: 'Medium', L: 'Large', H: 'Huge' };
    return sizes[raw] ? sizes[raw] + ' (' + raw + ')' : raw;
  }

  function formatValue(value) {
    if (Array.isArray(value)) return value.map(formatValue).join(', ');
    if (value && typeof value === 'object') {
      return Object.keys(value).map(key => key + '=' + formatValue(value[key])).join(', ');
    }
    return String(value);
  }

  function attacksText(definition) {
    const attacks = list(definition.atk !== undefined ? definition.atk : definition.attacks).map(formatValue);
    return attacks.length ? attacks.join(', ') : 'None recorded';
  }

  function movement(definition) {
    return definition.mv !== undefined ? definition.mv : definition.move;
  }

  function morale(definition) {
    return definition.ml !== undefined ? definition.ml : definition.morale;
  }

  function bestiaryCard(id, raw) {
    const state = bestiaryState(raw), definition = monsterDefinition(id);
    const card = make('article', '', { class: 'bestiary-entry', 'data-monster': id });
    const name = definition && definition.name ? definition.name : id;
    card.append(make('h3', name));
    if (!definition) {
      card.append(make('p', 'No figure or lore is recorded for this creature.', { class: 'quiet' }));
      return card;
    }
    const canvas = make('canvas', '', {
      width: '150', height: '160', class: 'bestiary-figure', role: 'img', 'aria-label': name + ' figure', 'data-monster': id
    });
    figure(canvas, id, definition);
    card.append(canvas);
    card.append(make('p', 'Size: ' + sizeText(definition), { class: 'bestiary-size' }));
    card.append(make('p', text(definition.lore, 'No lore recorded.'), { class: 'bestiary-lore' }));
    if (state.fought > 0 || state.slain > 0) {
      const fought = Math.max(state.fought, state.slain > 0 ? 1 : 0);
      const stats = [
        'Hit dice (HD): ' + text(definition.hd, '—'),
        'HP: ' + text(definition.hp, '—'),
        'AC: ' + text(definition.ac, '—'),
        'THAC0: ' + text(definition.thac0, '—'),
        'Movement: ' + text(movement(definition), '—'),
        'Attacks: ' + attacksText(definition),
        'Morale: ' + text(morale(definition), '—'),
        'Experience (XP): ' + text(definition.xp, '—')
      ];
      if (definition.gold !== undefined) stats.push('Gold: ' + text(definition.gold, '—'));
      card.append(make('p', stats.join(' · '), { class: 'bestiary-numbers' }));
      if (definition.ranged) {
        const ranged = definition.ranged;
        card.append(make('p', 'Ranged: ' + text(ranged.name, 'attack') + ' — ' + text(ranged.dmg, '—') +
          (Array.isArray(ranged.range) ? ' · range ' + ranged.range.join('/') : ''), { class: 'bestiary-ranged' }));
      }
      const traits = definition.traits && Object.keys(definition.traits).length ? formatValue(definition.traits) : 'None recorded';
      card.append(make('p', 'Traits: ' + traits, { class: 'bestiary-traits' }));
      card.append(make('p', 'Fought: ' + fought + ' · Slain: ' + state.slain, { class: 'bestiary-slain quiet' }));
    }
    return card;
  }

  function bestiaryContent() {
    const content = make('div', '', { class: 'bestiary-dialog' });
    const records = typeof G !== 'undefined' && G && G.bestiary && typeof G.bestiary === 'object' ? G.bestiary : {};
    const ids = Object.keys(records).filter(id => bestiaryState(records[id]).seen);
    if (!ids.length) {
      content.append(make('p', 'No monsters have been met yet.', { class: 'quiet' }));
      return content;
    }
    for (const id of ids) content.append(bestiaryCard(id, records[id]));
    return content;
  }

  function bestiary() {
    if (typeof G === 'undefined' || !G) return null;
    if (typeof Dialog === 'undefined' || !Dialog || typeof Dialog.ask !== 'function' || Dialog.open) return null;
    return Dialog.ask('Bestiary', bestiaryContent(), [['Close', null]]);
  }

  return { journal, bestiary };
})();
