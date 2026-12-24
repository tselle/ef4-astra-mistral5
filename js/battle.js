'use strict';
const Battle = (() => {
  const WIDTH = 14, HEIGHT = 10;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const api = { b: null };
  const conditionPairs = new WeakMap();
  let monsterSerial = 0;

  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const key = (x, y) => x + ',' + y;
  const status = f => {
    if (!f.status || typeof f.status !== 'object' || Array.isArray(f.status)) f.status = {};
    return f.status;
  };
  const active = f => !!f && !f.dead && !f.left && num(f.hp) > 0;
  const present = f => !!f && !f.dead && !f.left;
  /* These five conditions consume the whole turn rather than just one action. */
  const turnCost = f => !!f && ['asleep', 'held', 'stunned', 'webbed', 'sick'].some(name => {
    return !!status(f)[name] && !(status(f).free && (name === 'held' || name === 'webbed'));
  });
  /* A hit during this round interrupts casting until the next round. */
  const disturbed = f => !!(f && f.disturbed && (!api.b || !f.disturbedRound || f.disturbedRound === api.b.round));
  const distance = (a, b) => Math.max(Math.abs(num(a.x) - num(b.x)), Math.abs(num(a.y) - num(b.y)));
  const no = why => ({ ok: false, why });
  const copy = value => {
    if (Array.isArray(value)) return value.map(copy);
    if (value && typeof value === 'object') {
      const out = {};
      for (const k of Object.keys(value)) out[k] = copy(value[k]);
      return out;
    }
    return value;
  };

  function heroRecord(f) {
    if (!f || !f.hero) return null;
    if (typeof f.hero === 'object') return f.hero;
    if (typeof Game === 'undefined' || !Game.hero) return null;
    return Game.hero(f.hero);
  }

  function traits(f) {
    if (f && f.traits && typeof f.traits === 'object') return f.traits;
    const def = f && f.monster && typeof WORLD !== 'undefined' ? WORLD.monsters[f.monster] : null;
    return def && def.traits ? def.traits : {};
  }

  function tags(f) {
    if (f && Array.isArray(f.tags)) return f.tags;
    const def = f && f.monster && typeof WORLD !== 'undefined' ? WORLD.monsters[f.monster] : null;
    return def && Array.isArray(def.tags) ? def.tags : [];
  }

  function missileInfo(f) {
    if (!f) return null;
    if (f.missile) return f.missile;
    if (!f.ranged) return null;
    const r = f.ranged;
    return {
      hit: num(r.hit), dmg: 0, dice: [r.dmg || '1d2', r.dmg || '1d2'],
      attacks: 2 * num(r.rof, 1), range: (r.range || [0, 0, 0]).map(v => num(v) * 3), monster: true
    };
  }

  function missileRange(f) {
    const m = missileInfo(f);
    return m && Array.isArray(m.range) ? m.range : [0, 0, 0];
  }

  function perTwoRounds(n) {
    const attacks = Math.max(0, Math.floor(num(n)));
    const extra = api.b && api.b.round % 2 === 0 && attacks % 2 === 1 ? 1 : 0;
    return Math.floor(attacks / 2) + extra;
  }

  /* Resolve a directly assigned haste/slow pair in favour of the newer one. */
  function resolveConditionPair(f) {
    const s = status(f), old = conditionPairs.get(f) || {};
    if (s.haste && s.slow) {
      const hasteNew = !old.haste, slowNew = !old.slow;
      if (hasteNew && !slowNew) delete s.slow;
      else delete s.haste;
    }
    if (s.free) delete s.slow;
    else if (s.slow) delete s.haste;
    conditionPairs.set(f, { haste: !!s.haste, slow: !!s.slow });
  }

  function startTurn(f) {
    resolveConditionPair(f);
    let steps = 2 * Math.ceil(num(f.move, 6) / 2);
    let swings, shots;
    if (f.side === 'party') {
      swings = perTwoRounds(f.attacks);
      const missile = missileInfo(f);
      shots = missile ? perTwoRounds(missile.attacks) : 0;
    } else {
      swings = Array.isArray(f.atk) ? f.atk.length : 1;
      shots = f.ranged ? Math.max(0, Math.round(num(f.ranged.rof, 1))) : 0;
    }
    if (status(f).haste) {
      steps *= 2;
      swings *= 2;
      shots *= 2;
    }
    f.steps = steps;
    f.swings = swings;
    f.shots = shots;
    f.acted = false;
    f.swingUsed = 0;
    if (typeof api.turnConditions === 'function') api.turnConditions(f);
  }

  function monsterSaves(hd) {
    if (num(hd) < 1) return [0, 0, 0, 0, 0];
    const level = Math.floor(num(hd)), rows = CORE.SAVES.war;
    const row = rows.find(entry => entry[0] >= level) || rows[rows.length - 1];
    return row[1].slice();
  }

  function makeHero(h, index) {
    const s = Rules.sheet(h), eq = h.eq || {}, weapon = item(eq.melee);
    const missile = s.missile ? copy(s.missile) : null;
    return {
      id: h.id || 'party-' + index, name: h.name || 'Hero', side: 'party', hero: h.id,
      hp: num(h.hp, h.maxhp), maxhp: num(h.maxhp, h.hp), ac: s.ac, thac0: s.thac0,
      hit: s.hit, dmg: s.dmg, dice: s.dice.slice(), missile, attacks: s.attacks,
      move: s.move, saves: s.saves.slice(), size: 'M', x: index < 3 ? 3 : 1,
      y: [2, 5, 8][index % 3], status: {}, dead: false, left: false,
      steps: 0, swings: 0, shots: 0, acted: false, lvl: num(h.lvl, 1), cls: h.cls,
      foe: h.foe || null, eq, weaponRef: eq.melee || null, missileRef: eq.missile || null,
      speed: num(weapon && weapon.speed, 1), stable: false, poisoned: !!h.poison
    };
  }

  function makeMonster(id, def, number, total) {
    const hp = Math.max(1, Rules.roll(def.hp)), atk = Array.isArray(def.atk) ? def.atk.slice() : ['1d2'];
    const ranged = def.ranged ? copy(def.ranged) : null;
    let missile = null;
    if (ranged) {
      missile = {
        hit: num(ranged.hit), dmg: 0, dice: [ranged.dmg || '1d2', ranged.dmg || '1d2'],
        attacks: 2 * num(ranged.rof, 1), range: (ranged.range || [0, 0, 0]).map(v => num(v) * 3), monster: true
      };
    }
    monsterSerial += 1;
    return {
      id: id + ':' + monsterSerial, name: total > 1 ? def.name + ' ' + number : def.name,
      side: 'foe', monster: id, hp, maxhp: hp, ac: num(def.ac), thac0: num(def.thac0, 20),
      hit: 0, dmg: 0, dice: ['1d2', '1d2'], missile, attacks: atk.length,
      move: num(def.mv), saves: monsterSaves(def.hd), size: def.size || 'M', x: 9, y: 0,
      status: {}, dead: false, left: false, steps: 0, swings: 0, shots: 0, acted: false,
      atk, ranged, cast: def.cast ? copy(def.cast) : null,
      casts: def.cast && def.cast.list ? Object.assign({}, def.cast.list) : {},
      traits: copy(def.traits || {}), tags: Array.isArray(def.tags) ? def.tags.slice() : [],
      ml: num(def.ml, 20), leader: !!def.leader, hd: num(def.hd), xp: num(def.xp),
      gold: def.gold === undefined ? '0' : def.gold, stable: false, poisoned: false
    };
  }

  function placeMonsters() {
    const b = api.b, used = new Set(b.fighters.map(f => key(f.x, f.y)));
    const rows = [2, 5, 8, 0, 1, 3, 4, 6, 7, 9], placed = [];
    for (const f of b.fighters) {
      if (f.side !== 'foe') continue;
      const back = !!(f.ranged || f.cast), preferred = back ? [11, 12] : [9, 10], candidates = [];
      for (const x of preferred) for (const y of rows) if (!used.has(key(x, y))) candidates.push([x, y]);
      if (!candidates.length) {
        for (let x = 9; x < WIDTH; x++) for (let y = 0; y < HEIGHT; y++) if (!used.has(key(x, y))) candidates.push([x, y]);
      }
      if (!candidates.length) {
        for (let x = 0; x < WIDTH; x++) for (let y = 0; y < HEIGHT; y++) if (!used.has(key(x, y))) candidates.push([x, y]);
      }
      if (!candidates.length) continue;
      const spot = candidates[0];
      f.x = spot[0];
      f.y = spot[1];
      used.add(key(f.x, f.y));
      placed.push(f);
    }
    b.fighters = b.fighters.filter(f => f.side === 'party' || placed.includes(f));
  }

  function makeObstacles() {
    const blocks = {}, rows = [];
    for (let attempt = 0; attempt < 80 && Object.keys(blocks).length < 6; attempt++) {
      const x = 5 + Rules.d(3), y = Rules.d(10) - 1;
      if (rows.some(row => Math.abs(row - y) <= 1)) continue;
      blocks[key(x, y)] = 1;
      rows.push(y);
    }
    /* A constant dice source must not leave the arena completely empty. */
    const fallback = [[6, 0], [8, 2], [7, 4], [6, 6], [8, 8]];
    for (const spot of fallback) {
      if (Object.keys(blocks).length >= 6) break;
      if (rows.some(row => Math.abs(row - spot[1]) <= 1)) continue;
      if (!own(blocks, key(spot[0], spot[1]))) {
        blocks[key(spot[0], spot[1])] = 1;
        rows.push(spot[1]);
      }
    }
    return blocks;
  }

  function surprisedSide() {
    const b = api.b;
    if (!b || b.round !== 1 || !b.surprise) return null;
    return b.surprise === 'party' ? 'foe' : 'party';
  }

  function initiative(f) {
    if (f.side === 'party') return num(f.speed, 1);
    return { S: 3, M: 3, L: 6, H: 9, G: 12 }[f.size] || 3;
  }

  function checkEnd() {
    const b = api.b;
    if (!b || b.result) return b && b.result;
    const foes = b.fighters.filter(f => f.side === 'foe'), heroes = b.fighters.filter(f => f.side === 'party');
    if (!foes.some(active)) b.result = 'win';
    else if (!heroes.some(active)) b.result = heroes.some(f => f.left) ? 'fled' : 'lose';
    return b.result;
  }

  function maybeMorale() {
    const b = api.b;
    if (!b || b.broken) return;
    const foes = b.fighters.filter(f => f.side === 'foe');
    if (!foes.length) return;
    const leader = foes.find(f => f.leader), gone = foes.filter(f => f.dead || f.left).length;
    if (!(leader && leader.dead) && gone * 2 < foes.length) return;
    b.broken = true;
    const roll = Rules.d(10) + Rules.d(10);
    b.moraleRoll = roll;
    for (const f of foes) {
      if (!active(f) || num(f.ml, 20) >= 20) continue;
      if (roll > num(f.ml, 20)) status(f).fleeing = 150;
    }
  }

  function newRound() {
    const b = api.b;
    if (!b || b.result) return;
    b.round += 1;
    if (b.round > 150) {
      b.result = 'fled';
      return;
    }
    if (b.round >= 2) {
      for (const f of b.fighters) {
        if (f.side !== 'party' || f.dead || f.left || num(f.hp) > 0 || f.stable || status(f).stable) continue;
        f.hp = Math.max(-10, num(f.hp) - 1);
        if (f.hp <= -10) {
          f.hp = -10;
          f.dead = true;
        }
      }
    }
    for (const f of b.fighters) {
      f.disturbed = false;
      f.disturbedRound = 0;
      for (const name of Object.keys(status(f))) {
        if (name === 'stable' || name === 'mirror' || name === 'stone') continue;
        let value = status(f)[name];
        if (value === true) value = 1;
        if (value === false) {
          delete status(f)[name];
          continue;
        }
        if (typeof value !== 'number' || !Number.isFinite(value)) continue;
        value -= 1;
        if (value <= 0) delete status(f)[name];
        else status(f)[name] = value;
      }
    }
    for (const f of b.fighters) {
      resolveConditionPair(f);
      const healing = num(traits(f).regen);
      if (f.side === 'foe' && active(f) && healing > 0) f.hp = Math.min(num(f.maxhp, f.hp), num(f.hp) + healing);
    }
    if (typeof api.roundConditions === 'function') api.roundConditions();
    if (b.result) return;
    const excluded = surprisedSide(), ranked = [];
    b.fighters.forEach((f, index) => {
      if (!active(f) || f.side === excluded) return;
      ranked.push({ f, index, value: Rules.d(10) + initiative(f) });
    });
    ranked.sort((a, b) => a.value - b.value || a.index - b.index);
    b.order = ranked.map(entry => entry.f);
    b.turn = -1;
    checkEnd();
  }

  function next() {
    const b = api.b;
    if (!b || b.result) return null;
    checkEnd();
    if (b.result) return null;
    let index = b.turn + 1;
    if (index < 0) index = 0;
    for (let guard = 0; guard < 1000; guard++) {
      if (index < b.order.length) {
        const f = b.order[index];
        if (active(f) && !turnCost(f)) {
          b.turn = index;
          startTurn(f);
          return f;
        }
        index += 1;
        continue;
      }
      if (b.round >= 150) {
        b.result = 'fled';
        return null;
      }
      newRound();
      if (b.result) return null;
      index = 0;
    }
    return null;
  }

  function now() {
    const b = api.b;
    if (!b || b.result) return null;
    const f = b.order[b.turn];
    if (f && active(f) && !turnCost(f)) return f;
    return next();
  }

  function at(x, y) {
    const b = api.b;
    if (!b || !Number.isInteger(x) || !Number.isInteger(y)) return null;
    return b.fighters.find(f => active(f) && f.x === x && f.y === y) || null;
  }

  function free(x, y) {
    const b = api.b;
    if (!b || !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return false;
    return !b.blocks[key(x, y)] && !at(x, y);
  }

  function reach(f) {
    const b = api.b, out = {};
    if (!b || !f || turnCost(f) || num(f.steps) <= 0) return out;
    const start = key(f.x, f.y), best = new Map([[start, 0]]), from = new Map(), queue = [{ x: f.x, y: f.y, cost: 0 }];
    while (queue.length) {
      queue.sort((a, c) => a.cost - c.cost);
      const cur = queue.shift(), curKey = key(cur.x, cur.y);
      if (cur.cost !== best.get(curKey)) continue;
      for (const dir of DIRS) {
        const dx = dir[0], dy = dir[1], x = cur.x + dx, y = cur.y + dy;
        if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT || b.blocks[key(x, y)]) continue;
        if (dx && dy && (b.blocks[key(cur.x + dx, cur.y)] || b.blocks[key(cur.x, cur.y + dy)])) continue;
        const other = at(x, y);
        if (other && key(x, y) !== start) continue;
        const cost = cur.cost + (dx && dy ? 3 : 2);
        if (cost > num(f.steps)) continue;
        const nextKey = key(x, y), old = best.get(nextKey);
        if (old !== undefined && old <= cost) continue;
        best.set(nextKey, cost);
        from.set(nextKey, curKey);
        queue.push({ x, y, cost });
      }
    }
    for (const [square, cost] of best) if (square !== start) out[square] = { cost, from: from.get(square) || null };
    return out;
  }

  function walk(f, x, y) {
    if (!api.b || !f) return no('There is no battle to move in.');
    if (turnCost(f)) return no('You cannot move while held, asleep, stunned, webbed or sick.');
    const options = reach(f), square = key(x, y), entry = options[square];
    if (!entry) return no('That square is out of reach.');
    const start = key(f.x, f.y), path = [];
    let cur = square;
    while (cur !== start) {
      const parts = cur.split(',').map(Number);
      path.unshift(parts);
      const previous = options[cur] && options[cur].from;
      if (!previous) break;
      cur = previous;
    }
    path.unshift([f.x, f.y]);
    f.steps = Math.max(0, num(f.steps) - entry.cost);
    f.x = x;
    f.y = y;
    return { ok: true, path };
  }

  function lineClear(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, steps = Math.max(Math.abs(dx), Math.abs(dy));
    for (let i = 1; i < steps; i++) {
      const x = Math.round(a.x + dx * i / steps), y = Math.round(a.y + dy * i / steps);
      if (api.b.blocks[key(x, y)]) return false;
    }
    return true;
  }

  function can(f, target) {
    const b = api.b;
    if (!b || !f || !target || f === target || !active(f) || !active(target) || f.side === target.side) {
      return { ok: false, how: 'melee', why: 'That is not a valid target.' };
    }
    if (turnCost(f)) return { ok: false, how: 'melee', why: 'You cannot act while held, asleep, stunned, webbed or sick.' };
    const d = distance(f, target), how = d === 1 ? 'melee' : 'missile';
    if (status(target).invisible) return { ok: false, how, why: 'That fighter is invisible and cannot be aimed at.' };
    if (how === 'melee') {
      if (num(f.swings) <= 0) return { ok: false, how, why: 'No melee attack remains.' };
      return { ok: true, how };
    }
    const missile = missileInfo(f);
    if (!missile) return { ok: false, how, why: 'No missile weapon is ready.' };
    if (num(f.shots) <= 0) return { ok: false, how, why: 'No missile attack remains.' };
    const beside = b.fighters.some(o => o !== f && o.side !== f.side && active(o) && distance(f, o) === 1);
    if (beside) return { ok: false, how, why: 'A foe beside you prevents shooting.' };
    const range = missileRange(f);
    if (d > num(range[2])) return { ok: false, how, why: 'The target is beyond missile range.' };
    if (!lineClear(f, target)) return { ok: false, how, why: 'An obstacle blocks the line of fire.' };
    return { ok: true, how };
  }

  function matchingVs(weapon, target) {
    if (!weapon || !weapon.vs || typeof weapon.vs !== 'object') return null;
    let found = null;
    for (const tag of tags(target)) {
      if (own(weapon.vs, tag)) found = found === null ? num(weapon.vs[tag]) : Math.max(found, num(weapon.vs[tag]));
    }
    if (found === null && own(weapon.vs, target.monster)) found = num(weapon.vs[target.monster]);
    return found;
  }

  function rangerFoe(f, target) {
    const h = heroRecord(f), wanted = h && h.foe ? h.foe : f.foe;
    const ranger = h && h.cls ? h.cls === 'R' : f.cls === 'R';
    if (!ranger || !wanted || target.side !== 'foe') return false;
    return target.monster === wanted || tags(target).includes(wanted);
  }

  function chooseDice(dice, target) {
    const pair = Array.isArray(dice) && dice.length ? dice : ['1d2', '1d2'];
    return ['L', 'H', 'G'].includes(target.size) ? pair[1] || pair[0] : pair[0] || pair[1];
  }

  function saveNeed(target) {
    const saves = Array.isArray(target.saves) ? target.saves : [target.saves];
    return num(saves[0], 20);
  }

  /* Apply a monster's hold without bypassing free action. */
  function holdTarget(target, rounds) {
    if (status(target).free) return;
    if (typeof api.extendStatus === 'function') api.extendStatus(target, 'held', rounds);
    else if (typeof api.setStatus === 'function') api.setStatus(target, 'held', Math.max(num(status(target).held), rounds));
    else status(target).held = Math.max(num(status(target).held), rounds);
  }

  function specialHit(f, target) {
    const tr = traits(f);
    if (tr.poison) {
      const p = tr.poison, save = Rules.d(20), mod = num(p.mod);
      if (save >= saveNeed(target) + mod) return;
      if (p.k === 'para') holdTarget(target, 6);
      else if (p.k === 'die') target.poisoned = true;
      else if (p.k === 'hurt') hurt(target, Math.max(1, Rules.roll(p.dmg || '1d2')));
      return;
    }
    if (tr.paralyze) {
      const save = Rules.d(20);
      if (save < saveNeed(target)) holdTarget(target, Math.max(1, Rules.roll(tr.paralyze)));
    }
  }

  function attack(f, target) {
    const allowed = can(f, target);
    if (!allowed.ok) return { ok: false, how: allowed.how, why: allowed.why, damage: 0, note: '' };
    const how = allowed.how, missile = how === 'missile' ? missileInfo(f) : null;
    f.acted = true;
    f.steps = 0;
    delete status(f).invisible;
    let weapon = null, rawBonus = 0, effectiveBonus = 0, baseHit = num(f.hit), damageBonus = 0, dice;
    const h = heroRecord(f), eq = h && h.eq ? h.eq : f.eq || {}, sh = h ? Rules.sheet(h) : {};
    if (f.side === 'party') {
      const ref = how === 'missile' ? eq.missile || f.missileRef : eq.melee || f.weaponRef;
      weapon = item(ref);
      rawBonus = num(weapon && weapon.bonus);
      const special = matchingVs(weapon, target);
      effectiveBonus = special === null ? rawBonus : special;
      if (how === 'melee') {
        baseHit = num(f.hit, num(sh.hit));
        damageBonus = num(f.dmg, num(sh.dmg)) - rawBonus + effectiveBonus;
        dice = chooseDice(f.dice || sh.dice, target);
        if (rangerFoe(f, target)) {
          baseHit += 4;
          damageBonus += num(h && h.lvl, num(f.lvl, 1));
        }
      } else {
        baseHit = num(missile && missile.hit, num(f.hit, num(sh.hit)));
        damageBonus = num(missile && missile.dmg) - rawBonus + effectiveBonus;
        dice = chooseDice(missile && missile.dice || sh.missile && sh.missile.dice, target);
        if (rangerFoe(f, target)) baseHit += 4;
      }
    } else if (how === 'melee') {
      const atk = Array.isArray(f.atk) && f.atk.length ? f.atk : ['1d2'];
      const index = Math.floor(num(f.swingUsed)) % atk.length;
      dice = atk[index];
      f.swingUsed = index + 1;
      baseHit = num(f.hit);
    } else {
      baseHit = num(missile && missile.hit);
      dice = chooseDice(missile && missile.dice, target);
    }
    if (status(f).blind) baseHit -= 4;
    if (status(f).bless) baseHit += 1;
    if (status(target).warded) baseHit -= 2;
    if (status(target).blind) baseHit += 2;
    if (how === 'missile') {
      const range = missileRange(f), d = distance(f, target);
      if (d > num(range[1])) baseHit -= 5;
      else if (d > num(range[0])) baseHit -= 2;
    }
    const ac = status(target).shielded ? Math.min(num(target.ac), 4) : num(target.ac);
    const roll = Rules.d(20), thac0 = num(f.thac0, 20), need = thac0 - ac - baseHit;
    const forced = !!(status(target).asleep || status(target).held);
    const hit = forced ? true : Rules.hits(thac0, baseHit, ac, roll);
    if (how === 'melee') {
      f.swings = Math.max(0, num(f.swings) - 1);
      f.shots = 0;
    } else {
      f.shots = Math.max(0, num(f.shots) - 1);
      f.swings = 0;
    }
    if (!hit) return { ok: true, how, roll, need, hit: false, damage: 0, note: '' };
    const absorbed = typeof api.absorbBlow === 'function' ? api.absorbBlow(target) : null;
    if (absorbed) {
      const note = absorbed === 'mirror' ? 'A mirror image takes the blow.' : 'Stone skin turns the blow.';
      return { ok: true, how, roll, need, hit: true, damage: 0, note, absorbed };
    }
    markDisturbed(target);
    let damage = Math.max(1, Rules.roll(dice) + damageBonus), note = '';
    if (f.side === 'party' && target.side === 'foe') {
      const tr = traits(target), required = tr.need;
      if (required === 'silver') {
        if (!(weapon && weapon.silver) && effectiveBonus <= 0) {
          damage = 0;
          note = 'Only silver or an enchanted weapon can hurt it.';
        }
      } else if (required !== undefined && effectiveBonus < num(required)) {
        damage = 0;
        note = 'That weapon is too plain to hurt it.';
      }
      if (damage > 0 && (tr.half === 'all' || (tr.half === 'blunt' && (!weapon || !weapon.blunt)))) damage = Math.floor(damage / 2);
    }
    hurt(target, damage);
    if (f.side === 'foe' && !target.dead && !target.left) specialHit(f, target);
    return { ok: true, how, roll, need, hit: true, damage, note };
  }

  /* Remember a successful hit for the current round's casting interruption. */
  function markDisturbed(target) {
    if (!target) return;
    target.disturbed = true;
    if (api.b) target.disturbedRound = api.b.round;
  }

  function hurt(target, n) {
    if (!target || target.dead || target.left) return num(target && target.hp);
    const amount = Math.max(0, num(n));
    if (amount > 0) markDisturbed(target);
    delete status(target).asleep;
    if (target.side === 'foe') {
      target.hp = Math.max(0, num(target.hp) - amount);
      if (target.hp <= 0) {
        target.hp = 0;
        target.dead = true;
        target.steps = target.swings = target.shots = 0;
      }
    } else {
      target.hp = Math.max(-10, num(target.hp) - amount);
      if (amount > 0) {
        target.stable = false;
        delete status(target).stable;
      }
      if (target.hp <= -10) {
        target.hp = -10;
        target.dead = true;
        target.steps = target.swings = target.shots = 0;
      }
    }
    maybeMorale();
    checkEnd();
    return target.hp;
  }

  /* Kill outright, using the normal death threshold for each side. */
  function kill(target) {
    if (!target || target.left) return target ? num(target.hp) : 0;
    if (target.side === 'foe') target.hp = 0;
    else target.hp = -10;
    target.dead = true;
    target.stable = false;
    delete status(target).stable;
    target.steps = target.swings = target.shots = 0;
    markDisturbed(target);
    maybeMorale();
    checkEnd();
    return target.hp;
  }

  function bandage(f, target) {
    const invalid = !api.b || !active(f) || turnCost(f) || !present(target) || target === f || target.side !== f.side;
    if (invalid || distance(f, target) > 1 || num(target.hp) > 0) {
      return no('Choose a fallen friend beside you.');
    }
    target.hp = 0;
    target.dead = false;
    target.stable = true;
    status(target).stable = 1;
    f.acted = true;
    f.steps = 0;
    return { ok: true };
  }

  function flee(f) {
    if (!api.b || !active(f) || turnCost(f)) return no('That fighter cannot flee.');
    if (f.x !== 0 && f.x !== WIDTH - 1 && f.y !== 0 && f.y !== HEIGHT - 1) return no('You must be on the edge of the board to flee.');
    f.left = true;
    f.steps = f.swings = f.shots = 0;
    f.acted = true;
    checkEnd();
    return { ok: true };
  }

  function attackEvent(f, target) {
    const result = attack(f, target);
    if (!result.ok) return null;
    return Object.assign({ type: 'attack', id: f.id, target: target.id }, result);
  }

  function movingToward(f, target) {
    const options = reach(f), current = distance(f, target), candidates = [];
    for (const square of Object.keys(options)) {
      const parts = square.split(',').map(Number), point = { x: parts[0], y: parts[1] };
      candidates.push({ x: point.x, y: point.y, square, d: distance(point, target), cost: options[square].cost });
    }
    candidates.sort((a, b) => a.d - b.d || a.cost - b.cost || a.y - b.y || a.x - b.x);
    if (!candidates.length || candidates[0].d >= current) return null;
    const choice = candidates[0], result = walk(f, choice.x, choice.y);
    return result.ok ? result : null;
  }

  function fleeingAuto(f) {
    const out = [];
    if (f.x >= WIDTH - 1) {
      const result = flee(f);
      if (result.ok) out.push({ type: 'flee', id: f.id });
      return out;
    }
    const options = reach(f), candidates = Object.keys(options).map(square => {
      const parts = square.split(',').map(Number);
      return { x: parts[0], y: parts[1], square, cost: options[square].cost };
    });
    candidates.sort((a, b) => b.x - a.x || Math.abs(a.y - f.y) - Math.abs(b.y - f.y) || a.cost - b.cost);
    if (candidates.length) {
      const choice = candidates[0], result = walk(f, choice.x, choice.y);
      if (result.ok) out.push({ type: 'walk', id: f.id, path: result.path });
    }
    if (f.x >= WIDTH - 1) {
      const result = flee(f);
      if (result.ok) out.push({ type: 'flee', id: f.id });
    }
    return out;
  }

  function auto(f) {
    const out = [];
    if (!api.b || api.b.result || !active(f) || turnCost(f)) return out;
    if (f.side === 'foe' && typeof Spells !== 'undefined' && Spells && typeof Spells.foe === 'function') {
      const spell = Spells.foe(f);
      if (spell) return [spell];
    }
    if (f.side === 'foe' && status(f).fleeing) return fleeingAuto(f);
    let guard = 0;
    while (guard++ < 30 && !api.b.result) {
      const targets = api.b.fighters.filter(o => o.side !== f.side && active(o) && !status(o).invisible);
      targets.sort((a, b) => distance(f, a) - distance(f, b) || num(a.hp) - num(b.hp) || String(a.id).localeCompare(String(b.id)));
      const target = targets.find(o => can(f, o).ok);
      if (target) {
        const event = attackEvent(f, target);
        if (event) out.push(event);
        if (num(f.swings) <= 0 && num(f.shots) <= 0) break;
        continue;
      }
      if (num(f.steps) <= 0 || !targets.length) break;
      const walked = movingToward(f, targets[0]);
      if (!walked) break;
      out.push({ type: 'walk', id: f.id, path: walked.path });
    }
    return out;
  }

  function begin(groups, options = {}) {
    monsterSerial = 0;
    const heroes = Game.able().map(makeHero), entries = [], totals = {};
    for (const group of groups || []) {
      const id = group[0], def = WORLD.monsters[id];
      if (!def) continue;
      const raw = group[1], count = Math.max(0, Math.floor(typeof raw === 'number' ? raw : Rules.roll(raw)));
      for (let i = 0; i < count; i++) {
        entries.push({ id, def });
        totals[id] = (totals[id] || 0) + 1;
      }
    }
    const numbers = {};
    for (const entry of entries) {
      numbers[entry.id] = (numbers[entry.id] || 0) + 1;
      entry.number = numbers[entry.id];
    }
    const foes = entries.map(entry => makeMonster(entry.id, entry.def, entry.number, totals[entry.id]));
    for (const f of foes) f.casts = f.cast && f.cast.list ? copy(f.cast.list) : {};
    api.b = {
      arena: options.arena || 'dungeon', surprise: options.surprise === 'party' || options.surprise === 'foe' ? options.surprise : null,
      round: 0, order: [], turn: -1, fighters: heroes.concat(foes), blocks: {},
      clouds: options.clouds ? copy(options.clouds) : [], result: null, broken: false
    };
    placeMonsters();
    api.b.blocks = makeObstacles();
    newRound();
    if (!api.b.result) next();
    return api.b;
  }

  function finish() {
    const b = api.b;
    if (!b) return { result: null, slain: [] };
    checkEnd();
    const slain = b.fighters.filter(f => f.side === 'foe' && f.dead && !f.left).map(f => f.monster);
    for (const f of b.fighters) {
      if (f.side !== 'party') continue;
      const h = heroRecord(f);
      if (!h) continue;
      let hp = num(f.hp), dead = !!f.dead;
      if (b.result === 'win') {
        if (dead) hp = -10;
        else {
          hp = Math.max(0, hp);
          f.hp = hp;
        }
      } else if (dead || hp <= 0) {
        dead = true;
        hp = -10;
        f.dead = true;
        f.hp = -10;
      }
      h.hp = hp;
      h.dead = dead;
      if (f.poisoned && typeof G !== 'undefined' && G) h.poison = { at: num(G.time) + 20 };
    }
    return { result: b.result, slain };
  }

  Object.assign(api, {
    begin, newRound, now, next, free, at, reach, walk, can, attack, hurt, kill, bandage, flee, auto, finish,
    checkEnd, statusOf: status, active, present, distance, saveNeed, turnCost, disturbed, markDisturbed,
    heroRecord, traits, tags, missileInfo, startTurn
  });
  return api;
})();
