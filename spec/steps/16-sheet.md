# Step 16: the character sheet

**Create:** `js/sheet.js` (script tag after `js/town.js`)
**Change:** `js/play.js` (keys 1 to 6 and a click on a health bar), `js/screens.js` (a click on a name)

`Sheet.open(heroId)` opens a dialog that is drawn again after each action.

- **Head:** figure, name, race, class, level, alignment, experience and what the next level needs.
- **Numbers:** six abilities, with exceptional strength as 18/00 when `strx` is 100; from `Rules.sheet`: hit points, AC, THAC0, damage, attacks (3 in two rounds is "3/2"), movement, five saves, thief skills.
- **Gear:** twelve slots with Take off. The pack, each item with name, `desc` and what fits: Equip (`Rules.equip`), Use, Learn, Give to another hero, Drop. Show the `why` of a refusal.
  - Use a potion: `use.k` `'heal'` rolls `use.dice`; `'antidote'` ends poison; `'buff'` counts for the next battle.
  - Use a device or scroll outside battle: only spells with `camp`. A device loses one charge: `'staff_curing#6'` becomes `'staff_curing#5'`, and it is gone after the last one.
  - Learn a scroll: only a mage, only a wizard spell that is not in the book yet. Chance 35% plus 5% for each point of intelligence above 9, at most 95%. The scroll is used up either way.
  - Drop: into `G.ground[map]['x,y']`. Never an item with `t: 'q'`.
- **Spells:** for each level the slots, each known spell with `−` and `+` for `prep`, never more than the slots, and how many are ready now. Changing `prep` does not change `mem`; that happens at the next rest. Cast works for spells with `camp` through `Spells.camp`.
- **Order:** Move up and Move down in the party. The first three stand in front.
- **Export:** `Library.offer(Exchange.heroesOut(G, [id]), hero.name)`.

In battle the sheet only shows. Nothing can be changed there.

## Check

`node spec/kit/play-check.js . files play`. By hand: import `spec/kit/files/veterans.heroes.json` in the assembly, open Aldric and see AC −1 and attacks 2, take off his ring and see AC 0. Drop a potion, walk away, come back and take it.
