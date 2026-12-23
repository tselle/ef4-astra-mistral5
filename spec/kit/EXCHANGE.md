# The Emberfall exchange format, version 1

Heroes, campaigns and saved games leave the game as files and come back in as files. A hero or campaign made in any build of Emberfall must open in every other build. That only works if every build writes exactly the same field names, IDs and units, so everything in this document is fixed: do not rename, re-case or restructure it.

Four rules carry the whole design:

1. **The file shape is the registry shape.** Item, monster, map, commission and adventure records inside the game use the shapes below. There is no second internal shape to convert to.
2. **One door in.** Built-in adventures are installed at startup by the same function that installs an imported campaign. If the built-in saga plays, import works.
3. **A file carries what it uses.** Anything outside the core list in section 3 travels in the file's `defs`. A file never relies on something the receiving game might not have.
4. **All or nothing.** An import is checked completely before anything changes. A refused file leaves the game, the library and every save exactly as they were.

## 1. The envelope

```json
{ "format": "emberfall-exchange", "formatVersion": 1, "kind": "heroes",
  "exported": "2026-12-23T14:05:00Z", "madeBy": "free text",
  "defs": { "items": {}, "monsters": {} } }
```

| Field | Meaning |
|---|---|
| `format`, `formatVersion`, `kind` | Required. `kind` is `heroes`, `campaign` or `save`. Refuse a higher `formatVersion` and say the file was made by a newer game. |
| `exported`, `madeBy` | Optional labels. Show them as plain text or ignore them. |
| `defs` | Definitions of every item and monster the file uses that is not in the core list. |

Files are UTF-8 JSON named `<slug>.heroes.json`, `<slug>.campaign.json` or `<slug>.save.json`. Recognize a file by its content, never by its name. The largest accepted file is 5 MB.

**IDs inside a file** match `[A-Za-z][A-Za-z0-9_]{0,39}`. Campaign IDs match `[a-z0-9][a-z0-9-]{1,39}`. **IDs inside the running game** are the same for built-in content. Imported content gets a prefix, so nothing can collide: a campaign's records become `<campaignId>/<id>`, and an item that arrived with a hero becomes `x<print>/<id>`, where `<print>` is the fingerprint of its definition. If the game already has an identical definition under the plain ID, use that one instead. Export strips the prefix again. If two different definitions then share an ID, add `_2`, `_3` and so on.

**Item references** are strings in one of three forms: `longsword` (an ID), `scroll:fireball` (a spell scroll) or `wand_fire#7` (a device with seven charges left). Keep the full string through every transfer.

**Dice** are `NdS`, `NdS+K`, `NdS-K` or a fixed whole number, with N up to 99 and S up to 100.

**Fingerprint:** eight hex digits identifying content. Write the value as JSON with the keys of every object sorted and no spaces, then run 32-bit FNV-1a over its UTF-16 code units. A campaign's fingerprint covers `{order, modules, maps, quests, defs}` only.

```js
const canonical = v => Array.isArray(v) ? '[' + v.map(canonical).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}'
  : JSON.stringify(v);
function fingerprint(v) {
  const s = canonical(v);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
```

The sample campaign in section 9 has the fingerprint `507a5f27`.

## 2. Heroes (`kind: "heroes"`)

`heroes` is a list of one to six records in marching order. One hero and a whole company use the same kind of file.

| Field | Value |
|---|---|
| `uid` | A stable identity, 4 to 60 letters, digits or hyphens. Created once with the hero and kept through every export and import. The six ready-made heroes get a fresh one in each new game, so a veteran Aldric coming home never collides with the beginner Aldric waiting at the inn. If a file has none, create one. |
| `name` | 1 to 40 characters. Any script, any punctuation. |
| `race` | `human dwarf elf gnome halfelf halfling` |
| `cls` | `F` fighter, `P` paladin, `R` ranger, `M` mage, `C` cleric, `T` thief |
| `align` | `LG NG CG LN TN CN LE NE CE` |
| `color` | `#rrggbb` |
| `str strx dex con int wis cha` | Scores after racial adjustment, 3 to 19. `strx` is exceptional strength, 0 to 100, where 100 is shown as 18/00. |
| `spec`, `foe` | Fighter's weapon family (a core melee weapon ID). Ranger's enemy: `goblin orc kobold undead giant troll`. |
| `lvl`, `xp`, `maxhp` | Level 1 to 20, experience, full hit points |
| `eq` | Slot to item reference. Slots: `melee missile armor shield ring1 ring2 cloak boots gloves belt neck charm`. Leave out empty slots. |
| `inv` | List of item references. Duplicates are normal. |
| `book`, `prep` | A mage's known wizard spells. Copies of each spell chosen for the next rest. |
| `dead` | `true` for a dead hero. Leave it out otherwise. |
| `look` | Optional object for portrait details. Keep it untouched if it is not understood. |

A hero file holds no gold, quest items, current wounds, poison, temporary effects or ready spells. On arrival a living hero is fully healed and rested. **A dead hero stays dead**: import is not a resurrection.

## 3. The core list

Every game has these under these exact IDs with these numbers. They never need a definition in a file. If a file defines one anyway, the core definition wins.

**Weapons.** `base` is the ID itself.

