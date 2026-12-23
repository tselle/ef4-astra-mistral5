# Step 14: twenty-four spells

**Create:** `js/spells.js` (script tag after `js/battle.js`)
**Change:** `js/battle.js` (one line in `auto`), `js/battle-view.js` (a Cast button)

`CORE.SPELLS[id]` has `l`, `c`, `tgt`, `range`, `r`, `len`, `camp` and `desc`. Write `Spells.TABLE` with what each spell does. `L` is the caster's level.

| Spells | Effect |
|---|---|
| `magicmissile` | `n = min(5, ceil(L / 2))` darts: harm `n d4 + n`, no save |
| `burninghands` | harm `1d3 + min(20, 2 × L)`, save, fire |
| `fireball`, `lightning` | harm `min(10, L)` d6, save, fire or lightning |
| `conecold` | harm `L d4 + L`, save, cold |
| `acidarrow`, `icestorm`, `causelight`, `flamestrike` | harm `2d4` acid; `3d10` cold; `1d8`; `6d8` fire with save |
| `curelight`, `cureserious`, `curecritical`, `aid` | heal `1d8`, `2d8+1`, `3d8+3`, `1d8`. Not above `maxhp`, except `aid`. |
| `sleep` | a pool of 2d4 hit dice. Weakest first; a creature with more hit dice than what is left is not affected. `asleep: 20` |
| `holdperson`, `holdpersonc` | `held: 2 × L` for a target of size S or M that fails a save at −3 |
| `shield`, `haste`, `bless`, `prayer`, `protevil` | status `shielded` 50, `haste` 5, `bless` 6, `bless` 9, `warded` 20 rounds |
| `armor` | `hero.fx.armor = 8 + L`, and the new AC |
| `neutralize` | ends poison |
| `raisedead` | only in camp: alive with 1 hit point, 1 less constitution |

A save: d20 of at least `saves[4]` halves harm, `saves[0]` stops a hold. **Roll the damage once, then the saves.** A monster whose trait `immune` lists `sleep`, `hold` or the kind of harm is not affected. `magicResist` is a percentage.

## Functions

- `level(hero)`: the level; for a paladin `lvl - 8`, between 1 and 9. `ready(hero)`: ids with copies left in `mem`.
- `aim(f, id, x, y)`: who would be touched, `{ ok, on: [fighters] }`, or a reason. `tgt`: `self`; `party` is all friends; `enemy` and `ally` need such a fighter on that square within `range`, and an ally may be lying down; `area` is everyone within `r` squares of the point, which must be within `range`; `cone` and `line` go from the caster toward the point for `len` squares. **Area, cone and line hit friends too.**
- `cast(f, id, x, y)`: refuse when no copy is ready, when the hero has acted, when it is not a battle spell, or when `aim` refuses. A refused spell costs nothing. Otherwise use up **one** copy, set `acted` and take all steps, swings and shots, apply it, and return `{ ok, on: [{ id, damage, healed, note }] }`.
- `foe(f)`: a monster's spell for this turn, or null. `f.casts` starts as a copy of `cast.list`; `Battle.begin` must set it. Choose a spell from it that is in the table as harm, hold or heal, with a sensible target and no friend in the way. Return `{ type: 'cast', id, spell, on }`.
- `camp(hero, id, target)`: outside battle, for spells with `camp`. A living target for all but `raisedead`.

In `Battle.auto`, for monsters: `const spell = Spells.foe(f); if (spell) return [spell];`

A spell that is not in the table stays in the hero's book and can be prepared, and `cast` answers "Not in battle." It must survive export and import.

In `battle-view.js`: Cast lists the ready spells with copies and `desc`. After choosing one, moving the mouse marks the squares and fighters from `Spells.aim`. A click casts, Escape cancels and costs nothing.

## Check

`node spec/kit/step-check.js spells battle`
