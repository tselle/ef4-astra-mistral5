# Step 8: keys, compass, minimap, log

**Change:** `js/play.js`, `js/main.js`, `css/style.css`

## Play.key(key)

Do nothing when `Dialog.open`, when `Play.busy`, or when the game screen is not showing. Otherwise:

| Key | Does |
|---|---|
| `w` or `arrowup` | `World.move('forward')` |
| `s` or `arrowdown` | `World.move('back')` |
| `a` or `arrowleft`, `d` or `arrowright` | `World.turn(-1)`, `World.turn(1)` |
| `q`, `e` | `World.move('left')`, `World.move('right')` |
| `f`, `r`, `m`, `j`, `escape` | search, camp, map, journal, menu |

Pass every answer of `World.move` to `Play.happen(result)`, then `Play.refresh()`. For now `happen` handles:

- `wall`: a short line in the log, not twice in a row.
- `stairs`: log the new map's name and `Game.save('auto')`.
- `gate`: ask with `Dialog.ask` whether to leave. On yes `World.leave()`. When the new map is `overland`, go back in with the hub's `start` and say that the road is closed until step 18.
- everything else: log one line that says what is there. Later steps replace this.

In `main.js`, listen for `keydown`, ignore it while typing in an input, and call `Play.key(event.key.toLowerCase())`. Call `preventDefault()` for the arrow keys.

## Buttons for fingers

In `#cmdbar`: turn left, forward, turn right, left, back, right, Search, Camp, Map, Journal, Menu. They call `Play.key` too, so there is one path for everything.

## HUD, minimap, log

- `#hud`: map name, "facing north" from `World.FACING[G.dir]`, clock, gold, and one health bar per hero.
- `#minimap`: explored squares only (`World.seen`), 10 px each, centered on the party. Different colors for walls, floor, doors, service doors, stairs and gate. Unopened chests are gold and known monsters are red, but only on explored squares, and never hidden ones. The party is an arrow that points along `World.DX[G.dir], World.DY[G.dir]`.
- `Play.map()`: the same drawing, larger, in a dialog, with names for the service doors and stairs.
- `#log`: the last lines, newest at the bottom, colored by `kind`.
- `Play.journal()`: a dialog with commissions and their state, and the notes by day.

The view, the word in the HUD and the arrow must always agree, because all three are drawn from `G` in the same `refresh()`.

## Check

`node spec/kit/play-check.js .` All three parts must pass. Then walk around Thornwick by hand: after each turn compare picture, word and arrow.
