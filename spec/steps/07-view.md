# Step 7: the first-person view

**Create:** `js/view3d.js` (script tag after `js/dialog.js`)
**Change:** `js/play.js` (call `View.draw()` in `refresh` on local maps)

`View.draw()` paints `#view3d` from `G.x`, `G.y`, `G.dir` and `World`. It changes nothing in the game and runs only when something changed, not all the time.

## The picture, column by column

The eye is at `(G.x + 0.5, G.y + 0.5)`. The angle is `(G.dir - 1) * Math.PI / 2`, so the view direction is `(cos, sin)`. For each column:

```js
const side = (2 * column / width - 1) * 0.66;
const rayX = dirX - dirY * side;
const rayY = dirY + dirX * side;
```

Walk from square to square along the ray (the DDA method: `stepX = Math.abs(1 / rayX)`, `stepY = Math.abs(1 / rayY)`, always go to the nearer border) until `World.opaque(x, y)`. The distance is the length to that border **along the view direction**, which this method gives directly, so there is no fish-eye.

- Wall height in pixels: `height / distance`, centered on the middle row.
- Floor and ceiling: for a row below the middle, the distance is `height / (2 * row - height)`. The point is `eye + ray * distance`. Above the middle, mirror the row.
- Write the pixels into one `ImageData`. Keep the wall distance of every column in a list for the figures.
- Darken with distance: multiply by `1 / (1 + d * d * 0.03)`. Walls facing north and south are a little darker than those facing east and west.

## Textures

Make each one once, as 64 × 64 pixels painted with code, with some noise so that no surface is flat: brick (`brick`), large blocks (`stone`, `keep`, `crypt`, `barrow`), rough rock (`mine`, `cave`), upright logs (`palisade`), wood and plaster for `H`, stone houses with a door for `B` and digits, a wooden door for `D` and `L` (with a lock plate), dirt, cobble, grass and flagstone floors. `map.wall` and `map.floor` name the material. **A secret door `S` looks exactly like the wall beside it.**

A map with `outdoor` has sky instead of a ceiling: a dusk gradient and a line of hills that moves when the party turns.

## Figures

Trees, fountains, chests (`t: 'chest'` that are not yet open), stairs, and monsters of an event with `t: 'enc'` that is not `hidden` stand on their squares. Sort them far to near. For a figure at `(fx, fy)` relative to the eye:

```js
const depth = fx * dirX + fy * dirY;
const across = (fy * dirX - fx * dirY) / depth / 0.66;
```

The middle is at `width / 2 * (1 + across)`; a height of 1 square is `height / depth` pixels; 10 feet are one square. The feet stand at `middle row + height / (2 * depth)`. Draw a column of the figure only where `depth` is smaller than the wall distance there. Skip figures with `depth` below 0.2.

`View.figure(pen, fig, x, y, tall)` draws a likeness from a monster's `fig` standing on the point `x, y`: `shape` decides the body (two legs, four legs, many legs, wings, snake, ball), `colors.main` and `colors.second` the paint, `gear` a weapon or shield. Use shading, not flat shapes. The battle uses the same function later. The first monster group of an event is drawn as two or three figures side by side.

## Check

Open the game: in Thornwick there are houses left and right, sky above and the brewery ahead. Turn with `World.turn(1); Play.refresh()` in the console: the picture turns to the right.
