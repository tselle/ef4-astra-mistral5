'use strict';

const Town = (() => {
  let active = null;

  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const array = value => Array.isArray(value) ? value : [];
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object || {}, key);
  const dialogNode = () => document.getElementById('dialog');
  const currentModule = () => Adventure.module() || {};
  const dead = hero => !!hero && (!!hero.dead || num(hero.hp, 0) <= -10);
  const heroName = hero => hero && hero.name ? hero.name : 'Hero';
  const heroDetails = hero => {
    const race = CORE.RACES[hero.race] || {}, cls = CORE.CLASSES[hero.cls] || {};
    return (race.name || hero.race || 'Unknown race') + ' · ' + (cls.name || hero.cls || 'Unknown class') +
      ' · AC ' + Rules.sheet(hero).ac;
  };
  const itemName = ref => {
    const definition = item(ref);
    return definition && definition.name ? definition.name : String(ref);
  };

  function save() {
    return Game.save('auto');
  }

  function refreshPlay() {
    try {
      if (typeof Play !== 'undefined' && Play && typeof Play.refresh === 'function') Play.refresh();
    } catch (error) {
      /* The caller will refresh the playing screen as well. */
    }
  }

  function noteSave(answer, message) {
    if (answer && answer.ok === false) return message + ' ' + answer.why;
    return message;
  }

  function close(session, value = null) {
    if (!session || session.closed) return;
    session.closed = true;
    if (active === session) active = null;
    const dialog = dialogNode();
    if (dialog) {
      dialog.replaceChildren();
      dialog.hidden = true;
    }
    Dialog.open = false;
    session.resolve(value);
    refreshPlay();
  }

  function makeButton(session, label, handler, options = {}) {
    const attributes = { type: 'button', 'data-town-action': options.action || 'choice' };
    for (const [key, value] of Object.entries(options.data || {})) {
      const attribute = key.startsWith('data-') || key.startsWith('aria-') ? key : 'data-' + key;
      attributes[attribute] = String(value);
    }
    if (options.className) attributes.class = options.className;
    const button = make('button', label, attributes);
    button.setAttribute('aria-label', options.aria || label);
    if (options.disabled) {
      button.disabled = true;
      if (options.why) {
        button.title = options.why;
        button.setAttribute('aria-label', label + ': ' + options.why);
      }
    }
    button.addEventListener('click', () => {
      if (session.busy || session.closed || button.disabled) return;
      session.busy = true;
      const dialog = dialogNode();
      if (dialog) for (const other of dialog.querySelectorAll('button')) other.disabled = true;
      Promise.resolve().then(() => handler()).catch(error => {
        session.message = error && error.message ? error.message : 'That action could not be completed.';
      }).finally(() => {
        session.busy = false;
        if (!session.closed && active === session) {
          refreshPlay();
          draw(session);
        }
      });
    });
    return button;
  }

  function action(container, session, label, handler, options = {}) {
    const button = makeButton(session, label, handler, options);
    container.append(button);
    if (options.disabled && options.why && options.showReason !== false) {
      container.append(make('span', options.why, { class: 'town-reason bad' }));
    }
    return button;
  }

  function section(body, title) {
    const node = make('section', '', { class: 'town-section' });
    if (title) node.append(make('h3', title, { class: 'town-heading' }));
    body.append(node);
    return node;
  }

  function row(className = 'town-row') {
    return make('div', '', { class: className });
  }

  function draw(session) {
    if (!session || session.closed || active !== session) return;
    const dialog = dialogNode();
    if (!dialog || !G) return;
    const mod = currentModule(), names = mod.names || {};
    const title = names[session.service] || session.service || 'Town';
    dialog.replaceChildren();
    dialog.append(make('h2', title));
    const purse = make('p', '', { class: 'town-purse' });
    purse.append(make('strong', 'Gold: ' + num(G.gold) + ' gold'));
    purse.append(make('span', ' · ' + Game.clock(num(G.time)), { class: 'quiet' }));
    dialog.append(purse);
    if (session.message) dialog.append(make('p', session.message, { class: 'town-message' }));
    const body = make('div', '', { class: 'town-content' });
    const actions = make('div', '', { class: 'dialog-actions town-actions' });
    try {
      if (session.service === 'hall') renderHall(session, body, actions);
      else if (session.service === 'inn') renderInn(session, body, actions);
      else if (session.service === 'temple') renderTemple(session, body);
      else if (['armory', 'apothecary', 'store'].includes(session.service)) renderShop(session, body);
      else if (session.service === 'tavern') renderTavern(session, body, actions);
      else if (session.service === 'training') renderTraining(session, body);
      else body.append(make('p', 'This service is not available here.'));
    } catch (error) {
      body.replaceChildren(make('p', 'This service could not be drawn.', { class: 'bad' }));
    }
    if (!body.childNodes.length) body.append(make('p', 'There is nothing to do here.'));
    action(actions, session, 'Leave', () => close(session), { action: 'leave' });
    dialog.append(body, actions);
    dialog.hidden = false;
    Dialog.open = true;
    const first = [...dialog.querySelectorAll('button')].find(button => !button.disabled);
    const primary = [...actions.querySelectorAll('button')].find(button => !button.disabled);
    if (primary) primary.setAttribute('data-act', 'ok');
    if (first && session.needsFocus) first.focus({ preventScroll: true });
    session.needsFocus = false;
  }

  function visit(service) {
    if (!G || active || (typeof Dialog !== 'undefined' && Dialog.open)) return Promise.resolve(null);
    const dialog = dialogNode();
    if (!dialog || typeof Dialog === 'undefined') return Promise.resolve(null);
    let resolve;
    const promise = new Promise(done => {
      resolve = done;
    });
    const session = {
      service: String(service || ''), resolve, closed: false, busy: false, message: '',
      selectedHero: null, hall: null, importText: '', needsFocus: true
    };
    active = session;
    const company = Game.party();
    if (company.length) session.selectedHero = company[0].id;
    if (session.service === 'hall') {
      try {
        session.hall = Adventure.hall() || { paid: [], offered: [], finished: false };
        const answer = save();
        if (answer && answer.ok === false) session.message = answer.why;
      } catch (error) {
        session.hall = { paid: [], offered: [], finished: false };
        session.message = 'The commissions could not be read.';
      }
    }
    dialog.hidden = false;
    Dialog.open = true;
    draw(session);
    return promise;
  }

  /* ---------- The hall ---------- */

  function questIds(mod) {
    const ids = array(mod.quests).concat(array(mod.side));
    for (const id of Object.keys(G.quests || {})) {
      if (!ids.includes(id) && own(WORLD.quests, id)) ids.push(id);
    }
    return ids;
  }

  function finished(session, mod) {
    if (session.hall && session.hall.finished) return true;
    if (array(G.done).includes(G.module)) return true;
    return !!mod.final && Adventure.state(mod.final) === 'paid';
  }

  function rewardText(quest) {
    const gold = num(quest.gold), xp = num(quest.xp);
    return 'Reward: ' + gold + ' gold and ' + xp + ' experience.';
  }

  function questCard(id, mode) {
    const quest = WORLD.quests[id] || {};
    const card = make('article', '', { class: 'town-quest town-quest-' + mode, 'data-quest': id });
    card.append(make('h4', quest.name || id));
    if (mode === 'paid') {
      card.append(make('p', quest.done || 'The commission is complete.'));
      card.append(make('p', rewardText(quest), { class: 'town-reward' }));
    } else {
      if (mode === 'offered' && quest.offer) card.append(make('p', quest.offer));
      if (quest.goal) card.append(make('p', quest.goal, { class: 'town-goal' }));
      if (quest.lead) card.append(make('p', quest.lead, { class: 'quiet' }));
    }
    return card;
  }

  function travelOn(session) {
    const mod = currentModule(), next = mod.next;
    if (!next) {
      session.message = 'There is no farther adventure to travel to.';
      return;
    }
    const destination = WORLD.modules[next] || {};
    const answer = Adventure.travel(next);
    if (!answer || answer.ok === false) {
      session.message = answer && answer.why ? answer.why : 'That adventure is not available.';
      return;
    }
    Game.say('The company travels to ' + (destination.name || next) + '.', 'good');
    save();
    close(session, { travel: next });
  }

  function renderHall(session, body, actions) {
    const mod = currentModule(), result = session.hall || { paid: [], offered: [], finished: false };
    const paid = array(result.paid), offered = array(result.offered), ids = questIds(mod);
    if (paid.length) {
      const completed = section(body, 'Commissions completed');
      for (const id of paid) completed.append(questCard(id, 'paid'));
    }
    if (offered.length) {
      const offeredSection = section(body, 'New commissions');
      for (const id of offered) offeredSection.append(questCard(id, 'offered'));
    }
    if (finished(session, mod)) {
      const victory = section(body, 'The adventure is finished');
      victory.append(make('p', mod.victory || 'The adventure is complete.'));
      if (mod.next) {
        const destination = WORLD.modules[mod.next] || {};
        action(actions, session, 'Travel to ' + (destination.name || mod.next), () => travelOn(session), {
          action: 'travel', data: { next: mod.next }
        });
      }
      action(actions, session, 'Stay', () => {
        session.message = 'You stay in ' + (mod.names && mod.names.place ? mod.names.place : mod.name || 'town') + '.';
      }, { action: 'stay' });
      return;
    }
    const active = ids.filter(id => !paid.includes(id) && !offered.includes(id) && Adventure.state(id) !== 'paid');
    if (!paid.length && !offered.length || active.length) {
      const goals = section(body, active.length ? 'Commission goals' : 'Commissions');
      const shown = active.length ? active : ids;
      for (const id of shown) goals.append(questCard(id, 'goal'));
      if (!shown.length) goals.append(make('p', 'No commissions are waiting.'));
    }
  }

  /* ---------- The inn ---------- */

  function wounded() {
    return Adventure.living().filter(hero => num(hero.hp) < num(hero.maxhp));
  }

  function oneNight(session) {
    const answer = Adventure.inn();
    if (!answer || answer.ok === false) {
      session.message = answer && answer.why ? answer.why : 'There is no bed available.';
      return;
    }
    session.message = 'One night passes. ' + Game.clock(num(G.time)) + '.';
    Game.say('The company sleeps at the inn until ' + Game.clock(num(G.time)) + '.', 'good');
    session.message = noteSave(save(), session.message);
  }

  function restUntilHealed(session) {
    let nights = 0, failure = '';
    while (nights < 60 && wounded().length) {
      const cost = Game.party().length;
      if (!cost) {
        failure = 'There is nobody to stay at the inn.';
        break;
      }
      if (num(G.gold) < cost) {
        failure = 'There is not enough gold for another night.';
        break;
      }
      const answer = Adventure.inn();
      if (!answer || answer.ok === false) {
        failure = answer && answer.why ? answer.why : 'The inn cannot provide another night.';
        break;
      }
      nights++;
    }
    let message = nights ? 'Rested for ' + nights + ' night' + (nights === 1 ? '' : 's') + '. ' : '';
    if (failure) message += failure;
    else if (wounded().length) message += ' The company is still wounded after 60 nights.';
    else message += ' Everyone living is at full hit points.';
    session.message = message + ' ' + Game.clock(num(G.time));
    if (nights) {
      Game.say(session.message, 'good');
      session.message = noteSave(save(), session.message);
    }
  }

  function changeCompany(session, id) {
    const marching = array(G.party).includes(id);
    const answer = marching ? Game.leave(id) : Game.join(id);
    if (!answer || answer.ok === false) {
      session.message = answer && answer.why ? answer.why : 'The company could not be changed.';
      return;
    }
    const hero = Game.hero(id);
    session.message = heroName(hero) + (marching ? ' leaves the marching company.' : ' joins the marching company.');
    if (marching && session.selectedHero === id) session.selectedHero = null;
    session.message = noteSave(save(), session.message);
  }

  function companyLists(session, body) {
    const marching = section(body, 'Marching company');
    const available = section(body, 'Available heroes');
    const party = Game.party();
    if (!party.length) marching.append(make('p', 'No heroes are marching.'));
    for (const hero of party) {
      const line = row('town-row town-company-row');
      line.append(make('span', heroName(hero) + ' — ' + heroDetails(hero) + ', level ' + num(hero.lvl) +
        ', HP ' + num(hero.hp) + '/' + num(hero.maxhp)));
      action(line, session, 'Remove', () => changeCompany(session, hero.id), {
        action: 'remove-hero', data: { hero: hero.id }
      });
      marching.append(line);
    }
    const full = party.length >= 6;
    for (const hero of array(G.roster)) {
      if (array(G.party).includes(hero.id)) continue;
      const line = row('town-row town-company-row');
      line.append(make('span', heroName(hero) + ' — ' + heroDetails(hero) + ', level ' + num(hero.lvl) +
        ', HP ' + num(hero.hp) + '/' + num(hero.maxhp)));
      action(line, session, 'Add', () => changeCompany(session, hero.id), {
        action: 'add-hero', data: { hero: hero.id }, disabled: full,
        why: full ? 'The marching company already has six heroes.' : ''
      });
      available.append(line);
    }
    if (!available.childNodes.length || available.querySelectorAll('.town-row').length === 0) {
      available.append(make('p', 'Every roster hero is already marching.'));
    }
  }

  function importReport(result) {
    if (!result || result.ok === false) {
      const errors = array(result && result.errors);
      return errors.length ? errors.join('\n') : 'The hero file could not be imported.';
    }
    const ids = array(result.ids), notes = array(result.notes);
    return 'Imported ' + ids.length + ' hero' + (ids.length === 1 ? '' : 's') + '. ' + notes.join(' ');
  }

  function importHeroes(session, text) {
    if (!String(text || '').trim()) {
      session.message = 'Choose a hero file or paste its JSON text first.';
      return;
    }
    let seen;
    try {
      seen = ExchangeCheck.inspect(text);
    } catch (error) {
      session.message = 'The hero file could not be inspected.';
      return;
    }
    if (!seen || !seen.ok || seen.kind !== 'heroes') {
      session.message = 'Choose a valid Emberfall hero file.';
      return;
    }
    let result;
    if (typeof Library !== 'undefined' && Library && typeof Library.put === 'function') {
      result = Library.put(text, { conflict: 'copy' });
    } else {
      result = Exchange.heroesIn(seen.data, G, 'copy');
    }
    session.message = importReport(result);
    if (result && result.ok) save();
  }

  function importPanel(session, body) {
    const panel = section(body, 'Import heroes');
    const input = make('input', '', {
      type: 'file', accept: '.json,application/json', 'aria-label': 'Choose a hero JSON file'
    });
    const box = make('textarea', '', {
      rows: '5', placeholder: 'Paste a hero JSON file', 'aria-label': 'Hero JSON text'
    });
    box.value = session.importText;
    box.addEventListener('input', () => {
      session.importText = box.value;
    });
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      try {
        session.importText = await file.text();
        box.value = session.importText;
        session.message = 'Hero file ready to import.';
      } catch (error) {
        session.message = 'The hero file could not be read.';
      }
    });
    panel.append(input, box);
    action(panel, session, 'Import heroes', () => importHeroes(session, session.importText), {
      action: 'import-heroes'
    });
  }

  async function exportCompany(session) {
    const ids = Game.party().map(hero => hero.id);
    if (!ids.length) {
      session.message = 'There are no marching heroes to export.';
      return;
    }
    const file = Exchange.heroesOut(G, ids);
    const mod = currentModule(), name = mod.names && mod.names.place ? mod.names.place + ' company' : 'Company';
    if (typeof Library === 'undefined' || !Library || typeof Library.offer !== 'function') {
      session.message = 'The company export could not be opened.';
      return;
    }
    await Library.offer(file, name);
    session.message = 'Company export closed.';
  }

  function saveJourney(session) {
    const answer = save();
    session.message = answer && answer.ok === false ? answer.why : 'Journey saved.';
    if (answer && answer.ok !== false) Game.say('Journey saved.', 'good');
  }

  function renderInn(session, body, actions) {
    const party = Game.party(), cost = party.length, injured = wounded();
    const beds = section(body, 'Rooms and rest');
    beds.append(make('p', 'One night costs ' + cost + ' gold for the marching company.'));
    const noParty = !party.length, noGold = num(G.gold) < cost;
    const bedWhy = noParty ? 'There is nobody to stay at the inn.' : noGold ? 'There is not enough gold for a bed.' : '';
    action(actions, session, 'One night (' + cost + ' gold)', () => oneNight(session), {
      action: 'one-night', disabled: !!bedWhy, why: bedWhy
    });
    const restWhy = noParty ? bedWhy : !injured.length ? 'Everyone living is already at full hit points.' :
      noGold ? 'There is not enough gold for a night.' : '';
    action(actions, session, 'Rest until healed', () => restUntilHealed(session), {
      action: 'rest-healed', disabled: !!restWhy, why: restWhy
    });
    const status = section(body, 'Company condition');
    if (!party.length) status.append(make('p', 'No heroes are marching.'));
    for (const hero of party) {
      status.append(make('p', heroName(hero) + ': ' + num(hero.hp) + ' / ' + num(hero.maxhp) + ' hit points' +
        (dead(hero) ? ' — dead' : ''), { class: dead(hero) ? 'bad' : '' }));
    }
    companyLists(session, body);
    const files = section(body, 'Company files');
    action(files, session, 'Export company', () => exportCompany(session), {
      action: 'export-company', disabled: !party.length, why: !party.length ? 'There are no marching heroes to export.' : ''
    });
    action(files, session, 'Save', () => saveJourney(session), { action: 'save' });
    importPanel(session, body);
  }

  /* ---------- The temple ---------- */

  const TEMPLE = [
    { id: 'curelight', label: 'Cure light wounds', cost: 20, dice: '1d8' },
    { id: 'cureserious', label: 'Cure serious wounds', cost: 60, dice: '2d8+1' },
    { id: 'neutralize', label: 'Neutralize poison', cost: 80, dice: '' },
    { id: 'raisedead', label: 'Raise dead', cost: 400, dice: '' }
  ];

  function templeTargets(id) {
    return Game.party().filter(hero => {
      if (id === 'raisedead') return dead(hero);
      if (dead(hero)) return false;
      if (id === 'neutralize') return !!(hero.poison || hero.poisoned);
      return num(hero.hp) < num(hero.maxhp);
    });
  }

  function templeAction(session, id, heroId) {
    const service = TEMPLE.find(entry => entry.id === id), hero = Game.hero(heroId);
    if (!service || !hero || !templeTargets(id).some(target => target.id === heroId)) {
      session.message = 'That hero no longer needs this service.';
      return;
    }
    if (num(G.gold) < service.cost) {
      session.message = 'There is not enough gold for ' + service.label.toLowerCase() + '.';
      return;
    }
    G.gold = num(G.gold) - service.cost;
    let message = '';
    if (id === 'curelight' || id === 'cureserious') {
      const before = num(hero.hp), maximum = num(hero.maxhp), rolled = Rules.roll(service.dice);
      const healed = Math.max(0, Math.min(maximum - before, rolled));
      hero.hp = before + healed;
      if (hero.hp > 0) {
        hero.dead = false;
        hero.stable = false;
      }
      message = heroName(hero) + ' heals ' + healed + ' hit point' + (healed === 1 ? '' : 's') +
        ' (' + rolled + ' rolled), now at ' + num(hero.hp) + '/' + maximum + '.';
    } else if (id === 'neutralize') {
      hero.poison = null;
      hero.poisoned = false;
      message = heroName(hero) + ' is no longer poisoned.';
    } else {
      hero.hp = 1;
      hero.dead = false;
      hero.stable = false;
      hero.con = num(hero.con, 10) - 1;
      message = heroName(hero) + ' returns with 1 hit point and constitution ' + num(hero.con) + '.';
    }
    Game.say(message, 'good');
    session.message = noteSave(save(), message);
  }

  function renderTemple(session, body) {
    const condition = section(body, 'Those in need');
    const party = Game.party();
    if (!party.length) condition.append(make('p', 'No heroes are with the company.'));
    for (const hero of party) {
      const state = dead(hero) ? 'dead' : num(hero.hp) + '/' + num(hero.maxhp) + ' hit points';
      const poison = !dead(hero) && (hero.poison || hero.poisoned) ? ' · poisoned' : '';
      condition.append(make('p', heroName(hero) + ': ' + state + poison, { class: dead(hero) ? 'bad' : '' }));
    }
    let offered = 0;
    for (const service of TEMPLE) {
      const targets = templeTargets(service.id);
      if (!targets.length) continue;
      offered++;
      const part = section(body, service.label + ' — ' + service.cost + ' gold' + (service.dice ? ' · ' + service.dice : ''));
      for (const hero of targets) {
        const line = row('town-row town-temple-row');
        line.append(make('span', heroName(hero) + ' — ' + (dead(hero) ? 'dead' : num(hero.hp) + '/' + num(hero.maxhp) + ' HP')));
        const why = num(G.gold) < service.cost ? 'Not enough gold.' : '';
        action(line, session, service.label + ' for ' + heroName(hero), () => templeAction(session, service.id, hero.id), {
          action: 'temple', data: { service: service.id, hero: hero.id }, disabled: !!why, why
        });
        part.append(line);
      }
    }
    if (!offered) body.append(make('p', 'Nobody needs a temple service right now.'));
  }

  /* ---------- Shops ---------- */

  function shopHero(session) {
    const heroes = Game.party();
    if (!heroes.length) return null;
    if (!heroes.some(hero => hero.id === session.selectedHero)) session.selectedHero = heroes[0].id;
    return heroes.find(hero => hero.id === session.selectedHero) || heroes[0];
  }

  function emptySlot(hero, definition) {
    const eq = hero.eq || {};
    if (definition.t === 'w' && !eq.melee) return 'melee';
    if (definition.t === 'r' && !eq.missile) return 'missile';
    if (definition.t === 'a' && !eq.armor) return 'armor';
    if (definition.t === 's' && !eq.shield) return 'shield';
    if (definition.t === 'g') {
      if (!eq.ring1) return 'ring1';
      if (!eq.ring2) return 'ring2';
    }
    if (definition.t === 'm' && definition.slot && !eq[definition.slot]) return definition.slot;
    return null;
  }

  function buyItem(session, hero, ref) {
    const answer = Adventure.buy(hero, ref), definition = item(ref);
    if (!answer || answer.ok === false) {
      session.message = answer && answer.why ? answer.why : 'The item could not be bought.';
      return;
    }
    let message = heroName(hero) + ' buys ' + (definition ? definition.name : itemName(ref)) +
      ' for ' + num(definition && definition.price) + ' gold.';
    const use = Rules.canUse(hero, ref), slot = definition ? emptySlot(hero, definition) : null;
    if (use.ok && slot && Array.isArray(hero.inv) && hero.inv.length) {
      const equipped = Rules.equip(hero, hero.inv.length - 1);
      if (equipped.ok) message += ' ' + (definition ? definition.name : itemName(ref)) + ' is equipped.';
      else message += ' ' + equipped.why;
    } else if (!slot) message += ' It remains in the pack.';
    Game.say(message, 'good');
    session.message = noteSave(save(), message);
  }

  function sellItem(session, hero, index) {
    const answer = Adventure.sell(hero, index);
    if (!answer || answer.ok === false) {
      session.message = answer && answer.why ? answer.why : 'The item could not be sold.';
      return;
    }
    const message = heroName(hero) + ' sells an item for ' + num(answer.price) + ' gold.';
    Game.say(message, 'good');
    session.message = noteSave(save(), message);
  }

  function shopItem(session, container, hero, ref, mode, index) {
    const definition = item(ref), line = row('town-row town-item-row');
    if (!definition) {
      line.append(make('span', String(ref), { class: 'town-item-name' }));
      line.append(make('span', 'Unavailable', { class: 'bad town-reason' }));
      action(line, session, mode === 'buy' ? 'Buy' : 'Sell', () => {}, {
        action: mode, disabled: true, why: 'That item is not available.', data: { hero: hero.id, ref, index }
      });
      container.append(line);
      return;
    }
    const use = Rules.canUse(hero, ref), original = num(definition.price), price = mode === 'buy' ? original :
      definition.t === 'v' ? original : Math.floor(original / 2);
    line.append(make('span', definition.name, { class: 'town-item-name' }));
    const priceText = mode === 'buy' ? 'Price: ' + price + ' gold' :
      'Price: ' + original + ' gold · sells for ' + price + ' gold';
    line.append(make('span', priceText, { class: 'town-price' }));
    if (definition.desc) line.append(make('span', definition.desc, { class: 'quiet town-description' }));
    const notes = [];
    if (!use.ok) notes.push(use.why);
    const blocking = [];
    if (mode === 'buy') {
      if (!use.ok) blocking.push(use.why);
      if (num(G.gold) < price) blocking.push('Not enough gold.');
    } else if (definition.t === 'q') blocking.push('Quest items cannot be sold.');
    for (const reason of [...new Set(notes.concat(blocking))]) {
      line.append(make('span', reason, { class: 'bad town-reason' }));
    }
    action(line, session, mode === 'buy' ? 'Buy' : 'Sell', () => {
      if (mode === 'buy') buyItem(session, hero, ref);
      else sellItem(session, hero, index);
    }, {
      action: mode, disabled: blocking.length > 0, why: blocking.join(' '), showReason: false,
      data: { hero: hero.id, ref, index }
    });
    container.append(line);
  }

  function renderShop(session, body) {
    const hero = shopHero(session);
    const chooser = section(body, 'Choose a hero');
    const heroes = Game.party();
    if (!heroes.length) chooser.append(make('p', 'There is no hero in the marching company.'));
    for (const candidate of heroes) {
      const selected = hero && candidate.id === hero.id;
      action(chooser, session, heroName(candidate) + (selected ? ' ✓' : ''), () => {
        session.selectedHero = candidate.id;
        session.message = heroName(candidate) + ' chosen.';
      }, {
        action: 'choose-hero', data: { hero: candidate.id },
        className: 'town-hero-choice' + (selected ? ' town-selected' : '')
      });
    }
    if (!hero) return;
    const summary = section(body, heroName(hero));
    summary.append(make('p', 'Level ' + num(hero.lvl) + ' · HP ' + num(hero.hp) + '/' + num(hero.maxhp) +
      ' · Pack: ' + array(hero.inv).length + ' items'));
    const stock = section(body, 'Buy');
    const refs = array(Adventure.stock(session.service));
    if (!refs.length) stock.append(make('p', 'Nothing is in stock.'));
    for (const ref of refs) shopItem(session, stock, hero, ref, 'buy', -1);
    const pack = section(body, 'Sell from ' + heroName(hero) + '’s pack');
    if (!array(hero.inv).length) pack.append(make('p', 'The pack is empty.'));
    array(hero.inv).forEach((ref, index) => shopItem(session, pack, hero, ref, 'sell', index));
  }

  /* ---------- The tavern ---------- */

  function buyRumor(session) {
    const mod = currentModule(), rumors = array(mod.rumors);
    if (!rumors.length) {
      session.message = 'There are no rumors to hear.';
      return;
    }
    if (num(G.gold) < 2) {
      session.message = 'There is not enough gold for a rumor.';
      return;
    }
    if (!Array.isArray(G.rumors)) G.rumors = [];
    const rumor = rumors[G.rumors.length % rumors.length];
    G.gold = num(G.gold) - 2;
    G.rumors.push(rumor);
    Game.note(rumor);
    Game.say(rumor, 'magic');
    session.message = rumor;
    session.message = noteSave(save(), session.message);
  }

  function renderTavern(session, body, actions) {
    const mod = currentModule(), rumors = array(mod.rumors), heard = array(G.rumors);
    const tavern = section(body, 'Rumors');
    tavern.append(make('p', 'A rumor costs 2 gold. Heard: ' + heard.length + '.'));
    if (heard.length) tavern.append(make('p', 'Latest: ' + heard[heard.length - 1], { class: 'town-rumor' }));
    const why = !rumors.length ? 'There are no rumors to hear.' : num(G.gold) < 2 ? 'There is not enough gold for a rumor.' : '';
    action(actions, session, 'Buy a rumor (2 gold)', () => buyRumor(session), {
      action: 'rumor', disabled: !!why, why
    });
  }

  /* ---------- Training ---------- */

  function nextExperience(hero) {
    const table = CORE.XP[hero.cls] || [], next = table[num(hero.lvl, 1)];
    return Number.isFinite(next) ? next : null;
  }

  function trainingReason(hero) {
    if (dead(hero)) return 'This hero is dead.';
    if (num(hero.lvl) >= 20) return 'This hero is already level 20.';
    const next = nextExperience(hero);
    if (next === null) return 'There is no next level.';
    if (!Rules.canTrain(hero)) return 'Need ' + Math.max(0, next - num(hero.xp)) + ' more experience.';
    const cost = 100 * num(hero.lvl);
    if (num(G.gold) < cost) return 'Not enough gold; training costs ' + cost + ' gold.';
    return '';
  }

  function trainHero(session, hero) {
    const answer = Adventure.train(hero);
    if (!answer || answer.ok === false) {
      session.message = answer && answer.why ? answer.why : 'This hero cannot train.';
      return;
    }
    const gain = num(answer.gain), message = heroName(hero) + ' gained ' + gain + ' hit point' + (gain === 1 ? '' : 's') +
      ' and reached level ' + num(hero.lvl) + '.';
    Game.say(message, 'good');
    session.message = noteSave(save(), message);
  }

  function renderTraining(session, body) {
    const yard = section(body, 'Training');
    const party = Game.party();
    if (!party.length) yard.append(make('p', 'No heroes are with the company.'));
    for (const hero of party) {
      const line = row('town-row town-training-row'), level = num(hero.lvl), xp = num(hero.xp), next = nextExperience(hero);
      const cost = 100 * level, why = trainingReason(hero);
      line.append(make('span', heroName(hero) + ' — level ' + level + ', experience ' + xp, { class: 'town-item-name' }));
      line.append(make('span', next === null ? 'No further level' : 'Next level needs ' + next + ' XP (' +
        Math.max(0, next - xp) + ' more)', { class: 'quiet' }));
      action(line, session, 'Train for ' + cost + ' gold', () => trainHero(session, hero), {
        action: 'train', data: { hero: hero.id }, disabled: !!why, why
      });
      yard.append(line);
    }
  }

  return { visit };
})();
