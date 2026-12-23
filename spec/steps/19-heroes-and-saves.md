# Step 19: new heroes, saves, menu

**Create:** `js/create.js` (script tag before `js/screens.js`)
**Change:** `js/screens.js`, `js/play.js`, `js/main.js`

## A new hero

`Create.open()` from the assembly and the inn, in one dialog with a live preview:

- Name (1 to 20 characters after trimming, required), race, class, alignment, color, and for a fighter the `spec` weapon, for a ranger the `foe`. Offer only classes the race allows and alignments the class allows, from `CORE.RACES` and `CORE.CLASSES`.
- Roll: 4d6 without the lowest, in the order STR DEX CON INT WIS CHA. The raw score must be within the race's `lim` and, after `adj`, reach the class's `min`. Roll again until it fits, at most 500 times; then raise what is too low. A warrior with 18 strength rolls d100 for `strx`. Reroll as often as wanted.
- Hit points at level 1: the full `hd` plus the constitution bonus, at least 1. A mage's book is `magicmissile sleep armor burninghands shield`.
- Starting gold `CORE.CLASSES[cls].gold` × 10 goes into the shared purse. Give the hero a dagger.
- The record goes through `Exchange.readyHero` and `Game.prepare` into `G.roster`. It must export as a valid file.

## Saves

`Screens.saves(mode)`: a dialog with the four slots and leader, place, day, date and level of each. Save writes to 1, 2 or 3 and asks before overwriting. Load shows the reason when it is refused, and offers to bring that journey's heroes into a new game. Export writes the journey as `.save.json`. No saving and no loading during a battle.

## Menu (Escape)

Map, Journal, Bestiary, Save, Load, Export (company, campaign, journey), Travel (only in a safe town), How to Play, Quit to Title, Back. The Bestiary lists monsters from `G.bestiary`: figure and `lore` once seen, the numbers once fought.

## Check

`node spec/kit/play-check.js .` By hand: make a halfling thief, begin with only that hero, export the hero, start a new game and import the file.
