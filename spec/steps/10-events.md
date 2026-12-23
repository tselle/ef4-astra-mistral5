# Step 10: things that happen on the way

**Change:** `js/play.js`

Replace the placeholder lines in `Play.happen(result)`. Set `Play.busy = true` while a question is open, and `false` at the end, even after an error (`try` … `finally`).

| `type` | What happens |
|---|---|
| `chest` | Ask with the event's `text`: Open or Leave it. On Open, `Adventure.open(letter)`. When it is refused because of a `guard`, say so; step 15 starts the fight. |
| `text` | Show the text, then `Adventure.collect(letter)`. |
| `trap` | `Adventure.spring(trap)`, and log who was hurt and by how much. |
| `locked` | Show the text and offer Use the key, Pick the lock, Force it, Leave. Only offer what can work. Log the `why` of the answer and stay in the dialog until it is open or left. |
| `step` | Log what lies on the ground here (`G.ground`) and offer to take it. |

**Every choice has a visible result.** After opening a chest, show a dialog **and** write a log line that names the gold, each item and who took it: "28 gold. Pip takes Antivenom." An empty chest, a failed lock, a refused rest: each says what happened. A dialog that just closes is a bug.

Search (`f`): `World.search()`, then "You find a hidden door." or "Ten minutes pass. Nothing." Camp (`r`): `Adventure.camp()`, and say how long you slept and who healed, or why not. When nobody is able to act, show the adventure's `lose` text with Load and Title.

Save with `Game.save('auto')` after a chest, a deed, a rest and new stairs.

## Check

`node spec/kit/play-check.js . play` still passes. By hand: go down the stairs in the north of Thornwick, walk into the room with the pit trap, and read the log. Search beside a wall. Camp in the cellar.
