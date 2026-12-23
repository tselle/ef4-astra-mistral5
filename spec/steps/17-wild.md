# Step 17: the wilderness, without pictures

**Create:** `js/wild.js` (script tag after `js/spells.js`)

Write the object `Wild` for maps with `overland`. No page access. One square is one mile. The letters mean something else than on local maps.

| Ground | Letter | `time` | `danger` | `arena` |
|---|---|---|---|---|
| Grass | `.` | 1 | 0.05 | plains |
| Road, bridge | `=` `+` | 0.5 | 0.035 | road |
| Forest | `T` | 2 | 0.08 | forest |
| Hills | `n` | 2 | 0.07 | hills |
| Fen | `%` | 3 | 0.09 | swamp |

`^` mountain and `~` river block the way. Every capital letter except `T` is a place in `map.sites` and counts as grass for time.

- `GROUND`: the table. `at(x, y)`: the letter, `^` outside. `site(x, y)`: a copy of the place with `letter`, or null. `night()`: before 05:30 and from 20:00.
- `minutes(x, y, diagonal)`: `round(600 / (2 × slowest move of the able heroes) × time × (diagonal ? 1.4 : 1) × (G.march >= 600 ? 1.5 : 1))`.
- `look()`: mark `G.seen` within 4.2 squares, 2.2 at night; +2 on hills, −1.2 in forest and fen. All road squares are always known.
- `move(dx, dy)`: eight directions, always by the compass, `G.dir` does not matter.
  - Blocked: `{ type: 'blocked' }`, no time.
  - Otherwise move, add the minutes to `G.time` and `G.march`, `look()`. On a place: `{ type: 'site', letter, minutes }`.
  - Else a meeting with the chance `1 - (1 - danger × encRate × (night ? 1.5 : 1)) ^ (minutes / 60)`. Take the ground's list in `map.enc` (a bridge uses the road's), without entries marked `night` by day or `day` by night, and choose by weight `w`. Return `{ type: 'meet', minutes, arena, mons, toll, pass }`.
  - Else `{ type: 'step', minutes }`.
- `key(letter)`: `'site:' + G.map + ':' + letter`, the flag for a finished place.
- `barred(letter)`: the place's `needText` while `G.flags['q:' + needQuest]` is missing, else null.
- `enter(letter)`: refuse with the reason when barred. `home` goes to the hub's `start`. `enter` goes to `[map, x, y, dir]`. A place with neither: `{ ok: false, why }`.
- `collect(letter)`: pays the `gold`, `items` and `quest` of the place's `fight` or `cache` once, sets the flag, and returns `{ gold, items: [{ name, to }] }`.

After a won fight at a place the game calls `Adventure.won(null, slain)` and then `Wild.collect(letter)`.

## Check

`node spec/kit/step-check.js wild story`

`story` now walks all four adventures of the saga and the Toll-House from beginning to end.
