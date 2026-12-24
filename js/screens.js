'use strict';

const Screens = (() => {
  const byId = id => document.getElementById(id);
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
  const campaignById = id => {
    const campaigns = Array.isArray(WORLD.campaigns) ? WORLD.campaigns : [];
    return campaigns.find(campaign => campaign.id === id);
  };

  function newestSave(slots) {
    const available = slots.filter(entry => entry.meta);
    available.sort((a, b) => Number(b.meta.ts || 0) - Number(a.meta.ts || 0));
    return available[0] || null;
  }

  function battleInProgress() {
    if (typeof Battle !== 'undefined' && Battle && Battle.b && !Battle.b.result) return true;
    return typeof BattleView !== 'undefined' && BattleView && !!BattleView.active;
  }

  function storedSlot(slot) {
    try {
      return localStorage.getItem('emberfall.save.' + slot) !== null;
    } catch (error) {
      return false;
    }
  }

  function companyOf(data) {
    if (!data) return [];
    const roster = Array.isArray(data.roster) ? data.roster : [];
    const party = Array.isArray(data.party) ? data.party : [];
    const ids = party.length ? party : roster.map(hero => hero && hero.id).filter(Boolean);
    return ids.map(id => roster.find(hero => hero && hero.id === id)).filter(Boolean);
  }

  function slotDetails(entry) {
    const data = Game.read(entry.slot), meta = (data && data.meta) || entry.meta || {};
    const company = companyOf(data), levels = company.map(hero => num(hero.lvl, 1));
    const average = levels.length ? levels.reduce((sum, level) => sum + level, 0) / levels.length : 0;
    const level = meta.lvl !== undefined ? num(meta.lvl, average) : average;
    const map = data && own(WORLD.maps, data.map) ? WORLD.maps[data.map] : null;
    const time = data ? num(data.time, 480) : 480;
    return {
      data,
      present: !!data || !!entry.meta || storedSlot(entry.slot),
      leader: meta.leader || (company[0] && company[0].name) || 'Nobody',
      place: meta.where || (map && map.name) || (data && data.map) || 'Unknown place',
      when: meta.when || (data ? Game.clock(time) : '—'),
      date: meta.saved || (meta.ts ? new Date(num(meta.ts)).toLocaleString() : '—'),
      level: levels.length || meta.lvl !== undefined ? 'Level ' + level.toFixed(1) : 'Level —'
    };
  }

  function closeSaves(session, value = null) {
    if (!session || session.closed) return;
    session.closed = true;
    if (session === api.activeSaves) api.activeSaves = null;
    const dialog = byId('dialog');
    if (dialog) {
      dialog.classList.remove('saves-open');
      dialog.removeAttribute('role');
      dialog.removeAttribute('aria-label');
      dialog.replaceChildren();
      dialog.hidden = true;
    }
    if (typeof Dialog !== 'undefined' && Dialog) Dialog.open = false;
    session.resolve(value);
  }

  function saveAction(session, handler) {
    if (!session || session.closed || session.busy) return;
    session.busy = true;
    Promise.resolve().then(handler).catch(error => {
      session.message = error && error.message ? error.message : 'That save action could not be completed.';
      session.messageKind = 'bad';
    }).finally(() => {
      session.busy = false;
      if (!session.closed) renderSaves(session);
    });
  }

  function saveButton(label, action, slot, disabled, why) {
    const act = action === 'save' ? 'save-slot' : action === 'load' ? 'load-slot' : action === 'export' ? 'export-slot' : 'recover-heroes';
    const button = make('button', label, {
      type: 'button', 'data-act': act, 'data-save-action': action, 'data-slot': slot
    });
    button.disabled = !!disabled;
    if (disabled && why) button.title = why;
    return button;
  }

  function renderSaves(session) {
    if (!session || session.closed) return;
    const dialog = byId('dialog');
    if (!dialog) return closeSaves(session, null);
    dialog.classList.add('saves-open');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-label', session.mode === 'save' ? 'Save journey' : 'Load journey');
    dialog.replaceChildren();
    dialog.append(make('h2', session.mode === 'save' ? 'Save Journey' : 'Load Journey'));
    const content = make('div', '', { class: 'saves-dialog' });
    content.append(make('p', session.mode === 'save' ?
      'Choose a numbered slot. The automatic slot is written by the game.' :
      'Choose a journey to load, export, or recover its heroes.', { class: 'quiet' }));
    if (session.message) content.append(make('p', session.message, { class: 'save-message ' + (session.messageKind || '') }));
    const list = make('div', '', { class: 'save-slots' });
    for (const entry of Game.slots()) {
      const details = slotDetails(entry), slot = entry.slot;
      const card = make('article', '', { class: 'save-slot', 'data-slot': slot });
      card.append(make('h3', slot === 'auto' ? 'Automatic' : 'Slot ' + slot));
      if (!details.present) card.append(make('p', 'Empty or damaged.', { class: 'quiet' }));
      else {
        card.append(make('p', 'Leader: ' + details.leader, { class: 'save-leader' }));
        card.append(make('p', 'Place: ' + details.place));
        card.append(make('p', details.when + ' · ' + details.date, { class: 'save-date quiet' }));
        card.append(make('p', details.level, { class: 'save-level' }));
      }
      const actions = make('div', '', { class: 'dialog-actions save-slot-actions' });
      if (slot !== 'auto') {
        const why = !G ? 'There is no journey to save.' : battleInProgress() ? 'Saving is unavailable during a battle.' : '';
        const button = saveButton('Save', 'save', slot, !!why, why);
        button.addEventListener('click', () => saveAction(session, () => saveSlot(session, slot)));
        actions.append(button);
      }
      const loadWhy = battleInProgress() ? 'Loading is unavailable during a battle.' : '';
      const load = saveButton('Load', 'load', slot, !!loadWhy, loadWhy);
      load.addEventListener('click', () => saveAction(session, () => loadSlot(session, slot)));
      actions.append(load);
      const exportButton = saveButton('Export', 'export', slot, !details.data || battleInProgress(),
        !details.data ? 'This slot has no readable journey.' : 'Export is unavailable during a battle.');
      exportButton.addEventListener('click', () => saveAction(session, () => exportSlot(session, slot)));
      actions.append(exportButton);
      if (session.refused === slot && details.data) {
        const recover = saveButton('Bring heroes', 'recover', slot, false);
        recover.addEventListener('click', () => saveAction(session, () => recoverHeroes(session, slot)));
        actions.append(recover);
      }
      card.append(actions);
      list.append(card);
    }
    content.append(list);
    const back = make('button', 'Back', { type: 'button', 'data-act': 'ok', 'data-save-action': 'back' });
    back.addEventListener('click', () => closeSaves(session, null));
    const actions = make('div', '', { class: 'dialog-actions saves-actions' }, [back]);
    dialog.append(content, actions);
    dialog.hidden = false;
    Dialog.open = true;
  }

  async function saveSlot(session, slot) {
    if (battleInProgress()) {
      session.message = 'Saving is unavailable during a battle.';
      session.messageKind = 'bad';
      return;
    }
    if (!G) {
      session.message = 'There is no journey to save.';
      session.messageKind = 'bad';
      return;
    }
    const old = Game.read(slot) || Game.slots().find(entry => entry.slot === slot && entry.meta);
    if (old || storedSlot(slot)) {
      const choice = await Dialog.ask('Overwrite Save', 'Slot ' + slot + ' already contains a journey. Overwrite it?', [
        ['Overwrite', 'overwrite'], ['Cancel', null]
      ]);
      if (choice !== 'overwrite') return;
    }
    const answer = Game.save(slot) || { ok: false, why: 'The journey could not be saved.' };
    session.message = answer.ok === false ? answer.why : 'Journey saved in slot ' + slot + '.';
    session.messageKind = answer.ok === false ? 'bad' : 'good';
    session.refused = null;
  }

  function refuseLoad(session, slot, why, data) {
    session.refused = slot;
    session.message = why || 'That journey could not be loaded.';
    session.messageKind = 'bad';
    if (!data) session.message += ' The slot is empty or damaged.';
  }

  async function loadSlot(session, slot) {
    if (battleInProgress()) {
      refuseLoad(session, slot, 'Loading is unavailable during a battle.', null);
      return;
    }
    const data = Game.read(slot), oldGame = G;
    let answer;
    try {
      answer = Game.load(slot);
    } catch (error) {
      answer = { ok: false, why: error && error.message ? error.message : 'That journey could not be loaded.' };
    }
    if (!answer || answer.ok === false) {
      G = oldGame;
      refuseLoad(session, slot, answer && answer.why, data);
      return;
    }
    if (!G && data) G = data;
    try {
      if (typeof Exchange !== 'undefined' && Exchange && typeof Exchange.saveOut === 'function' &&
        typeof Exchange.saveIn === 'function') {
        const checked = Exchange.saveIn(Exchange.saveOut(G));
        if (!checked.ok) {
          G = oldGame;
          refuseLoad(session, slot, (checked.errors || [])[0] || 'That journey could not be loaded.', data);
          return;
        }
        G = checked.game;
      }
    } catch (error) {
      G = oldGame;
      refuseLoad(session, slot, error && error.message ? error.message : 'That journey could not be loaded.', data);
      return;
    }
    closeSaves(session, { ok: true, slot });
    if (typeof Play !== 'undefined' && Play && typeof Play.start === 'function') Play.start(false);
    else {
      api.show('game');
      if (typeof Play !== 'undefined' && Play && typeof Play.refresh === 'function') Play.refresh();
    }
  }

  async function exportSlot(session, slot) {
    if (battleInProgress()) {
      session.message = 'Export is unavailable during a battle.';
      session.messageKind = 'bad';
      return;
    }
    const data = Game.read(slot);
    if (!data) {
      session.message = 'That save slot is empty or damaged.';
      session.messageKind = 'bad';
      return;
    }
    const file = Exchange.saveOut(data), details = slotDetails({ slot, meta: data.meta });
    if (typeof Library !== 'undefined' && Library && typeof Library.offer === 'function') {
      await Library.offer(file, details.place || data.module || 'journey');
    } else await Dialog.tell('Export', JSON.stringify(file, null, 2));
  }

  async function recoverHeroes(session, slot) {
    const data = Game.read(slot);
    if (!data) {
      session.message = 'There are no readable heroes in that slot.';
      session.messageKind = 'bad';
      return;
    }
    try {
      Exchange.restoreDefs(data);
      const roster = Array.isArray(data.roster) ? data.roster : [];
      let ids = companyOf(data).map(hero => hero && hero.id).filter(Boolean);
      if (!ids.length) ids = roster.map(hero => hero && hero.id).filter(Boolean);
      const file = Exchange.heroesOut(data, ids);
      if (!file.heroes.length) throw new Error('That journey has no heroes to bring.');
      api.heroes = file;
      const campaign = Exchange.campaignOf(data.module);
      if (campaign) api.campaign = campaign.id;
      if (own(WORLD.modules, data.module)) api.module = data.module;
      closeSaves(session, { ok: true, heroes: true });
      api.chooser();
    } catch (error) {
      session.message = error && error.message ? error.message : 'Those heroes could not be brought into a new game.';
      session.messageKind = 'bad';
    }
  }

  function saves(mode) {
    if (battleInProgress()) {
      return Promise.resolve(Dialog.tell('Saves', 'Saving and loading are unavailable during a battle.')).then(() => null);
    }
    if (mode === 'save' && !G) return Promise.resolve(Dialog.tell('Save', 'There is no journey to save.')).then(() => null);
    if (typeof Dialog === 'undefined' || !Dialog || Dialog.open || api.activeSaves) return Promise.resolve(null);
    let resolve;
    const promise = new Promise(done => {
      resolve = done;
    });
    const session = { mode: mode === 'save' ? 'save' : 'load', resolve, closed: false, busy: false,
      message: '', messageKind: '', refused: null };
    api.activeSaves = session;
    renderSaves(session);
    return promise;
  }

  function ensureHeading(screen, text) {
    let heading = screen.querySelector('h2.screen-heading');
    if (!heading) {
      heading = make('h2', text, { class: 'screen-heading' });
      screen.insertBefore(heading, screen.firstChild);
    } else {
      heading.textContent = text;
    }
  }

  function raceName(hero) {
    const race = CORE.RACES[hero.race];
    return race && race.name ? race.name : hero.race;
  }

  function className(hero) {
    const cls = CORE.CLASSES[hero.cls];
    return cls && cls.name ? cls.name : hero.cls;
  }

  function adventureCard(id, mod, selected) {
    const levels = Array.isArray(mod.levels) ? mod.levels.join('–') : mod.lvl;
    const levelLabel = Array.isArray(mod.levels) && mod.levels.length === 2 && mod.levels[0] === mod.levels[1] ?
      'Level ' + mod.levels[0] : 'Levels ' + (levels === undefined ? '—' : levels);
    const details = [
      levelLabel,
      'Difficulty ' + (mod.diff === undefined ? '—' : mod.diff),
      mod.size || '',
      mod.length || ''
    ].filter(part => part).join(' · ');
    const card = make('button', '', {
      type: 'button',
      'data-module': id,
      class: selected ? 'adventure-card selected' : 'adventure-card',
      'aria-pressed': selected ? 'true' : 'false'
    });
    const heading = make('span', '', { class: 'card-heading' });
    heading.append(make('span', mod.code || id, { class: 'card-code' }));
    heading.append(make('span', mod.name || id, { class: 'card-name' }));
    card.append(heading);
    card.append(make('span', details, { class: 'card-details' }));
    card.append(make('span', mod.blurb || '', { class: 'card-blurb' }));
    return card;
  }

  function heroCard(hero, action, disabled, number) {
    const sheet = Rules.sheet(hero);
    const card = make('article', '', { class: 'hero-card', 'data-hero': hero.id });
    const heading = make('div', '', { class: 'hero-heading' });
    if (number) heading.append(make('span', number + '.', { class: 'march-number' }));
    const name = make('h3', hero.name, {
      class: 'hero-name', 'data-sheet-hero': hero.id, tabindex: '0',
      'aria-label': 'Open ' + hero.name + ' character sheet'
    });
    name.addEventListener('click', () => {
      if (typeof Sheet !== 'undefined' && Sheet && typeof Sheet.open === 'function') Sheet.open(hero.id);
    });
    name.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (typeof Sheet !== 'undefined' && Sheet && typeof Sheet.open === 'function') Sheet.open(hero.id);
    });
    heading.append(name);
    heading.append(make('span', raceName(hero) + ' · ' + className(hero), { class: 'hero-kind' }));
    card.append(heading);
    const stats = make('div', '', { class: 'hero-stats' });
    stats.append(make('span', 'Level ' + hero.lvl, { class: 'hero-level' }));
    stats.append(make('span', 'HP ' + hero.hp + ' / ' + hero.maxhp, { class: 'hero-hp' }));
    stats.append(make('span', 'AC ' + sheet.ac, { class: 'hero-ac' }));
    card.append(stats);
    const label = action === 'add' ? 'Add' : 'Remove';
    const button = make('button', label, {
      type: 'button',
      'data-act': action,
      'data-hero': hero.id,
      'data-id': hero.id
    });
    button.disabled = !!disabled;
    const actions = make('div', '', { class: 'hero-action' });
    actions.append(button);
    actions.append(make('button', 'Export', {
      type: 'button',
      'data-act': 'export-hero',
      'data-hero': hero.id,
      'data-id': hero.id,
      class: 'hero-export'
    }));
    card.append(actions);
    return card;
  }

  function show(id) {
    const screens = document.querySelectorAll('.screen');
    for (const screen of screens) screen.hidden = screen.id !== id;
    api.now = id;
  }

  function title() {
    G = null;
    const slots = Game.slots();
    const latest = newestSave(slots);
    const hasSaves = slots.some(entry => entry.meta);
    const hasStored = slots.some(entry => entry.meta || storedSlot(entry.slot));
    const continueButton = document.querySelector('#title [data-act="continue"]');
    const loadButton = document.querySelector('#title [data-act="load"]');
    if (continueButton) {
      continueButton.disabled = !hasSaves;
      if (latest) {
        const leader = latest.meta.leader || 'Unknown leader';
        const place = latest.meta.where || latest.meta.mod || 'Unknown place';
        continueButton.textContent = 'Continue — ' + leader + ' · ' + place;
      } else {
        continueButton.textContent = 'Continue';
      }
    }
    if (loadButton) loadButton.disabled = !hasStored;
    api.show('title');
  }

  function chooserButtons(screen) {
    let importButton = screen.querySelector('[data-act="import"]');
    if (!importButton) {
      importButton = make('button', 'Import', { type: 'button', 'data-act': 'import' });
      screen.insertBefore(importButton, screen.querySelector('[data-act="back"]'));
    }
    let exportButton = screen.querySelector('[data-act="export"]');
    if (!exportButton) {
      exportButton = make('button', 'Export', { type: 'button', 'data-act': 'export', 'data-kind': 'campaign' });
      screen.insertBefore(exportButton, screen.querySelector('[data-act="back"]'));
    }
    exportButton.dataset.id = api.campaign || '';
    exportButton.disabled = !api.campaign;
  }

  function chooser() {
    const screen = byId('chooser');
    const tabs = byId('tabs');
    const cards = byId('cards');
    if (!screen || !tabs || !cards) return;
    const campaigns = Array.isArray(WORLD.campaigns) ? WORLD.campaigns : [];
    let selected = campaignById(api.campaign);
    if (!selected && campaigns.length) selected = campaignById('emberwild-saga') || campaigns[0];
    if (selected) {
      api.campaign = selected.id;
      const order = Array.isArray(selected.order) ? selected.order : [];
      if (!order.includes(api.module)) api.module = order[0] || null;
    } else {
      api.campaign = null;
      api.module = null;
    }
    ensureHeading(screen, 'Choose an Adventure');
    tabs.replaceChildren();
    for (const campaign of campaigns) {
      const label = campaign.title + (campaign.builtIn ? '' : ' · Imported');
      const button = make('button', label, {
        type: 'button',
        'data-campaign': campaign.id,
        class: campaign.id === api.campaign ? 'campaign-tab selected' : 'campaign-tab',
        'aria-pressed': campaign.id === api.campaign ? 'true' : 'false'
      });
      button.addEventListener('click', () => {
        api.campaign = campaign.id;
        const next = campaignById(campaign.id);
        const order = next && Array.isArray(next.order) ? next.order : [];
        if (!order.includes(api.module)) api.module = order[0] || null;
        chooser();
      });
      tabs.append(button);
    }
    cards.replaceChildren();
    if (selected) {
      const order = Array.isArray(selected.order) ? selected.order : [];
      for (const id of order) {
        const card = adventureCard(id, WORLD.modules[id] || {}, id === api.module);
        card.addEventListener('click', () => {
          api.module = id;
          chooser();
        });
        cards.append(card);
      }
    }
    chooserButtons(screen);
    const assemble = document.querySelector('#chooser [data-act="assemble"]');
    if (assemble) assemble.disabled = !api.module;
    api.show('chooser');
  }

  function assembly() {
    const screen = byId('assembly');
    const waiting = byId('waiting');
    const company = byId('company');
    if (!screen || !waiting || !company) return;
    ensureHeading(screen, 'Assemble the Company');
    const roster = G && Array.isArray(G.roster) ? G.roster : [];
    const party = Game.party();
    const partyIds = G && Array.isArray(G.party) ? G.party : party.map(hero => hero.id);
    const full = party.length >= 6;
    waiting.replaceChildren();
    waiting.setAttribute('aria-label', 'Available heroes');
    for (const hero of roster) {
      if (!partyIds.includes(hero.id)) waiting.append(heroCard(hero, 'add', full));
    }
    company.replaceChildren();
    company.setAttribute('aria-label', 'Marching order');
    party.forEach((hero, index) => {
      company.append(heroCard(hero, 'remove', false, index + 1));
    });
    let newHero = screen.querySelector('[data-act="new-hero"]');
    if (!newHero) {
      newHero = make('button', 'New Hero', { type: 'button', 'data-act': 'new-hero' });
      const beginButton = screen.querySelector('[data-act="begin"]');
      screen.insertBefore(newHero, beginButton || null);
    }
    newHero.disabled = !G || roster.length >= 60;
    const begin = document.querySelector('#assembly [data-act="begin"]');
    if (begin) begin.disabled = party.length === 0;
    api.show('assembly');
  }

  const api = {
    now: null,
    campaign: 'emberwild-saga',
    module: 'thornwick',
    heroes: null,
    activeSaves: null,
    show,
    title,
    chooser,
    assembly,
    saves
  };
  return api;
})();
