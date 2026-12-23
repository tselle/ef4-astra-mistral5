# Step 13: the battle on screen

**Create:** `js/battle-view.js` (script tag after `js/view3d.js`)

`BattleView.run(groups, options)` returns a Promise. It calls `Battle.begin`, shows `#combatCanvas` instead of the view, lets the battle happen, hides the canvas again, and resolves with `Battle.finish()`. `BattleView.active` is true meanwhile.

## The board

Diamond squares, 72 wide and 36 high at full size. The center of square `(x, y)`:

```js
const px = originX + (x - y) * 36;
const py = originY + (x + y) * 18;
```

A click goes the other way: `a = (px - originX) / 36`, `b = (py - originY) / 18`, `x = Math.round((a + b) / 2)`, `y = Math.round((b - a) / 2)`. Correct the mouse position for the scale of the canvas on the page.

Draw from back to front, by `x + y`: ground in the colors of `options.arena` (stone, grass, road, reeds), then obstacles as rocks, pillars or trees, then fighters with `View.figure`, blue ring for the company and red for foes, a small health bar, and a mark when asleep, held or fleeing. The one whose turn it is has a gold ring.

## A hero's turn

- Blue squares show `Battle.reach`. A click on one calls `Battle.walk`. A click on a foe calls `Battle.attack` when `Battle.can` allows it, else log its `why`.
- W A S D and the arrow keys step to the next square, or attack the foe there.
- Buttons in `#cmdbar`: Bandage, Flee, End turn (Space or Enter), Auto (Q). Auto plays heroes with `Battle.auto` until it is pressed again.
- The turn ends by itself when no steps, swings and shots are left.

## Everyone's turn

- For monsters and Auto, take the list from `Battle.auto(f)` and show it one entry at a time: the figure slides along the path, lunges when it attacks, and the damage or "miss" floats up.
- Log each attack in words: "Kobold 2 hits Pip for 4 (rolled 15, needed 13)." When `note` is set, add it.
- Wait for each animation before going on. After every turn call `Battle.next()`. Never let a click act twice, and take none while something moves.
- Stop drawing when the battle is over.

## Check

In the console: `Game.create('thornwick'); G.roster.forEach(h => Game.join(h.id)); Play.start(false); BattleView.run([['rat', 4]], { arena: 'dungeon' }).then(console.log)`. Play it to the end by hand once and once with Auto. The Promise gives `{ result, slain }`, and the view of Thornwick comes back.