| ID | Name | gp | `dmg` / `dmgL` | `speed` | `rof`; `range` | Flags |
|---|---|---:|---|---:|---|---|
| `longsword` | Long Sword | 15 | 1d8 / 1d12 | 5 |  |  |
| `broadsword` | Broad Sword | 10 | 2d4 / 1d6+1 | 5 |  |  |
| `shortsword` | Short Sword | 10 | 1d6 / 1d8 | 3 |  |  |
| `bastardsword` | Bastard Sword | 25 | 2d4 / 2d8 | 8 |  | two |
| `twohander` | Two-Handed Sword | 50 | 1d10 / 3d6 | 10 |  | two large |
| `scimitar` | Scimitar | 15 | 1d8 / 1d8 | 5 |  |  |
| `dagger` | Dagger | 2 | 1d4 / 1d3 | 2 |  |  |
| `handaxe` | Hand Axe | 1 | 1d6 / 1d4 | 4 |  |  |
| `battleaxe` | Battle Axe | 5 | 1d8 / 1d8 | 7 |  |  |
| `mace` | Mace | 8 | 1d6+1 / 1d6 | 7 |  | blunt |
| `morningstar` | Morning Star | 10 | 2d4 / 1d6+1 | 7 |  | blunt |
| `warhammer` | War Hammer | 2 | 1d4+1 / 1d4 | 4 |  | blunt |
| `flail` | Flail | 15 | 1d6+1 / 2d4 | 7 |  | blunt |
| `spear` | Spear | 1 | 1d6 / 1d8 | 6 |  |  |
| `halberd` | Halberd | 10 | 1d10 / 2d6 | 9 |  | two large |
| `club` | Club | 1 | 1d6 / 1d3 | 4 |  | blunt |
| `staff` | Quarterstaff | 1 | 1d6 / 1d6 | 4 |  | two blunt |
| `dart` | Darts | 5 | 1d3 / 1d2 | 2 | 3; 1, 2, 4 | thrown |
| `sling` | Sling | 1 | 1d4+1 / 1d6+1 | 6 | 1; 4, 8, 16 | blunt |
| `shortbow` | Short Bow | 30 | 1d6 / 1d6 | 7 | 2; 5, 10, 15 | two |
| `longbow` | Long Bow | 75 | 1d8 / 1d8 | 8 | 2; 7, 14, 21 | two large |
| `lightxbow` | Light Crossbow | 35 | 1d6+1 / 1d8+1 | 7 | 1; 6, 12, 18 | two |
| `heavyxbow` | Heavy Crossbow | 50 | 1d8+1 / 1d10+1 | 10 | 1; 8, 16, 24 | two large |
| `handxbow` | Hand Crossbow | 300 | 1d3 / 1d2 | 5 | 2; 2, 4, 6 |  |
| `javelin` | Javelins | 3 | 1d6 / 1d6 | 4 | 1; 2, 4, 6 | thrown |
| `throwaxe` | Throwing Axes | 5 | 1d6 / 1d4 | 4 | 1; 1, 2, 3 | thrown |
| `throwdagger` | Throwing Knives | 5 | 1d4 / 1d3 | 2 | 2; 1, 2, 3 | thrown |

**Silver weapons** have the numbers of their `base` plus `silver`. `silver_longsword` (Silvered Long Sword, 90 gp), `silver_shortsword` (Silvered Short Sword, 70 gp), `silver_dagger` (Silver Dagger, 25 gp), `silver_mace` (Silver-Headed Mace, 85 gp), `silver_spear` (Silver-Tipped Spear, 40 gp), `silver_warhammer` (Silvered War Hammer, 60 gp), `silver_dart` (Silver Darts, 40 gp), `silver_longbow` (Long Bow with Silver Shafts, 180 gp).

**Armor** as `id` ac, gp: `padded` 8, 4 (light); `leather` 8, 5 (light); `studded` 7, 20 (light); `ring` 7, 100; `hide` 6, 15; `scale` 6, 120; `brigandine` 6, 110; `chain` 5, 75; `splint` 4, 80 (`mv` 2); `banded` 4, 200 (`mv` 2); `bronzeplate` 4, 400 (`mv` 2); `plate` 3, 600 (`mv` 2); `field` 2, 2000 (`mv` 3); `full` 1, 5000 (`mv` 3). Names: Padded Armor, Leather Armor, Studded Leather, Ring Mail, Hide Armor, Scale Mail, Brigandine, Chain Mail, Splint Mail, Banded Mail, Bronze Plate Mail, Plate Mail, Field Plate, Full Plate. `shield`: Shield, 7 gp, 1 point of AC.

**Potions:** `p_heal` Potion of Healing, 50 gp, heals 2d4+2; `p_extraheal` Potion of Extra Healing, 200 gp, heals 3d8+3; `p_antivenom` Antivenom, 60 gp, cures poison.

**Spells** are always core. Files name them by ID.

