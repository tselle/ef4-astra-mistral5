# Emberfall: the contract

Read this at the start of every session. It says what the files are, what each function is called and what it returns. Other steps depend on these names, so use them exactly.

## The game

Emberfall is a party role-playing game for the browser in the style of the late 1980s. Up to six heroes walk through towns and dungeons in first person, cross a wilderness map, and fight on a separate tactical board. It opens from disk by double-clicking `index.html`. Heroes, campaigns and saves can be exported to files and imported again.

## How to work

- Do only the step you were given. Change only the files it names.
- Do not write anything the kit already does. The files in `js/kit/` are finished and tested. Never edit them.
- Plain JavaScript, loaded with `<script src>` tags in the order below. No `import`, no `export`, no `fetch`, no libraries, nothing from the internet.
- Start each file with `'use strict';` and define one global object with the name in the table, for example `const Rules = { … };`.
- One statement per line. Lines up to 140 characters. A short comment where something is not obvious.
- Put names and texts on the page with `textContent`, never with `innerHTML`. They can come from a stranger's file.
- All chance goes through `Rules.random()`, never `Math.random()` directly. The tests load their own dice there.
- Run the check at the end of the step. When it fails, read the first FAIL line, fix that one thing, and run it again. Do not change the check.
- When the check passes, stop and say in two or three sentences what works and what does not.

## Files, in load order

| File | Object | May touch the page? |
|---|---|---|
| `js/kit/core-data.js`, `spell-data.js`, `exchange-check.js`, `exchange.js`, `saga.js` | `CORE`, `ExchangeCheck`, `WORLD`, `item`, `Exchange`, `SAGA_FILE` | ready-made |
| `js/rules.js` | `Rules` | no |
| `js/game.js` | `G`, `Game` | no (only `localStorage`) |
| `js/world.js` | `World` | no |
| `js/adventure.js` | `Adventure` | no |
| `js/battle.js` | `Battle` | no |
| `js/spells.js` | `Spells` | no |
| `js/wild.js` | `Wild` | no |
| `js/dialog.js` | `make`, `Dialog` | yes |
| `js/view3d.js` | `View` | yes |
| `js/wild-view.js` | `WildView` | yes |
| `js/battle-view.js` | `BattleView` | yes |
| `js/town.js` | `Town` | yes |
| `js/sheet.js` | `Sheet` | yes |
| `js/play.js` | `Play` | yes |
| `js/create.js` | `Create` | yes |
| `js/screens.js` | `Screens` | yes |
| `js/library.js` | `Library`, `window.Emberfall` | yes |
| `js/main.js` | none: starts the game | yes |

`index.html` gets a script tag for a file in the step that creates the file.

## From the kit

| Name | What it is |
|---|---|
| `CORE.RACES CLASSES XP SLOTS_M SLOTS_C SLOTS_P SAVES STRENGTH STRENGTH_18 DEXTERITY CONSTITUTION THIEF TURN CLASS_GEAR ITEMS SPELLS PALADIN_SPELLS HEROES SLOTS ALIGNMENTS` | The rule tables. Each has a comment in `core-data.js`. |
| `WORLD.items monsters maps quests modules` | Every definition, by id. **Never change these.** |
| `WORLD.campaigns` | `[{ id, title, blurb, builtIn, print, order: [module ids] }]` |
| `item(ref)` | The definition behind `'longsword'`, `'scroll:sleep'` or `'wand_fire#7'`; null for null |
| `chargesLeft(ref)` | The number after `#` |
| `Exchange.readyHero(record)` | A hero ready for play, with `id`, `hp`, `mem`, `fx` |
| `Exchange.campaign(id)`, `campaignOf(moduleId)` | A campaign record |
| `ExchangeCheck.inspect(text)` | `{ ok, kind, errors, notes, summary, data }`. `summary` is a sentence. |
| `Exchange.heroesIn(data, G, conflict)`, `campaignIn(data, conflict)`, `saveIn(data)` | `{ ok, ids, errors, notes }`; `saveIn` adds `game` |
| `Exchange.heroesOut(G, ids)`, `campaignOut(id)`, `saveOut(G)` | A file as an object, for `JSON.stringify` |
| `Exchange.loadLibrary()`, `removeCampaign(id)`, `restoreDefs(G)`, `clone(value)` | Stored campaigns, broken ones returned as `[{ id, errors }]`; and helpers |

