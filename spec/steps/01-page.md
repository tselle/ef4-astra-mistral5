# Step 1: the page

**Create:** `index.html`, `css/style.css`, `js/dialog.js`, `js/main.js`
**First:** copy the kit with `mkdir -p js/kit && cp spec/kit/core-data.js spec/kit/spell-data.js spec/kit/exchange-check.js spec/kit/exchange.js spec/kit/saga.js js/kit/`

## index.html

Title "Emberfall", a viewport meta tag, the stylesheet, then these five sections. All but the first start with `hidden`.

| Section | Contains |
|---|---|
| `<section id="title" class="screen">` | `<h1>Emberfall</h1>`, the line "The Emberwild Saga", and buttons with `data-act` set to `new-game`, `continue`, `load`, `library`, `help` |
| `<section id="chooser" class="screen">` | `#tabs`, `#cards`, buttons `back` and `assemble` ("Assemble the Company") |
| `<section id="assembly" class="screen">` | `#waiting`, `#company`, buttons `back`, `import-heroes` and `begin` |
| `<section id="library" class="screen">` | `#packs`, buttons `import` and `back` |
| `<section id="game" class="screen">` | `<header id="hud">`; `<div id="stage">` holding `<canvas id="view3d" width="960" height="600">`, `<canvas id="overCanvas" width="960" height="600" hidden>` and `<canvas id="combatCanvas" width="960" height="600" hidden>`; `<div id="cmdbar">`; `<div id="log">`; `<canvas id="minimap" width="250" height="210">` |

After the sections: `<div id="dialog" hidden></div>`. Then the five kit scripts, `js/dialog.js` and `js/main.js`, in the order of CONTRACT.md. Always keep `js/main.js` last.

## css/style.css

- First rule: `[hidden] { display: none !important; }`. Without it, hidden sections with `display: flex` stay visible.
- Colors and type from CONTRACT.md. The title is centered with a large gold heading.
- `#game` fills the window: the HUD on top, the stage as large as fits, under it the command bar, then the log on the left and the minimap on the right.
- `#dialog` is a panel in the middle of the window, above everything, at most 640 px wide and 80% of the height, and it scrolls inside.
- Buttons are at least 40 px high, wrap their text, and look disabled when they are.
- Nothing is wider than the window at 390 px and at 844 px width. Canvases have `max-width: 100%`.

## js/dialog.js

- `make(tag, text, attributes = {}, children = [])` creates an element. Set the text with `textContent` and attributes with `setAttribute`.
- `Dialog.ask(title, text, buttons)` fills `#dialog` with an `h2`, a `p` and one button for each `[label, value]`, shows it, sets `Dialog.open = true`, and returns a Promise. A click hides the dialog, sets `Dialog.open = false`, and resolves with that button's value. The first button is the main one: give it `data-act="ok"` and the focus.
- `Dialog.tell(title, text)` is `ask` with one OK button.
- `text` may also be a page element. Then put the element in place of the `p`.

## js/main.js

```js
Exchange.install(SAGA_FILE, true);
const brokenPacks = Exchange.loadLibrary();
const ACTIONS = {};
document.addEventListener('click', event => {
  const button = event.target.closest('[data-act]');
  const action = button && ACTIONS[button.dataset.act];
  if (action) action();
});
```

Add `ACTIONS.help`, which shows a short text about the keys: W or ↑ forward, S or ↓ back, A and D or ← and → turn, Q and E sidestep, F search, R camp, M map, J journal, Escape menu.

## Check

`for f in js/*.js; do node --check $f; done` prints nothing. Open `index.html`: the title shows, and How to Play opens a message that OK closes.
