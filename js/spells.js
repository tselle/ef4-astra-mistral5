'use strict';
const Spells = (() => {
  const TABLE = {
    magicmissile: { kind: 'harm', element: 'force', save: false },
    burninghands: { kind: 'harm', element: 'fire', save: true },
    fireball: { kind: 'harm', element: 'fire', save: true },
    lightning: { kind: 'harm', element: 'lightning', save: true },
    conecold: { kind: 'harm', element: 'cold', save: true },
    acidarrow: { kind: 'harm', element: 'acid', save: false },
    icestorm: { kind: 'harm', element: 'cold', save: false },
    causelight: { kind: 'harm', element: 'bludgeoning', save: false },
    flamestrike: { kind: 'harm', element: 'fire', save: true },
    curelight: { kind: 'heal', dice: '1d8', cap: true },
    cureserious: { kind: 'heal', dice: '2d8+1', cap: true },
    curecritical: { kind: 'heal', dice: '3d8+3', cap: true },
    aid: { kind: 'heal', dice: '1d8', cap: false },
    sleep: { kind: 'sleep', status: 'asleep', rounds: 20 },
    holdperson: { kind: 'hold', status: 'held', save: -3, sizes: ['S', 'M'] },
    holdpersonc: { kind: 'hold', status: 'held', save: -3, sizes: ['S', 'M'] },
    shield: { kind: 'status', status: 'shielded', rounds: 50 },
    haste: { kind: 'status', status: 'haste', rounds: 5 },
    bless: { kind: 'status', status: 'bless', rounds: 6 },
    prayer: { kind: 'status', status: 'bless', rounds: 9 },
    protevil: { kind: 'status', status: 'warded', rounds: 20 },
    armor: { kind: 'armor' },
    neutralize: { kind: 'neutralize' },
    raisedead: { kind: 'raise', campOnly: true }
  };
  const api = { TABLE };
  const WIDTH = 14, HEIGHT = 10;
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const no = why => ({ ok: false, why });
  const battle = () => typeof Battle !== 'undefined' && Battle ? Battle.b : null;
  const fighters = () => {
    const b = battle();
    return b && Array.isArray(b.fighters) ? b.fighters : [];
  };
  const present = f => !!f && !f.dead && !f.left && num(f.hp, 1) > -10;
  const active = f => present(f) && num(f.hp, 1) > 0;
  const distance = (a, b) => Math.max(Math.abs(num(a.x) - num(b.x)), Math.abs(num(a.y) - num(b.y)));
  const squareDistance = (a, b) => Math.hypot(num(a.x) - num(b.x), num(a.y) - num(b.y));
  const key = (x, y) => x + ',' + y;
  const statusOf = f => {
    if (!f) return {};
    if (!f.status || typeof f.status !== 'object' || Array.isArray(f.status)) f.status = {};
    return f.status;
  };
  /* Use the battle's condition rules when they are available. */
  const blocked = f => {
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.blocked === 'function') return Battle.blocked(f);
    return !!f && ['asleep', 'held', 'stunned', 'webbed', 'sick'].some(name => !!statusOf(f)[name]);
  };
  const disturbed = f => {
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.disturbed === 'function') return Battle.disturbed(f);
    return !!(f && f.disturbed && (!battle() || !f.disturbedRound || f.disturbedRound === battle().round));
  };
  /* Invisible enemies cannot be singled out or caught by a targeted area. */
  const targetable = (f, other) => !!other && !(other.side !== f.side && !!statusOf(other).invisible);
  /* Set a condition through the shared haste/slow and free-action rules. */
  const setStatus = (f, name, value) => {
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.setStatus === 'function') return Battle.setStatus(f, name, value);
    statusOf(f)[name] = value;
    return value;
  };
  const traitsOf = f => {
    if (f && f.traits && typeof f.traits === 'object') return f.traits;
    if (f && f.monster && typeof WORLD !== 'undefined' && WORLD.monsters) {
      const def = WORLD.monsters[f.monster];
      return def && def.traits ? def.traits : {};
    }
    return {};
  };
  const heroOf = f => {
    if (!f) return null;
    if (f.hero && typeof f.hero === 'object') return f.hero;
    if (f.record && typeof f.record === 'object') return f.record;
    if (typeof Game !== 'undefined' && Game && typeof Game.hero === 'function') return Game.hero(f.hero);
    return null;
  };
  let itemContext = null;
  const level = hero => {
    if (itemContext && itemContext.hero === hero) return itemContext.level;
    const n = Math.max(1, num(hero && hero.lvl, 1));
    if (hero && hero.cls === 'P') return Math.max(1, Math.min(9, n - 8));
    return n;
  };
  const casterLevel = f => {
    if (itemContext && itemContext.f === f) return itemContext.level;
    const h = heroOf(f);
    if (h) return level(h);
    if (f && f.cls) return level(f);
    return Math.max(1, num(f && f.cast && f.cast.lvl, num(f && f.lvl, 1)));
  };
  const ready = hero => {
    if (!hero || !hero.mem || typeof hero.mem !== 'object') return [];
    return Object.keys(hero.mem).filter(id => Math.floor(num(hero.mem[id])) > 0);
  };
  /* Choose the fighter's temporary book or its persistent hero memory. */
  const memoryBook = (f, id) => {
    const h = heroOf(f);
    if (h && h.mem && Object.prototype.hasOwnProperty.call(h.mem, id)) return h.mem;
    if (f.mem && typeof f.mem === 'object') return f.mem;
    return h && h.mem ? h.mem : null;
  };
  const copies = (f, id) => {
    if (itemContext && itemContext.f === f && itemContext.id === id) return 1;
    if (!f) return 0;
    if (f.side === 'foe') return Math.floor(num(f.casts && f.casts[id]));
    const book = memoryBook(f, id);
    return Math.floor(num(book && book[id]));
  };
  const useCopy = (f, id) => {
    if (itemContext && itemContext.f === f && itemContext.id === id) return;
    if (f.side === 'foe') {
      if (!f.casts) f.casts = {};
      f.casts[id] = Math.max(0, copies(f, id) - 1);
      return;
    }
    const book = memoryBook(f, id);
    if (book) book[id] = Math.max(0, copies(f, id) - 1);
  };
  const useHeroCopy = (hero, id) => {
    if (!hero.mem) hero.mem = {};
    hero.mem[id] = Math.max(0, Math.floor(num(hero.mem[id])) - 1);
  };

  function definitionOf(ref) {
    try { return typeof item === 'function' ? item(ref) : null; } catch (e) { return null; }
  }

  function spellOf(id) {
    try { return typeof CORE !== 'undefined' && CORE.SPELLS ? CORE.SPELLS[id] || null : null; }
    catch (e) { return null; }
  }

  function chargeCount(ref) {
    const parts = String(ref || '').split('#'), n = Number(parts[1]);
    if (parts.length > 1 && Number.isFinite(n)) return Math.max(0, Math.floor(n));
    const definition = definitionOf(ref);
    return Math.max(0, Math.floor(num(definition && definition.charges)));
  }

  function itemSpells(ref) {
    const definition = definitionOf(ref), ids = [];
    if (!definition) return ids;
    if (definition.t === 'x' && definition.spell && spellOf(definition.spell)) ids.push(definition.spell);
    if (definition.t === 'd' && definition.use && definition.use.k === 'cast') {
      for (const id of Array.isArray(definition.use.spells) ? definition.use.spells : []) {
        if (spellOf(id) && !ids.includes(id)) ids.push(id);
      }
    }
    return ids;
  }

  function scrollClass(hero, spell) {
    return !!hero && !!spell && hero.cls === spell.c;
  }

  function scrollLevel(spell) {
    return Math.max(6, Math.floor(num(spell && spell.l, 1)));
  }

  function itemLevel(definition, spell) {
    if (!definition || !spell) return 0;
    if (definition.t === 'x') return scrollLevel(spell);
    return Math.max(1, Math.floor(num(definition.use && definition.use.lvl, 1)));
  }

  function itemAnswer(hero, ref, id, campOnly = false) {
    const definition = definitionOf(ref), spell = spellOf(id);
    if (!hero || !definition || !spell) return no('That item or spell is not available.');
    if (hero.dead || num(hero.hp, 0) <= -10) return no('This hero is dead.');
    if (!itemSpells(ref).includes(id)) return no('That item does not contain that spell.');
    if (definition.t === 'x') {
      if (!scrollClass(hero, spell, id)) return no('Only a mage or cleric can read that scroll.');
    } else if (definition.t === 'd') {
      if (definition.only && !String(definition.only).includes(hero.cls)) return no('This device is for another class.');
      if (chargeCount(ref) <= 0) return no('The device has no charges left.');
    } else return no('That item cannot cast a spell.');
    if (campOnly && (!spell.camp || definition.t === 'd' && definition.use && definition.use.camp === false)) {
      return no('Only spells with camp can be used outside battle.');
    }
    return { ok: true, definition, spell, level: itemLevel(definition, spell) };
  }

  function itemIndex(hero, ref, index) {
    const pack = hero && Array.isArray(hero.inv) ? hero.inv : null;
    if (!pack) return -1;
    const at = index === undefined || index === null ? pack.indexOf(ref) : Number(index);
    return Number.isInteger(at) && at >= 0 && at < pack.length && pack[at] === ref ? at : -1;
  }

  function consumeItem(hero, ref, index) {
    const at = itemIndex(hero, ref, index), definition = definitionOf(ref);
    if (at < 0 || !definition) return no('Choose the item from the pack again.');
    if (definition.t === 'x') {
      hero.inv.splice(at, 1);
      return { ok: true };
    }
    if (definition.t !== 'd') return no('That item cannot be used.');
    const left = chargeCount(ref) - 1;
    if (left <= 0) hero.inv.splice(at, 1);
    else hero.inv[at] = String(ref).split('#')[0] + '#' + left;
    return { ok: true };
  }

  const itemHero = f => heroOf(f) || (f && (!f.side || Array.isArray(f.inv)) ? f : null);
  const onBoard = (x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT;
  const at = (x, y, side, down) => fighters().find(f => {
    if (f.x !== x || f.y !== y || (side && f.side !== side)) return false;
    return down ? present(f) : active(f);
  }) || null;
  const friends = f => fighters().filter(o => present(o) && o.side === f.side);
  const enemies = f => fighters().filter(o => active(o) && o.side !== f.side);
  const result = (target, damage = 0, healed = 0, note = '') => ({ id: target.id, damage, healed, note });
  const saveNeed = (target, index, modifier = 0) => {
    const saves = Array.isArray(target.saves) ? target.saves : [target.saves];
    return num(saves[index], 20) + modifier;
  };
  const immune = (target, kind) => {
    if (!target || target.side !== 'foe') return false;
    const list = traitsOf(target).immune;
    if (Array.isArray(list)) return list.includes(kind) || (kind === 'hold' && list.includes('hold'));
    return typeof list === 'string' && list.split(/[ ,]+/).includes(kind);
  };
  const resisted = target => {
    const percent = num(traitsOf(target).magicResist);
    return percent > 0 && Rules.d(100) <= percent;
  };
  const saved = (roll, need) => roll === 20 || roll > 1 && roll >= need;
  const hurt = (target, damage) => {
    if (damage <= 0 || !present(target)) return;
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.hurt === 'function') Battle.hurt(target, damage);
    else {
      target.hp = num(target.hp) - damage;
      if (target.side === 'foe' && target.hp <= 0) {
        target.hp = 0;
        target.dead = true;
      } else if (target.side === 'party' && target.hp <= -10) {
        target.hp = -10;
        target.dead = true;
      }
    }
  };
  const heal = (target, amount, cap) => {
    const old = num(target.hp), maximum = num(target.maxhp, old);
    const room = cap ? Math.max(0, maximum - old) : Infinity;
    const healed = Math.max(0, Math.min(amount, room));
    target.hp = old + healed;
    if (target.hp > 0) {
      target.dead = false;
      target.stable = false;
      if (target.status) delete target.status.stable;
    }
    return healed;
  };
  const hitDice = target => {
    if (target && num(target.hd) > 0) return num(target.hd);
    if (target && num(target.lvl) > 0) return num(target.lvl);
    const h = heroOf(target);
    if (h && h.cls && typeof CORE !== 'undefined' && CORE.CLASSES[h.cls]) return num(CORE.CLASSES[h.cls].hd, 1);
    return 1;
  };
  const lineSquares = (f, x, y, length) => {
    const dx = x - f.x, dy = y - f.y, steps = Math.max(Math.abs(dx), Math.abs(dy));
    const out = [], b = battle();
    if (!steps) return out;
    for (let i = 1; i <= length; i++) {
      const px = Math.round(f.x + dx * i / steps), py = Math.round(f.y + dy * i / steps);
      if (!onBoard(px, py)) break;
      if (b && b.blocks && b.blocks[key(px, py)]) break;
      out.push([px, py]);
    }
    return out;
  };
  const inCone = (f, target, x, y, length) => {
    const dx = x - f.x, dy = y - f.y, lengthToPoint = Math.hypot(dx, dy);
    if (!lengthToPoint) return false;
    const vx = target.x - f.x, vy = target.y - f.y, d = Math.hypot(vx, vy);
    if (d <= 0 || d > length) return false;
    const dot = vx * dx + vy * dy;
    if (dot <= 0) return false;
    return Math.abs(vx * dy - vy * dx) <= dot;
  };

  function aim(f, id, x, y) {
    const spell = typeof CORE !== 'undefined' && CORE.SPELLS ? CORE.SPELLS[id] : null;
    const effect = TABLE[id] || {};
    const refused = ['knock', 'raisedead', 'resurrection'].includes(id);
    if (!f || !battle() || !spell || refused || effect.campOnly || ['corpse', 'explore'].includes(spell.tgt)) {
      return no('Not in battle.');
    }
    if (!present(f)) return no('That fighter cannot cast.');
    /* A foes-marked party spell strikes the whole opposing side. */
    if (spell.foes) return { ok: true, on: foesOnField(f) };
    if (spell.tgt === 'self') return { ok: true, on: [f] };
    if (spell.tgt === 'party') return { ok: true, on: friends(f) };
    if (!onBoard(x, y)) return no('Choose a square on the battle board.');
    if (spell.tgt === 'enemy' || spell.tgt === 'ally') {
      const side = spell.tgt === 'enemy' ? (f.side === 'party' ? 'foe' : 'party') : f.side;
      const target = at(x, y, side, spell.tgt === 'ally');
      if (!target) return no(spell.tgt === 'enemy' ? 'Choose a foe on that square.' : 'Choose a friend on that square.');
      if (spell.tgt === 'enemy' && !targetable(f, target)) return no('That fighter is invisible and cannot be aimed at.');
      if (distance(f, target) > num(spell.range)) return no('That target is out of range.');
      if (spell.multi && spell.tgt === 'enemy') {
        if (effect.sizes && !effect.sizes.includes(target.size)) return no('That creature is too large to hold.');
        const candidates = fighters().filter(other => active(other) && other.side !== f.side && targetable(f, other) &&
          distance(f, other) <= num(spell.range) && (!effect.sizes || effect.sizes.includes(other.size)));
        candidates.sort((a, b) => squareDistance(a, target) - squareDistance(b, target) ||
          distance(f, a) - distance(f, b) || String(a.id).localeCompare(String(b.id)));
        const on = [target], limit = Math.max(1, Math.floor(num(spell.multi, 1)));
        for (const other of candidates) {
          if (on.length >= limit) break;
          if (!on.includes(other)) on.push(other);
        }
        return { ok: true, on };
      }
      return { ok: true, on: [target] };
    }
    if (spell.tgt === 'area') {
      if (distance(f, { x, y }) > num(spell.range)) return no('That point is out of range.');
      const radius = num(spell.r), point = { x, y }, squares = [];
      for (let py = 0; py < HEIGHT; py++) {
        for (let px = 0; px < WIDTH; px++) {
          if (squareDistance({ x: px, y: py }, point) <= radius + 0.000001) squares.push([px, py]);
        }
      }
      const on = fighters().filter(o => present(o) && targetable(f, o) && squareDistance(o, point) <= radius + 0.000001);
      return { ok: true, on, squares };
    }
    if (spell.tgt === 'cone' || spell.tgt === 'line') {
      if (x === f.x && y === f.y) return no('Choose a direction for the spell.');
      const length = Math.max(1, Math.floor(num(spell.len, 1)));
      let squares;
      if (spell.tgt === 'line') squares = lineSquares(f, x, y, length);
      else {
        squares = [];
        for (let py = 0; py < HEIGHT; py++) {
          for (let px = 0; px < WIDTH; px++) {
            if ((px !== f.x || py !== f.y) && inCone(f, { x: px, y: py }, x, y, length)) squares.push([px, py]);
          }
        }
      }
      const seen = new Set(squares.map(p => key(p[0], p[1])));
      const on = fighters().filter(o => present(o) && o !== f && targetable(f, o) && seen.has(key(o.x, o.y)));
      return { ok: true, on, squares };
    }
    return no('Not in battle.');
  }

  function damageDice(id, L) {
    if (id === 'magicmissile') {
      const n = Math.min(5, Math.ceil(L / 2));
      return n + 'd4+' + n;
    }
    if (id === 'burninghands') return '1d3+' + Math.min(20, 2 * L);
    if (id === 'fireball' || id === 'lightning') return Math.min(10, L) + 'd6';
    if (id === 'conecold') return L + 'd4+' + L;
    if (id === 'acidarrow') return '2d4';
    if (id === 'icestorm') return '3d10';
    if (id === 'causelight') return '1d8';
    if (id === 'flamestrike') return '6d8';
    return '0';
  }

  function harmOne(target, raw, effect) {
    if (immune(target, effect.element)) return result(target, 0, 0, 'Immune to that harm.');
    if (resisted(target)) return result(target, 0, 0, 'Magic resistance prevented the harm.');
    let damage = raw, note = '';
    const resistant = statusOf(target).resist && ['fire', 'cold'].includes(effect.element);
    if (resistant) damage = Math.floor(damage / 2);
    if (effect.save) {
      const roll = Rules.d(20), modifier = resistant ? 3 : 0;
      if (saved(roll, saveNeed(target, 4, modifier))) {
        damage = Math.floor(damage / 2);
        note = 'Saved for half harm.';
      }
    }
    hurt(target, damage);
    return result(target, damage, 0, note);
  }

  function applyHarm(f, id, targets, effect) {
    const raw = targets.length ? Rules.roll(damageDice(id, casterLevel(f))) : 0;
    return targets.map(target => harmOne(target, raw, effect));
  }

  function applyHeal(targets, effect) {
    const amount = targets.length ? Rules.roll(effect.dice) : 0;
    return targets.map(target => {
      const healed = heal(target, amount, effect.cap);
      if (effect.end && typeof Battle !== 'undefined' && Battle && typeof Battle.endStatus === 'function') {
        Battle.endStatus(target, effect.end);
      }
      if (effect.poison && typeof Battle !== 'undefined' && Battle && typeof Battle.clearPoison === 'function') {
        Battle.clearPoison(target);
      }
      return result(target, 0, healed);
    });
  }

  function applySleep(targets) {
    const pool = targets.length ? Rules.roll('2d4') : 0;
    const ordered = targets.slice().sort((a, b) => hitDice(a) - hitDice(b) || String(a.id).localeCompare(String(b.id)));
    const out = [], remaining = { value: pool };
    for (const target of ordered) {
      if (immune(target, 'sleep')) {
        out.push(result(target, 0, 0, 'Immune to sleep.'));
        continue;
      }
      if (statusOf(target).asleep) {
        out.push(result(target, 0, 0, 'Already asleep.'));
        continue;
      }
      if (resisted(target)) {
        out.push(result(target, 0, 0, 'Magic resistance prevented sleep.'));
        continue;
      }
      const hd = hitDice(target);
      if (hd > remaining.value) {
        out.push(result(target, 0, 0, 'Too many hit dice remain awake.'));
        continue;
      }
      remaining.value -= hd;
      setStatus(target, 'asleep', 20);
      out.push(result(target, 0, 0, 'Asleep.'));
    }
    return out;
  }

  function applyHold(f, targets, effect) {
    const rounds = 2 * casterLevel(f), modifier = targets.length === 1 ? num(effect.save) : 0;
    return targets.map(target => {
      if (effect.sizes && !effect.sizes.includes(target.size)) return result(target, 0, 0, 'That creature is too large to hold.');
      if (immune(target, 'hold')) return result(target, 0, 0, 'Immune to hold.');
      if (statusOf(target).free) return result(target, 0, 0, 'Free action prevents the hold.');
      if (resisted(target)) return result(target, 0, 0, 'Magic resistance prevented the hold.');
      if (effect.save !== false) {
        const roll = Rules.d(20);
        if (saved(roll, saveNeed(target, 0, modifier))) return result(target, 0, 0, 'Saved.');
      }
      setStatus(target, 'held', Math.max(num(statusOf(target).held), rounds));
      return result(target, 0, 0, 'Held.');
    });
  }

  function applyStatus(targets, effect) {
    const rounds = typeof effect.rounds === 'string' && /d/i.test(effect.rounds) ? Rules.roll(effect.rounds) : effect.rounds;
    return targets.map(target => {
      const value = setStatus(target, effect.status, rounds);
      const note = value === false ? 'That condition cannot affect this fighter.' : '';
      return result(target, 0, 0, note);
    });
  }

  function armorAc(target) {
    const h = heroOf(target);
    if (h && typeof Rules !== 'undefined' && typeof Rules.sheet === 'function') return Rules.sheet(h).ac;
    return Math.min(num(target.ac, 10), 6);
  }

  function applyArmor(targets, L) {
    return targets.map(target => {
      const h = heroOf(target), pool = 8 + L;
      if (h) {
        if (!h.fx || typeof h.fx !== 'object') h.fx = {};
        h.fx.armor = pool;
      }
      target.armorPool = pool;
      target.ac = armorAc(target);
      return result(target, 0, 0, 'Armor class ' + target.ac + '.');
    });
  }

  function applyNeutralize(targets, effect = {}) {
    return targets.map(target => {
      const h = heroOf(target), had = !!(target.poisoned || target.poison || h && h.poison);
      if (typeof Battle !== 'undefined' && Battle && typeof Battle.clearPoison === 'function') {
        Battle.clearPoison(target, num(effect.delay));
      }
      else {
        target.poisoned = false;
        target.poison = null;
        if (h) h.poison = null;
        if (target.status) {
          delete target.status.poison;
          delete target.status.poisoned;
        }
      }
      return result(target, 0, 0, had ? 'Poison ended.' : '');
    });
  }

  /* Choose a cloud's duration, including the three-round incendiary cloud. */
  function cloudRounds(id, effect) {
    let rounds = effect.rounds;
    if (rounds === undefined) {
      if (id === 'incendiary') rounds = 3;
      else if (id === 'web' || id === 'bladebarrier') rounds = Infinity;
      else rounds = 3;
    }
    if (typeof rounds === 'string' && /d/i.test(rounds)) rounds = Rules.roll(rounds);
    return rounds;
  }

  /* Add a persistent cloud to every square in the aimed area. */
  function applyCloud(f, id, targets, effect, context) {
    const squares = context && Array.isArray(context.squares) ? context.squares : [];
    const points = squares.length ? squares : targets.map(target => [target.x, target.y]);
    const rounds = cloudRounds(id, effect);
    const extra = Object.assign({}, effect.cloud || {});
    for (const name of ['damage', 'save', 'saveIndex', 'threshold']) {
      if (effect[name] !== undefined) extra[name] = effect[name];
    }
    for (const point of points) {
      if (!onBoard(point[0], point[1]) || typeof Battle === 'undefined' || !Battle || typeof Battle.addCloud !== 'function') continue;
      const record = Battle.addCloud(id, point[0], point[1], rounds, extra);
      if (record) {
        record.caster = f.id;
        record.level = casterLevel(f);
      }
    }
    return targets.map(target => result(target, 0, 0, 'The cloud remains on its squares.'));
  }

  /* Dispel both fighters and clouds in the aimed area. */
  function applyDispel(targets, context, effect) {
    const radius = context && context.spell && context.spell.r !== undefined ? context.spell.r : effect.r;
    const point = context && Number.isInteger(context.x) ? context : null;
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.dispel === 'function') {
      Battle.dispel(targets, point, radius);
    } else if (typeof Battle !== 'undefined' && Battle && typeof Battle.endStatus === 'function') {
      Battle.endStatus(targets[0], effect.end);
    }
    return targets.map(target => result(target, 0, 0, 'Magic ends.'));
  }

  /* Kill on a failed save, or outright when a power word has no save. */
  function applyKill(targets, effect) {
    return targets.map(target => {
      let answer;
      if (effect.save === false || effect.noSave) {
        if (typeof Battle !== 'undefined' && Battle && typeof Battle.kill === 'function') Battle.kill(target);
        else hurt(target, 100000);
        answer = { saved: false, roll: 0, need: 0 };
      } else if (typeof Battle !== 'undefined' && Battle && typeof Battle.killOnSave === 'function') {
        answer = Battle.killOnSave(target, {
          index: effect.saveIndex === undefined ? 0 : effect.saveIndex,
          modifier: num(effect.saveModifier), damage: effect.saveDamage
        });
      } else {
        hurt(target, 100000);
        answer = { saved: false, roll: 0, need: 0 };
      }
      return Object.assign(result(target, answer.damage || 0, 0, answer.saved ? 'Saved.' : 'Killed.'), answer);
    });
  }

  /* Read the HP ceiling used by a power-word effect. */
  function powerLimit(effect) {
    for (const name of ['maxHp', 'hp', 'limit', 'max']) {
      if (effect[name] !== undefined) return effect[name];
    }
    return Infinity;
  }

  /* Power words use current HP and never roll a saving throw. */
  function applyPower(targets, effect) {
    const limit = powerLimit(effect);
    let chosen = targets;
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.byHp === 'function') {
      chosen = Battle.byHp(targets, limit, { highest: !!effect.highest, weakest: effect.weakest });
    } else {
      chosen = targets.filter(target => num(target.hp) <= num(limit, Infinity));
    }
    return chosen.map(target => {
      const damage = effect.damage && !effect.kill ? Rules.roll(effect.damage) : 0;
      if (effect.kill) {
        if (typeof Battle !== 'undefined' && Battle && typeof Battle.kill === 'function') Battle.kill(target);
        else hurt(target, 100000);
      } else if (damage) hurt(target, damage);
      if (effect.status) setStatus(target, effect.status, effect.rounds || 1);
      return result(target, damage, 0, effect.note || 'Power word.');
    });
  }

  /* Apply a named cure without requiring a spell-specific helper. */
  function applyCure(targets, effect) {
    return targets.map(target => {
      const ended = typeof Battle !== 'undefined' && Battle && typeof Battle.endStatus === 'function' ?
        Battle.endStatus(target, effect.end || effect.conditions || []) : [];
      if (effect.poison && typeof Battle !== 'undefined' && Battle && typeof Battle.clearPoison === 'function') {
        Battle.clearPoison(target, num(effect.delay));
      }
      return result(target, 0, 0, ended.length ? 'Condition ended.' : '');
    });
  }

  function apply(f, id, targets, context) {
    const effect = TABLE[id], L = casterLevel(f);
    if (!effect) return targets.map(target => result(target, 0, 0, 'Not in battle.'));
    if (typeof effect.apply === 'function') return effect.apply(f, id, targets, effect, context);
    if (effect.kind === 'harm') return applyHarm(f, id, targets, effect);
    if (effect.kind === 'heal') return applyHeal(targets, effect);
    if (effect.kind === 'sleep') return applySleep(targets);
    if (effect.kind === 'hold') return applyHold(f, targets, effect);
    if (effect.kind === 'status') return applyStatus(targets, effect);
    if (effect.kind === 'armor') return applyArmor(targets, L);
    if (effect.kind === 'neutralize') return applyNeutralize(targets, effect);
    if (effect.kind === 'cloud') return applyCloud(f, id, targets, effect, context);
    if (effect.kind === 'dispel') return applyDispel(targets, context, effect);
    if (effect.kind === 'kill' || effect.killOnSave) return applyKill(targets, effect);
    if (effect.kind === 'power') return applyPower(targets, effect);
    if (effect.kind === 'cure' || effect.end || effect.conditions) return applyCure(targets, effect);
    return targets.map(target => result(target, 0, 0, 'Nothing happens.'));
  }

  function cast(f, id, x, y) {
    const spell = typeof CORE !== 'undefined' && CORE.SPELLS ? CORE.SPELLS[id] : null;
    const effect = TABLE[id], refused = ['knock', 'raisedead', 'resurrection'].includes(id);
    if (!spell || !effect || refused || effect.campOnly || ['corpse', 'explore'].includes(spell.tgt)) return no('Not in battle.');
    if (!f || !battle() || !active(f)) return no('That fighter cannot cast.');
    if (blocked(f)) return no('You cannot cast while held, asleep, stunned, webbed or sick.');
    if (statusOf(f).silenced) return no('You are silenced and cannot cast.');
    if (disturbed(f)) return no('You were hit earlier this round and cannot cast from memory.');
    if (f.acted) return no('That fighter has already acted.');
    if (copies(f, id) <= 0) return no('No copy of that spell is ready.');
    const aimed = aim(f, id, x, y);
    if (!aimed.ok) return aimed;
    useCopy(f, id);
    f.acted = true;
    f.steps = f.swings = f.shots = 0;
    delete statusOf(f).invisible;
    const context = Object.assign({ x, y, spell }, aimed);
    return { ok: true, on: apply(f, id, aimed.on, context) };
  }

  function castItem(f, ref, id, x, y, index) {
    const hero = itemHero(f), answer = itemAnswer(hero, ref, id, false), at = itemIndex(hero, ref, index);
    if (!answer.ok) return answer;
    if (at < 0 || !battle() || !f || f.side !== 'party') return no('That item cannot be used in battle.');
    const previous = itemContext;
    itemContext = { f, id, level: answer.level };
    let result = null;
    try { result = cast(f, id, x, y); }
    catch (e) { result = no('That spell could not be cast.'); }
    finally { itemContext = previous; }
    if (!result || !result.ok) return result || no('That spell could not be cast.');
    const spent = consumeItem(hero, ref, at);
    if (!spent.ok) return spent;
    result.item = ref;
    result.level = answer.level;
    return result;
  }

  function pathHasFriend(f, target) {
    const length = Math.max(1, distance(f, target));
    const squares = lineSquares(f, target.x, target.y, length), seen = new Set(squares.map(p => key(p[0], p[1])));
    return fighters().some(o => present(o) && o !== f && o !== target && o.side === f.side && seen.has(key(o.x, o.y)));
  }

  function usefulHarmTarget(f, target, effect) {
    if (!active(target) || target.side === f.side || !targetable(f, target)) return false;
    if (effect.kind === 'hold') {
      if ((effect.sizes && !effect.sizes.includes(target.size)) || immune(target, 'hold')) return false;
    } else if (immune(target, effect.element)) return false;
    if (effect.kind === 'power' && hitPoints(target) > num(powerLimit(effect), Infinity)) return false;
    return !pathHasFriend(f, target);
  }

  function choosePoint(f, id, effect) {
    const spell = CORE.SPELLS[id], targets = enemies(f), candidates = [];
    if (spell.foes) return { x: f.x, y: f.y };
    if (spell.tgt === 'enemy') {
      for (const target of targets) {
        if (!usefulHarmTarget(f, target, effect)) continue;
        const aimed = aim(f, id, target.x, target.y);
        if (aimed.ok && aimed.on.some(o => o.side !== f.side)) {
          candidates.push({ x: target.x, y: target.y, score: -distance(f, target) });
        }
      }
      candidates.sort((a, b) => b.score - a.score || a.y - b.y || a.x - b.x);
      return candidates[0] || null;
    }
    if (!['area', 'cone', 'line'].includes(spell.tgt)) return null;
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < WIDTH; x++) {
        const aimed = aim(f, id, x, y);
        if (!aimed.ok || !aimed.on.length) continue;
        const hostile = aimed.on.filter(o => active(o) && o.side !== f.side);
        const friendly = aimed.on.filter(o => present(o) && o.side === f.side);
        if (!hostile.length || friendly.length) continue;
        const usable = hostile.filter(o => {
          if (effect.kind === 'hold') return (!effect.sizes || effect.sizes.includes(o.size)) && !immune(o, 'hold');
          if (effect.kind === 'power' && hitPoints(o) > num(powerLimit(effect), Infinity)) return false;
          return !immune(o, effect.element);
        });
        if (!usable.length) continue;
        const nearest = Math.min(...usable.map(o => distance(f, o)));
        candidates.push({ x, y, score: usable.length * 100 - nearest });
      }
    }
    candidates.sort((a, b) => b.score - a.score || a.y - b.y || a.x - b.x);
    return candidates[0] || null;
  }

  function chooseHeal(f, id) {
    const targets = friends(f).filter(o => num(o.hp) < num(o.maxhp) && present(o));
    targets.sort((a, b) => {
      const ar = num(a.hp) / Math.max(1, num(a.maxhp)), br = num(b.hp) / Math.max(1, num(b.maxhp));
      return ar - br || distance(f, a) - distance(f, b);
    });
    for (const target of targets) {
      const aimed = aim(f, id, target.x, target.y);
      if (aimed.ok && aimed.on.includes(target)) return { x: target.x, y: target.y };
    }
    return null;
  }

  function foe(f) {
    if (!battle() || battle().result || !f || f.side !== 'foe' || !active(f) || f.acted || blocked(f)) return null;
    if (statusOf(f).silenced || disturbed(f)) return null;
    if (!f.casts || typeof f.casts !== 'object') f.casts = Object.assign({}, f.cast && f.cast.list ? f.cast.list : {});
    const ids = Object.keys(f.casts).filter(id => Math.floor(num(f.casts[id])) > 0 && TABLE[id]);
    const eligible = id => ['harm', 'hold', 'heal', 'cloud', 'dispel', 'kill', 'power'].includes(TABLE[id].kind);
    for (const id of ids.filter(eligible).filter(id => TABLE[id].kind === 'heal')) {
      const point = chooseHeal(f, id);
      if (!point) continue;
      const answer = cast(f, id, point.x, point.y);
      if (answer.ok) return { type: 'cast', id: f.id, spell: id, on: answer.on };
    }
    for (const id of ids.filter(eligible).filter(id => TABLE[id].kind !== 'heal')) {
      const point = choosePoint(f, id, TABLE[id]);
      if (!point) continue;
      const answer = cast(f, id, point.x, point.y);
      if (answer.ok) return { type: 'cast', id: f.id, spell: id, on: answer.on };
    }
    return null;
  }

  function camp(hero, id, target) {
    const spell = typeof CORE !== 'undefined' && CORE.SPELLS ? CORE.SPELLS[id] : null;
    const effect = TABLE[id];
    if (!spell || !effect) return no('Not in camp.');
    if (!spell.camp) return no('Not in camp.');
    if (!hero || !target || Math.floor(num(hero.mem && hero.mem[id])) <= 0) return no('No copy of that spell is ready.');
    const dead = !!target.dead || num(target.hp, 0) <= -10;
    const raising = id === 'raisedead' || id === 'resurrection' || effect.kind === 'raise' || effect.kind === 'resurrect';
    if (raising) {
      if (!dead) return no('Choose a dead companion.');
    } else if (dead) return no('Choose a living companion.');
    if (!raising && !['heal', 'armor', 'neutralize', 'cure'].includes(effect.kind)) return no('Not in camp.');
    useHeroCopy(hero, id);
    if (id === 'resurrection' || effect.kind === 'resurrect') {
      target.hp = Math.max(1, num(target.maxhp, 1));
      target.dead = false;
      target.stable = false;
      if (target.status) delete target.status.stable;
      return { ok: true, on: [result(target, 0, target.hp, 'Restored to full health.')] };
    }
    if (id === 'raisedead' || effect.kind === 'raise') {
      target.hp = 1;
      target.dead = false;
      target.stable = false;
      target.con = num(target.con, 10) - 1;
      if (target.status) delete target.status.stable;
      return { ok: true, on: [result(target, 0, 1, 'Raised.')] };
    }
    if (effect.kind === 'heal') {
      const amount = Rules.roll(effect.dice);
      const healed = heal(target, amount, effect.cap);
      if (effect.end && typeof Battle !== 'undefined' && Battle && typeof Battle.endStatus === 'function') {
        Battle.endStatus(target, effect.end);
      }
      if (effect.poison && typeof Battle !== 'undefined' && Battle && typeof Battle.clearPoison === 'function') {
        Battle.clearPoison(target);
      }
      return { ok: true, on: [result(target, 0, healed)] };
    }
    if (effect.kind === 'armor') {
      if (!target.fx || typeof target.fx !== 'object') target.fx = {};
      target.fx.armor = 8 + level(hero);
      const ac = typeof Rules !== 'undefined' && typeof Rules.sheet === 'function' ? Rules.sheet(target).ac : null;
      if (ac !== null && target.ac !== undefined) target.ac = ac;
      return { ok: true, on: [result(target, 0, 0, ac === null ? 'Armor ready.' : 'Armor class ' + ac + '.')] };
    }
    if (effect.kind === 'neutralize') {
      const h = heroOf(target), had = !!(target.poison || target.poisoned || h && h.poison);
      if (typeof Battle !== 'undefined' && Battle && typeof Battle.clearPoison === 'function') {
        Battle.clearPoison(target, num(effect.delay));
      } else {
        target.poison = null;
        target.poisoned = false;
      }
      return { ok: true, on: [result(target, 0, 0, had ? 'Poison ended.' : '')] };
    }
    if (effect.kind === 'cure') return { ok: true, on: applyCure([target], effect) };
    return no('Not in camp.');
  }

  function campItem(hero, ref, id, target, index) {
    const answer = itemAnswer(hero, ref, id, true), at = itemIndex(hero, ref, index);
    if (!answer.ok) return answer;
    if (at < 0 || !target) return no('Choose a companion for the spell.');
    const caster = Object.assign({}, hero, {
      lvl: answer.level, mem: Object.assign({}, hero.mem || {}, { [id]: 1 })
    });
    const previous = itemContext;
    itemContext = { hero: caster, level: answer.level };
    let result = null;
    try { result = api.camp(caster, id, target); }
    catch (e) { result = no('That spell could not be cast.'); }
    finally { itemContext = previous; }
    if (!result || !result.ok) return result || no('That spell could not be cast.');
    const spent = consumeItem(hero, ref, at);
    if (!spent.ok) return spent;
    result.item = ref;
    result.level = answer.level;
    return result;
  }

  /* Open a locked door from the exploration UI, spending one prepared copy. */
  function knock(hero, x, y) {
    if (battle() && !battle().result) return no('Knock is only used at a locked door outside battle.');
    const record = heroOf(hero) || hero;
    if (!record || Math.floor(num(record.mem && record.mem.knock)) <= 0) return no('No copy of that spell is ready.');
    if (typeof World === 'undefined' || !World || typeof World.at !== 'function' || World.at(x, y) !== 'L') {
      return no('There is no locked door there.');
    }
    if (typeof G === 'undefined' || !G) return no('There is no journey to open the door in.');
    if (!G.mods) G.mods = {};
    if (!G.mods[G.map]) G.mods[G.map] = {};
    G.mods[G.map][x + ',' + y] = 'D';
    G.time += 1;
    useHeroCopy(record, 'knock');
    return { ok: true, text: 'The door opens.' };
  }

  /* Roll a spell saving throw and return its detailed result. */
  function saveRoll(target, index = 4, modifier = 0) {
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.saveRoll === 'function') {
      return Battle.saveRoll(target, index, modifier);
    }
    const roll = Rules.d(20), need = saveNeed(target, index, modifier);
    return { roll, need, saved: saved(roll, need) };
  }

  /* Boolean spell saving throw shared by all spell effects. */
  function save(target, index = 4, modifier = 0) {
    return saveRoll(target, index, modifier).saved;
  }

  /* Kill on a failed save, with optional harm on a successful save. */
  function killOnSave(target, options = {}) {
    if (typeof options === 'number') options = { index: options };
    if (!options || typeof options !== 'object') options = {};
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.killOnSave === 'function') {
      return Battle.killOnSave(target, options);
    }
    const rolled = saveRoll(target, num(options.index, 0), num(options.modifier));
    let damage = 0;
    if (!rolled.saved) hurt(target, 100000);
    else if (options.damage) {
      damage = Rules.roll(options.damage);
      hurt(target, damage);
    }
    return Object.assign({ id: target && target.id, damage, dead: !!(target && target.dead) }, rolled);
  }

  /* Choose targets by current hit points, never by maximum hit points. */
  function byHp(targets, limit, options = {}) {
    if (typeof options === 'boolean') options = { highest: options };
    if (!options || typeof options !== 'object') options = {};
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.byHp === 'function') {
      return Battle.byHp(targets, limit, options);
    }
    if (limit && typeof limit === 'object') {
      options = limit;
      limit = options.max;
    }
    const list = (Array.isArray(targets) ? targets : []).filter(target => active(target));
    const maximum = limit === undefined || limit === null ? Infinity : num(limit, Infinity);
    const minimum = options.min === undefined ? -Infinity : num(options.min, -Infinity);
    const chosen = list.filter(target => hitPoints(target) >= minimum && hitPoints(target) <= maximum);
    if (options.highest || options.weakest === false) chosen.sort((a, b) => hitPoints(b) - hitPoints(a));
    else chosen.sort((a, b) => hitPoints(a) - hitPoints(b));
    return chosen;
  }

  /* End named conditions on one fighter. */
  function endStatus(target, names) {
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.endStatus === 'function') {
      return Battle.endStatus(target, names);
    }
    const ended = [], list = names === undefined ? Object.keys(statusOf(target)) : (Array.isArray(names) ? names : [names]);
    for (const name of list) {
      if (statusOf(target)[name]) {
        delete statusOf(target)[name];
        ended.push(name);
      }
    }
    return ended;
  }

  /* End named conditions on several fighters. */
  function endConditions(targets, names) {
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.endConditions === 'function') {
      return Battle.endConditions(targets, names);
    }
    return (Array.isArray(targets) ? targets : [targets]).filter(Boolean).map(target => {
      return { id: target.id, ended: endStatus(target, names) };
    });
  }

  /* Clear poison and update the persistent hero record when there is one. */
  function clearPoison(target, delay = 0) {
    if (!target) return false;
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.clearPoison === 'function') {
      return Battle.clearPoison(target, delay);
    }
    const h = heroOf(target), had = !!(target.poisoned || target.poison || h && h.poison);
    target.poisoned = false;
    target.poison = null;
    if (h) h.poison = delay > 0 && typeof G !== 'undefined' && G ? { at: num(G.time) + num(delay) } : null;
    endStatus(target, ['poison', 'poisoned']);
    return had;
  }

  /* Cure blindness. */
  function cureBlind(target) {
    return endStatus(target, ['blind']);
  }

  /* Remove holds, paralysis, webs and slow. */
  function removePara(target) {
    return endStatus(target, ['held', 'stunned', 'webbed', 'slow', 'paralyzed', 'paralysis']);
  }

  /* Apply heal's blindness, disease and poison cures. */
  function healCures(target) {
    const ended = endStatus(target, ['blind', 'sick', 'poison', 'poisoned']);
    clearPoison(target);
    return ended;
  }

  /* Current hit points for power-word targeting. */
  function hitPoints(target) {
    return num(target && target.hp);
  }

  /* Add a persistent cloud through the battle rules. */
  function addCloud(id, x, y, rounds = 3, extra = {}) {
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.addCloud === 'function') {
      return Battle.addCloud(id, x, y, rounds, extra);
    }
    return null;
  }

  /* Return the cloud records covering one square. */
  function cloudsAt(x, y) {
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.cloudsAt === 'function') {
      return Battle.cloudsAt(x, y);
    }
    return [];
  }

  /* Remove one cloud record or all clouds matching an id and square. */
  function removeCloud(record, x, y) {
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.removeCloud === 'function') {
      return Battle.removeCloud(record, x, y);
    }
    return false;
  }

  /* Caster-first form of addCloud for spell implementations. */
  function cloud(f, id, x, y, rounds = 3, extra = {}) {
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.cloud === 'function') {
      return Battle.cloud(f, id, x, y, rounds, extra);
    }
    return null;
  }

  /* End conditions and clouds in a dispel area. */
  function dispel(targets, point, radius = 0) {
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.dispel === 'function') {
      return Battle.dispel(targets, point, radius);
    }
    return { ok: true, ended: endConditions(targets), clouds: [] };
  }

  /* Every living opponent, used by foes-marked spells such as holy word. */
  function foesOnField(f) {
    if (!f) return [];
    return fighters().filter(other => active(other) && other.side !== f.side);
  }

  Object.assign(api, {
    level, ready, aim, cast, foe, camp, knock, useKnock: knock, apply,
    applyCloud, cloudRounds, applyDispel, applyKill, applyPower, applyCure, powerLimit,
    save, saveRoll, saveNeed, killOnSave, byHp, hitPoints, endStatus, endConditions, clearPoison,
    cureBlind, removePara, healCures, addCloud, cloudsAt, removeCloud, cloud, dispel, foesOnField, setStatus, statusOf,
    hurt, heal, result, copies, useCopy, useHeroCopy, casterLevel, hitDice, lineSquares, inCone, immune, resisted,
    itemSpells, itemAnswer, itemLevel, scrollLevel, consumeItem, castItem, campItem
  });
  return api;
})();
