# Step 6: files in and out

**Create:** `js/library.js` (script tag before `js/main.js`)
**Change:** `js/main.js`, `js/screens.js`
**Read:** nothing more. The hard part is done in `js/kit/exchange.js`.

## Library.put(text, options)

The only way in for every file. It asks nothing, never throws, and always returns `{ ok, kind, ids, errors, notes }`.

1. `const seen = ExchangeCheck.inspect(text)`. When `seen.ok` is false, return its `errors` and change nothing.
2. `campaign`: return `Exchange.campaignIn(seen.data, options.conflict || 'skip')`.
3. `heroes`: with a journey (`G` is set) return `Exchange.heroesIn(seen.data, G, options.conflict || 'skip')`, then call `Game.prepare` for every returned id that is not in the party, and draw the assembly again if it is showing. Without a journey, keep `seen.data` in `Screens.heroes` for the next new game and answer `ok: true`.
4. `save`: `const r = Exchange.saveIn(seen.data)`. When it is fine and `options.slot` is set, store `r.game` as JSON in that slot. Otherwise set `G = r.game` and call `Play.start(false)`.

Add `kind`, and put `seen.notes` in front of the notes, in every answer.

## window.Emberfall

```js
window.Emberfall = {
  formatVersion: 1,
  state: () => G ? Exchange.clone(G) : null,
  inspect: text => { const { ok, kind, errors, notes, summary } = ExchangeCheck.inspect(text); return { ok, kind, errors, notes, summary }; },
  importText: async (text, options = {}) => Library.put(text, options),
  exportHeroes: ids => G ? Exchange.heroesOut(G, ids) : null,
  exportCampaign: id => Exchange.campaignOut(id),
  exportSave: slot => Exchange.saveOut(slot ? Game.read(slot) : G),
  campaigns: () => WORLD.campaigns.map(({ id, title, builtIn, print }) => ({ id, title, builtIn, print }))
};
```

## For the player

- `Library.pick()`: a hidden `<input type="file" accept=".json,application/json">`. Read the file with `await file.text()` and pass it to `Library.ask(text)`. Also offer a text box for pasting.
- `Library.ask(text)`: inspect it. When it is bad, show the first few errors with `Dialog.tell`. When it is good, show `summary` and the notes, and ask Import or Cancel. For heroes who are already in the roster, or a campaign id that exists with other content, ask Replace, Keep both or Cancel, and pass `'replace'` or `'copy'` as `conflict`. Then `put` it and say what happened.
- `Library.offer(file, name)`: a dialog with Download and Copy text. Download makes a `Blob`, an object URL and a clicked `<a download>`. The name is lowercase with hyphens and ends in `.heroes.json`, `.campaign.json` or `.save.json`.
- `Library.open()`: the `library` screen lists every campaign with title, author and number of adventures. Each has Export. Imported ones also have Remove, which first asks, and names any save slot that uses the campaign. List `brokenPacks` with their reason and a Remove button.
- Chooser: an Import button and an Export button for the open tab. Assembly: `import-heroes`, and Export for each hero.

In `main.js` add the actions `library`, `import` and `import-heroes`. When a new game starts and `Screens.heroes` is set, call `Game.create(Screens.module)` first, then `Library.put` those heroes with `'copy'`, and set `Screens.heroes = null`.

## Check

`node spec/kit/play-check.js . boot files`

Every line must say pass. Pictures are in `check-shots/`.
