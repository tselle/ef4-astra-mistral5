# Step 4: walking

**Create:** `js/world.js` (script tag after `js/game.js`)

Write the object `World` from CONTRACT.md. No page access. This file decides where the party is and which way it faces. Every drawing later on reads `G.x`, `G.y`, `G.dir` and nothing else.

Also give it `DX: [0, 1, 0, -1]`, `DY: [-1, 0, 1, 0]` and `FACING: ['north', 'east', 'south', 'west']`.

- `at(x, y)`: the letter from `G.mods[G.map]['x,y']` if there is one, else from `grid[y][x]`, else `#`.
- Never write into `WORLD.maps`. A changed square goes into `G.mods`.
- `solid`: `# H B T F G S` and digits. `opaque`: `# H B D L S G` and digits.
- `event(x, y)`: when the square is a lowercase letter and `G.flags[G.map + ':' + letter]` is not set, a copy of `map.ev[letter]` with `letter` added. Otherwise null.
- `look()`: mark the 3 × 3 squares around the party in `G.seen`, and up to 7 squares ahead with one square on each side, stopping after an opaque one. Make the list for a new map with `width * height` zeros.
- `turn(by)`: change `G.dir`, keep it 0 to 3, then `look()`. No time passes.
- `go(map, x, y, dir)`: set the place (keep `dir` when it is not given), then `look()`. On a map with `overland`, call `Wild.look()` instead, if `Wild` exists.
- `leave()`: `go` to the map's `exit`.

## move(way)

The direction is `G.dir` plus 0 for forward, 1 right, 2 back, 3 left, modulo 4. Look at the target square, in this order:

| Square | Party moves? | Return |
|---|---|---|
| Digit | no | `{ type: 'service', service: map.locs[digit] }` when going forward, else `{ type: 'wall' }` |
| `G` | no | `{ type: 'gate', to: map.exit }` when going forward, else `{ type: 'wall' }` |
| `L` | no | `{ type: 'locked', x, y, text: map.lockText }` |
| Any other solid square | no | `{ type: 'wall' }` |
| Event with `t: 'enc'` | **no** | `{ type: 'fight', letter }`. The monsters stand on that square. |
| Anything else | yes | Set `x` and `y`, add 1 to `G.time`, call `look()`, then continue below |

After moving:

1. Stairs: `go(...map.stairs[square])` and return `{ type: 'stairs', map }`. Arriving on or beside stairs does not use them again.
2. A trap in `map.traps['x,y']` that has not gone off: set `G.flags['trap:' + map + ':x,y'] = 'sprung'` and return `{ type: 'trap', trap }`.
3. An event: `{ type: 'chest', letter }` or `{ type: 'text', letter }`.
4. Otherwise `{ type: 'step' }`.

## unlock(x, y, how) and search()

- `'key'`: works when the map has a `keyItem` and `Game.has` it. No time passes.
- `'pick'`: 10 minutes. The able thief with the best `ol`. Refuse when `G.flags['pick:' + map + ':x,y:' + heroId + ':' + level]` is set; otherwise set it and roll `Rules.d(100) <= ol`.
- `'force'`: 10 minutes. The able hero with the best `force`, `Rules.d(20) <= force`.
- On success the square becomes `D`. Put a sentence for the player in `why` in every case.
- `search()`: 10 minutes. For each of the four neighbors that is `S`, every able hero rolls a d6: 1 finds it, elves and half-elves also on 2. A found door becomes `D`. Return the list of `[x, y]`.

## Check

`node spec/kit/step-check.js world`
