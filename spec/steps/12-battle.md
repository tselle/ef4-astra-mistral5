# Step 12: the battle, without pictures

**Create:** `js/battle.js` (script tag after `js/adventure.js`)

Write the object `Battle`. No page access. The board is 14 squares wide and 10 high. `Battle.b` is the battle in progress. A battle goes: `begin`, then again and again `now()` acts and `next()` is called, until `b.result` is set, then `finish()`.

## The battle and its fighters

`b = { arena, surprise, round, order, turn, fighters, blocks, result, broken }`. `blocks['x,y']` marks an obstacle. `result` is null, `'win'`, `'lose'` or `'fled'`.

A fighter: `{ id, name, side: 'party' or 'foe', hero or monster: id, hp, maxhp, ac, thac0, move, saves, size, x, y, status: {}, dead, left, steps, swings, shots, acted }`. Heroes come first in `fighters`, in marching order. `status` holds rounds left, such as `asleep: 5`; names are `asleep held haste bless warded shielded fleeing`.

## begin(groups, options)

`groups` is `[[monsterId, count or dice], …]`. `options` is `{ arena, surprise }`, with `surprise` `'party'` when the company strikes first, `'foe'` when it was surprised, or null.

- Only `Game.able()` heroes take part. Numbers come from `Rules.sheet`. The first three stand at x = 3, the others at x = 1, at y = 2, 5, 8.
- Roll the count and the hit points of every monster by itself. Several of a kind are called "Kobold 1", "Kobold 2". They stand at x = 9 or 10, those with `ranged` or `cast` two squares farther back. `saves` are the warrior row for `floor(hd)`, or 0 below 1.
- Up to 6 obstacles at x = 6 to 8, never two within one row of each other. Nobody shares a square.
- Then the first round.

## Rounds

- `newRound()`: count `round` up. A hero at 0 or below who is not `stable` loses 1 hit point (from round 2 on) and dies at −10. Lower each number in `status` by 1 and remove it at 0. Monsters with the trait `regen` heal. In round 1 the surprised side is left out of `order`. Initiative: `d(10)` plus the melee weapon's `speed` (1 for fists), or for monsters S 3, M 3, L 6, H 9, G 12. Lowest first.
- `next()`: the next in `order` who is active and not `asleep` or `held`, or a new round. Give that fighter `steps = 2 * ceil(move / 2)`, `swings` and `shots` for this round, and `acted = false`. `haste` doubles all three. A hero's attacks are per two rounds: `floor(n / 2)`, and one more in even rounds when `n` is odd. A monster has one swing for each entry of `atk`. After 150 rounds the battle ends as `'fled'`.
- The battle ends with `'win'` when no active foe is left, and when no active hero is left with `'fled'` if someone got away, else `'lose'`.

## Moving

- `free(x, y)`: on the board, no obstacle, nobody active there. `at(x, y)`: the active fighter there.
- `reach(f)`: `{ 'x,y': { cost, from } }` for every square within `f.steps`, without the own square. A straight step costs 2, a diagonal one 3. No diagonal past the corner of an obstacle.
- `walk(f, x, y)`: only to a square from `reach`. Subtract the cost. Return `{ ok, path: [[x, y], …] }`.

## Attacking

- `can(f, target)`: `{ ok, how: 'melee' or 'missile', why }`. Next to each other, diagonals too: melee, with `swings` left. Farther: missile, with `shots` left, no able foe beside the shooter, within `range[2]`, and no obstacle on the line. A monster's `ranged.range` is times 3, like a hero's.
- `attack(f, target)`: `can` first. Set `acted = true` and `steps = 0`. Use up a swing or shot; the first swing ends the shots of this round and the other way round. **Roll the d20 first, then the damage.** Return `{ ok, how, roll, need, hit, damage, note }`.
- To hit: the sheet's `hit`; +1 with `bless`; −2 against `warded`; −2 or −5 in the medium or long range; +4 for a ranger against a monster with the `foe` tag (and + level damage in melee); a weapon's `vs` bonus instead of its `bonus` when the tag fits. `shielded` means at most AC 4. `Rules.hits` decides. An `asleep` or `held` target is always hit.
- Damage: the small dice for S and M, the large ones for L, H and G, plus the bonus, at least 1. Trait `need` 1 to 3: a weapon with a smaller `bonus` does nothing; `need: 'silver'`: only `silver` or any bonus works. Then `damage` is 0 and `note` says why. Trait `half: 'blunt'`: weapons without `blunt` do half, rounded down.
- `hurt(target, n)`: take the hit points and wake a sleeper. A foe dies at 0, a hero lies at 0 and dies at −10.
- A monster's hit may carry `poison` or `paralyze`: the target saves with a d20 of at least `saves[0]`. `k: 'para'` holds for 6 rounds, `'die'` sets `poisoned`, `'hurt'` does the `dmg` dice. `paralyze` holds for its dice.
- When the leader falls or half the foes are gone, roll 2d10 once: above `ml` they get `fleeing`. Those with `ml` 20 never do.

## The rest

- `bandage(f, target)`: a fallen friend beside `f` becomes `stable` at 0. `flee(f)`: only from the edge of the board; sets `left`.
- `auto(f)`: a whole sensible turn. Attack the nearest foe that can be hit; otherwise walk beside one, or closer, and attack then. A `fleeing` monster walks to the right edge and leaves. Return what happened as a list: `{ type: 'walk', id, path }`, `{ type: 'attack', id, target, … }`, `{ type: 'flee', id }`. Do not call `next()` in here.
- `finish()`: write hit points back to the heroes. After a win nobody stays below 0. The dead are `dead` with −10. After `'fled'`, those who lay on the ground are dead. A `poisoned` hero gets `poison = { at: G.time + 20 }`. Return `{ result, slain: [monster ids that died] }`.

## Check

`node spec/kit/step-check.js battle`

If it hangs, `auto` or `next` does not move on. Stop it and look there first.
