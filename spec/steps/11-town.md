# Step 11: the town

**Create:** `js/town.js` (script tag before `js/play.js`)
**Change:** `js/play.js` (`service` calls `await Town.visit(result.service)`)

`Town.visit(service)` opens a dialog with the shop's name from `Adventure.module().names[service]`. It stays open until Leave, and is drawn again after each action. Gold is always visible.

| Service | Offers |
|---|---|
| `hall` | `Adventure.hall()`. For each id in `paid`, show the commission's `done` text and the reward. For each in `offered`, show its name, the `offer` text, the `goal` and the `lead`. With nothing new, repeat the goals. When `finished`, show the adventure's `victory` text and offer to travel on to `next`, or stay. |
| `inn` | One night (`Adventure.inn()`), or rest until healed: repeat until everyone alive is at full hit points, the gold is gone, or 60 nights. Change the company (the lists from the assembly screen). Export the company, import heroes, save. |
| `temple` | Cure light wounds 20 gold (1d8), cure serious 60 (2d8+1), neutralize poison 80, raise dead 400: the hero returns with 1 hit point and 1 less constitution. Offer only what someone needs. |
| `armory`, `apothecary`, `store` | Choose a hero, then Buy from `Adventure.stock(service)` or Sell from the pack. Show name, price, and in red the reason from `Rules.canUse` when this hero cannot use it. After buying, equip it if the slot is empty and the hero can use it. |
| `tavern` | 2 gold: the next of the adventure's `rumors`, also written to the journal. Count in `G.rumors`. |
| `training` | For each hero: level, experience, what the next level needs, and Train for `100 × level` gold when `Rules.canTrain`. Say how many hit points were gained. |

A button that cannot be used is disabled and says why.

## Check

`node spec/kit/step-check.js adventure` and `node spec/kit/play-check.js . play` still pass. By hand: enter door 4 in Thornwick (the Elder's Longhouse) and get two commissions; buy a dagger; sleep one night and see the clock at 07:00.
