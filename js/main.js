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

document.addEventListener('click', event => {
  const button = event.target.closest('[data-act]');
  const action = button && ACTIONS[button.dataset.act];
  if (action) action();
});
