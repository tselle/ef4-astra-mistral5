# Emberfall

Emberfall is a browser role-playing game for up to six heroes, with first-person towns and dungeons, a wilderness map, and tactical battles. It is an original, **unofficial fan project** and is not affiliated with, endorsed by, or sponsored by any publisher.

## Start playing offline

Keep the whole folder together and double-click **`index.html`** in a modern browser. No server, installation, account, or internet connection is needed. The game loads its scripts and campaign data from the folder; do not rename or move `index.html` without its `js/` and `css/` folders.

## Your first party and Thornwick

Choose **New Game → The Emberwild Saga → The Cellars of Thornwick → Assemble the Company**. The roster starts with six ready-made heroes: use **Add** to choose up to six for the marching party, in the order they should march, or use **New Hero** / **Import Heroes**, then choose **Begin**.

From the south-gate start, still facing north, use this route to Elder Maddoc:

**W ×5, E ×1, W ×2, E ×4, W**

The last **W** walks into door `4`, **Elder’s Longhouse**. Take Elder Maddoc’s commission, **The King Under the Beer**; the brewery stairs at the north end of Thornwick lead down to the cellars.

## Generated adventures and choosing by level

The original **The Emberwild Saga** contains **four adventures**, from Thornwick to Ravenmoor. In addition, **five generated bands of ten adventures** are built in and appear as campaign tabs under **New Game**:

| Band | Campaign | Recommended party levels |
| --- | --- | --- |
| 1 | The Barley and the Barrow | 1–4 |
| 2 | The Frozen Menagerie | 5–8 |
| 3 | The Underdark Requiem | 9–12 |
| 4 | The Winter Wizard’s Road | 13–16 |
| 5 | The Last Dragon’s Ember | 17–20 |

Choose the band that fits your company’s level, then choose an adventure card whose **Levels** label also fits. The cards show their exact range, difficulty, size, and expected length; **Small** adventures are the shortest and **Huge** adventures are the longest. Assemble the Company as usual. Heroes below an adventure’s starting level are trained up to it, not lowered.

Generation uses fixed seeds, so reloading the page recreates the same bands, adventure order, IDs, maps, monsters, quests, and text rather than rolling new content. Saved journeys and imported campaign packs are not erased by a reload; use **Continue** or **Load** to return to a saved journey, following the browser-storage rules below.

To export a **whole band**, open **Library**, find that band’s campaign card, and choose **Export**. You can also select the band’s tab in **New Game** and use **Export** there; this exports all ten adventures, not just the selected card. Choose **Download** or **Copy text** to save the `.campaign.json` file, then use **Library → Import → Choose file** or **Import text** on another device.

## Keys and touch

### Towns and dungeons

| Key | Action |
| --- | --- |
| **W** or **↑** | Walk forward |
| **S** or **↓** | Step backward |
| **A** / **←**, **D** / **→** | Turn left / right |
| **Q**, **E** | Sidestep left / right |
| **F**, **R**, **M**, **J** | Search, camp, map, journal |
| **1–6** | Open that marching hero’s sheet |
| **Escape** | Menu: saves, exports, travel, help, and more |

Walk into service doors, stairs, gates, chests, and events to use them.

### Wilderness

**WASD** and the **arrow keys** move in their named directions; **Q / E / Z / C** move diagonally. **Enter** visits the current place, while **R**, **M**, **J**, and **Escape** camp, show the map and journal, and open the menu. Click the wilderness map to step toward that square.

### Touch

Use the on-screen command buttons; press and hold a movement button to repeat it. Tap the wilderness map to step, and tap battle squares or fighters as described below. Tap a hero’s health bar to open their sheet.

## Battles

On a hero’s turn, **blue squares are reachable**. Click or tap a blue square to walk there, or use **WASD / arrow keys** to step one square. Click or tap a foe to attack; a direction key into an adjacent foe also attacks. A distant target uses a missile attack when the hero has a missile weapon, range, and a clear line of fire.

- **Cast (C):** choose a ready prepared spell, scroll, or device, then click or tap its target square. **Escape** cancels without using anything. Scrolls are used once and devices lose one charge. Prepare spells on the hero sheet; resting makes the prepared spells ready.
- **Bandage (B):** stabilize a fallen ally beside the active hero. **End turn (Space** or **Enter)** passes the rest of the turn.
- **Auto (Q):** toggle automatic play for hero turns; press it again to take manual control. Monster turns are automatic.
- **Flee (F):** turn Auto off and move the active hero to **any edge of the battle board** before using Flee. Each hero must get away separately; the battle ends in a flee when no heroes remain active and at least one got away.

## Saves and browser local storage

The game keeps an **Automatic** slot and numbered slots **1, 2, and 3** in this browser’s local storage, under `emberfall.save.*`. The game writes Automatic at the start and at many important actions; use **Escape → Save** for a numbered slot, with an overwrite confirmation when needed. **Continue** opens the newest save and **Load** shows the slots.

These saves and imported campaign packs are specific to the browser, profile, and device. Clearing browser/site data can remove them, so export an important journey. Use **Escape → Export → Journey**, or **Load → Export** beside a slot. Saving and loading are unavailable during battle.

## Move heroes, campaigns, and journeys between devices

Every export offers **Download** or **Copy text**. On the receiving device, use **Import** and then **Choose file** or **Import text** to provide the JSON.

| File | Export it | Import it |
| --- | --- | --- |
| Hero or company (`.heroes.json`) | Hero sheet or roster **Export**, or **Escape → Export → Company** | Use **Import Heroes** while assembling, or **Library → Import**. Imported at the title screen, heroes are offered for the next new game. |
| Campaign (`.campaign.json`) | **Export** on its Library card or adventure chooser | Use **Library → Import**; it appears as a campaign tab. |
| Journey (`.save.json`) | **Escape → Export → Journey**, or **Load → Export** on a slot | Use **Library → Import** and choose or paste the file; a valid journey opens immediately. |

When the import UI reports a conflict, **Replace** overwrites the matching hero or imported campaign, **Keep both** adds a hero copy or a campaign with a `-2` suffix, and **Cancel** aborts the import. Built-in campaigns cannot be replaced; an identical campaign is reported as already present. A journey file embeds the non-built-in campaigns it needs, and the game refuses it if a required campaign version is missing or different.

## Sample campaign pack and tests

The complete sample campaign pack is **`spec/kit/files/toll-house.campaign.json`**, the one-adventure **The Toll-House**. Import it through **Library → Import → Choose file**; the built-in Emberwild Saga needs no import.

From the project folder, run:

```sh
node spec/kit/step-check.js
node spec/kit/play-check.js .
node spec/kit/content-check.js 5
```

The first command checks game logic without a browser. The second needs **Node 22 or later** and Chrome, Chromium, or Edge (set `CHROME` to select a browser), opens `index.html` from disk, and writes screenshots to `check-shots/`. The third checks all five generated bands (50 adventures), including repeatable generation and their campaign data, without a browser.

## License

Emberfall is distributed under the MIT License; see **`LICENSE`**.
