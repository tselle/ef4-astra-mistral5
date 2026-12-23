# Step 20: the last pass

**Change:** whatever a check below shows to be wrong. **Create:** `README.md` for players, `LICENSE` (MIT).

1. Run `node spec/kit/step-check.js` and `node spec/kit/play-check.js .` together. Fix the first FAIL, run again, until both pass.
2. Look at every picture in `check-shots/`. Is anything cut off, empty or on top of something else?
3. Play by hand and write down what is wrong before changing anything:
   - Walk a square in Thornwick with four right turns. Do picture, compass word and minimap arrow agree each time?
   - Open a chest, fail a lock, search, camp, buy, sell. Does each say what happened, on screen and in the log?
   - Win, flee from and lose a battle. Is the right screen back after each?
   - Save, reload the page, load. Are place, direction, gold, gear and opened doors the same?
   - Import each file in `spec/kit/files/`. Then one from `spec/kit/files/bad/`: is the reason clear, and is everything as before?
   - Narrow the window to a phone's size, upright and sideways. Can every button be reached?
4. Fix the list from the top, one thing at a time, and run both checks after each.
5. `README.md`: what the game is, how to start it, the keys, how to move heroes and campaigns between devices. Say that it is an unofficial fan project.

Finish with a short report: what works, what you tested and how, and what is missing or untested. Do not call something tested that you did not try.
