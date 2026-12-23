'use strict';
/* Emberfall kit: checks a file against the exchange format in EXCHANGE.md.

   Command line:  node exchange-check.js file.json [more.json …]      exit code 0 when every file is acceptable
   Browser:       load core-data.js first, then this file; call ExchangeCheck.inspect(text)
   Node:          require('./exchange-check.js').inspect(text)

   inspect() never changes anything and never throws. It returns
     { ok, kind, errors: [string], notes: [string], summary: string, data }
   `errors` mean the file must be refused. `notes` are things an importer repairs or should mention.
   `data` is a cleaned copy, safe to install, and is null when ok is false. */
const ExchangeCheck = (() => {
  const C = typeof CORE !== 'undefined' ? CORE : require('./core-data.js');
  const FORMAT = 'emberfall-exchange', VERSION = 1, KINDS = ['heroes', 'campaign', 'save'];
  const MAX = { bytes: 5e6, heroes: 6, modules: 20, maps: 200, defs: 1000, side: 64, name: 80, text: 4000, list: 200, errors: 40 };
  const BANNED = new Set(['__proto__', 'prototype', 'constructor']);
  const ID = /^[A-Za-z][A-Za-z0-9_]{0,39}$/, SLUG = /^[a-z0-9][a-z0-9-]{1,39}$/, UID = /^[A-Za-z0-9-]{4,60}$/, COLOR = /^#[0-9a-fA-F]{6}$/;
  const DICE = /^(\d{1,2})d(\d{1,3})([+-]\d{1,3})?$/, WHOLE = /^\d{1,4}$/;
  const ITEM_TYPES = 'wrasgmpdxkvq', SERVICES = ['inn', 'tavern', 'armory', 'store', 'apothecary', 'temple', 'hall', 'training'];
  const ELEMENTS = ['fire', 'cold', 'lightning', 'acid', 'poison'], SHAPES = ['humanoid', 'quadruped', 'centipede', 'spider', 'insect', 'bird', 'plant', 'blob', 'cube', 'serpent', 'worm', 'orb', 'hydra', 'dragon', 'elemental', 'object'];
  const TRAITS = ['poison', 'paralyze', 'drain', 'weaken', 'petrify', 'rust', 'regen', 'magicResist', 'need', 'half', 'immune', 'vulnerable', 'breath', 'gaze', 'fear', 'stench', 'aura', 'fly', 'web', 'grab', 'hug', 'swallow', 'charge', 'blink', 'invisible', 'ambush', 'undead', 'slow', 'still', 'slowTouch', 'magicHit'];
  const BUFFS = ['strength', 'haste', 'heroism', 'invisible', 'fireproof', 'stoneskin'], TRAPS = ['pit', 'spear', 'dart', 'blade', 'stones', 'rune', 'gas'];
  const LOCAL_SOLID = '#HBTFG123456789', LOCAL_OPEN = '.,DLS<>', LAND_SOLID = '^~', LAND_OPEN = '.=+Tn%';

  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k), isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const isInt = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* Eight hex digits that change when the content does. Key order does not matter. */
  function canonical(v) {
    if (Array.isArray(v)) return '[' + v.map(x => canonical(x === undefined ? null : x)).join(',') + ']';
    if (isObj(v)) return '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonical(v[k])).join(',') + '}';
    return JSON.stringify(v);
  }
  function fingerprint(v) {
    const s = canonical(v); let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(16).padStart(8, '0');
  }
  /* What identifies a campaign's content: everything that is played, nothing that is only a label. */
  const campaignPrint = c => fingerprint({ order: c.order, modules: c.modules, maps: c.maps, quests: c.quests, defs: c.defs });

  function inspect(text) {
    const errors = [], notes = [], out = (ok, kind, summary, data) => ({ ok, kind, errors: errors.slice(0, MAX.errors), notes, summary, data });
    const err = (where, what) => { errors.push(where ? `${where}: ${what}` : what); }, note = (where, what) => { notes.push(where ? `${where}: ${what}` : what); };
    if (typeof text !== 'string' || !text.trim()) { err('', 'The file is empty.'); return out(false, null, '', null); }
    if (text.length > MAX.bytes) { err('', 'The file is larger than 5 MB.'); return out(false, null, '', null); }
    let f, bad = null;
    try { f = JSON.parse(text.replace(/^\uFEFF/, ''), (k, v) => { if (BANNED.has(k)) bad = k; return v; }); }
    catch (e) { err('', 'This is not a complete JSON file. It may have been cut short.'); return out(false, null, '', null); }
    if (bad) { err('', `The key "${bad}" is not allowed.`); return out(false, null, '', null); }
    if (!isObj(f) || f.format !== FORMAT) { err('', 'This is not an Emberfall file.'); return out(false, null, '', null); }
    if (!Number.isInteger(f.formatVersion) || f.formatVersion < 1) { err('formatVersion', 'must be a whole number'); return out(false, null, '', null); }
    if (f.formatVersion > VERSION) { err('', `This file was made by a newer game (format ${f.formatVersion}; this game reads up to ${VERSION}).`); return out(false, null, '', null); }
    if (!KINDS.includes(f.kind)) { err('kind', 'must be heroes, campaign or save'); return out(false, null, '', null); }
    let summary = '';
    try { summary = f.kind === 'heroes' ? heroesFile(f) : f.kind === 'campaign' ? campaignFile(f) : saveFile(f); }
    catch (e) { err('', 'The file is not laid out as expected (' + e.message + ').'); }
    return out(!errors.length, f.kind, summary, errors.length ? null : f);

    /* ---------- small checks ---------- */
    function str(o, k, w, max, req) { const v = o[k]; if (v === undefined || v === null) { if (req) err(`${w}.${k}`, 'is missing'); return; } if (typeof v !== 'string') err(`${w}.${k}`, 'must be text'); else if (v.length > max) err(`${w}.${k}`, `is longer than ${max} characters`); else if (req && !v.trim()) err(`${w}.${k}`, 'is empty'); }
    function int(o, k, w, a, b, req) { const v = o[k]; if (v === undefined || v === null) { if (req) err(`${w}.${k}`, 'is missing'); return; } if (!isInt(v, a, b)) err(`${w}.${k}`, `must be a whole number from ${a} to ${b}`); }
    function dice(v, w) { const s = String(v), m = DICE.exec(s); if (!(m && +m[1] >= 1 && +m[1] <= 99 && +m[2] >= 1 && +m[2] <= 100) && !WHOLE.test(s)) err(w, `"${s.slice(0, 20)}" is not dice such as 2d6+1, or a fixed number`); }
    function table(v, w, re, max) { if (v === undefined) return []; if (!isObj(v)) { err(w, 'must be an object'); return []; } const k = Object.keys(v); if (k.length > max) err(w, `has more than ${max} entries`); for (const id of k) { if (!re.test(id)) err(`${w}.${id.slice(0, 40)}`, 'is not a valid id'); else if (!isObj(v[id])) err(`${w}.${id}`, 'must be an object'); } return k.filter(id => isObj(v[id])); }
    function list(v, w, max) { if (v === undefined) return []; if (!Array.isArray(v)) { err(w, 'must be a list'); return []; } if (v.length > max) err(w, `has more than ${max} entries`); return v.slice(0, max); }

    /* ---------- items ---------- */
    function itemRef(ref, w, defs) {
      if (typeof ref !== 'string') { err(w, 'must be an item id'); return null; }
      if (ref.startsWith('scroll:')) { const s = ref.slice(7); if (!own(C.SPELLS, s)) { err(w, `unknown spell "${s.slice(0, 40)}"`); return null; } return { t: 'x', name: 'Scroll of ' + C.SPELLS[s].name, spell: s }; }
      const [id, n, more] = ref.split('#'), d = own(C.ITEMS, id) ? C.ITEMS[id] : own(defs, id) ? defs[id] : null;
      if (!d) { err(w, `unknown item "${ref.slice(0, 40)}"`); return null; }
      if (n !== undefined && (more !== undefined || d.t !== 'd' || !/^\d{1,2}$/.test(n) || +n < 1)) { err(w, `"${ref.slice(0, 40)}" has a bad charge count`); return null; }
      return d;
    }
    function itemDef(d, w) {
      str(d, 'name', w, MAX.name, true); str(d, 'desc', w, MAX.text); int(d, 'price', w, 0, 1e6, true);
      if (typeof d.t !== 'string' || d.t.length !== 1 || !ITEM_TYPES.includes(d.t)) return err(`${w}.t`, `must be one of ${ITEM_TYPES.split('').join(' ')}`);
      if (d.t === 'w' || d.t === 'r') { if (typeof d.base !== 'string' || !own(C.ITEMS, d.base) || C.ITEMS[d.base].t !== d.t) err(`${w}.base`, 'must be the core weapon it is made from'); dice(d.dmg, `${w}.dmg`); if (d.dmgL !== undefined) dice(d.dmgL, `${w}.dmgL`); int(d, 'speed', w, 1, 20, true); if (d.t === 'r') { int(d, 'rof', w, 1, 6, true); if (!Array.isArray(d.range) || d.range.length !== 3 || !d.range.every(n => isInt(n, 1, 60))) err(`${w}.range`, 'must be three distances, near to far'); } }
      if (d.t === 'a') { int(d, 'ac', w, -5, 10, true); str(d, 'base', w, 40, true); }
      int(d, 'bonus', w, -5, 10); int(d, 'charges', w, 1, 99, d.t === 'd');
      if (d.t === 'm' && (typeof d.slot !== 'string' || !C.SLOTS.slice(6).includes(d.slot))) err(`${w}.slot`, `must be one of ${C.SLOTS.slice(6).join(', ')}`);
      if (d.t === 'k' && !C.ABILITIES.includes(d.stat)) err(`${w}.stat`, 'must be an ability');
      if (d.t === 'x') str(d, 'ward', w, 40, true);
      if (d.only !== undefined && !(typeof d.only === 'string' && /^[FPRMCT]{1,6}$/.test(d.only))) err(`${w}.only`, 'must be class letters');
      if (d.extra !== undefined) { if (!Array.isArray(d.extra) || !ELEMENTS.includes(d.extra[1])) err(`${w}.extra`, 'must be [dice, element]'); else dice(d.extra[0], `${w}.extra`); }
      if (d.fx !== undefined && !isObj(d.fx)) err(`${w}.fx`, 'must be an object');
      if (d.t === 'p' || d.t === 'd') {
        const u = d.use; if (!isObj(u)) return err(`${w}.use`, 'is missing');
        if (u.k === 'heal') dice(u.dice, `${w}.use.dice`); else if (u.k === 'buff') { if (!BUFFS.includes(u.fx)) err(`${w}.use.fx`, `must be one of ${BUFFS.join(', ')}`); }
        else if (u.k === 'cast') { const l = list(u.spells, `${w}.use.spells`, 12); if (!l.length) err(`${w}.use.spells`, 'is empty'); l.forEach((s, i) => { if (typeof s !== 'string' || !own(C.SPELLS, s)) err(`${w}.use.spells[${i}]`, `unknown spell "${String(s).slice(0, 40)}"`); }); int(u, 'lvl', `${w}.use`, 1, 20, true); }
        else if (u.k !== 'antidote') err(`${w}.use.k`, 'must be heal, antidote, buff or cast');
      }
    }
    function defsOf(file) {
      const d = file.defs === undefined ? {} : file.defs; if (!isObj(d)) { err('defs', 'must be an object'); return { items: {}, monsters: {} }; }
      const items = table(d.items, 'defs.items', ID, MAX.defs), monsters = table(d.monsters, 'defs.monsters', ID, MAX.defs);
      for (const id of items) { if (own(C.ITEMS, id)) note(`defs.items.${id}`, 'is a core item; the core definition is used'); itemDef(d.items[id], `defs.items.${id}`); }
      for (const id of monsters) monsterDef(d.monsters[id], `defs.monsters.${id}`);
      return { items: isObj(d.items) ? d.items : {}, monsters: isObj(d.monsters) ? d.monsters : {} };
    }

    /* ---------- monsters ---------- */
    function monsterDef(m, w) {
      str(m, 'name', w, MAX.name, true); str(m, 'lore', w, MAX.text); if (typeof m.hd !== 'number' || !(m.hd > 0 && m.hd <= 40)) err(`${w}.hd`, 'must be a number above 0, up to 40');
      dice(m.hp, `${w}.hp`); dice(m.gold === undefined ? 0 : m.gold, `${w}.gold`); int(m, 'ac', w, -15, 10, true); int(m, 'mv', w, 0, 48, true); int(m, 'thac0', w, -10, 20, true); int(m, 'ml', w, 2, 20, true); int(m, 'xp', w, 0, 1e6, true);
      if (!['S', 'M', 'L', 'H', 'G'].includes(m.size)) err(`${w}.size`, 'must be S, M, L, H or G');
      const a = list(m.atk, `${w}.atk`, 12); if (!a.length) err(`${w}.atk`, 'needs at least one attack'); a.forEach((d, i) => dice(d, `${w}.atk[${i}]`));
      list(m.tags, `${w}.tags`, 12).forEach((t, i) => { if (typeof t !== 'string') err(`${w}.tags[${i}]`, 'must be text'); });
      if (m.ranged !== undefined) { if (!isObj(m.ranged)) err(`${w}.ranged`, 'must be an object'); else { dice(m.ranged.dmg, `${w}.ranged.dmg`); if (!Array.isArray(m.ranged.range) || m.ranged.range.length !== 3) err(`${w}.ranged.range`, 'must be three distances'); } }
      if (m.cast !== undefined) { if (!isObj(m.cast) || !isObj(m.cast.list)) err(`${w}.cast`, 'must have lvl, type and list'); else { int(m.cast, 'lvl', `${w}.cast`, 1, 30, true); for (const s in m.cast.list) if (!own(C.SPELLS, s)) err(`${w}.cast.list`, `unknown spell "${s.slice(0, 40)}"`); } }
      if (m.traits !== undefined) { if (!isObj(m.traits)) err(`${w}.traits`, 'must be an object'); else for (const t in m.traits) if (!TRAITS.includes(t)) note(`${w}.traits.${t.slice(0, 40)}`, 'is not a known trait and will be ignored'); }
      if (!isObj(m.fig)) err(`${w}.fig`, 'is missing'); else { if (!SHAPES.includes(m.fig.shape)) err(`${w}.fig.shape`, `must be one of ${SHAPES.join(', ')}`); if (typeof m.fig.tall !== 'number' || !(m.fig.tall > 0 && m.fig.tall <= 60)) err(`${w}.fig.tall`, 'must be a height in feet, up to 60'); if (isObj(m.fig.colors)) for (const k in m.fig.colors) if (!COLOR.test(m.fig.colors[k])) err(`${w}.fig.colors.${k}`, 'must look like #a0b1c2'); }
    }
    function groups(v, w, defs) { const l = list(v, w, 8); if (!l.length) err(w, 'lists no monsters'); l.forEach((g, i) => { if (!Array.isArray(g) || g.length !== 2) return err(`${w}[${i}]`, 'must be [monster id, count]'); if (typeof g[0] !== 'string' || !own(defs.monsters, g[0])) err(`${w}[${i}]`, `unknown monster "${String(g[0]).slice(0, 40)}"`); dice(g[1], `${w}[${i}]`); }); }

    /* ---------- heroes ---------- */
    function hero(h, w, defs) {
      str(h, 'name', w, 40, true); if (!isObj(h)) return;
      if (h.uid !== undefined && !(typeof h.uid === 'string' && UID.test(h.uid))) err(`${w}.uid`, 'must be 4 to 60 letters, digits or hyphens');
      const race = typeof h.race === 'string' && own(C.RACES, h.race) ? C.RACES[h.race] : null, cls = typeof h.cls === 'string' && own(C.CLASSES, h.cls) ? C.CLASSES[h.cls] : null;
      if (!race) err(`${w}.race`, `must be one of ${Object.keys(C.RACES).join(', ')}`); if (!cls) err(`${w}.cls`, 'must be F, P, R, M, C or T'); if (!own(C.ALIGNMENTS, String(h.align))) err(`${w}.align`, 'must be one of LG NG CG LN TN CN LE NE CE');
      if (race && cls && !race.cls.includes(h.cls)) err(`${w}.cls`, `a ${race.name} cannot be a ${cls.name}`); if (cls && own(C.ALIGNMENTS, String(h.align)) && !cls.align.includes(h.align)) err(`${w}.align`, `a ${cls.name} cannot be ${C.ALIGNMENTS[h.align]}`);
      if (h.color !== undefined && !COLOR.test(h.color)) err(`${w}.color`, 'must look like #a0b1c2');
      for (const a of C.ABILITIES) int(h, a, w, 3, 19, true); int(h, 'strx', w, 0, 100); int(h, 'lvl', w, 1, 20, true); int(h, 'xp', w, 0, 1e8, true); int(h, 'maxhp', w, 1, 400, true);
      if (h.spec !== undefined && !(own(C.ITEMS, String(h.spec)) && C.ITEMS[h.spec].t === 'w')) err(`${w}.spec`, 'must be a core melee weapon'); if (h.foe !== undefined && !['goblin', 'orc', 'kobold', 'undead', 'giant', 'troll'].includes(h.foe)) err(`${w}.foe`, 'must be goblin, orc, kobold, undead, giant or troll');
      if (cls && isInt(h.lvl, 1, 20) && isInt(h.xp, 0, 1e8)) { const T = C.XP[h.cls], lo = T[h.lvl - 1], hi = h.lvl + 1 < 20 ? T[h.lvl + 1] - 1 : 1e8; if (h.xp < lo || h.xp > hi) { note(`${w}.xp`, `${h.xp} does not fit level ${h.lvl}; set to ${clamp(h.xp, lo, hi)}`); h.xp = clamp(h.xp, lo, hi); } }
      if (cls && isInt(h.lvl, 1, 20) && isInt(h.maxhp, 1, 400)) { const top = h.lvl * (cls.hd + 5); if (h.maxhp > top) { note(`${w}.maxhp`, `${h.maxhp} is more than a level ${h.lvl} ${cls.name} can have; set to ${top}`); h.maxhp = top; } }
      const inv = list(h.inv, `${w}.inv`, MAX.list), eq = h.eq === undefined ? {} : h.eq, pack = [];
      if (!isObj(eq)) err(`${w}.eq`, 'must be an object');
      else for (const s in eq) {
        if (!C.SLOTS.includes(s)) { err(`${w}.eq.${s.slice(0, 20)}`, 'is not an equipment slot'); continue; } if (eq[s] === null) { delete eq[s]; continue; } const d = itemRef(eq[s], `${w}.eq.${s}`, defs.items); if (!d) continue;
        const fits = { w: s === 'melee', r: s === 'missile', a: s === 'armor', s: s === 'shield', g: s === 'ring1' || s === 'ring2', m: s === d.slot }[d.t], G = cls && C.CLASS_GEAR[h.cls], use = !cls || ((!d.only || d.only.includes(h.cls)) && !(G && ((d.t === 'w' || d.t === 'r') && !G.weapons.includes(d.base) || d.t === 'a' && G.armor && !G.armor.includes(d.base) || d.t === 's' && !G.shield)));
        const hands = s === 'shield' && typeof eq.melee === 'string' && (own(C.ITEMS, eq.melee) ? C.ITEMS[eq.melee] : own(defs.items, eq.melee) ? defs.items[eq.melee] : {}).two;
        if (!fits || !use || hands) { note(`${w}.eq.${s}`, `${d.name} cannot be worn there; moved to the pack`); if (d.t !== 'q') pack.push(eq[s]); delete eq[s]; }
      }
      const keep = []; inv.forEach((r, i) => { const d = itemRef(r, `${w}.inv[${i}]`, defs.items); if (d && d.t === 'q') note(`${w}.inv[${i}]`, `${d.name} belongs to its adventure and stays behind`); else keep.push(r); }); h.inv = keep.concat(pack); h.eq = isObj(eq) ? eq : {};
      list(h.book, `${w}.book`, 60).forEach((s, i) => { if (typeof s !== 'string' || !own(C.SPELLS, s)) err(`${w}.book[${i}]`, `unknown spell "${String(s).slice(0, 40)}"`); else if (C.SPELLS[s].c !== 'M') err(`${w}.book[${i}]`, `${C.SPELLS[s].name} is not a wizard spell`); });
      if (h.prep !== undefined) { if (!isObj(h.prep)) err(`${w}.prep`, 'must be an object'); else for (const s in h.prep) { if (!own(C.SPELLS, s)) err(`${w}.prep`, `unknown spell "${s.slice(0, 40)}"`); else if (!isInt(h.prep[s], 1, 20)) err(`${w}.prep.${s}`, 'must be a whole number from 1 to 20'); } }
      if (h.dead !== undefined && typeof h.dead !== 'boolean') err(`${w}.dead`, 'must be true or false');
    }
    function heroesFile(file) {
      const defs = defsOf(file), l = list(file.heroes, 'heroes', MAX.heroes); if (!l.length) err('heroes', 'the file holds no heroes');
      l.forEach((h, i) => isObj(h) ? hero(h, `heroes[${i}]`, defs) : err(`heroes[${i}]`, 'must be an object')); return l.filter(isObj).map(h => `${h.name}, ${(C.RACES[h.race] || {}).name || h.race} ${(C.CLASSES[h.cls] || {}).name || h.cls} ${h.lvl}`).join('; ');
    }

    /* ---------- campaigns ---------- */
    function campaignFile(c) {
      if (typeof c.id !== 'string' || !SLUG.test(c.id)) err('id', 'must be lower-case letters, digits and hyphens'); str(c, 'title', 'campaign', MAX.name, true); str(c, 'version', 'campaign', 20); str(c, 'author', 'campaign', MAX.name); str(c, 'blurb', 'campaign', MAX.text);
      const defs = defsOf(c), mods = table(c.modules, 'modules', ID, MAX.modules), maps = table(c.maps, 'maps', ID, MAX.maps), quests = table(c.quests, 'quests', ID, MAX.maps * 2);
      if (!mods.length) err('modules', 'the campaign has no adventures'); const order = list(c.order, 'order', MAX.modules);
      if (order.length !== mods.length || new Set(order).size !== order.length || order.some(id => typeof id !== 'string' || !mods.includes(id))) err('order', 'must list every adventure once');
      const at = (id, x, y) => own(c.maps, id) && typeof (c.maps[id].grid || [])[y] === 'string' ? c.maps[id].grid[y][x] : undefined;
      for (const id of maps) grid(c.maps[id], `maps.${id}`); if (errors.length) return c.title || ''; for (const id of maps) mapBody(id, c.maps[id], `maps.${id}`);
      for (const q of quests) { const Q = c.quests[q], w = `quests.${q}`; str(Q, 'name', w, MAX.name, true); for (const k of ['goal', 'offer', 'done']) str(Q, k, w, MAX.text, true); str(Q, 'lead', w, MAX.text); int(Q, 'gold', w, 0, 1e6, true); int(Q, 'xp', w, 0, 1e7, true); if (Q.needItem !== undefined) { const d = itemRef(Q.needItem, `${w}.needItem`, defs.items); if (d && d.t !== 'q') err(`${w}.needItem`, 'must be a quest item (type q)'); } }
      const used = new Set(); for (const id of mods) module(id, c.modules[id], `modules.${id}`); for (const id of maps) if (!used.has(id)) note(`maps.${id}`, 'is not used by any adventure');
      return `${c.title}: ${mods.length} adventure${mods.length > 1 ? 's' : ''}, ${maps.length} maps, ${quests.length} commissions`;

      function grid(m, w) {
        str(m, 'name', w, MAX.name, true); const g = m.grid; if (!Array.isArray(g) || g.length < 5 || g.length > MAX.side || !g.every(r => typeof r === 'string')) return err(`${w}.grid`, `must be 5 to ${MAX.side} rows of text`);
        if (g[0].length < 5 || g[0].length > MAX.side || g.some(r => r.length !== g[0].length)) return err(`${w}.grid`, `every row must have the same length, 5 to ${MAX.side}`);
        const allowed = ch => m.overland ? (LAND_SOLID + LAND_OPEN).includes(ch) || (/[A-Z]/.test(ch) && own(m.sites || {}, ch)) : (LOCAL_SOLID + LOCAL_OPEN).includes(ch) || /[a-z]/.test(ch), odd = new Set(); g.forEach(r => [...r].forEach(ch => { if (!allowed(ch)) odd.add(ch); })); if (odd.size) err(`${w}.grid`, `unknown squares: ${[...odd].join(' ')}`);
      }
      function dest(a, w) { if (!Array.isArray(a) || typeof a[0] !== 'string' || !isInt(a[1], 0, 99) || !isInt(a[2], 0, 99)) return err(w, 'must be [map id, x, y]'); if (!own(c.maps, a[0])) return err(w, `unknown map "${a[0].slice(0, 40)}"`); if (!open(a[0], a[1], a[2])) err(w, `arrives at ${a[1]},${a[2]} of ${a[0]}, which cannot be stood on`); if (a[3] !== undefined && !isInt(a[3], 0, 3)) err(w, 'the facing must be 0 to 3'); }
      function open(id, x, y) { const ch = at(id, x, y), m = c.maps[id]; return ch !== undefined && (m.overland ? !LAND_SOLID.includes(ch) : !LOCAL_SOLID.includes(ch)); }
      function loot(l, w) { list(l, w, 20).forEach((r, i) => itemRef(r, `${w}[${i}]`, defs.items)); }
      function questRef(q, w) { if (q !== undefined && !(typeof q === 'string' && own(c.quests || {}, q))) err(w, `unknown commission "${String(q).slice(0, 40)}"`); }
      function mapBody(id, m, w) {
        const has = ch => m.grid.some(r => r.includes(ch));
        if (m.start !== undefined && (!isObj(m.start) || !open(id, m.start.x, m.start.y))) err(`${w}.start`, 'is not a square that can be stood on');
        if (m.overland) {
          const sites = table(m.sites, `${w}.sites`, /^[A-SU-Z]$/, 25); if (!sites.some(s => m.sites[s].home)) err(`${w}.sites`, 'none of the places is marked home');
          for (const s of sites) { const S = m.sites[s], p = `${w}.sites.${s}`; if (!has(s)) err(p, 'is not on the map'); str(S, 'name', p, MAX.name, true); str(S, 'text', p, MAX.text); if (S.enter !== undefined) dest(S.enter, `${p}.enter`); questRef(S.needQuest, `${p}.needQuest`); for (const k of ['fight', 'cache']) if (S[k] !== undefined) { if (!isObj(S[k])) { err(`${p}.${k}`, 'must be an object'); continue; } if (k === 'fight') groups(S[k].mons, `${p}.${k}.mons`, defs); loot(S[k].items, `${p}.${k}.items`); questRef(S[k].quest, `${p}.${k}.quest`); int(S[k], 'gold', `${p}.${k}`, 0, 1e6); } }
          for (const g in m.enc || {}) { if (!LAND_OPEN.includes(g)) err(`${w}.enc.${g.slice(0, 9)}`, 'is not a kind of ground'); else list(m.enc[g], `${w}.enc.${g}`, 40).forEach((e, i) => isObj(e) ? (int(e, 'w', `${w}.enc.${g}[${i}]`, 1, 100, true), groups(e.mons, `${w}.enc.${g}[${i}].mons`, defs)) : err(`${w}.enc.${g}[${i}]`, 'must be an object')); } return;
        }
        for (const s in m.locs || {}) { if (!/^[1-9]$/.test(s)) err(`${w}.locs.${s.slice(0, 9)}`, 'must be a door digit 1 to 9'); else { if (!has(s)) err(`${w}.locs.${s}`, 'is not on the map'); if (!SERVICES.includes(m.locs[s])) err(`${w}.locs.${s}`, `must be one of ${SERVICES.join(', ')}`); } }
        for (const ch of '123456789') if (has(ch) && !own(m.locs || {}, ch)) err(`${w}.grid`, `door ${ch} has no entry in locs`); for (const ch of '<>') { if (has(ch) && !own(m.stairs || {}, ch)) err(`${w}.stairs`, `the ${ch} on the map leads nowhere`); if (own(m.stairs || {}, ch)) { if (!has(ch)) err(`${w}.stairs.${ch}`, 'is not on the map'); dest(m.stairs[ch], `${w}.stairs.${ch}`); } }
        if (has('G') && !m.exit) err(`${w}.exit`, 'the gate on the map leads nowhere'); if (m.exit !== undefined) { if (!has('G')) err(`${w}.exit`, 'there is no gate G on the map'); dest(m.exit, `${w}.exit`); }
        if (m.keyItem !== undefined) itemRef(m.keyItem, `${w}.keyItem`, defs.items); for (const k in m.traps || {}) { const p = k.split(',').map(Number); if (!/^\d+,\d+$/.test(k) || !open(id, p[0], p[1])) err(`${w}.traps.${k.slice(0, 12)}`, 'is not a floor square "x,y"'); if (!TRAPS.includes(m.traps[k])) err(`${w}.traps.${k.slice(0, 12)}`, `must be one of ${TRAPS.join(', ')}`); }
        const ev = table(m.ev, `${w}.ev`, /^[a-z]$/, 26); for (const ch of 'abcdefghijklmnopqrstuvwxyz') if (has(ch) && !ev.includes(ch)) err(`${w}.ev`, `the letter ${ch} on the map has no event`);
        for (const l of ev) { const e = m.ev[l], p = `${w}.ev.${l}`; if (!has(l)) err(p, 'is not on the map'); if (!['enc', 'chest', 'text'].includes(e.t)) err(`${p}.t`, 'must be enc, chest or text'); str(e, 'text', p, MAX.text, true); int(e, 'gold', p, 0, 1e6); loot(e.items, `${p}.items`); questRef(e.quest, `${p}.quest`); if (e.t === 'enc') groups(e.mons, `${p}.mons`, defs); if (e.guard !== undefined && !(own(m.ev, String(e.guard)) && m.ev[e.guard].t === 'enc')) err(`${p}.guard`, 'must be the letter of a fight on this map'); if (e.trap !== undefined && !TRAPS.includes(e.trap)) err(`${p}.trap`, `must be one of ${TRAPS.join(', ')}`); }
        if (m.wander !== undefined) { if (!isObj(m.wander) || typeof m.wander.p !== 'number' || !(m.wander.p >= 0 && m.wander.p <= .2)) err(`${w}.wander.p`, 'must be a chance from 0 to 0.2'); else list(m.wander.table, `${w}.wander.table`, 40).forEach((e, i) => isObj(e) ? (int(e, 'w', `${w}.wander.table[${i}]`, 1, 100, true), groups(e.mons, `${w}.wander.table[${i}].mons`, defs)) : err(`${w}.wander.table[${i}]`, 'must be an object')); }
      }
      function module(id, m, w) {
        for (const k of ['code', 'name', 'intro', 'victory', 'lose', 'blurb']) str(m, k, w, MAX.text, true); str(m, 'hint', w, MAX.text); int(m, 'lvl', w, 1, 20, true); int(m, 'diff', w, 1, 4, true); int(m, 'gold', w, 0, 1e6, true);
        if (!Array.isArray(m.levels) || m.levels.length !== 2 || !m.levels.every(n => isInt(n, 1, 20))) err(`${w}.levels`, 'must be [lowest, highest]'); if (m.next !== null && m.next !== undefined && !(typeof m.next === 'string' && mods.includes(m.next))) err(`${w}.next`, 'must be an adventure in this file, or null');
        const mine = list(m.maps, `${w}.maps`, 30); for (const x of mine) { if (typeof x !== 'string' || !own(c.maps, x)) err(`${w}.maps`, `unknown map "${String(x).slice(0, 40)}"`); else used.add(x); }
        const main = list(m.quests, `${w}.quests`, 20), all = main.concat(list(m.side, `${w}.side`, 20)); all.forEach(q => questRef(q, `${w}.quests`)); if (!main.length) err(`${w}.quests`, 'needs at least one main commission'); if (m.final !== main[main.length - 1]) err(`${w}.final`, 'must be the last main commission'); list(m.rumors, `${w}.rumors`, 60).forEach((r, i) => { if (typeof r !== 'string' || r.length > MAX.text) err(`${w}.rumors[${i}]`, 'must be text'); });
        for (const s in m.shops || {}) { if (!SERVICES.includes(s)) err(`${w}.shops.${s.slice(0, 20)}`, 'is not a service'); else loot2(m.shops[s], `${w}.shops.${s}`); }
        if (typeof m.hub !== 'string' || !mine.includes(m.hub) || !own(c.maps, m.hub)) return err(`${w}.hub`, 'must be one of its maps'); const hub = c.maps[m.hub]; if (hub.overland || !hub.safe || !hub.start) err(`${w}.hub`, 'must be a safe local map with a start'); const svc = Object.values(hub.locs || {}); if (!svc.includes('hall')) err(`${w}.hub`, 'has no hall, so commissions cannot be taken'); for (const s of ['inn', 'training']) if (!svc.includes(s)) note(`${w}.hub`, `has no ${s}`);
        if (!errors.length) walk(m, w, all, hub);
      }
      function loot2(l, w) { list(l, w, MAX.list).forEach((r, i) => itemRef(r, `${w}[${i}]`, defs.items)); }
      /* Can the company get from the hub to every commission? Doors open, locks can be picked, secrets can be found. */
      function walk(m, w, all, hub) {
        const seen = new Set(), shy = new Set(), deeds = new Set(), got = new Set(), doors = new Set(), fightsAt = new Map(); let grew = true;
        const roam = secrets => {
          const S = new Set(), q = []; const put = (id, x, y) => { if (!m.maps.includes(id) || !open(id, x, y)) return; const k = `${id}|${x}|${y}`; if (!S.has(k)) { S.add(k); q.push([id, x, y]); } };
          put(m.hub, hub.start.x, hub.start.y);
          while (q.length) {
            const [id, x, y] = q.pop(), M = c.maps[id], ch = at(id, x, y);
            if (M.overland) { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && !(dx && dy && LAND_SOLID.includes(at(id, x + dx, y) || '^') && LAND_SOLID.includes(at(id, x, y + dy) || '^'))) put(id, x + dx, y + dy); const s = (M.sites || {})[ch]; if (s) { if (s.enter && (!s.needQuest || deeds.has(s.needQuest))) put(...s.enter); if (s.home) put(m.hub, hub.start.x, hub.start.y); for (const k of ['fight', 'cache']) if (s[k]) { if (s[k].quest) deeds.add(s[k].quest); (s[k].items || []).forEach(i => got.add(i)); } } continue; }
            if (ch === 'S' && !secrets) continue; if (/[a-z]/.test(ch)) { const e = M.ev[ch]; if (e.quest) deeds.add(e.quest); (e.items || []).forEach(i => got.add(i)); }
            if ('<>'.includes(ch) && M.stairs && M.stairs[ch]) put(...M.stairs[ch]);
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = at(id, x + dx, y + dy); if (n === 'G' && M.exit) put(...M.exit); if (n && /[1-9]/.test(n) && id === m.hub) doors.add(M.locs[n]); put(id, x + dx, y + dy); }
          } return S;
        };
        const settle = secrets => { let n = -1; while (n !== deeds.size) { n = deeds.size; roam(secrets); } }; const ready = q => { const Q = c.quests[q]; return Q.needItem ? got.has(Q.needItem) : deeds.has(q); };
        settle(false); const open_ = new Set(all.filter(ready)); if (!doors.has('hall')) err(`${w}.hub`, 'the hall door cannot be reached from the start'); settle(true);
        for (const q of all) { if (!ready(q)) (m.quests.includes(q) ? err : note)(`quests.${q}`, c.quests[q].needItem ? 'the item it asks for can never be found' : 'nothing the company can reach completes it'); else if (!open_.has(q) && m.quests.includes(q)) note(`quests.${q}`, 'can only be completed by finding a secret door'); }
        const S = roam(true); for (const id of m.maps) if (![...S].some(k => k.startsWith(id + '|'))) note(`maps.${id}`, 'cannot be reached from the hub');
      }
    }

    /* ---------- saves ---------- */
    function saveFile(s) {
      const g = s.game; if (!isObj(g)) { err('game', 'is missing'); return ''; } const defs = defsOf(s), RID = /^(?:[a-z0-9-]{2,40}\/)?[A-Za-z][A-Za-z0-9_]{0,39}$/;
      for (const k of ['module', 'map']) if (typeof g[k] !== 'string' || !RID.test(g[k])) err(`game.${k}`, 'is missing or not a valid id'); int(g, 'x', 'game', 0, 99, true); int(g, 'y', 'game', 0, 99, true); int(g, 'dir', 'game', 0, 3, true); int(g, 'time', 'game', 0, 1e9, true); int(g, 'march', 'game', 0, 1e6); int(g, 'gold', 'game', 0, 1e9, true);
      const roster = list(g.roster, 'game.roster', 60), party = list(g.party, 'game.party', 6); if (!roster.length) err('game.roster', 'is empty'); const ids = new Set(roster.filter(isObj).map(h => h.id)); if (ids.size !== roster.length) err('game.roster', 'every hero needs an id of their own'); if (new Set(party).size !== party.length || party.some(p => !ids.has(p))) err('game.party', 'must list heroes from the roster, each once');
      for (const k of ['flags', 'mods', 'seen', 'quests', 'ground', 'bestiary', 'rumors']) if (g[k] !== undefined && !isObj(g[k])) err(`game.${k}`, 'must be an object'); for (const k of ['done', 'journal']) if (g[k] !== undefined && !Array.isArray(g[k])) err(`game.${k}`, 'must be a list');
      list(s.needs, 'needs', 60).forEach((n, i) => { if (!isObj(n) || typeof n.id !== 'string' || !SLUG.test(n.id) || !/^[0-9a-f]{8}$/.test(String(n.print))) err(`needs[${i}]`, 'must have id, title and print'); });
      list(s.campaigns, 'campaigns', 20).forEach((c, i) => { const r = inspect(JSON.stringify(c)); if (!r.ok || r.kind !== 'campaign') err(`campaigns[${i}]`, r.errors[0] || 'is not a campaign'); });
      const lead = roster.find(h => isObj(h) && h.id === party[0]); return `${lead ? lead.name : 'Nobody'}’s company, day ${Math.floor((g.time || 0) / 1440) + 1}`;
    }
  }
  return { FORMAT, VERSION, TRAITS, BUFFS, SHAPES, SERVICES, inspect, canonical, fingerprint, campaignPrint };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ExchangeCheck;
  if (require.main === module) {
    const fs = require('fs'), files = process.argv.slice(2); let failed = 0;
    if (!files.length) { console.log('usage: node exchange-check.js file.json [more.json …]'); process.exit(2); }
    for (const f of files) { const r = ExchangeCheck.inspect(fs.readFileSync(f, 'utf8')); console.log(`${r.ok ? 'OK    ' : 'REFUSE'} ${f}${r.summary ? '  (' + r.summary + ')' : ''}`); for (const e of r.errors) console.log('   error  ' + e); for (const n of r.notes) console.log('   note   ' + n); if (!r.ok) failed++; }
    process.exit(failed ? 1 : 0);
  }
}
