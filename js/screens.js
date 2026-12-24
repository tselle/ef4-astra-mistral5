'use strict';

const Screens = (() => {
  const byId = id => document.getElementById(id);
  const campaignById = id => {
    const campaigns = Array.isArray(WORLD.campaigns) ? WORLD.campaigns : [];
    return campaigns.find(campaign => campaign.id === id);
  };

  function newestSave(slots) {
    const available = slots.filter(entry => entry.meta);
    available.sort((a, b) => Number(b.meta.ts || 0) - Number(a.meta.ts || 0));
    return available[0] || null;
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
    const details = [
      'Levels ' + (levels === undefined ? '—' : levels),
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
    if (loadButton) loadButton.disabled = !hasSaves;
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
    const begin = document.querySelector('#assembly [data-act="begin"]');
    if (begin) begin.disabled = party.length === 0;
    api.show('assembly');
  }

  const api = {
    now: null,
    campaign: 'emberwild-saga',
    module: 'thornwick',
    heroes: null,
    show,
    title,
    chooser,
    assembly
  };
  return api;
})();
