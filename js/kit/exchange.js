'use strict';
/* Emberfall kit: installs campaigns, and moves heroes, campaigns and saves in and out as files.
   Classic script. Load after core-data.js and exchange-check.js. No page access except localStorage.

   WORLD holds every definition the game plays with. Built-in and imported content both arrive through Exchange.install().
     WORLD.items, WORLD.monsters, WORLD.maps, WORLD.quests, WORLD.modules    id -> record, in the shapes of EXCHANGE.md
     WORLD.campaigns    [{ id, title, blurb, builtIn, print, order: [module ids], file }]

   Every function that can fail returns { ok, ids, errors, notes } and changes nothing when ok is false. */

const WORLD = { items: Object.assign(Object.create(null), CORE.ITEMS), monsters: Object.create(null), maps: Object.create(null), quests: Object.create(null), modules: Object.create(null), campaigns: [] };

/* The definition behind an item reference: 'longsword', 'scroll:fireball', 'wand_fire#7'. Null when there is none. */
function item(ref) {
  if (typeof ref !== 'string') return null;
  if (ref.startsWith('scroll:')) {
    const spell = CORE.SPELLS[ref.slice(7)];
    return spell ? { name: 'Scroll of ' + spell.name, t: 'x', price: 60 * spell.l * spell.l + 40, spell: ref.slice(7), desc: 'Read it in battle, or let a mage copy it into a spellbook.' } : null;
  }
  return WORLD.items[ref.split('#')[0]] || null;
}
const chargesLeft = ref => Number(ref.split('#')[1] || (item(ref) || {}).charges || 0);

