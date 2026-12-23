# Step 9: chests, commissions, inns

**Create:** `js/adventure.js` (script tag after `js/world.js`)

Write the object `Adventure` from CONTRACT.md. No page access.

## Events

- `collect(letter)`: when `G.flags[map:letter]` is set, return `{ gold: 0, items: [] }`. Otherwise set it, add `gold`, hand out `items` with `Game.give`, and when the event has `quest`, set `G.flags['q:' + quest]`. Return `{ gold, items: [{ name, to }] }`.
- `open(letter)`: refuse when it is already done. When the chest has a `guard` whose event is not done, return `{ ok: false, why, guard }`. Otherwise spring its `trap` if it has one, collect, and share the gold as experience.
- `spring(trap)`: `stones`, `rune` and `gas` hit every able hero, `pit` and `spear` the first, `dart` and `blade` a random one. Damage dice: `max(1, round(lvl / 2))` d6 for one, `max(1, round(lvl / 3))` d6 for all, with the map's `lvl` (or 1). When all are hit, a save halves it (`saves[0]` for gas, `saves[3]` for the others).
- `harm(hero, n)`: lower `hp`, not below −10. At −10 the hero is dead.
- `shareXp(total)`: divide by the number of living marchers, round down, `Rules.award` each.
- `won(letter, slain)`: `slain` is a list of monster ids. Add up `xp` and roll `gold` for each, count them in `G.bestiary[id] = { seen, fought, slain }`, collect the event when `letter` is not null, share experience plus gold, and return `{ xp, gold, items }` with the total gold.

## Commissions

- `state(id)`: `'paid'` when `G.quests[id]` says so. Then: is the deed done? With `needItem` that means `Game.has(needItem)`, otherwise `G.flags['q:' + id]`. Done is `'ready'`, else `'taken'` or `'offer'`.
- `hall()`: first pay every `ready` one, side work included. A main one is paid only after all main ones before it. Paying takes the `needItem` out of the pack, adds `gold` once, gives each living marcher `max(5, 5 * round(xp * 0.25 / 5))` experience, and writes a note. Then offer the next unpaid main commission and all side work by setting `G.quests[id] = 'taken'` and writing a note. When `final` was paid now, set `G.won`, add the adventure to `G.done` and return `finished: true`.

A deed that was done before it was offered counts.

## Rest, money, travel

- `inn()`: 1 gold for each marcher, or refuse. Time goes to 07:00 of the next day, `march` to 0. Each living marcher heals 3, then `fillPrep` and `ready`.
- `camp()`: refuse on a map with `safe`. 480 minutes. On a map with `wander`, a d100 of 35 or less is an attack: `{ ok: false, why, mons }` with a group from the table, and no rest. Otherwise heal 1 each, `fillPrep`, `ready`, `march` 0.
- `wander()`: after a step, `Rules.random() < p` gives a group from `map.wander.table`, chosen by weight `w`; else null.
- `train(hero)`: 100 gold × level; needs `Rules.canTrain`. Then `Rules.raise`.
- `stock(service)`: the adventure's `shops[service]`. Without one: `armory` sells core items with `t` `w r a s` up to 200 gold, `apothecary` core potions, `store` both up to 100 gold.
- `buy(hero, id)`: price from `item(id)`. `sell(hero, index)`: full price for `t: 'v'`, half rounded down for the rest, never `t: 'q'`.
- `travel(moduleId)`: set the module, 08:00 fourteen days later, `march` 0, `Game.prepare` every living roster hero, and `World.go` to the new hub's `start`. Flags, seen squares, gold and gear stay.

## Check

`node spec/kit/step-check.js adventure`
