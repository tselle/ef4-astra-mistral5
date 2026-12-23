# Step 15: fights in the world

**Change:** `js/play.js`

After this step the first adventure can be played from beginning to end.

- `Play.fight(groups, options, letter)`: show who is there, with figures and count, in a dialog; mark them as seen in `G.bestiary` and add 1 to `fought`. Then `const end = await BattleView.run(groups, options)`.
  - `win`: `const got = Adventure.won(letter, end.slain)`. Show and log experience, gold, every item with who took it, and who can train now. `Game.save('auto')`.
  - `fled`: the party stays where it was, and the event is still there.
  - `lose`: the adventure's `lose` text, with Load and Title.
- `happen` for `fight`: the event is `World.map().ev[result.letter]`. Show its `text`. Its `arena`, or else the map's, goes into the options.
- Surprise: roll a d6 for each side; 1 or 2 means surprised. Add the event's `surprise` to the chance that the monsters are. An event with `hidden` surprises the company on 1 to 3 and cannot be surprised. When both or neither are surprised, use null. When the company sees them first and is not seen, offer Attack or Step back.
- Chest with a living guard: start the guard's fight (`Adventure.open` returns `guard`), with that letter. After a win ask again about the chest.
- After each `step`, call `Adventure.wander()`. A group means a fight with `letter` null. The same for `camp()` when it returns `mons`.
- Poison: after each step and rest, a hero whose `poison.at` is reached loses 20 hit points unless a potion with `use.k` `'antidote'` or Neutralize Poison came first.
- Commissions are paid in the hall, not on the battlefield. After a deed, log that it is worth reporting.

## Check

`node spec/kit/step-check.js story:thornwick` and `node spec/kit/play-check.js . play`

Then play The Cellars of Thornwick by hand: take the commissions, go down, win fights, open the guarded chest, take the key from the kobolds, beat Skarrik, go back to the hall, and see the `victory` text. Save in between, reload, and continue.
