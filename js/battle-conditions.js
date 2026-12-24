'use strict';
(() => {
  const STATUS_NAMES = [
    'asleep', 'held', 'stunned', 'webbed', 'sick', 'blind', 'slow', 'haste', 'fleeing',
    'silenced', 'bless', 'warded', 'shielded', 'invisible', 'free', 'resist', 'strong', 'mirror', 'stone'
  ];
  const TURN_COST = ['asleep', 'held', 'stunned', 'webbed', 'sick'];
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const key = (x, y) => x + ',' + y;
  const no = why => ({ ok: false, why });

  /* Return a fighter's status object, creating it without replacing other fields. */
  function statusOf(f) {
    if (!f) return {};
    if (!f.status || typeof f.status !== 'object' || Array.isArray(f.status)) f.status = {};
    return f.status;
  }

  /* Test a condition, including the protection supplied by free action. */
  function has(f, name) {
    const value = statusOf(f)[name];
    if (!value) return false;
    if (statusOf(f).free && ['held', 'webbed', 'slow'].includes(name)) return false;
    return true;
  }

  /* Set a round condition; mirror and stone instead store charges. */
  function setStatus(f, name, value = 1) {
    if (!f || (!STATUS_NAMES.includes(name) && name !== 'stable')) return false;
    const s = statusOf(f), ending = value === false || value === null || value === 0;
    if (ending) {
      delete s[name];
      return 0;
    }
    if ((name === 'slow' || ['held', 'webbed'].includes(name)) && s.free) return false;
    const rolled = typeof value === 'string' && /d/i.test(value) ? Rules.roll(value) : value;
    let amount = rolled === true ? 1 : Number(rolled);
    if (amount === Infinity) {
      if (name === 'haste') delete s.slow;
      if (name === 'slow') delete s.haste;
      s[name] = Infinity;
      return Infinity;
    }
    if (!Number.isFinite(amount)) return false;
    if (name === 'haste') delete s.slow;
    if (name === 'slow') delete s.haste;
    amount = name === 'mirror' || name === 'stone' ? Math.max(1, Math.floor(amount)) : Math.max(1, Math.ceil(amount));
    s[name] = amount;
    return amount;
  }

  /* Extend a condition without shortening one already in force. */
  function extendStatus(f, name, value) {
    const current = Number(statusOf(f)[name]) || 0;
    return setStatus(f, name, Math.max(current, value));
  }

  /* End the named conditions on one fighter and return their names. */
  function endStatus(f, names) {
    if (!f) return [];
    const s = statusOf(f), list = names === undefined ? STATUS_NAMES : (Array.isArray(names) ? names : [names]);
    const ended = [];
    for (const name of list) {
      if (Object.prototype.hasOwnProperty.call(s, name)) {
        delete s[name];
        ended.push(name);
      }
    }
    return ended;
  }

  /* End conditions on several fighters, returning one result per fighter. */
  function endConditions(targets, names) {
    const list = Array.isArray(targets) ? targets : [targets];
    return list.filter(Boolean).map(target => ({ id: target.id, ended: endStatus(target, names) }));
  }

  /* True when this fighter loses the whole turn. */
  function blocked(f) {
    if (!f) return true;
    return TURN_COST.some(name => has(f, name));
  }

  /* Explain why a caster cannot cast, or return an ok answer. */
  function castBlock(f) {
    if (!f || !Battle.b || !Battle.active(f)) return no('That fighter cannot cast.');
    if (f.acted) return no('That fighter has already acted.');
    if (blocked(f)) return no('You cannot cast while held, asleep, stunned, webbed or sick.');
    if (statusOf(f).silenced) return no('You are silenced and cannot cast.');
    if (Battle.disturbed(f)) return no('You were hit earlier this round and cannot cast from memory.');
    return { ok: true };
  }

  /* Boolean convenience form of castBlock for battle AI. */
  function canCast(f) {
    return castBlock(f).ok === true;
  }

  /* Apply slow after haste has been calculated for this turn. */
  function turnConditions(f) {
    if (!f) return f;
    const s = statusOf(f);
    if (s.free && s.slow) delete s.slow;
    if (s.haste && s.slow) delete s.haste;
    if (!s.slow || s.free) return f;
    f.steps = Math.floor(num(f.steps) / 2);
    f.swings = Math.floor(num(f.swings) / 2);
    return f;
  }

  /* Spend an image or stone-skin charge instead of taking a physical blow. */
  function absorbBlow(target) {
    if (!target) return null;
    const s = statusOf(target);
    for (const name of ['mirror', 'stone']) {
      const left = Number(s[name]);
      if (left === Infinity) return name;
      if (!Number.isFinite(left) || left <= 0) continue;
      if (left <= 1) delete s[name];
      else s[name] = left - 1;
      return name;
    }
    return null;
  }

  /* Roll a saving throw and retain the roll for spell result messages. */
  function saveRoll(target, index = 4, modifier = 0) {
    const saves = Array.isArray(target && target.saves) ? target.saves : [target && target.saves];
    const need = num(saves[index], 20) + num(modifier);
    const roll = Rules.d(20);
    const saved = roll === 20 || roll > 1 && roll >= need;
    return { roll, need, saved };
  }

  /* Boolean saving-throw helper for spells that only need the outcome. */
  function save(target, index = 4, modifier = 0) {
    return saveRoll(target, index, modifier).saved;
  }

  /* Kill on a failed save, optionally hurting the target when it saves. */
  function killOnSave(target, options = {}) {
    if (typeof options === 'number') options = { index: options };
    if (!options || typeof options !== 'object') options = {};
    if (!target) return { id: null, saved: false, damage: 0, dead: true };
    const rolled = saveRoll(target, num(options.index, 0), num(options.modifier));
    let damage = 0;
    if (!rolled.saved && options.kill !== false) Battle.kill(target);
    else if (rolled.saved && options.damage) {
      damage = Math.max(0, Rules.roll(options.damage));
      Battle.hurt(target, damage);
    }
    return Object.assign({ id: target.id, damage, dead: !!target.dead }, rolled);
  }

  /* Current hit points, used by power words rather than maximum hit points. */
  function hitPoints(f) {
    return num(f && f.hp);
  }

  /* Choose living fighters within an HP band, weakest first by default. */
  function byHp(targets, limit, options = {}) {
    if (typeof options === 'boolean') options = { highest: options };
    if (!options || typeof options !== 'object') options = {};
    if (limit && typeof limit === 'object') {
      options = limit;
      limit = options.max;
    }
    const list = Array.isArray(targets) ? targets.slice() : [];
    const maximum = limit === undefined || limit === null ? Infinity : num(limit, Infinity);
    const minimum = options.min === undefined ? -Infinity : num(options.min, -Infinity);
    const chosen = list.filter(f => Battle.active(f) && hitPoints(f) >= minimum && hitPoints(f) <= maximum);
    if (options.highest || options.weakest === false) chosen.sort((a, b) => hitPoints(b) - hitPoints(a));
    else chosen.sort((a, b) => hitPoints(a) - hitPoints(b));
    return chosen;
  }

  /* Clear venom and optionally leave a delayed poison clock on the hero. */
  function clearPoison(f, delay = 0) {
    if (!f) return false;
    const h = Battle.heroRecord ? Battle.heroRecord(f) : null;
    const had = !!(f.poisoned || f.poison || h && h.poison);
    f.poisoned = false;
    f.poison = null;
    endStatus(f, ['poison', 'poisoned']);
    if (h) {
      if (delay > 0 && typeof G !== 'undefined' && G) h.poison = { at: num(G.time) + num(delay) };
      else h.poison = null;
    }
    return had;
  }

  /* Cure blindness without disturbing other conditions. */
  function cureBlind(f) {
    return endStatus(f, ['blind']);
  }

  /* Remove paralysis, holds, webs and slowing magic. */
  function removePara(f) {
    return endStatus(f, ['held', 'stunned', 'webbed', 'slow', 'paralyzed', 'paralysis']);
  }

  /* Heal's named cures: blindness, disease and poison. */
  function healCures(f) {
    const ended = endStatus(f, ['blind', 'sick', 'poison', 'poisoned']);
    clearPoison(f);
    return ended;
  }

  /* Turn a record with a squares list into one record per square. */
  function expandCloud(entry) {
    if (!entry || Array.isArray(entry) || !Array.isArray(entry.squares)) return [entry];
    const out = [];
    for (const square of entry.squares) {
      if (!Array.isArray(square)) continue;
      const child = Object.assign({}, entry, { x: square[0], y: square[1] });
      delete child.squares;
      out.push(child);
    }
    return out.length ? out : [entry];
  }

  /* Expand multi-square records while leaving ordinary stored values alone. */
  function expandStored(value) {
    if (Array.isArray(value)) {
      const out = [];
      let changed = false;
      for (const entry of value) {
        const expanded = expandCloud(entry);
        if (expanded.length !== 1 || expanded[0] !== entry) changed = true;
        out.push(...expanded);
      }
      return changed ? out : value;
    }
    return value && Array.isArray(value.squares) ? expandCloud(value) : value;
  }

  /* Return every cloud record, accepting array and square-keyed storage. */
  function cloudEntries() {
    const b = Battle.b, source = b && b.clouds, out = [];
    if (!source) return out;
    const add = (entry, x, y) => {
      if (!entry || typeof entry !== 'object') return;
      if (!Number.isInteger(entry.x) && Number.isInteger(x)) entry.x = x;
      if (!Number.isInteger(entry.y) && Number.isInteger(y)) entry.y = y;
      if (Number.isInteger(entry.x) && Number.isInteger(entry.y)) out.push(entry);
    };
    if (Array.isArray(source)) {
      const expanded = expandStored(source);
      if (expanded !== source) source.splice(0, source.length, ...expanded);
      for (const entry of source) {
        if (Array.isArray(entry)) for (const child of entry) add(child);
        else if (entry && Array.isArray(entry.clouds)) {
          for (const child of entry.clouds) add(child, entry.x, entry.y);
        } else add(entry);
      }
      for (const square of Object.keys(source)) {
        if (/^\d+$/.test(square)) continue;
        const parts = square.split(',').map(Number);
        const value = expandStored(source[square]);
        if (value !== source[square]) source[square] = value;
        if (Array.isArray(value)) for (const entry of value) add(entry, parts[0], parts[1]);
        else add(value, parts[0], parts[1]);
      }
    } else if (typeof source === 'object') {
      for (const square of Object.keys(source)) {
        const parts = square.split(',').map(Number);
        const value = expandStored(source[square]);
        if (value !== source[square]) source[square] = value;
        if (Array.isArray(value)) for (const entry of value) add(entry, parts[0], parts[1]);
        else if (value && Array.isArray(value.clouds)) for (const entry of value.clouds) add(entry, parts[0], parts[1]);
        else add(value, parts[0], parts[1]);
      }
    }
    return out;
  }

  /* The spell id stored on a cloud record. */
  function cloudId(cloud) {
    return cloud && (cloud.id || cloud.spell || cloud.cloud || cloud.kind || cloud.name) || 'cloud';
  }

  /* A cloud may store a save as a boolean or as a saving-throw index. */
  function cloudSaveIndex(entry, fallback) {
    if (typeof entry.save === 'number') return entry.save;
    return entry.saveIndex === undefined ? fallback : entry.saveIndex;
  }

  /* Damage dice may be called damage or dice in a cloud record. */
  function cloudDamage(entry, fallback) {
    if (entry.damage !== undefined && entry.damage !== null) return entry.damage;
    return entry.dice || fallback;
  }

  /* Add {id, x, y, rounds, ...} for one square; caster-first calls are accepted. */
  function addCloud(id, x, y, rounds, extra) {
    let caster = null;
    if (id && typeof id === 'object') {
      caster = id;
      id = x;
      x = y;
      y = rounds;
      rounds = arguments.length >= 5 ? arguments[4] : 3;
      extra = arguments.length >= 6 ? arguments[5] : {};
    }
    if (rounds && typeof rounds === 'object') {
      extra = rounds;
      rounds = 3;
    }
    if (rounds === undefined) rounds = 3;
    if (typeof rounds === 'string' && rounds.trim().toLowerCase() === 'infinity') rounds = Infinity;
    if (typeof rounds === 'string' && /d/i.test(rounds)) rounds = Rules.roll(rounds);
    if (!extra || typeof extra !== 'object') extra = {};
    const b = Battle.b;
    if (!b || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= 14 || y >= 10) return null;
    if (!b.clouds || typeof b.clouds !== 'object') b.clouds = [];
    const record = Object.assign({}, extra, { id, x, y });
    record.rounds = rounds === undefined ? 3 : rounds;
    if (caster) {
      record.caster = caster.id || caster;
      if (record.level === undefined) record.level = num(caster.lvl, num(caster.cast && caster.cast.lvl, 1));
    }
    if (Array.isArray(b.clouds)) b.clouds.push(record);
    else {
      const square = key(x, y), old = b.clouds[square];
      if (Array.isArray(old)) old.push(record);
      else if (old) b.clouds[square] = [old, record];
      else b.clouds[square] = record;
    }
    return record;
  }

  /* Caster-first cloud helper for spell implementations. */
  function cloud(f, id, x, y, rounds = 3, extra = {}) {
    return addCloud(f, id, x, y, rounds, extra);
  }

  /* Return the cloud records covering one square. */
  function cloudsAt(x, y) {
    return cloudEntries().filter(entry => entry.x === x && entry.y === y);
  }

  /* Remove a cloud record, or all matching records when given an id and square. */
  function removeCloud(record, x, y) {
    const b = Battle.b, source = b && b.clouds;
    if (!source || !record) return false;
    if (typeof record === 'string') {
      const matches = cloudEntries().filter(entry => cloudId(entry) === record &&
        (x === undefined || entry.x === x && (y === undefined || entry.y === y)));
      let removed = false;
      for (const entry of matches) removed = removeCloud(entry) || removed;
      return removed;
    }
    if (Array.isArray(source)) {
      const index = source.indexOf(record);
      if (index >= 0) {
        source.splice(index, 1);
        return true;
      }
      for (const square of Object.keys(source)) {
        if (/^\d+$/.test(square)) continue;
        const value = source[square];
        if (value === record) {
          delete source[square];
          return true;
        }
        if (Array.isArray(value)) {
          const at = value.indexOf(record);
          if (at >= 0) {
            value.splice(at, 1);
            if (!value.length) delete source[square];
            return true;
          }
        }
      }
      return false;
    }
    for (const square of Object.keys(source)) {
      const value = source[square];
      if (value === record) {
        delete source[square];
        return true;
      }
      if (Array.isArray(value)) {
        const index = value.indexOf(record);
        if (index >= 0) {
          value.splice(index, 1);
          if (!value.length) delete source[square];
          return true;
        }
      }
      if (value && Array.isArray(value.clouds)) {
        const index = value.clouds.indexOf(record);
        if (index >= 0) {
          value.clouds.splice(index, 1);
          return true;
        }
      }
    }
    return false;
  }

  /* End magic on fighters and remove clouds in the same area. */
  function dispel(targets, point, radius = 0) {
    const all = (targets === undefined || targets === null) && !point;
    const list = (Array.isArray(targets) ? targets : [targets]).filter(f => f && f.side);
    const ended = [];
    const reach = radius === Infinity || radius === 'Infinity' ? Infinity : num(radius);
    for (const target of list) ended.push(...endStatus(target));
    const removed = [];
    for (const entry of cloudEntries().slice()) {
      const atTarget = list.some(f => f.x === entry.x && f.y === entry.y);
      const atPoint = point && Math.hypot(entry.x - num(point.x), entry.y - num(point.y)) <= reach + 0.000001;
      if (atTarget || atPoint || all) {
        if (removeCloud(entry)) removed.push(entry);
      }
    }
    return { ok: true, ended, clouds: removed };
  }

  /* Apply one cloud to one occupant; entry.apply(entry, target) may override. */
  function cloudRound(entry, target) {
    if (typeof entry.apply === 'function') return entry.apply(entry, target);
    if (typeof entry.effect === 'function') return entry.effect(entry, target);
    const id = cloudId(entry), level = Math.max(1, num(entry.level, 1));
    const result = { id: target.id, damage: 0, healed: 0, note: '' };
    if (id === 'stinking') {
      const rolled = saveRoll(target, cloudSaveIndex(entry, 0));
      if (!rolled.saved && !statusOf(target).free) extendStatus(target, 'held', 1);
      result.note = rolled.saved ? 'Saved against the stench.' : 'The stench leaves them helpless.';
      result.roll = rolled.roll;
      return result;
    }
    if (id === 'web') {
      if (statusOf(target).free) {
        result.note = 'Free action holds the strands away.';
        return result;
      }
      const rolled = saveRoll(target, cloudSaveIndex(entry, 4));
      if (rolled.saved) {
        endStatus(target, ['webbed']);
        extendStatus(target, 'slow', 2);
        result.note = 'Saved, but slowed escaping.';
      } else {
        extendStatus(target, 'webbed', 2);
        result.note = 'Held fast by the web.';
      }
      result.roll = rolled.roll;
      return result;
    }
    if (id === 'cloudkill') {
      const rolled = saveRoll(target, cloudSaveIndex(entry, 0));
      const weak = hitPoints(target) <= num(entry.threshold, 20);
      if (!rolled.saved && weak) Battle.kill(target);
      else {
        let damage = Math.max(0, Rules.roll(cloudDamage(entry, '4d6')));
        if (rolled.saved) damage = Math.floor(damage / 2);
        Battle.hurt(target, damage);
        result.damage = damage;
      }
      result.note = !rolled.saved && weak ? 'The cloud kills outright.' : 'The cloud burns.';
      result.roll = rolled.roll;
      return result;
    }
    let damage = Math.max(0, Rules.roll(cloudDamage(entry, id === 'bladebarrier' ? '8d8' : Math.min(5, level) + 'd6')));
    const resistant = id === 'incendiary' && !!statusOf(target).resist;
    if (resistant) damage = Math.floor(damage / 2);
    const wantsSave = (entry.save !== undefined && entry.save !== false && entry.save !== null) || id === 'bladebarrier';
    if (wantsSave) {
      const rolled = saveRoll(target, cloudSaveIndex(entry, 4), resistant ? 3 : 0);
      if (rolled.saved) damage = Math.floor(damage / 2);
      result.roll = rolled.roll;
      result.note = rolled.saved ? 'Saved for half harm.' : '';
    }
    Battle.hurt(target, damage);
    result.damage = damage;
    return result;
  }

  /* Act on every occupant of every cloud at the start of a round. */
  function roundConditions() {
    const b = Battle.b, events = [];
    if (!b) return events;
    for (const entry of cloudEntries().slice()) {
      if (b.result) break;
      let old = entry.rounds === undefined ? entry.turns : entry.rounds;
      if (typeof old === 'string' && old.trim().toLowerCase() === 'infinity') old = Infinity;
      if (typeof old === 'string' && /d/i.test(old)) {
        old = Rules.roll(old);
        entry.rounds = old;
      }
      const hasDuration = old !== undefined && old !== null;
      if (hasDuration && old !== Infinity && num(old, 0) <= 0) {
        removeCloud(entry);
        continue;
      }
      const occupants = b.fighters.filter(f => Battle.active(f) && f.x === entry.x && f.y === entry.y);
      for (const target of occupants) {
        if (b.result) break;
        if (!Battle.active(target)) continue;
        events.push(Object.assign({ type: 'cloud', cloud: cloudId(entry), x: entry.x, y: entry.y }, cloudRound(entry, target)));
      }
      if (hasDuration && old !== Infinity) {
        entry.rounds = num(old) - 1;
        if (entry.rounds <= 0) removeCloud(entry);
      }
    }
    Battle.checkEnd();
    return events;
  }

  Object.assign(Battle, {
    STATUS_NAMES: STATUS_NAMES.slice(), statusOf, has, setStatus, extendStatus, endStatus, endConditions, blocked, castBlock, canCast,
    turnConditions, absorbBlow, saveRoll, save, killOnSave, hitPoints, byHp, clearPoison, cureBlind, removePara, healCures,
    cloudEntries, cloudId, addCloud, cloud, cloudsAt, removeCloud, dispel, cloudRound, roundConditions
  });
})();
