'use strict';

function make(tag, text, attributes = {}, children = []) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = String(text);
  for (const [name, value] of Object.entries(attributes || {})) node.setAttribute(name, value);
  for (const child of children || []) node.append(child);
  return node;
}

const Dialog = {
  open: false,

  ask(title, text, buttons) {
    const dialog = document.getElementById('dialog');
    let choose;
    const answer = new Promise(resolve => {
      choose = resolve;
    });
    dialog.replaceChildren();
    dialog.append(make('h2', title));
    if (text && text.nodeType) dialog.append(text);
    else dialog.append(make('p', text));
    const actions = make('div', '', { class: 'dialog-actions' });
    buttons.forEach(([label, value], index) => {
      const attributes = { type: 'button' };
      if (index === 0) attributes['data-act'] = 'ok';
      const button = make('button', label, attributes);
      button.addEventListener('click', () => {
        dialog.hidden = true;
        Dialog.open = false;
        choose(value);
      });
      actions.append(button);
    });
    dialog.append(actions);
    dialog.hidden = false;
    Dialog.open = true;
    const first = actions.querySelector('button');
    if (first) first.focus();
    return answer;
  },

  tell(title, text) {
    return Dialog.ask(title, text, [['OK', 'ok']]);
  }
};
