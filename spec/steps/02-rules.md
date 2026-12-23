# Step 2: the rules

**Create:** `js/rules.js` (add its script tag after the kit)
**Read:** the comments in `js/kit/core-data.js`

Write the object `Rules` with the functions listed in CONTRACT.md. No page access.

## Dice

`Rules.random` starts as `Math.random`. `d(sides)` is `1 + Math.floor(Rules.random() * sides)`. `roll('2d4+1')` rolls each die with `d` and adds the number at the end. A text or number without `d` is returned as a number.

## Gear that is worn

Go through the 12 slots of `hero.eq`. An item may have `fx`. Add up `ac`, `save`, `hit`, `dmg`, `dex` and each `skill`. **Of two rings only the better `ac` and the better `save` count.** Also use `baseAc`, `str` and `doubleSlots`.

## sheet(hero)

`n` is `lvl - 1`. `group` is `CORE.CLASSES[cls].group`.

- `thac0`: war `20 - n`; pri `20 - 2 * floor(n / 3)`; rog `20 - floor(n / 2)`; wiz `20 - floor(n / 3)`.
- Strength row `[hit, dmg, force]`: `CORE.STRENGTH[str]`. A warrior with 18 and `strx` above 0 uses the first row of `CORE.STRENGTH_18` whose number is at least `strx`. Gear with `fx.str` replaces the score.
- `ac`: start with the armor's `ac` minus its `bonus`, or 10. If worn gear has a lower `baseAc`, use that. If `hero.fx.armor` is above 0, use at most 6. Then add `CORE.DEXTERITY[dex][1]`, subtract the worn `ac` bonus, and subtract `1 + bonus` for a shield.
- `hit` and `dmg` (melee): strength, plus the weapon's `bonus`, plus worn `hit` and `dmg`. A fighter whose `spec` equals the weapon's `base` gets +1 to hit and +2 damage. An elf gets +1 to hit with a `longsword` or `shortsword`.
- `attacks` in two rounds: 2. Warriors have 3 from level 7 and 4 from level 13. A fighter with the `spec` weapon has 1 more.
- `dice`: the weapon's `[dmg, dmgL]`, or `['1d2', '1d2']` with empty hands.
- `missile`: null without a missile weapon. `hit` is `CORE.DEXTERITY[dex][0]` plus the weapon's `bonus` plus worn `hit`; +1 for a halfling with a sling or a thrown weapon; +1 for an elf with a `longbow` or `shortbow`; and thrown weapons add the strength `hit`. `dmg` is the `bonus`, and slings and thrown weapons add the strength `dmg`. `attacks` is `2 * rof`. `range` is the item's range times 3.
- `saves`: take the first row of `CORE.SAVES[group]` whose number is at least the level. Subtract the worn `save` bonus, 2 for a paladin, and for dwarves, gnomes and halflings `floor(con / 3.5)` from the second and fifth. Keep each between 1 and 20.
- `move`: the race's `mv`, minus the armor's `mv`, but at least 6.
- `skills` for a thief: `base + per * n + race + dexterity + worn`, rounded, between 5 and 95. Dexterity adds to `ol` 5 for each point above 15, to `ms` and `hs` 5 for each point above 16, to `ft` 5 for each point above 17. Everyone else has null.
- `force` is the third number of the strength row.

## Spells

- `slots(hero)`: digits of `CORE.SLOTS_M`, `SLOTS_C` or `SLOTS_P` at index `lvl - 1`, as numbers. A cleric gets one more level 1 slot at wisdom 13 and another at 14, level 2 at 15 and 16, level 3 at 17, level 4 at 18, but only for spell levels the cleric already has. Worn `doubleSlots: [1]` doubles a mage's level 1 slots. Other classes get `[]`.
- `known(hero)`: spells no higher than the number of slot levels. A mage knows `book`, a cleric every spell with `c: 'C'`, a paladin `CORE.PALADIN_SPELLS`.
- `fillPrep(hero)`: for each spell level keep what `prep` already has, if known and within the slots. Fill what is left, starting with the useful ones: `magicmissile sleep curelight bless fireball holdpersonc prayer cureserious`.

## Gear

- `canUse(hero, ref)`: refuse when the item has `only` without this class letter; a weapon whose `base` is not in the `weapons` list of `CORE.CLASS_GEAR[cls]`; armor not in its `armor` list; a shield when `shield` is false; a `large` weapon for a dwarf, gnome or halfling. A missing list means no limit.
- `equip(hero, index)`: by `t`: `w` melee, `r` missile, `a` armor, `s` shield, `g` the empty ring slot, `m` the item's `slot`. What was there goes to the pack. A weapon with `two` in the melee slot moves the shield to the pack. Refuse a shield while the melee weapon has `two`.

## Experience

- `hits(thac0, bonus, ac, roll)`: 20 always hits, 1 never does, otherwise `roll + bonus >= thac0 - ac`.
- `award(hero, xp)`: nothing for the dead. Add 10%, rounded down, when every `prime` ability is at least 16. Stop one point below the threshold **two** levels up (`CORE.XP[cls][lvl + 1] - 1`). Return what was added.
- `canTrain(hero)`: alive, below 20, and `xp >= CORE.XP[cls][lvl]`.
- `raise(hero)`: `lvl` + 1. Hit points: a roll of the class `hd` plus `CORE.CONSTITUTION[con]` (at most +2 for non-warriors), at least 1. Above level 9 for war and pri, or 10 for rog and wiz, a fixed 3, 2, 2 or 1 (war, pri, rog, wiz). Add to `maxhp` and `hp`. Raise `xp` to the new level's threshold if it is lower. A mage learns one unknown spell of the highest level that can be cast. Then `fillPrep`.

## Check

`node spec/kit/step-check.js rules`