## The journey: `G`

`G` is null on the title screen. It is plain data and is saved as JSON.

| Field | Meaning |
|---|---|
| `v` | 3 |
| `module`, `done`, `won` | Current adventure id, finished adventure ids, true once one was finished |
| `roster`, `party` | All heroes; the ids of the up to six who march, in order |
| `gold`, `time`, `march` | Shared purse; minutes since midnight of day 1 (a new game starts at 480, which is 08:00); minutes since the last rest |
| `map`, `x`, `y`, `dir` | Where the party stands. `dir` 0 north, 1 east, 2 south, 3 west. `y` grows to the south. |
| `flags` | `'thorn_cellar:a'` event done; `'q:thorn_kobolds'` deed done; `'site:map:D'` place done |
| `mods` | `mods[map]['x,y']` is the letter that replaces a square, such as an opened door |
| `seen` | `seen[map][y * width + x]` is 1 for explored squares |
| `quests` | `quests[id]` is `'taken'` or `'paid'` |
| `ground` | `ground[map]['x,y']` is a list of items lying there |
| `journal`, `bestiary`, `rumors`, `defs` | Notes; monsters met; rumors heard; `{ items: {} }` for gear from imported heroes |

**A hero:** `id uid name race cls align color str strx dex con int wis cha spec foe lvl xp maxhp hp dead`, `eq` (12 slots, an item reference or null), `inv` (a list of references), `book` (a mage's spells), `prep` (chosen: spell id to copies), `mem` (ready now: spell id to copies), `fx`, `poison`, `layUsed`. Down at 0 hit points, dead at −10.

## Answers

A function that can be refused returns `{ ok: true, … }` or `{ ok: false, why: 'A sentence for the player.' }`.

## Functions without drawing

**Rules**

| Function | Result |
|---|---|
| `random` | The function all chance comes from. Starts as `Math.random`. |
| `d(sides)`, `roll(dice)` | A die; `'2d4+1'`, `'1d6-1'`, `'5'` or `7` |
| `sheet(hero)` | `{ ac, thac0, hit, dmg, dice: [small, large], attacks, missile, saves: [5], move, slots, skills, force }`. `attacks` is per **two** rounds. `missile` is null or `{ hit, dmg, dice, attacks, range: [short, medium, long] in squares }`. `skills` is null or `{ ol, ft, ms, hs, hn }`. |
| `slots(hero)`, `known(hero)`, `fillPrep(hero)` | Spell slots by level; spell ids that may be chosen; fills empty slots of `prep` |
| `ready(hero)` | After a rest: `mem` becomes a copy of `prep`; clears `fx`, `poison`, `layUsed` |
| `canUse(hero, ref)`, `equip(hero, packIndex)`, `unequip(hero, slot)` | An answer |
| `hits(thac0, bonus, ac, roll)` | true or false |
| `award(hero, xp)`, `canTrain(hero)`, `raise(hero)` | Experience kept; true or false; one level up, returns hit points gained |

**Game**

| Function | Result |
|---|---|
| `create(moduleId, records)` | Makes `G`. Without `records`, the six ready-made heroes wait in the roster. |
| `prepare(hero)` | Trains up to the adventure's starting level, fills spells, heals |
| `hero(id)`, `party()`, `able()` | A hero; the marching heroes; those alive with more than 0 hit points |
| `join(id)`, `leave(id)` | `join` answers |
| `give(ref)`, `has(ref)` | Puts an item in a pack and returns the hero's name; does the party carry it? |
| `say(text, kind)`, `lines`, `note(text)` | A line in the log (`kind` is `''`, `'good'`, `'bad'` or `'magic'`); the last 250; a journal entry |
| `clock(minutes)` | `'Day 1, 08:00'` |
| `save(slot)`, `load(slot)`, `read(slot)`, `slots()` | Slots are `'auto'`, `'1'`, `'2'`, `'3'`. `slots()` gives `[{ slot, meta }]`, `meta` null when empty. |

**World** (local maps)

| Function | Result |
|---|---|
| `map()`, `at(x, y)` | The current map; the letter on a square with `G.mods` applied |
| `solid(x, y)`, `opaque(x, y)`, `seen(x, y)` | Blocks walking; blocks sight; explored |
| `event(x, y)` | `{ letter, t, text, … }`, or null when there is none or it is done |
| `go(map, x, y, dir)`, `leave()`, `turn(by)`, `look()` | Place the party; go out through the gate; turn by 1 or −1; mark squares as seen |
| `move(way)` | `way` is `'forward' 'back' 'left' 'right'`. Returns `{ type }`, see step 4 |
| `unlock(x, y, how)`, `search()` | An answer (`how` is `'key' 'pick' 'force'`); a list of found secret doors |

**Adventure**

| Function | Result |
|---|---|
| `module()`, `living()` | The current adventure; marching heroes who are not dead |
| `open(letter)` | Opens a chest: `{ ok, text, hurt: [{ name, n }], gold, items: [{ name, to }] }` or `{ ok: false, why, guard }` |
| `collect(letter)` | Marks an event done and pays it once: `{ gold, items }` |
| `won(letter, slain)` | After a won battle: `{ xp, gold, items }`. `letter` is null for wandering monsters. |
| `state(quest)`, `hall()` | `'offer' 'taken' 'ready' 'paid'`; `{ paid: [ids], offered: [ids], finished }` |
| `inn()`, `camp()`, `train(hero)`, `buy(hero, id)`, `sell(hero, packIndex)`, `stock(service)` | Answers; `stock` gives item references |
| `spring(trap)`, `harm(hero, n)`, `wander()`, `travel(moduleId)` | Hurts someone: `[{ name, n }]`; takes hit points; a group or null; on to another adventure |

**Battle, Spells, Wild:** steps 12, 14 and 17 list their functions.

## Objects with drawing

| Function | Result |
|---|---|
| `make(tag, text, attributes, children)` | A new page element |
| `Dialog.ask(title, text, [[label, value], …])`, `Dialog.tell(title, text)`, `Dialog.open` | A Promise of the value chosen; a message; true while one is on screen |
| `Screens.show(id)`, `now`, `title()`, `chooser()`, `assembly()`, `saves(mode)` | Screens: `title chooser assembly library game`; the dialog with the save slots |
| `Play.start(isNew)`, `refresh()`, `key(key)` | Enter the game screen; redraw everything; one key press |
| `Play.happen(result)`, `fight(groups, options, letter)` | Deals with what a move returned; a whole fight with its rewards. Both are `async`. |
| `View.draw()`, `WildView.draw()` | Paint `#view3d`; paint `#overCanvas` |
| `View.figure(pen, fig, x, y, tall)` | Draws one creature or hero, standing on the point `x, y`, `tall` pixels high |
| `BattleView.run(groups, options)` | A Promise of what `Battle.finish()` returns |
| `Town.visit(service)`, `Sheet.open(heroId)`, `Create.open()` | Dialogs; each returns a Promise that ends when it is closed |
| `Library.open()`, `ask(text)`, `offer(file, name)`, `put(text, options)` | The library screen; import with questions; export; import without questions |

## Squares of a local map

`#` wall, `H` `B` houses, `T` tree, `F` fountain: all solid. `1` to `9` service doors: `map.locs['4']` is `'hall'`. `G` gate. `.` floor, `,` grass. `D` door, `L` locked door, `S` secret door. `<` `>` stairs: `map.stairs['>']` is `[map, x, y, dir]`. `a` to `z` floor with the event `map.ev.a`.

## Generated adventures (stage 9 only)

`js/generate.js` defines `const Generate`; `js/generate-*.js` extend this object AFTER it. No other globals, no page access, no top-level calls to other parts except data registration. The kit loads only CORE, ExchangeCheck and SAGA_FILE for this check, NOT Rules, WORLD or Exchange. Only seeded generation may use Generate.rng(seed), returning a Mulberry32 random function, instead of Rules.random. Keep all kit data immutable. `Generate.bands()` makes one fresh campaign file per complete tier, in increasing order, with `Generate.band(t)` (added later), and never installs it itself. `js/main.js` installs after saga, before library load.

- `o = Generate.spec(t,i)` for tier t 1..5 and adventure i 1..10 gives `{t,i,id,code,theme,level,size,floors,seed}`. id `adv1_1`, code `T1-01`, level `4*t-3`, size 1..4 (small,medium,large,huge), floors 1/2/3/5. Seed 7919*t + 104729*i + 31*theme.length. Theme keys in order:
  1. vermin fungus beasts bandits goblinoid swamp lycanthrope undead goblinoid undead
  2. vermin beasts menagerie wizard lycanthrope swamp frozen giants demons dragon
  3. beasts swamp elemental menagerie underdark devils giants undead dragon demons
  4. beasts elemental menagerie frozen wizard underdark demons giants devils dragon
  5. giants underdark dragon wizard demons devils undead giants dragon undead
- `Generate.beasts[t]` is a dictionary of ordinary monster definitions by unique id `b1_...`. `Generate.pools[t][theme]` is an array of 3+ of those IDs, weakest first. `Generate.stories[t]` is an array in adventure order. Row `[i-1]` has strings `{name,place,dungeon,giver,trainer,relic,intro,victory,lose,blurb,rumor}`, plus `leaders:[{name,lore}]` in increasing depth (one per main quest), `fights:[string,string]` and `finds:[string,string]` for event prose. Last leader is the villain. All titles, towns and leaders unique across tiers.
- `Generate.floor(o,d)` d=1..o.floors returns `{grid,traps,entry:[x,y],end:[x,y]}`. `grid` strings. `<` near entry, `>` near end except on last floor. Entry and end are adjacent plain floor arrivals for stairs, not stairs themselves. Letters a,b,c,d = fights; e = most distant fight (leader if quest floor); f = ordinary chest, g = chest guarded by e (holds side item on designated floor), h = hidden treasure behind secret. No other letters. `Generate.town(o,place,home,entry)` returns `{map,arrival:[x,y]}` with stairs to first floor's entry, gate to region home; `arrival` is back from dungeon. `Generate.region(o,ids,place)` takes roaming monster IDs and returns `{map,home:[x,y]}`. Maps as EXCHANGE §6. IDs `${o.id}_town`, `${o.id}_wild`, `${o.id}_d${d}`.
- `Generate.populate(file,o,d)` returns a complete dungeon map except `stairs`, `grid` and `traps`. It adds definitions of its leaders, quests, quest items to file; main quests `${o.id}_q${d}` on all floors except d=1 of huge. Side quests `${o.id}_s${d}` on floor 1 and (huge only) floor 4. File already has `defs:{monsters,items:{}}` and `quests:{}`. No other mutations. `Generate.band(t)` builds the file and all modules, linking these pieces and stair destinations. Files must be self-contained, no references into saga maps or non-core items.

## The look

Background `#0d0e13`, panels `#171922` and `#1f222d`, text `#e9e2cf`, quiet text `#a89f8a`, gold `#e3b54a`, main buttons `#c8502c`, good `#7fb069`, bad `#d9584a`, magic `#b9a5e2`. Serif type: `Georgia, 'Palatino Linotype', serif`.