const Exchange = (() => {
  const PACK = 'emberfall.pack.';
  const clone = v => JSON.parse(JSON.stringify(v));
  const plainId = id => id.slice(id.lastIndexOf('/') + 1);
  const same = (a, b) => ExchangeCheck.canonical(a) === ExchangeCheck.canonical(b);
  const fail = (...errors) => ({ ok: false, ids: [], errors, notes: [] });
  const envelope = kind => ({ format: ExchangeCheck.FORMAT, formatVersion: ExchangeCheck.VERSION, kind, exported: new Date().toISOString(), madeBy: 'Emberfall' });

  /* Applies fn to the id inside an item reference and keeps the charge count. Scrolls and core items never change. */
  function mapRef(ref, fn) {
    if (ref.startsWith('scroll:')) return ref;
    const [id, charges] = ref.split('#');
    if (CORE.ITEMS[id]) return ref;
    return fn(id) + (charges === undefined ? '' : '#' + charges);
  }

  /* ---------- campaigns ---------- */

  /* Adds a checked campaign file to WORLD. Built-in content keeps its ids; imported ids get the campaign id in front. */
  function install(file, builtIn) {
    const p = builtIn ? '' : file.id + '/';
    const name = id => p + id;
    const ref = r => mapRef(r, name);
    const refs = list => list && list.map(ref);
    const mons = list => list.map(([id, count]) => [name(id), count]);
    const table = list => list.map(e => Object.assign({}, e, { mons: mons(e.mons) }));
    const place = a => a && [name(a[0])].concat(a.slice(1));
    const all = (from, to, change) => { for (const id in from || {}) to[name(id)] = change(clone(from[id])); };
    const defs = file.defs || {};

    all(defs.items, WORLD.items, d => d);
    all(defs.monsters, WORLD.monsters, m => m);
    all(file.quests, WORLD.quests, q => {
      if (q.needItem) q.needItem = ref(q.needItem);
      if (q.reveal) q.reveal = place(q.reveal);
      return q;
    });
    all(file.maps, WORLD.maps, m => {
      for (const s in m.stairs || {}) m.stairs[s] = place(m.stairs[s]);
      if (m.exit) m.exit = place(m.exit);
      if (m.keyItem) m.keyItem = ref(m.keyItem);
      if (m.wander) m.wander.table = table(m.wander.table);
      for (const g in m.enc || {}) m.enc[g] = table(m.enc[g]);
      const things = Object.values(m.ev || {});
      for (const s of Object.values(m.sites || {})) {
        if (s.enter) s.enter = place(s.enter);
        if (s.reveal) s.reveal = place(s.reveal);
        if (s.needQuest) s.needQuest = name(s.needQuest);
        if (s.fight) things.push(s.fight);
        if (s.cache) things.push(s.cache);
      }
      for (const e of things) {
        if (e.mons) e.mons = mons(e.mons);
        if (e.items) e.items = refs(e.items);
        if (e.quest) e.quest = name(e.quest);
      }
      return m;
    });
    all(file.modules, WORLD.modules, m => {
      m.hub = name(m.hub);
      m.maps = m.maps.map(name);
      m.quests = m.quests.map(name);
      m.side = (m.side || []).map(name);
      m.final = name(m.final);
      m.next = m.next ? name(m.next) : null;
      for (const s in m.shops || {}) m.shops[s] = refs(m.shops[s]);
      return m;
    });
    for (const id in file.modules) WORLD.modules[name(id)].id = name(id);

    const record = { id: file.id, title: file.title, blurb: file.blurb || '', builtIn: !!builtIn, print: ExchangeCheck.campaignPrint(file), order: file.order.map(name), file: clone(file) };
    const at = WORLD.campaigns.findIndex(c => c.id === file.id);
    if (at < 0) WORLD.campaigns.push(record); else WORLD.campaigns[at] = record;
    return record;
  }

  const campaign = id => WORLD.campaigns.find(c => c.id === id);
  const campaignOf = moduleId => WORLD.campaigns.find(c => c.order.includes(moduleId));

  /* conflict: what to do when the id is taken by different content. 'skip', 'copy' or 'replace' */
  function campaignIn(file, conflict) {
    file = clone(file);
    const old = campaign(file.id), print = ExchangeCheck.campaignPrint(file);
    if (old && old.print === print) return { ok: true, ids: [file.id], errors: [], notes: [`${file.title} is already in the library.`] };
    if (old && conflict === 'copy') {
      let n = 2;
      while (campaign(`${file.id}-${n}`)) n++;
      file.id = `${file.id}-${n}`;
    } else if (old && (conflict !== 'replace' || old.builtIn)) {
      return fail(`Another version of ${old.title} is already in the library.`);
    }
    try {
      localStorage.setItem(PACK + file.id, JSON.stringify(file));
    } catch (e) {
      return fail('The browser has no room to keep this campaign, or does not allow saving.');
    }
    install(file, false);
    return { ok: true, ids: [file.id], errors: [], notes: [] };
  }

  function campaignOut(id) {
    const c = campaign(id);
    return c ? Object.assign(clone(c.file), envelope('campaign')) : null;
  }

  /* Installs every stored campaign at startup. Returns the ones that no longer pass, as [{ id, errors }]. */
  function loadLibrary() {
    const broken = [];
    let keys = [];
    try {
      keys = Object.keys(localStorage).filter(k => k.startsWith(PACK)).sort();
    } catch (e) {
      return broken;
    }
    for (const key of keys) {
      const r = ExchangeCheck.inspect(localStorage.getItem(key));
      if (r.ok && r.kind === 'campaign') install(r.data, false);
      else broken.push({ id: key.slice(PACK.length), errors: r.errors });
    }
    return broken;
  }

  /* Forgets a stored campaign. Its records stay in WORLD until the page is reloaded, so a game in progress is safe. */
  function removeCampaign(id) {
    localStorage.removeItem(PACK + id);
    const c = campaign(id);
    if (c && !c.builtIn) WORLD.campaigns.splice(WORLD.campaigns.indexOf(c), 1);
  }

  /* ---------- heroes ---------- */

  const HERO_FIELDS = ['uid', 'name', 'race', 'cls', 'align', 'color', 'str', 'strx', 'dex', 'con', 'int', 'wis', 'cha', 'spec', 'foe', 'lvl', 'xp', 'maxhp', 'eq', 'inv', 'book', 'prep', 'dead', 'look'];
  let serial = 0;
  const newId = () => 'h' + Date.now().toString(36) + (++serial).toString(36);
  const newUid = () => 'hero-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

  /* A hero ready for play from a hero record: a fresh id, full health, prepared spells ready. */
  function readyHero(record) {
    const h = clone(record);
    h.id = newId();
    h.uid = h.uid || newUid();
    h.eq = Object.assign(Object.fromEntries(CORE.SLOTS.map(s => [s, null])), h.eq);
    h.inv = h.inv || [];
    h.book = h.book || [];
    h.prep = h.prep || {};
    h.strx = h.strx || 0;
    h.color = h.color || '#3f6fb5';
    h.hp = h.dead ? -10 : h.maxhp;
    h.mem = Object.assign({}, h.prep);
    h.fx = {};
    h.poison = null;
    h.layUsed = false;
    return h;
  }

  /* Makes a definition that came with a hero known to this game, and returns the id it goes by here. */
  function adoptItem(G, id, def) {
    if (WORLD.items[id] && same(WORLD.items[id], def)) return id;
    const mine = 'x' + ExchangeCheck.fingerprint(def) + '/' + id;
    G.defs = G.defs || { items: {} };
    G.defs.items[mine] = clone(def);
    WORLD.items[mine] = clone(def);
    return mine;
  }
  /* Call after loading any save: makes the definitions stored in it known again. */
  function restoreDefs(G) {
    for (const id in (G.defs || {}).items || {}) WORLD.items[id] = clone(G.defs.items[id]);
  }

  /* Adds the heroes of a checked file to G.roster. conflict is for a hero who is already there: 'skip', 'copy' or 'replace' */
  function heroesIn(file, G, conflict) {
    const defs = (file.defs || {}).items || {}, ids = [], notes = [];
    for (const record of file.heroes) {
      const h = readyHero(record);
      const fix = r => mapRef(r, id => adoptItem(G, id, defs[id]));
      for (const s in h.eq) if (h.eq[s]) h.eq[s] = fix(h.eq[s]);
      h.inv = h.inv.map(fix);
      const at = G.roster.findIndex(c => c.uid === h.uid);
      if (at >= 0 && conflict === 'replace') {
        h.id = G.roster[at].id;
        G.roster[at] = h;
      } else if (at >= 0 && conflict !== 'copy') {
        notes.push(`${h.name} is already here.`);
        ids.push(G.roster[at].id);
        continue;
      } else {
        if (at >= 0) h.uid = newUid();
        G.roster.push(h);
      }
      ids.push(h.id);
    }
    return { ok: true, ids, errors: [], notes };
  }

  function heroesOut(G, ids) {
    const file = Object.assign(envelope('heroes'), { defs: { items: {} }, heroes: [] }), names = {};
    const strip = r => mapRef(r, id => {
      if (names[id]) return names[id];
      const def = WORLD.items[id], base = plainId(id);
      let name = base;
      for (let n = 2; file.defs.items[name] && !same(file.defs.items[name], def); n++) name = `${base}_${n}`;
      file.defs.items[name] = clone(def);
      return names[id] = name;
    });
    for (const id of ids || G.party) {
      const h = G.roster.find(c => c.id === id);
      if (!h) continue;
      const out = {};
      for (const k of HERO_FIELDS) if (h[k] !== undefined && h[k] !== null) out[k] = clone(h[k]);
      out.eq = {};
      for (const s of CORE.SLOTS) if (h.eq[s] && item(h.eq[s]).t !== 'q') out.eq[s] = strip(h.eq[s]);
      out.inv = h.inv.filter(r => item(r).t !== 'q').map(strip);
      if (!h.dead) delete out.dead;
      file.heroes.push(out);
    }
    return file;
  }

  /* ---------- saves ---------- */

  function touched(G) {
    const all = [G.module].concat(G.done || []).map(campaignOf).filter(Boolean);
    return all.filter((c, i) => all.indexOf(c) === i);
  }
  function saveOut(G) {
    const used = touched(G);
    return Object.assign(envelope('save'), {
      needs: used.map(c => ({ id: c.id, title: c.title, print: c.print })),
      campaigns: used.filter(c => !c.builtIn).map(c => campaignOut(c.id)),
      game: clone(G)
    });
  }
  /* Returns { ok, game, … }. The caller puts `game` in a slot or plays it. */
  function saveIn(file) {
    const carried = file.campaigns || [];
    for (const need of file.needs || []) {
      const here = campaign(need.id), inside = carried.find(c => c.id === need.id);
      if (here ? here.print !== need.print : !inside) return fail(`This journey was made with ${need.title}, in a version this game does not have. Its heroes can still be brought in.`);
    }
    for (const c of carried) {
      if (campaign(c.id)) continue;
      const r = campaignIn(c, 'skip');
      if (!r.ok) return r;
    }
    const game = clone(file.game);
    if (!WORLD.modules[game.module] || !WORLD.maps[game.map]) return fail('This journey stands somewhere this game does not know.');
    restoreDefs(game);
    return { ok: true, ids: [], errors: [], notes: [], game };
  }

  return { install, campaign, campaignOf, campaignIn, campaignOut, loadLibrary, removeCampaign, readyHero, restoreDefs, heroesIn, heroesOut, saveOut, saveIn, clone, plainId };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = { WORLD, item, chargesLeft, Exchange };