| Level | Wizard | Priest |
|---:|---|---|
| 1 | `magicmissile` `sleep` `burninghands` `armor` `shield` `colorspray` `spook` | `curelight` `bless` `protevil` `command` `causelight` `magicstone` |
| 2 | `stinking` `mirror` `strength` `knock` `web` `acidarrow` `invisibility` `blindness` `scare` | `holdpersonc` `aid` `slowpoison` `silence` `resist` |
| 3 | `fireball` `lightning` `haste` `holdperson` `slow` `dispel` `vampiric` | `prayer` `dispelc` `removepara` `vestment` `causeblind` `cureblind` |
| 4 | `icestorm` `stoneskin` `fear` | `cureserious` `neutralize` `causeserious` `freeaction` `protevil10` |
| 5 | `conecold` `holdmonster` `cloudkill` | `curecritical` `flamestrike` `causecritical` `slayliving` `dispelevil` `raisedead` |
| 6 | `chain` `disintegrate` `fleshstone` `deathspell` | `heal` `bladebarrier` `harm` |
| 7 | `delayed` `finger` `pwstun` | `holyword` `destruction` `resurrection` |
| 8 | `incendiary` `pwblind` | — |
| 9 | `meteor` `pwkill` | — |

The IDs are short forms of the spell names. The ones that are not obvious: `spook` Spook, `stinking` Stinking Cloud, `mirror` Mirror Image, `dispel` Dispel Magic, `vampiric` Vampiric Touch, `conecold` Cone of Cold, `chain` Chain Lightning, `fleshstone` Flesh to Stone, `delayed` Delayed Blast Fireball, `finger` Finger of Death, `pwstun` Power Word Stun, `incendiary` Incendiary Cloud, `pwblind` Power Word Blind, `pwkill` Power Word Kill, `protevil` Protection From Evil, `protevil10` Protection From Evil 10′ Radius, `holdpersonc` Hold Person, `dispelc` Dispel Magic, `resist` Resist Fire/Cold, `removepara` Remove Paralysis, `vestment` Magical Vestment.

Paladins may use `curelight bless protevil magicstone slowpoison resist aid prayer removepara vestment cureblind cureserious neutralize freeaction protevil10`.

**Experience needed for levels 1 to 20**

- Fighter: 0; 2,000; 4,000; 8,000; 16,000; 32,000; 64,000; 125,000; 250,000; 500,000; 750,000; 1,000,000; 1,250,000; 1,500,000; 1,750,000; 2,000,000; 2,250,000; 2,500,000; 2,750,000; 3,000,000
- Paladin and ranger: 0; 2,250; 4,500; 9,000; 18,000; 36,000; 75,000; 150,000; 300,000; 600,000; 900,000; 1,200,000; 1,500,000; 1,800,000; 2,100,000; 2,400,000; 2,700,000; 3,000,000; 3,300,000; 3,600,000
- Mage: 0; 2,500; 5,000; 10,000; 20,000; 40,000; 60,000; 90,000; 135,000; 250,000; 375,000; 750,000; 1,125,000; 1,500,000; 1,875,000; 2,250,000; 2,625,000; 3,000,000; 3,375,000; 3,750,000
- Cleric: 0; 1,500; 3,000; 6,000; 13,000; 27,500; 55,000; 110,000; 225,000; 450,000; 675,000; 900,000; 1,125,000; 1,350,000; 1,575,000; 1,800,000; 2,025,000; 2,250,000; 2,475,000; 2,700,000
- Thief: 0; 1,250; 2,500; 5,000; 10,000; 20,000; 40,000; 70,000; 110,000; 160,000; 220,000; 440,000; 660,000; 880,000; 1,100,000; 1,320,000; 1,540,000; 1,760,000; 1,980,000; 2,200,000

**Spell slots** by character level, one digit per spell level, levels 1 to 20:

- Mage: 1 2 21 32 421 422 4321 4332 43321 44322 44433 444441 555442 5554421 5555521 55555321 55555332 555553321 555553331 555554332
- Cleric: 1 2 21 32 331 332 3321 3332 44321 44332 544321 655322 666422 6665321 6666421 7776431 7777532 8888642 9988642 9998752
- Paladin, from level 9: 1 2 21 22 221 321 3211 3321 3331 3331 3332 3333

Wisdom adds priest slots to clerics, only at spell levels they already have: 13 and 14 each add a 1st, 15 and 16 each a 2nd, 17 a 3rd, 18 a 4th.

**Saving throws** in the order paralysis/poison/death, rod/staff/wand, petrification/polymorph, breath, spell:

| Class group | Rows, as levels: targets |
|---|---|
| Fighter, paladin, ranger; monsters by HD | under 1 HD: 16/18/17/20/19; 1–2: 14/16/15/17/17; 3–4: 13/15/14/16/16; 5–6: 11/13/12/13/14; 7–8: 10/12/11/12/13; 9–10: 8/10/9/9/11; 11–12: 7/9/8/8/10; 13–14: 5/7/6/5/8; 15–16: 4/6/5/4/7; 17+: 3/5/4/4/6 |
| Cleric | 1–3: 10/14/13/16/15; 4–6: 9/13/12/15/14; 7–9: 7/11/10/13/12; 10–12: 6/10/9/12/11; 13–15: 5/9/8/11/10; 16–18: 4/8/7/10/9; 19+: 2/6/5/8/7 |
| Thief | 1–4: 13/14/12/16/15; 5–8: 12/12/11/15/13; 9–12: 11/10/10/14/11; 13–16: 10/8/9/13/9; 17+: 9/6/8/12/7 |
| Mage | 1–5: 14/11/13/15/12; 6–10: 13/9/11/13/10; 11–15: 11/7/9/11/8; 16+: 10/5/7/9/6 |

