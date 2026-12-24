'use strict';

Exchange.install(SAGA_FILE, true);
const brokenPacks = Exchange.loadLibrary();
const ACTIONS = {};

ACTIONS.help = () => {
  const keys = [
    'W or ↑ forward; S or ↓ back;',
    'A and D or ← and → turn; Q and E sidestep;',
    'F search; R camp; M map; J journal; Escape menu.'
  ];
  Dialog.tell('How to Play', keys.join(' '));
};

ACTIONS['new-game'] = () => Screens.chooser();

ACTIONS.assemble = () => {
  Game.create(Screens.module);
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

Screens.title();
