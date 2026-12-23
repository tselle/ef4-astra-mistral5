'use strict';
const Rules = (() => {
  const SKILLS = ['ol', 'ft', 'ms', 'hs', 'hn'];
  const USEFUL = ['magicmissile', 'sleep', 'curelight', 'bless', 'fireball', 'holdpersonc', 'prayer', 'cureserious'];
  const SMALL = ['dwarf', 'gnome', 'halfling'];
  const ok = () => ({ ok: true });
  const no = why => ({ ok: false, why });
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const get = ref => item(ref);

  /* Collect the permanent effects of everything in the twelve equipment slots. */
  function worn(hero) {
    const out = { ac: 0, save: 0, hit: 0, dmg: 0, dex: 0, baseAc: null, str: null, doubleSlots: [], skill: {} };
    for (const key of SKILLS) out.skill[key] = 0;
    const eq = hero.eq || {}, rings = [];
    for (const slot of CORE.SLOTS) {
      const d = get(eq[slot]);
      if (!d) continue;
      const fx = d.fx && typeof d.fx === 'object' && !Array.isArray(d.fx) ? d.fx : {};
      if (slot === 'ring1' || slot === 'ring2') rings.push({ ac: num(fx.ac), save: num(fx.save) });
      else {
        out.ac += num(fx.ac);
        out.save += num(fx.save);
      }
      out.hit += num(fx.hit);
      out.dmg += num(fx.dmg);
      out.dex += num(fx.dex);
      if (fx.baseAc !== undefined) out.baseAc = out.baseAc === null ? num(fx.baseAc) : Math.min(out.baseAc, num(fx.baseAc));
      if (fx.str !== undefined) out.str = fx.str;
      if (Array.isArray(fx.doubleSlots)) out.doubleSlots.push(...fx.doubleSlots);
      else if (fx.doubleSlots !== undefined) out.doubleSlots.push(fx.doubleSlots);
      const skills = fx.skill && typeof fx.skill === 'object' && !Array.isArray(fx.skill) ? fx.skill : {};
      for (const key of SKILLS) out.skill[key] += num(skills[key]);
    }
    if (rings.length === 1) {
      out.ac += rings[0].ac;
      out.save += rings[0].save;
    } else if (rings.length > 1) {
      out.ac += Math.max(...rings.map(r => r.ac));
      out.save += Math.max(...rings.map(r => r.save));
    }
    out.doubleSlots = [...new Set(out.doubleSlots.map(value => num(value)))];
    return out;
  }

  function strength(hero, gear, group) {
    let score = num(hero.str, 10), strx = num(hero.strx);
    if (gear.str !== null && gear.str !== undefined) {
      if (Array.isArray(gear.str)) {
        score = num(gear.str[0], score);
        strx = gear.str.length > 1 ? num(gear.str[1]) : 0;
      } else {
        score = num(gear.str, score);
        strx = 0;
      }
    }
    let row = CORE.STRENGTH[score];
    if (!row) {
      const scores = Object.keys(CORE.STRENGTH).map(Number).sort((a, b) => a - b);
      const nearest = scores.reduce((best, value) => Math.abs(value - score) < Math.abs(best - score) ? value : best, scores[0]);
      row = CORE.STRENGTH[nearest];
    }
    if (group === 'war' && score === 18 && strx > 0) {
      const special = CORE.STRENGTH_18.find(entry => entry[0] >= strx) || CORE.STRENGTH_18[CORE.STRENGTH_18.length - 1];
      row = special[1];
    }
    return { row, score, strx };
  }

  function dexRow(dex) {
    const score = Math.max(3, Math.min(19, Math.round(num(dex, 10))));
    return CORE.DEXTERITY[score] || CORE.DEXTERITY[10];
  }

  function conMod(hero, group) {
    const score = Math.max(3, Math.min(19, Math.round(num(hero.con, 10))));
    const mod = num(CORE.CONSTITUTION[score]);
    return group === 'war' ? mod : Math.min(2, mod);
  }

  function diceOf(d) {
    if (!d) return ['1d2', '1d2'];
    return [d.dmg || '1d2', d.dmgL || d.dmg || '1d2'];
  }

  function makeSlots(hero, gear) {
    const table = hero.cls === 'M' ? CORE.SLOTS_M : hero.cls === 'C' ? CORE.SLOTS_C : hero.cls === 'P' ? CORE.SLOTS_P : null;
    if (!table) return [];
    const out = Array.from(table[hero.lvl - 1] || '', c => Number(c));
    if (hero.cls === 'C') {
      const wisdom = num(hero.wis), extra = [
        (wisdom >= 13 ? 1 : 0) + (wisdom >= 14 ? 1 : 0),
        (wisdom >= 15 ? 1 : 0) + (wisdom >= 16 ? 1 : 0),
        wisdom >= 17 ? 1 : 0,
        wisdom >= 18 ? 1 : 0
      ];
      for (let i = 0; i < extra.length; i++) {
        if (i < out.length && out[i] > 0) out[i] += extra[i];
      }
    }
    if (hero.cls === 'M' && gear) {
      for (const level of gear.doubleSlots) {
        const i = num(level) - 1;
        if (Number.isInteger(i) && i >= 0 && i < out.length) out[i] *= 2;
      }
    }
    return out;
  }

  function slots(hero) {
    return makeSlots(hero, worn(hero));
  }

  function known(hero) {
    const max = makeSlots(hero, worn(hero)).length;
    let ids = [];
    if (hero.cls === 'M') ids = Array.isArray(hero.book) ? hero.book.slice() : [];
    else if (hero.cls === 'C') ids = Object.keys(CORE.SPELLS).filter(id => CORE.SPELLS[id].c === 'C');
    else if (hero.cls === 'P') ids = CORE.PALADIN_SPELLS.slice();
    else return [];
    return ids.filter(id => {
      const spell = CORE.SPELLS[id];
      if (!spell || spell.l > max) return false;
      return hero.cls !== 'M' || spell.c === 'M';
    });
  }

  function fillPrep(hero) {
    const counts = makeSlots(hero, worn(hero)), knownIds = known(hero);
    const old = hero.prep && typeof hero.prep === 'object' ? hero.prep : {}, next = {};
    for (let i = 0; i < counts.length; i++) {
      const level = i + 1, limit = Math.max(0, Math.floor(num(counts[i])));
      const levelKnown = knownIds.filter(id => CORE.SPELLS[id] && CORE.SPELLS[id].l === level);
      let used = 0;
      for (const id of Object.keys(old)) {
        const spell = CORE.SPELLS[id];
        if (!spell || spell.l !== level || !levelKnown.includes(id)) continue;
        let count = Math.floor(num(old[id]));
        if (count <= 0 || used >= limit) continue;
        count = Math.min(count, limit - used);
        next[id] = count;
        used += count;
      }
      const candidates = [];
      for (const id of USEFUL.concat(levelKnown)) {
        if (levelKnown.includes(id) && !candidates.includes(id)) candidates.push(id);
      }
      let at = 0;
      while (used < limit && candidates.length > 0) {
        const id = candidates[at % candidates.length];
        next[id] = (next[id] || 0) + 1;
        used++;
        at++;
      }
    }
    hero.prep = next;
  }

  function ready(hero) {
    hero.mem = Object.assign({}, hero.prep || {});
    hero.fx = {};
    hero.poison = null;
    hero.layUsed = false;
  }

  function canUse(hero, ref) {
    const d = get(ref);
    if (!d) return no('That item is not available.');
    if (d.only && !String(d.only).includes(hero.cls)) return no('This item is for another class.');
    const gear = CORE.CLASS_GEAR[hero.cls];
    if (gear) {
      if ((d.t === 'w' || d.t === 'r') && Array.isArray(gear.weapons) && !gear.weapons.includes(d.base)) {
        return no('This class cannot use that weapon.');
      }
      if (d.t === 'a' && Array.isArray(gear.armor) && !gear.armor.includes(d.base)) {
        return no('This class cannot wear that armor.');
      }
      if (d.t === 's' && gear.shield === false) return no('This class cannot use a shield.');
    }
    if (d.large && (d.t === 'w' || d.t === 'r') && SMALL.includes(hero.race)) {
      return no('That weapon is too large for this hero.');
    }
    return ok();
  }

  function equip(hero, index) {
    const pack = Array.isArray(hero.inv) ? hero.inv : [], at = Number(index), eq = hero.eq || {};
    if (!Number.isInteger(at) || at < 0 || at >= pack.length) return no('Choose an item from the pack.');
    const ref = pack[at], d = get(ref), use = canUse(hero, ref);
    if (!use.ok) return use;
    let slot = null;
    if (d.t === 'w') slot = 'melee';
    else if (d.t === 'r') slot = 'missile';
    else if (d.t === 'a') slot = 'armor';
    else if (d.t === 's') slot = 'shield';
    else if (d.t === 'g') {
      if (!eq.ring1) slot = 'ring1';
      else if (!eq.ring2) slot = 'ring2';
      else return no('Both ring slots are full.');
    } else if (d.t === 'm') slot = d.slot;
    else return no('That item cannot be equipped.');
    if (!CORE.SLOTS.includes(slot)) return no('That item has no equipment slot.');
    if (slot === 'shield') {
      const melee = get(eq.melee);
      if (melee && melee.t === 'w' && melee.two) return no('Put away the two-handed weapon first.');
    }
    const old = eq[slot] || null;
    pack.splice(at, 1);
    eq[slot] = ref;
    if (old) pack.push(old);
    if (slot === 'melee' && d.two) {
      if (eq.shield) pack.push(eq.shield);
      eq.shield = null;
    }
    hero.eq = eq;
    hero.inv = pack;
    return ok();
  }

  function unequip(hero, slot) {
    if (!CORE.SLOTS.includes(slot) || !hero.eq || !hero.eq[slot]) return no('That equipment slot is empty.');
    const ref = hero.eq[slot];
    hero.eq[slot] = null;
    if (!Array.isArray(hero.inv)) hero.inv = [];
    hero.inv.push(ref);
    return ok();
  }

  function hits(thac0, bonus, ac, roll) {
    const r = Number(roll);
    if (r === 20) return true;
    if (r === 1) return false;
    return r + Number(bonus) >= Number(thac0) - Number(ac);
  }

  function award(hero, xp) {
    if (hero.dead) return 0;
    const cls = CORE.CLASSES[hero.cls] || {}, incoming = Math.max(0, num(xp));
    const prime = cls.prime || [];
    const bonus = prime.every(key => num(hero[key]) >= 16) ? Math.floor(incoming * 0.1) : 0;
    const table = CORE.XP[hero.cls] || [], threshold = table[hero.lvl + 1];
    const cap = Number.isFinite(threshold) ? threshold - 1 : Infinity;
    const room = Math.max(0, cap - num(hero.xp));
    const added = Math.min(incoming + bonus, room);
    hero.xp = num(hero.xp) + added;
    return added;
  }

  function canTrain(hero) {
    if (hero.dead || hero.lvl >= 20) return false;
    const threshold = (CORE.XP[hero.cls] || [])[hero.lvl];
    return Number.isFinite(threshold) && num(hero.xp) >= threshold;
  }

  function learnMageSpell(hero) {
    const max = makeSlots(hero, worn(hero)).length, book = Array.isArray(hero.book) ? hero.book : [];
    for (let level = max; level >= 1; level--) {
      const id = Object.keys(CORE.SPELLS).find(key => {
        const spell = CORE.SPELLS[key];
        return spell.c === 'M' && spell.l === level && !book.includes(key);
      });
      if (id) {
        book.push(id);
        break;
      }
    }
    hero.book = book;
  }

  function raise(hero) {
    if (!hero || hero.dead || hero.lvl >= 20) return 0;
    const cls = CORE.CLASSES[hero.cls] || {}, group = cls.group, newLevel = hero.lvl + 1;
    const high = (group === 'war' || group === 'pri') ? newLevel > 9 : newLevel > 10;
    let gain;
    if (high) gain = group === 'war' ? 3 : group === 'pri' ? 2 : group === 'rog' ? 2 : 1;
    else gain = Math.max(1, Rules.d(cls.hd) + conMod(hero, group));
    hero.lvl = newLevel;
    hero.maxhp = num(hero.maxhp) + gain;
    hero.hp = num(hero.hp) + gain;
    const threshold = (CORE.XP[hero.cls] || [])[newLevel - 1];
    if (Number.isFinite(threshold) && num(hero.xp) < threshold) hero.xp = threshold;
    if (hero.cls === 'M') learnMageSpell(hero);
    Rules.fillPrep(hero);
    return gain;
  }

  function sheet(hero) {
    const eq = hero.eq || {}, gear = worn(hero), cls = CORE.CLASSES[hero.cls] || {}, group = cls.group, n = hero.lvl - 1;
    let thac0 = 20;
    if (group === 'war') thac0 = 20 - n;
    else if (group === 'pri') thac0 = 20 - 2 * Math.floor(n / 3);
    else if (group === 'rog') thac0 = 20 - Math.floor(n / 2);
    else if (group === 'wiz') thac0 = 20 - Math.floor(n / 3);
    const str = strength(hero, gear, group), row = str.row, dex = num(hero.dex) + gear.dex, dr = dexRow(dex);
    const armor = get(eq.armor), shield = get(eq.shield), weapon = get(eq.melee), missileWeapon = get(eq.missile);
    let ac = armor && armor.ac !== undefined ? num(armor.ac) - num(armor.bonus) : 10;
    if (gear.baseAc !== null && gear.baseAc < ac) ac = gear.baseAc;
    if (hero.fx && num(hero.fx.armor) > 0) ac = Math.min(ac, 6);
    ac += dr[1] - gear.ac;
    if (shield && shield.t === 's') ac -= 1 + num(shield.bonus);
    const weaponBonus = num(weapon && weapon.bonus), specialist = hero.cls === 'F' && weapon && hero.spec === weapon.base;
    let hit = row[0] + weaponBonus + gear.hit, dmg = row[1] + weaponBonus + gear.dmg;
    if (specialist) {
      hit += 1;
      dmg += 2;
    }
    if (hero.race === 'elf' && weapon && (weapon.base === 'longsword' || weapon.base === 'shortsword')) hit += 1;
    let attacks = 2;
    if (group === 'war') {
      if (hero.lvl >= 13) attacks = 4;
      else if (hero.lvl >= 7) attacks = 3;
    }
    if (specialist) attacks += 1;
    let missile = null;
    if (missileWeapon && missileWeapon.t === 'r') {
      const bonus = num(missileWeapon.bonus), thrown = !!missileWeapon.thrown, sling = missileWeapon.base === 'sling';
      let missileHit = dr[0] + bonus + gear.hit, missileDmg = bonus;
      if (thrown) {
        missileHit += row[0];
        missileDmg += row[1];
      }
      if (hero.race === 'halfling' && (sling || thrown)) missileHit += 1;
      if (hero.race === 'elf' && (missileWeapon.base === 'longbow' || missileWeapon.base === 'shortbow')) missileHit += 1;
      missile = {
        hit: missileHit,
        dmg: missileDmg,
        dice: diceOf(missileWeapon),
        attacks: 2 * num(missileWeapon.rof, 1),
        range: (missileWeapon.range || [0, 0, 0]).map(value => num(value) * 3)
      };
    }
    const rows = CORE.SAVES[group] || [], saveRow = rows.find(entry => entry[0] >= hero.lvl) || rows[rows.length - 1];
    const saves = saveRow ? saveRow[1].slice() : [10, 10, 10, 10, 10];
    for (let i = 0; i < saves.length; i++) saves[i] -= gear.save;
    if (hero.cls === 'P') for (let i = 0; i < saves.length; i++) saves[i] -= 2;
    if (SMALL.includes(hero.race)) {
      const mod = Math.floor(num(hero.con) / 3.5);
      saves[1] -= mod;
      saves[4] -= mod;
    }
    for (let i = 0; i < saves.length; i++) saves[i] = Math.max(1, Math.min(20, saves[i]));
    const race = CORE.RACES[hero.race] || {}, move = Math.max(6, num(race.mv) - num(armor && armor.mv));
    let skills = null;
    if (hero.cls === 'T') {
      skills = {};
      const racial = (CORE.THIEF.race[hero.race] || {});
      for (const key of SKILLS) {
        let dexBonus = 0;
        if (key === 'ol') dexBonus = 5 * Math.max(0, dex - 15);
        else if (key === 'ms' || key === 'hs') dexBonus = 5 * Math.max(0, dex - 16);
        else if (key === 'ft') dexBonus = 5 * Math.max(0, dex - 17);
        const value = num(CORE.THIEF.base[key]) + num(CORE.THIEF.per[key]) * n + num(racial[key]) + dexBonus + gear.skill[key];
        skills[key] = Math.max(5, Math.min(95, Math.round(value)));
      }
    }
    return {
      ac,
      thac0,
      hit,
      dmg,
      dice: diceOf(weapon && weapon.t === 'w' ? weapon : null),
      attacks,
      missile,
      saves,
      move,
      slots: makeSlots(hero, gear),
      skills,
      force: row[2]
    };
  }

  function d(sides) {
    return 1 + Math.floor(Rules.random() * sides);
  }

  function roll(dice) {
    const text = String(dice).trim(), match = /^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/i.exec(text);
    if (!match) return Number(text);
    let total = Number(match[4] || 0) * (match[3] === '-' ? -1 : 1);
    for (let i = 0; i < Number(match[1]); i++) total += Rules.d(Number(match[2]));
    return total;
  }

  return { random: Math.random, d, roll, sheet, slots, known, fillPrep, ready, canUse, equip, unequip, hits, award, canTrain, raise };
})();