## 4. Items

`name`, `t` and `price` (gp) are required. `desc` is shown to the player.

| `t` | Kind | Further fields |
|---|---|---|
| `w` | Melee weapon | `base` (the core weapon it is made from; decides who may use it and what a specialist gets), `dmg` against S and M, `dmgL` against L, H and G, `speed`, `bonus`, `two` (hands), `large` (too big for dwarves, gnomes and halflings), `blunt`, `silver`, `thrown` |
| `r` | Missile weapon | As above, plus `rof` (shots a round) and `range` `[short, medium, long]` in units of 30 ft |
| `a` | Armor | `base`, `ac`, `bonus`, `light`, `mv` (squares of movement lost) |
| `s` | Shield | `bonus` |
| `g` | Ring | `fx` |
| `m` | Worn item | `slot` (`cloak boots gloves belt neck charm`), `fx` |
| `p` | Potion | `use` |
| `d` | Charged device | `use`, `charges` (when full) |
| `x` | Warding scroll | `ward`: a monster tag |
| `k` | Ability book | `stat`: adds one to that ability, up to 18 |
| `v`, `q` | Valuable, quest item | None. A quest item cannot be sold or dropped and never leaves its campaign. |

Any wearable may also have `only` (class letters such as `"FPC"`), `vs` (`{tag: total bonus}`), `slay` (`{tag: damage multiplier}`), `extra` (`[dice, element]`) and `special`: `vorpal`, `disrupt` or `leech`.

**`fx`** while worn: `ac` and `save` (bonuses; two rings do not add up), `baseAc` (as bracers), `str` (`[18, 100]` or `[21]`), `dex`, `hit`, `dmg`, `missileAc`, `regen` (HP a round), `magicResist` (percent), `mirror`, `doubleSlots` (`[1]` doubles 1st-level wizard slots), `skill` (`{ol, ft, ms, hs, hn}` for the five thief skills), and the switches `haste freeAction invisible noPoison noDrain noFear noGaze noParalysis fireproof coldproof stormproof`.

**`use`:** `{k:"heal", dice}`, `{k:"antidote"}`, `{k:"buff", fx}` where `fx` is `strength haste heroism invisible fireproof` or `stoneskin`, or `{k:"cast", spells:[…], lvl}` with optional `random` (the device picks) and `camp` (works outside battle).

## 5. Monsters

Required: `name`, `hd` (`4.3` is 4d8+3, `0.5` is 1d4), `hp` (dice or fixed), `ac`, `mv`, `thac0`, `atk` (a list of damage dice), `size` (`S M L H G`), `ml` (morale, 2 to 20), `xp`, `fig`. Optional: `gold` (dice), `tags`, `lore`, `leader`, `ranged` `{name, dmg, range, rof}` (`range` as for a missile weapon), `cast` `{lvl, type: "M" or "C", list: {spellId: times}}` and `traits`.

| `traits` | Value |
|---|---|
| `poison` | `{k: "die", "para" or "hurt", dmg, mod}`; `mod` adjusts the save |
| `paralyze`, `grab`, `hug`, `aura` | Dice: rounds held, or damage each round |
| `drain`, `weaken`, `regen`, `ambush` | A number: levels lost, strength lost, HP a round, bonus to surprise |
| `magicResist` | Percent |
| `need` | The weapon bonus needed to hurt it, 1 to 3, or `"silver"` (any enchantment also works) |
| `half` | `"blunt"`: only blunt weapons do full damage. `"all"`: every weapon does half. |
| `immune`, `vulnerable` | Lists: `sleep charm hold fear poison death fire cold lightning acid` |
| `breath` | `{type, dmg, shape: "cone", "line" or "burst", len, save, uses, name}` |
| `gaze` | `{k: "death", "petrify", "charm" or "fear", save, mod}` |
| `undead` | Turning rank, 1 (skeleton) to 13 |
| `petrify rust fear stench fly web swallow charge blink invisible slow still slowTouch` | `true` |

`save` is an index into the five saving throws, counted from 0. An unknown trait is kept, ignored in play and mentioned when the file is imported.

**`fig`** describes a likeness without fixing how a build draws it: `shape` (`humanoid quadruped centipede spider insect bird plant blob cube serpent worm orb hydra dragon elemental object`), `tall` (height in feet), and optionally `like` (a familiar creature, such as `wolf`), `colors` (`main`, `second`), `gear` (words), `marks` (short phrases) and `hover` (feet above the ground). If `like` or a word of `gear` is unknown, draw the plain shape at the right height and color.

## 6. Campaigns (`kind: "campaign"`)

`id`, `title`, `order` (every adventure ID once, in chooser order), `modules`, `maps` and `quests` are required. `version`, `author` and `blurb` are optional labels. A file holds 1 to 20 adventures.

