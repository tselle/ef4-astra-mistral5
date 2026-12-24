'use strict';

/* The host normally supplies the library script tag; this also covers a direct file:// check. */
if (typeof Library === 'undefined') {
  const loader = document.createElement('script');
  loader.src = 'js/library.js';
  loader.async = false;
  document.head.append(loader);
}

/* The host adds this tag; the fallback keeps a direct file:// checkout usable. */
if (typeof Create === 'undefined') {
  const createLoader = document.createElement('script');
  createLoader.src = 'js/create.js';
  createLoader.async = false;
  document.head.append(createLoader);
}

Exchange.install(SAGA_FILE, true);
for (const file of Generate.bands()) Exchange.install(file, true);
const brokenPacks = Exchange.loadLibrary();
const ACTIONS = {};

ACTIONS.help = () => {
  if (typeof Play !== 'undefined' && Play && typeof Play.howToPlay === 'function') return Play.howToPlay();
  Dialog.tell('How to Play', 'W/S walk, A/D turn, Q/E sidestep. F search, R camp, M map, J journal, Escape menu.');
};

ACTIONS.library = () => Library.open();
ACTIONS.import = () => Library.pick();
ACTIONS['import-heroes'] = () => Library.pick();

ACTIONS.export = button => {
  const id = button.dataset.id || button.dataset.campaign || Screens.campaign;
  const file = Exchange.campaignOut(id);
  if (!file) {
    Dialog.tell('Export', 'That campaign is not available.');
    return;
  }
  const campaign = Exchange.campaign(id);
  Library.offer(file, campaign ? campaign.title : id);
};
ACTIONS['export-campaign'] = ACTIONS.export;

ACTIONS['export-company'] = () => Play.exportCompany();
ACTIONS['export-journey'] = () => Play.exportJourney();
ACTIONS['export-current-campaign'] = () => Play.exportCampaign();

ACTIONS['export-hero'] = button => {
  const id = button.dataset.hero || button.dataset.id;
  const hero = Game.hero(id);
  const file = G ? Exchange.heroesOut(G, [id]) : null;
  if (!file || !file.heroes.length) {
    Dialog.tell('Export', 'That hero is not available.');
    return;
  }
  Library.offer(file, hero ? hero.name : id);
};

ACTIONS['remove-campaign'] = button => Library.removeCampaign(button.dataset.id);
ACTIONS['remove-broken'] = button => Library.removeBroken(button.dataset.id);

ACTIONS['new-game'] = () => Screens.chooser();
ACTIONS.load = () => Screens.saves('load');
ACTIONS.save = () => Screens.saves('save');
ACTIONS['quit-title'] = () => Screens.title();

ACTIONS['new-hero'] = () => {
  if (Dialog.open) return;
  if (typeof Create !== 'undefined' && Create && typeof Create.open === 'function') {
    Create.open();
    return;
  }
  Dialog.tell('New Hero', 'The hero creator is still loading.');
};

ACTIONS.assemble = () => {
  const pending = Screens.heroes;
  Game.create(Screens.module, pending ? [] : undefined);
  if (pending) {
    const text = typeof pending === 'string' ? pending : JSON.stringify(pending);
    const result = Library.put(text, { conflict: 'copy' });
    if (result && result.ok === false) {
      Screens.heroes = pending;
      Dialog.tell('Import Heroes', (result.errors || []).join('\n') || 'Those heroes could not be imported.');
    } else Screens.heroes = null;
  }
  Screens.assembly();
};

ACTIONS.begin = () => Play.start(true);

ACTIONS.continue = () => {
  const slots = Game.slots().filter(entry => entry.meta);
  slots.sort((a, b) => Number(b.meta.ts || 0) - Number(a.meta.ts || 0));
  if (!slots.length) {
    Dialog.tell('Continue', 'There are no saved journeys to continue.');
    return;
  }
  const answer = Game.load(slots[0].slot);
  if (!answer || !answer.ok) {
    Dialog.tell('Continue', answer && answer.why ? answer.why : 'That journey could not be loaded.');
    return;
  }
  Play.start(false);
};

ACTIONS.add = button => {
  const id = button.dataset.hero || button.dataset.id || button.dataset.heroId;
  Game.join(id);
  Screens.assembly();
};

ACTIONS.remove = button => {
  const id = button.dataset.hero || button.dataset.id || button.dataset.heroId;
  Game.leave(id);
  Screens.assembly();
};

ACTIONS.back = () => {
  if (Screens.now === 'assembly') Screens.chooser();
  else Screens.title();
};

document.addEventListener('click', event => {
  const button = event.target.closest('[data-act]');
  const action = button && ACTIONS[button.dataset.act];
  if (action && !button.disabled) action(button);
});

const typingTarget = target => {
  if (!target) return false;
  return target.isContentEditable || (typeof target.matches === 'function' && target.matches('input, textarea, select'));
};

document.addEventListener('keydown', event => {
  if (typingTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) return;
  const key = String(event.key || '').toLowerCase();
  if (!key) return;
  if (key === 'arrowup' || key === 'arrowdown' || key === 'arrowleft' || key === 'arrowright') event.preventDefault();
  if (event.repeat || (typeof Play.held === 'function' && Play.held(key))) return;
  Play.key(key);
  if (typeof Play.hold === 'function') Play.hold(key);
});

document.addEventListener('keyup', event => {
  if (typeof Play.release === 'function') Play.release(String(event.key || '').toLowerCase());
});
window.addEventListener('blur', () => {
  if (typeof Play.releaseAll === 'function') Play.releaseAll();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && typeof Play.releaseAll === 'function') Play.releaseAll();
});

Screens.title();
