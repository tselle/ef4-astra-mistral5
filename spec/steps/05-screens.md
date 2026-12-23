# Step 5: title, chooser, assembly

**Create:** `js/screens.js`, and a first small `js/play.js` (script tags before `js/main.js`)
**Change:** `js/main.js`, `css/style.css`

## Screens

- `Screens.show(id)`: hide every `.screen` except this one and set `Screens.now = id`.
- `Screens.title()`: set `G = null` and show the title. Disable Continue and Load when all four `Game.slots()` are empty. Continue shows the newest save's leader and place.
- `Screens.chooser()`: one button in `#tabs` for each entry of `WORLD.campaigns`, with `data-campaign="<id>"`; imported campaigns are marked "Imported". Clicking a tab shows its adventures. In `#cards`, one **`<button>`** for each id in the campaign's `order`, with `data-module="<id>"`: code, name, levels, difficulty, length and blurb. Clicking a card selects it, and the selected card has a gold border. Remember the choice in `Screens.campaign` and `Screens.module`. Start with `emberwild-saga` and `thornwick`. When the tab changes and the selected adventure is not in it, select its first one.
- `Screens.assembly()`: `#waiting` lists the roster heroes who are **not** in the party, each with an Add button, `data-act="add"`. `#company` lists the party in marching order with Remove. Show name, race, class, level, hit points and AC from `Rules.sheet`. Add calls `Game.join(id)` and Remove calls `Game.leave(id)`; then draw both lists again. Add is disabled with six in the company and Begin with none.

A hero who was added must disappear from the waiting list. If the same name can be added twice, the list is wrong.

## Play, for now

`Play.start(isNew)`: `Screens.show('game')`. When `isNew`, write the adventure's `hint` to the log with `Game.say`, wait for `Dialog.tell(name, intro)`, then `Game.save('auto')`. `Play.refresh()` writes map name, facing word, `Game.clock(G.time)` and gold into `#hud`, and the last lines of `Game.lines` into `#log`.

## main.js

| Action | Does |
|---|---|
| `new-game` | `Screens.chooser()` |
| `assemble` | `Game.create(Screens.module)`, then `Screens.assembly()` |
| `begin` | `Play.start(true)` |
| `continue` | loads the slot with the highest `meta.ts`, then `Play.start(false)`; shows the reason when that is refused |
| `back` | from assembly to the chooser, otherwise to the title |

Call `Screens.title()` at the end of the file.

## Check

In the browser: New Game, Assemble the Company, add six heroes one after another, Begin, OK. The HUD says Thornwick, north, Day 1, 08:00, 40 gold. Reload, and Continue brings you back.