**Adventure:** `code, name, lvl` (starting level), `levels:[min,max]`, `diff` 1 to 4, `size`, `length`, `hub`, `maps:[]`, `gold`, `next` (an adventure in this file, or null), `quests:[]`, `side:[]`, `final` (the last of `quests`), `names`, `rumors:[]`, `blurb`, `intro`, `hint`, `victory`, `lose`, and optionally `shops` (`{armory: [item references]}`). A shop without a list sells the core items of its kind: arms and armor up to 200 gp at the `armory`, potions at the `apothecary`, and both, up to 100 gp, at the `store`. `names` supplies `place`, `giver`, `trainer` and a name for each service.

**Commission:** `name, goal, offer, done, gold, xp`; optionally `lead`, `side`, `needItem` (a quest item to hand over) and `reveal` (`[mapId, siteLetter]`). It is accomplished when an event or lair with its ID in `quest` is completed, or, with `needItem`, when the active company carries the item.

**Local map:** `name`, `grid` (5 to 64 equal rows of 5 to 64 characters); optionally `outdoor, safe, wall, floor, arena, lvl, start:{x,y,dir}, locs, ev, stairs, exit, keyItem, lockText, traps, rooms, wander`. Zero-based, `x` to the right, `y` down, `dir` 0 to 3 for north, east, south, west.

| Square | Meaning |
|---|---|
| `#` `H` `B` | Wall, timber building, brick building |
| `T` `F` | Tree, fountain; both block |
| `1` to `9` | Service door, entered by walking into it. `locs` names it: `inn tavern armory store apothecary temple hall training` |
| `G` | Gate, entered by walking into it; leads to `exit: [mapId, x, y]` |
| `.` `,` | Floor or street, grass |
| `D` `L` `S` | Door, locked door (`keyItem` opens it), secret door that looks like wall until found |
| `<` `>` | Stairs, one of each at most; `stairs: {">": [mapId, x, y, dir]}` |
| `a` to `z` | Floor with the event `ev.<letter>` |

