# Step 3: the journey and its saves

**Create:** `js/game.js` (script tag after `js/rules.js`)

Write `let G = null;` and the object `Game` from CONTRACT.md. No page access except `localStorage`.

- `create(moduleId, records)`: set `G` with every field of the table in CONTRACT.md. `gold` comes from the module. `map` is the module's `hub`; `x`, `y`, `dir` come from that map's `start`; `time` is 480. The roster is `records`, or `CORE.HEROES` when there are none, each through `Exchange.readyHero`, then through `prepare`. The party starts empty. Return `G`.
- `prepare(hero)`: while a living hero is below the module's `lvl`, call `Rules.raise`. Then `Rules.fillPrep`, `Rules.ready`, and full hit points. A dead hero stays dead at −10.
- `join(id)`: refuse a hero who is already in the party, and a seventh hero.
- `party()` returns the roster's own objects in party order. Never keep copies of a hero.
- `give(ref)`: into the pack of the first able hero with fewer than 20 items; return the name. If nobody can carry it, add it to `G.ground` on this square and return `'the ground'`.
- `has(ref)`: is it in the pack of someone in the party?
- `say(text, kind = '')`: push `{ text, kind }` to `Game.lines` and keep the last 250.
- `note(text)`: push `{ module, time, text }` to `G.journal`, but not twice for the same adventure.
- `clock(minutes)`: day is `1 + floor(minutes / 1440)`; hours and minutes have two digits.
- `save(slot)`: set `G.meta` to `{ leader, where, when, saved, ts, mod, lvl }`: first hero's name, map name, `clock(G.time)`, `new Date().toLocaleString()`, `Date.now()`, adventure name, average level. Write `JSON.stringify(G)` to `localStorage` under `'emberfall.save.' + slot`. Catch the error when storage is full and answer with a reason.
- `read(slot)`: the parsed save, or null when it is empty or damaged.
- `slots()`: always four entries, `auto`, `1`, `2`, `3`.
- `load(slot)`: refuse an empty slot, and a save whose `module` or `map` is not in `WORLD`. Only when everything is fine set `G`, then call `Exchange.restoreDefs(G)`.

## Check

`node spec/kit/step-check.js game`
