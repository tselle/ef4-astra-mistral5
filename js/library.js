'use strict';

const Library = (() => {
  const kinds = ['heroes', 'campaign', 'save'];
  const list = value => Array.isArray(value) ? value : [];
  const byId = id => document.getElementById(id);

  function answer(kind, result, notes, errors) {
    const r = result && typeof result === 'object' ? result : {};
    const supplied = errors || r.errors;
    const allErrors = Array.isArray(supplied) ? supplied.slice() : (r.why ? [r.why] : []);
    if (!r.ok && !allErrors.length && !errors) allErrors.push('The file could not be imported.');
    return {
      ok: !!r.ok,
      kind: kind || null,
      ids: Array.isArray(r.ids) ? r.ids.slice() : [],
      errors: allErrors,
      notes: list(notes).concat(list(r.notes))
    };
  }

  function put(text, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    let seen;
    try {
      seen = ExchangeCheck.inspect(text);
    } catch (e) {
      return answer(null, { ok: false, errors: ['The file could not be inspected.'] }, []);
    }
    if (!seen || !seen.ok) {
      const errors = seen && list(seen.errors).length ? list(seen.errors) : ['The file could not be inspected.'];
      return answer(seen && seen.kind, { ok: false, errors }, list(seen && seen.notes));
    }
    try {
      if (seen.kind === 'campaign') {
        const r = Exchange.campaignIn(seen.data, opts.conflict || 'skip');
        if (r.ok && typeof Screens !== 'undefined') {
          if (Screens.now === 'chooser') Screens.chooser();
          if (Screens.now === 'library') open();
        }
        return answer(seen.kind, r, seen.notes);
      }
      if (seen.kind === 'heroes') {
        const journey = typeof G !== 'undefined' ? G : null;
        if (!journey) {
          Screens.heroes = seen.data;
          return answer(seen.kind, { ok: true, ids: [], errors: [], notes: [] }, seen.notes);
        }
        const r = Exchange.heroesIn(seen.data, journey, opts.conflict || 'skip');
        if (r.ok) {
          const party = Array.isArray(journey.party) ? journey.party : [];
          for (const id of list(r.ids)) {
            if (!party.includes(id)) {
              const hero = Game.hero(id);
              if (hero) Game.prepare(hero);
            }
          }
          if (typeof Screens !== 'undefined' && Screens.now === 'assembly') Screens.assembly();
        }
        return answer(seen.kind, r, seen.notes);
      }
      if (seen.kind === 'save') {
        const r = Exchange.saveIn(seen.data);
        if (!r.ok) return answer(seen.kind, r, seen.notes);
        if (opts.slot) {
          localStorage.setItem('emberfall.save.' + opts.slot, JSON.stringify(r.game));
          return answer(seen.kind, r, seen.notes);
        }
        G = r.game;
        Play.start(false);
        return answer(seen.kind, r, seen.notes);
      }
      return answer(seen.kind, { ok: false, errors: ['This kind of file is not supported.'] }, seen.notes);
    } catch (e) {
      return answer(seen.kind, { ok: false, errors: ['The file could not be imported.'] }, seen.notes);
    }
  }

  function fileName(name, kind) {
    let base = String(name || 'emberfall').toLowerCase();
    const old = /\.(heroes|campaign|save)\.json$/.exec(base);
    if (old) base = base.slice(0, old.index);
    else base = base.replace(/\.json$/, '');
    base = base.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return (base || 'emberfall') + '.' + kind + '.json';
  }

  function download(text, filename) {
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = make('a', '', { href: url, download: filename });
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copy(text) {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {
      /* The selectable fallback below also works when clipboard permission is refused. */
    }
    const box = make('textarea', '', { rows: '4' });
    box.value = text;
    document.body.append(box);
    box.select();
    let copied = false;
    try {
      copied = !!(document.execCommand && document.execCommand('copy'));
    } catch (e) {
      copied = false;
    }
    box.remove();
    return copied;
  }

  async function offer(file, name) {
    if (!file) {
      await Dialog.tell('Export', 'There is nothing to export.');
      return null;
    }
    const kind = kinds.includes(file.kind) ? file.kind : 'heroes';
    const text = JSON.stringify(file, null, 2);
    const filename = fileName(name || file.id || file.title, kind);
    const box = make('textarea', '', { rows: '12', readonly: 'readonly', 'aria-label': 'Exported JSON' });
    box.value = text;
    const content = make('div');
    content.append(make('p', filename), box);
    let choice;
    try {
      choice = await Dialog.ask('Export ' + filename, content, [['Download', 'download'], ['Copy text', 'copy'], ['Cancel', null]]);
      if (choice === 'download') {
        download(text, filename);
        return filename;
      }
      if (choice === 'copy') {
        const copied = await copy(text);
        if (copied) await Dialog.tell('Export', 'Copied ' + filename + '.');
        else {
          const fallback = make('textarea', '', { rows: '12', readonly: 'readonly' });
          fallback.value = text;
          await Dialog.tell('Copy text', fallback);
        }
        return filename;
      }
      return null;
    } catch (e) {
      await Dialog.tell('Export', 'The file could not be prepared for export.');
      return null;
    }
  }

  function pick() {
    const input = make('input', '', { type: 'file', accept: '.json,application/json' });
    input.hidden = true;
    document.body.append(input);
    const box = make('textarea', '', { rows: '8', placeholder: 'Paste an Emberfall JSON file' });
    const content = make('div');
    content.append(make('p', 'Choose a JSON file, or paste its text below.'), box);
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) {
        input.remove();
        return;
      }
      try {
        const text = await file.text();
        input.remove();
        await Library.ask(text);
      } catch (e) {
        input.remove();
        await Dialog.tell('Import', 'The file could not be read.');
      }
    }, { once: true });
    input.addEventListener('cancel', () => input.remove(), { once: true });
    Dialog.ask('Import a File', content, [['Choose file', 'file'], ['Import text', 'text'], ['Cancel', null]]).then(async choice => {
      if (choice === 'file') {
        input.click();
        return;
      }
      if (choice === 'text') {
        input.remove();
        await Library.ask(box.value);
        return;
      }
      input.remove();
    }).catch(() => input.remove());
    return input;
  }

  function conflictNeeded(seen) {
    if (seen.kind === 'heroes' && typeof G !== 'undefined' && G) {
      const uids = new Set(list(G.roster).map(hero => hero.uid));
      return list(seen.data.heroes).some(hero => uids.has(hero.uid));
    }
    if (seen.kind === 'campaign') {
      const old = Exchange.campaign(seen.data.id);
      return !!old && old.print !== ExchangeCheck.campaignPrint(seen.data);
    }
    return false;
  }

  function report(r) {
    if (!r.ok) return list(r.errors).join('\n') || 'The file was not imported.';
    const parts = [];
    if (r.kind === 'campaign') parts.push('Campaign import finished.');
    if (r.kind === 'heroes') parts.push(r.ids.length ? 'Hero import finished.' : 'Heroes will be offered in the next new game.');
    if (r.kind === 'save') parts.push('Journey import finished.');
    return parts.concat(list(r.notes)).join('\n') || 'The file was imported.';
  }

  async function ask(text) {
    let seen;
    try {
      seen = ExchangeCheck.inspect(text);
    } catch (e) {
      await Dialog.tell('Import refused', 'The file could not be inspected.');
      return null;
    }
    if (!seen.ok) {
      const errors = list(seen.errors).slice(0, 3).join('\n') || 'The file is not valid.';
      await Dialog.tell('Import refused', errors);
      return seen;
    }
    const notes = list(seen.notes);
    const detail = [seen.summary || 'This is an Emberfall file.'].concat(notes.length ? ['Notes:'].concat(notes) : []).join('\n');
    try {
      const first = await Dialog.ask('Import ' + seen.kind, detail, [['Import', 'import'], ['Cancel', null]]);
      if (first !== 'import') return null;
      let conflict = 'skip';
      if (conflictNeeded(seen)) {
        const second = await Dialog.ask('Resolve a Conflict', 'Some of this file is already in the library or roster.', [
          ['Replace', 'replace'], ['Keep both', 'copy'], ['Cancel', null]
        ]);
        if (!second) return null;
        conflict = second;
      }
      const r = await Library.put(text, { conflict });
      await Dialog.tell(r.ok ? 'Import complete' : 'Import refused', report(r));
      return r;
    } catch (e) {
      await Dialog.tell('Import', 'The file could not be imported.');
      return null;
    }
  }

  function brokenList() {
    try {
      return typeof brokenPacks !== 'undefined' && Array.isArray(brokenPacks) ? brokenPacks : [];
    } catch (e) {
      return [];
    }
  }

  function usesCampaign(game, id) {
    if (!game) return false;
    if (list(game.needs).some(need => need && need.id === id)) return true;
    const modules = [game.module].concat(list(game.done));
    return modules.some(moduleId => {
      if (typeof moduleId !== 'string') return false;
      if (moduleId.startsWith(id + '/')) return true;
      const campaign = Exchange.campaignOf(moduleId);
      return !!campaign && campaign.id === id;
    });
  }

  function saveSlots(id) {
    const used = [];
    for (const entry of Game.slots()) {
      if (usesCampaign(Game.read(entry.slot), id)) used.push(entry.slot);
    }
    return used;
  }

  function campaignCard(campaign) {
    const card = make('article', '', { class: 'pack-card' });
    const author = campaign.file && campaign.file.author ? campaign.file.author : 'Unknown author';
    const count = list(campaign.order).length;
    card.append(make('h3', campaign.title, { class: 'pack-title' }));
    card.append(make('p', author + ' · ' + count + ' adventure' + (count === 1 ? '' : 's'), { class: 'quiet' }));
    const actions = make('div', '', { class: 'dialog-actions' });
    actions.append(make('button', 'Export', {
      type: 'button', 'data-act': 'export', 'data-id': campaign.id, 'data-kind': 'campaign'
    }));
    if (!campaign.builtIn) {
      actions.append(make('button', 'Remove', {
        type: 'button', 'data-act': 'remove-campaign', 'data-id': campaign.id
      }));
    }
    card.append(actions);
    return card;
  }

  function brokenCard(pack) {
    const card = make('article', '', { class: 'pack-card broken-pack' });
    const errors = list(pack && pack.errors).join('; ') || 'This stored campaign is damaged.';
    card.append(make('h3', pack && pack.id ? pack.id : 'Unknown pack', { class: 'pack-title' }));
    card.append(make('p', errors, { class: 'bad' }));
    card.append(make('button', 'Remove', {
      type: 'button', 'data-act': 'remove-broken', 'data-id': pack && pack.id ? pack.id : ''
    }));
    return card;
  }

  function open() {
    Screens.show('library');
    const screen = byId('library'), packs = byId('packs');
    if (!screen || !packs) return;
    let heading = screen.querySelector('h2.screen-heading');
    if (!heading) {
      heading = make('h2', 'Library', { class: 'screen-heading' });
      screen.insertBefore(heading, screen.firstChild);
    } else heading.textContent = 'Library';
    packs.replaceChildren();
    for (const campaign of WORLD.campaigns) packs.append(campaignCard(campaign));
    const broken = brokenList();
    if (broken.length) {
      packs.append(make('h3', 'Broken Packs'));
      for (const pack of broken) packs.append(brokenCard(pack));
    }
  }

  async function removeCampaign(id) {
    const campaign = Exchange.campaign(id);
    if (!campaign || campaign.builtIn) {
      await Dialog.tell('Library', 'That campaign cannot be removed.');
      return false;
    }
    let slots = [];
    try {
      slots = saveSlots(id);
    } catch (e) {
      slots = [];
    }
    let text = 'Remove ' + campaign.title + ' from the library?';
    if (slots.length) text += '\nSave slot' + (slots.length === 1 ? '' : 's') + ' ' + slots.join(', ') + ' uses this campaign.';
    const choice = await Dialog.ask('Remove Campaign', text, [['Remove', 'remove'], ['Cancel', null]]);
    if (choice !== 'remove') return false;
    try {
      Exchange.removeCampaign(id);
      if (Screens.now === 'library') open();
      await Dialog.tell('Library', 'Campaign removed.');
      return true;
    } catch (e) {
      await Dialog.tell('Library', 'The campaign could not be removed.');
      return false;
    }
  }

  async function removeBroken(id) {
    try {
      Exchange.removeCampaign(id);
      const packs = brokenList();
      const at = packs.findIndex(pack => pack && pack.id === id);
      if (at >= 0) packs.splice(at, 1);
      if (Screens.now === 'library') open();
      await Dialog.tell('Library', 'Broken pack removed.');
      return true;
    } catch (e) {
      await Dialog.tell('Library', 'The broken pack could not be removed.');
      return false;
    }
  }

  return { put, pick, ask, offer, open, removeCampaign, removeBroken, saveSlots };
})();

if (typeof window !== 'undefined') {
  window.Emberfall = {
    formatVersion: 1,
    state: () => G ? Exchange.clone(G) : null,
    inspect: text => {
      const { ok, kind, errors, notes, summary } = ExchangeCheck.inspect(text);
      return { ok, kind, errors, notes, summary };
    },
    importText: async (text, options = {}) => Library.put(text, options),
    exportHeroes: ids => G ? Exchange.heroesOut(G, ids) : null,
    exportCampaign: id => Exchange.campaignOut(id),
    exportSave: slot => {
      const game = slot ? Game.read(slot) : G;
      return game ? Exchange.saveOut(game) : null;
    },
    campaigns: () => WORLD.campaigns.map(({ id, title, builtIn, print }) => ({ id, title, builtIn, print }))
  };
}