**Event:** `t` is `enc`, `chest` or `text`, and `text` is what the player reads. Any event may have `gold`, `items` and `quest`. A fight has `mons: [[monsterId, count or dice], …]` and optionally `hidden`, `sight` (tiles), `surprise` (added to the company's chance to surprise it) and `arena`. A chest may have `guard` (the letter of a fight on the same map), `trap` and `prop`. Traps: `pit spear dart blade stones rune gas`; `traps` on a map is `{"x,y": trap}`.

**Wandering monsters:** `wander: {p, table: [{w, mons}]}` with `p` the chance per step and `w` a weight.

**Region:** `name`, `overland: true`, `grid`, `sites`; optionally `enc`, `encRate`, `colors`. Ground: `^` mountain and `~` water block; `.` grass, `=` road, `+` bridge, `T` forest, `n` hills, `%` fen. Every other capital letter is a place in `sites`. `enc` maps a kind of ground to `[{w, mons, night, day, toll, pass}]`.

**Place:** `name`, `icon`, `text`, plus any of `home` (the way back into the hub), `road`, `enter: [mapId, x, y, dir]`, `needQuest` with `needText` (barred until that commission's deed is done), `fight` (`mons, arena, gold, items, quest, text, scout`), `cache` (`gold, items, text`), `holy` with `xp`, `heal`, `hamlet`, `bed`, `shop`, `reveal`, `after` (the text once finished with) and `done`.

## 7. Saves (`kind: "save"`)

A save file moves a journey to another browser or device running the same game. `game` is the persistent state `G` exactly as stored in a slot, with running-game IDs. `needs` lists every campaign that `game` touches, as `{id, title, print}`. `campaigns` embeds the complete file of each needed campaign that is not built in. `defs` holds items that came with imported heroes.

On import, install any embedded campaign that is missing. If a needed campaign is absent, or is present with a different fingerprint, refuse the save, name the campaign, and offer to bring in only the company as heroes. Never load a journey against maps it was not made on.

In `game`: `module, done[], won, roster[], party[], gold, map, x, y, dir, time, march, flags{}, mods{}, seen{}, quests{}, ground{}, journal[], bestiary{}, rumors{}`. A roster entry is a hero record plus `id` (unique in this game), `hp`, `mem`, `fx`, `poison` and `layUsed`.

## 8. Import, export and the library

**Checking.** Refuse a file, with every reason up to 40, when: it is not complete JSON or not an Emberfall file; its version is newer; a key is `__proto__`, `prototype` or `constructor`; a required field is missing or has the wrong type; a reference has no definition; a hero's race, class and alignment do not go together; a grid is ragged or has unknown squares; a letter on a map and its record do not match; a start or arrival is not a square one can stand on; or a **main** commission cannot be completed from the hub. Test the last by a flood fill that opens doors, picks locks, finds secrets, takes stairs, gates and places, and respects `needQuest`. Name the exact spot: `maps.toll_cellar.ev.f.mons[0]: unknown monster "harl"`. Someone writing a campaign by hand will use these messages to fix it.

**Repairing.** Accept, fix and mention: experience outside the hero's level (move it into the range from this level's threshold to one below the threshold two levels up); hit points above `lvl × (hit die + 5)`; an item its owner cannot use or that is in the wrong slot, or a shield beside a two-handed weapon (move it to the pack); a quest item in a pack (leave it out); an unknown trait or extra field (ignore it).

**Imported text is text.** Names and descriptions come from strangers. Put them on the page with `textContent` or as canvas text, never as HTML, and never evaluate anything from a file. Look records up with own-property checks or a `Map`.

**Import, step by step.** Choose a file, drop one on the window, or paste its text. Check it. Show what it is: heroes with portrait, class, level and notable gear, or a campaign's title, author, adventures, levels and counts, together with any notes. Ask. Then change everything at once and say what happened.

- **Heroes** join the waiting roster while a company is being assembled, or at the inn of a safe town. From the title screen they become the company offered for the next new game. Those below an adventure's starting level are trained up to it by the ordinary rule; nobody is lowered and nobody gets a free kit. If a hero with the same `uid` is already in the roster, ask: replace, add as a copy (with a new `uid`), or skip.
- **A campaign** goes into the library and appears at once as its own tab in the chooser and in the Campaign menu. If the same ID and fingerprint are already there, say so and change nothing. If the ID is there with other content, ask: replace, keep both (`toll-house-2`), or cancel. A built-in campaign cannot be replaced.
- **A save** can be played now or put in one of the three slots, after asking before overwriting.

**Library.** Keep each imported campaign's file text in `localStorage` under `emberfall.pack.<id>`. Install them at startup after the built-in content. A stored campaign that no longer passes is skipped and listed with its reason and a Remove button; it never stops the game from starting. If storage is full or unavailable, say so and leave nothing half stored. Before removing a campaign, name any save that uses it. The game in progress keeps its campaign.

**Export.** Write a file with a `Blob`, an object URL and `<a download>`, which also works from `file://` and on iOS. Beside it offer **Copy text**, with a selectable text box if the clipboard is refused. Offer export where the thing is: a hero on the character sheet and in the roster, the company at the inn and in the menu, a campaign on its chooser tab, a save beside its slot. Any campaign can be exported, **including the built-in ones**. An exported campaign has `next` set to null where it would point outside the file. An export never changes the game.

**Two promises to test.** Importing a hero file and exporting the same heroes again gives the same records, except where a note reported a repair or a hero was trained. Exporting a campaign gives the same fingerprint that was imported.

### Hooks for checking

A small automatic player checks builds from outside. Give it these and nothing that alters the game's rules:

```js
window.Emberfall = {
  formatVersion: 1,
  state(),                     // a plain copy of G, or null outside a game
  inspect(text),               // { ok, kind, errors, notes, summary }; changes nothing
  importText(text, options),   // Promise of { ok, kind, ids, errors, notes }; asks no questions
                               // options.conflict: 'skip' (default), 'copy' or 'replace'; options.slot: '1' to '3' for a save
  exportHeroes(ids),           // file object; without ids, the active party
  exportCampaign(id),          // file object
  exportSave(slot),            // file object; without a slot, the game in progress
  campaigns()                  // [{ id, title, builtIn, print }]
};
```

The buttons call the same functions. Put `data-act` on these controls: `new-game`, `continue`, `load`, `library`, `assemble`, `add` (one per waiting hero), `begin`, and `ok` on the main button of every message. Put `data-campaign="<id>"` on each chooser tab and `data-module="<id>"` on each adventure card.

## 9. Samples

A complete hero file:

```json
{
  "format": "emberfall-exchange",
  "formatVersion": 1,
  "kind": "heroes",
  "madeBy": "Emberfall kit",
  "heroes": [
    {
      "uid": "kit-aldric-0001",
      "name": "Aldric Thorne",
      "race": "human",
      "cls": "F",
      "align": "NG",
      "color": "#3f6fb5",
      "str": 17,
      "strx": 0,
      "dex": 13,
      "con": 16,
      "int": 10,
      "wis": 11,
      "cha": 13,
      "spec": "longsword",
      "lvl": 1,
      "xp": 0,
      "maxhp": 12,
      "eq": { "melee": "longsword", "armor": "chain", "shield": "shield" },
      "inv": [ "dagger" ],
      "book": [],
      "prep": {}
    }
  ]
}
```

A complete campaign that uses every part of the format. It is also the standard test: it must install, appear in the chooser, be playable to its ending, and export with the same fingerprint.

```json
{
  "format": "emberfall-exchange",
  "formatVersion": 1,
  "kind": "campaign",
  "id": "toll-house",
  "version": "1.0.0",
  "title": "The Toll-House",
  "author": "Emberfall kit",
  "blurb": "One bridge, one cellar, one evening. A small campaign that uses every part of the format.",
  "order": [ "tollhouse" ],
  "modules": {
    "tollhouse": {
      "code": "TH",
      "name": "The Toll-House at Penny Cross",
      "lvl": 1,
      "levels": [ 1, 2 ],
      "diff": 1,
      "size": "Short",
      "length": "Under an hour",
      "hub": "penny_cross",
      "maps": [ "penny_cross", "toll_cellar", "toll_vale" ],
      "gold": 50,
      "next": null,
      "quests": [ "toll_keeper" ],
      "side": [ "toll_ledger" ],
      "final": "toll_keeper",
      "names": {
        "place": "Penny Cross",
        "giver": "Reeve Maud",
        "trainer": "Corporal Dunn",
        "inn": "The Paid Bridge",
        "store": "Dunn’s Sundries",
        "hall": "The Reeve’s Room",
        "training": "The Drill Yard"
      },
      "rumors": [
        "Old Harl kept the toll forty years. He never let a cart pass for nothing, and dying has not changed his mind.",
        "There is a dry spot in the toll-house cellar where no wall should be dry.",
        "Bones do not mind a blade. Bring something heavy."
      ],
      "blurb": "The toll-keeper of Penny Cross died in the spring. The tolls are still being collected.",
      "intro": "A bridge, an inn and a dozen doors shut early. Reeve Maud has a lamp in her window and a jar of pennies nobody will touch.",
      "hint": "The Reeve’s Room is the door on the west side of the green. The toll-house stair is at the north end.",
      "victory": "The bridge is free for a week, by order. On the eighth day Reeve Maud hangs out the toll board again, but the hand that takes the penny is warm.",
      "lose": "By morning there are six more pennies in the jar."
    }
  },
  "maps": {
    "penny_cross": {
      "name": "Penny Cross",
      "outdoor": true,
      "safe": true,
      "wall": "palisade",
      "floor": "dirt",
      "arena": "street",
      "start": { "x": 6, "y": 9, "dir": 0 },
      "grid": [
        "#############",
        "#,HHH,>,BBB,#",
        "#,HHH,.,BBB,#",
        "#,H1H,.,B2B,#",
        "#...........#",
        "#,,,,.F.,,,,#",
        "#...........#",
        "#,BBB,.,HHH,#",
        "#,B3B,.,H4H,#",
        "#...........#",
        "######G######"
      ],
      "locs": { "1": "hall", "2": "inn", "3": "store", "4": "training" },
      "stairs": { ">": [ "toll_cellar", 7, 2, 2 ] },
      "exit": [ "toll_vale", 5, 1 ],
      "ev": {}
    },
    "toll_cellar": {
      "name": "The Toll-House Cellar",
      "wall": "stone",
      "floor": "flag",
      "arena": "dungeon",
      "lvl": 1,
      "grid": [
        "###############",
        "#...#.....#...#",
        "#.a.D..<..D.b.#",
        "#...#.....#...#",
        "######.########",
        "#.....c.......#",
        "#.###########D#",
        "#.#...S...#...#",
        "#.#.e.#.f.L.d.#",
        "#g#...#...#...#",
        "###############"
      ],
      "stairs": { "<": [ "penny_cross", 6, 2, 2 ] },
      "keyItem": "toll_key",
      "lockText": "An iron door with a slot in it, just wide enough for a penny.",
      "traps": { "1,7": "dart" },
      "wander": { "p": 0.01, "table": [ { "w": 3, "mons": [ [ "toll_rat", "1d3" ] ] }, { "w": 1, "mons": [ [ "squatter", 1 ] ] } ] },
      "ev": {
        "a": { "t": "enc", "mons": [ [ "toll_rat", "1d3+1" ] ], "text": "Something has been at the candle stubs. Several somethings, and they are still hungry." },
        "b": { "t": "enc", "mons": [ [ "squatter", "1d2+1" ] ], "gold": 12, "items": [ "toll_key" ], "text": "Two bedrolls and a cold pot. “Private cellar,” says a man with a cudgel. He does not sound sure of it." },
        "c": { "t": "text", "text": "Pennies have been laid along the passage, edge to edge, in a perfectly straight line. They lead to the door at the east end." },
        "d": { "t": "chest", "gold": 20, "items": [ "toll_book", "p_heal" ], "trap": "dart", "quest": "toll_ledger", "prop": "chest", "text": "The toll-keeper’s strongbox. Every page of the book inside is ruled by hand." },
        "e": { "t": "chest", "gold": 35, "items": [ "pennywise", "scroll:sleep" ], "prop": "chest", "text": "A dry little room behind the wall, a stool, a jug, and a sword wrapped in a clean cloth." },
        "f": { "t": "enc", "mons": [ [ "harl", 1 ], [ "toll_bones", "1d2+1" ] ], "gold": 45, "items": [ "p_heal" ], "quest": "toll_keeper", "text": "He sits at the counting table in his good coat, what is left of him. A finger bone taps the wood. He is waiting for you to pay." },
        "g": { "t": "chest", "gold": 6, "items": [ "p_antivenom" ], "prop": "sacks", "text": "A sack of bent pennies, and something useful under it." }
      }
    },
    "toll_vale": {
      "name": "Penny Vale",
      "overland": true,
      "colors": "vale",
      "encRate": 0.8,
      "grid": [
        "^^^^^^^^^^^^",
        "^nn..H..TT^^",
        "^n...=..TTT^",
        "^.W..=...TT^",
        "^....==..T.^",
        "~~~~~~+~~~~~",
        "^%%...==..n^",
        "^%%....=.C.^",
        "^^n....=..n^",
        "^^^^^^^R^^^^"
      ],
      "sites": {
        "H": { "name": "Penny Cross", "icon": "village", "home": true, "text": "A bridge, an inn and a dozen roofs." },
        "W": { "name": "The Wishing Stone", "icon": "menhir", "holy": true, "xp": 25, "text": "People have pushed pennies into every crack of it. The stone is warm." },
        "C": { "name": "Squatters’ Camp", "icon": "camp", "fight": { "mons": [ [ "squatter", "1d3+1" ] ], "arena": "forest", "gold": 25, "items": [ "p_heal" ], "text": "A wet fire and a stolen cart. They have been waiting for the toll-house to go quiet.", "scout": "Three, perhaps four, and only one of them awake." }, "after": "The fire is out and the cart is gone." },
        "R": { "name": "South Road", "icon": "road", "road": true, "text": "The road goes on to places with bigger bridges." }
      },
      "enc": {
        ".": [ { "w": 3, "mons": [ [ "toll_rat", "1d4+1" ] ] }, { "w": 2, "mons": [ [ "squatter", "1d2" ] ], "toll": true } ],
        "T": [ { "w": 3, "mons": [ [ "toll_rat", "1d4+2" ] ] } ],
        "=": [ { "w": 2, "mons": [ [ "squatter", "1d2+1" ] ], "toll": true } ]
      }
    }
  },
  "quests": {
    "toll_keeper": {
      "name": "Paid in Full",
      "goal": "Lay Harl the toll-keeper to rest in the cellar of the toll-house.",
      "lead": "The stair is at the north end of the green. The iron door is locked; the squatters may have found the key.",
      "offer": "Harl was a hard man but he was our hard man. Now folk find a penny gone from their purse every morning, and a cold hand mark on the door. Put him to bed, would you? Properly, this time.",
      "done": "I will see he has a stone. He would want it noted that he never took a penny over.",
      "gold": 100,
      "xp": 600
    },
    "toll_ledger": {
      "name": "The Ruled Book",
      "side": true,
      "goal": "Bring Harl’s toll book to Reeve Maud.",
      "lead": "He kept it in his strongbox, east end of the cellar.",
      "offer": "And if you see his book, I would like it. Forty years of who crossed, and when, and what for. That is the only history this place has.",
      "done": "Look at that hand. Not one blot in forty years.",
      "needItem": "toll_book",
      "gold": 40,
      "xp": 200
    }
  },
  "defs": {
    "items": {
      "toll_key": { "name": "Penny-Slot Key", "t": "q", "price": 0, "desc": "Flat, square and worn bright." },
      "toll_book": { "name": "Harl’s Toll Book", "t": "q", "price": 0, "desc": "Forty years of crossings." },
      "pennywise": {
        "name": "Pennywise",
        "t": "w",
        "price": 800,
        "base": "shortsword",
        "dmg": "1d6",
        "dmgL": "1d8",
        "speed": 3,
        "bonus": 1,
        "desc": "A short sword +1 with a penny set in the pommel. It is always face up."
      }
    },
    "monsters": {
      "toll_rat": {
        "name": "Cellar Rat",
        "hd": 0.5,
        "hp": "1d4",
        "ac": 7,
        "mv": 12,
        "thac0": 20,
        "atk": [ "1d3" ],
        "size": "S",
        "ml": 6,
        "xp": 7,
        "gold": 0,
        "tags": [ "animal", "vermin" ],
        "lore": "The size of a boot and with much the same manners.",
        "fig": { "shape": "quadruped", "like": "rat", "tall": 1.1, "colors": { "main": "#5a4a3c" } }
      },
      "squatter": {
        "name": "Squatter",
        "hd": 1,
        "hp": "1d8",
        "ac": 8,
        "mv": 12,
        "thac0": 20,
        "atk": [ "1d6" ],
        "size": "M",
        "ml": 9,
        "xp": 15,
        "gold": "2d6",
        "tags": [ "human" ],
        "lore": "Out of work, out of luck, and into your cellar.",
        "fig": { "shape": "humanoid", "tall": 5.8, "colors": { "main": "#c79a75", "second": "#5b4a35" }, "gear": [ "club", "rags" ] }
      },
      "toll_bones": {
        "name": "Toll Bones",
        "hd": 1,
        "hp": "1d8",
        "ac": 7,
        "mv": 12,
        "thac0": 19,
        "atk": [ "1d6" ],
        "size": "M",
        "ml": 20,
        "xp": 65,
        "gold": 0,
        "tags": [ "undead" ],
        "traits": { "undead": 1, "half": "blunt", "immune": [ "sleep", "charm", "hold", "poison", "cold", "death" ] },
        "lore": "Travelers who came up a penny short. An edge slides off them; a mace does not.",
        "fig": { "shape": "humanoid", "like": "skeleton", "tall": 5.7, "colors": { "main": "#d8d0b8", "second": "#4a4238" }, "gear": [ "shortsword" ] }
      },
      "harl": {
        "name": "Harl the Toll-Keeper",
        "hd": 3,
        "hp": 20,
        "ac": 5,
        "mv": 9,
        "thac0": 17,
        "atk": [ "1d8" ],
        "size": "M",
        "ml": 20,
        "xp": 175,
        "gold": "4d10",
        "leader": true,
        "tags": [ "undead" ],
        "traits": { "undead": 2, "immune": [ "sleep", "charm", "hold", "poison", "cold", "death" ], "fear": true },
        "lore": "Forty years at the bridge. He does not know how to stop.",
        "fig": { "shape": "humanoid", "like": "zombie", "tall": 6.1, "colors": { "main": "#9aa08c", "second": "#3a3226" }, "gear": [ "mace", "coat", "hat" ], "marks": [ "a penny on each eye" ] }
      }
    }
  }
}
```
