'use strict';
{
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const no = why => ({ ok: false, why });
  const heroRecord = f => {
    if (!f) return null;
    if (f.hero && typeof f.hero === 'object') return f.hero;
    if (f.record && typeof f.record === 'object') return f.record;
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.heroRecord === 'function') {
      const h = Battle.heroRecord(f);
      if (h) return h;
    }
    if (f.hero && typeof Game !== 'undefined' && Game && typeof Game.hero === 'function') return Game.hero(f.hero);
    return null;
  };
  const intelligence = f => {
    const source = f && f.int !== undefined ? f : heroRecord(f) || f;
    return num(source && source.int, 0);
  };
  const isUndead = f => {
    if (!f) return false;
    let tags = Array.isArray(f.tags) ? f.tags : [];
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.tags === 'function') {
      const listed = Battle.tags(f);
      if (Array.isArray(listed)) tags = listed;
    }
    if (tags.includes('undead') || f.traits && f.traits.undead) return true;
    if (typeof WORLD !== 'undefined' && WORLD && WORLD.monsters && f.monster) {
      const def = WORLD.monsters[f.monster];
      return !!(def && (def.tags || []).includes('undead') || def && def.traits && def.traits.undead);
    }
    return false;
  };
  const extend = (target, name, rounds) => {
    const current = Number(Spells.statusOf(target)[name]) || 0;
    return Spells.setStatus(target, name, Math.max(current, rounds));
  };

  function applyCommand(f, id, targets) {
    return targets.map(target => {
      if (Spells.immune(target, 'charm') || Spells.immune(target, 'command')) {
        return Spells.result(target, 0, 0, 'Immune to the command.');
      }
      if (Spells.resisted(target)) return Spells.result(target, 0, 0, 'Magic resistance prevented the command.');
      const maySave = intelligence(target) >= 13 || Spells.hitDice(target) > 5;
      if (maySave) {
        const rolled = Spells.saveRoll(target, 4);
        if (rolled.saved) return Object.assign(Spells.result(target, 0, 0, 'Saved.'), rolled);
      }
      const value = Spells.setStatus(target, 'stunned', 1);
      return Spells.result(target, 0, 0, value === false ? 'The command has no effect.' : 'Stunned for a round.');
    });
  }

  function applyMagicStone(f, id, targets) {
    return targets.map(target => {
      if (Spells.immune(target, 'bludgeoning')) return Spells.result(target, 0, 0, 'Immune to that harm.');
      if (Spells.resisted(target)) return Spells.result(target, 0, 0, 'Magic resistance prevented the harm.');
      const dead = isUndead(target), dice = dead ? '2d4' : '1d4';
      let damage = 0;
      for (let i = 0; i < 3; i++) damage += Rules.roll(dice);
      Spells.hurt(target, damage);
      return Spells.result(target, damage, 0, dead ? 'Three pebbles strike the undead.' : 'Three pebbles strike.');
    });
  }

  /* Hold the poison clock without immediately curing the battle condition. */
  function delayPoison(target, delay) {
    if (!target) return false;
    const h = heroRecord(target), record = h || (!target.side ? target : null);
    const had = !!(target.poisoned || target.poison || record && record.poison);
    const when = had && delay > 0 && typeof G !== 'undefined' && G ? num(G.time) + delay : null;
    if (target.side) {
      /* A delayed marker keeps neutralize and the next slow-poison cast distinct. */
      target.poisoned = false;
      target.poison = when ? { at: when } : null;
      const status = Spells.statusOf(target);
      delete status.poison;
      if (when) status.poisoned = { at: when };
      else delete status.poisoned;
    } else {
      if (Object.prototype.hasOwnProperty.call(target, 'poisoned')) target.poisoned = false;
      target.poison = when ? { at: when } : null;
      if (target.status) {
        delete target.status.poison;
        delete target.status.poisoned;
      }
    }
    if (record) record.poison = when ? { at: when } : null;
    return had;
  }

  function applySlowPoison(f, id, targets) {
    const delay = 60 * Math.max(1, Spells.casterLevel(f));
    return targets.map(target => {
      const had = delayPoison(target, delay);
      const note = had ? 'Venom held back for ' + delay + ' minutes.' : 'No poison to hold back.';
      return Spells.result(target, 0, 0, note);
    });
  }

  function applySilence(f, id, targets) {
    const rounds = Math.max(1, Math.floor(Spells.casterLevel(f) / 2));
    return targets.map(target => {
      const value = extend(target, 'silenced', rounds);
      return Spells.result(target, 0, 0, value === false ? 'Silence cannot affect this fighter.' : 'Silenced for ' + rounds + ' rounds.');
    });
  }

  function applyResist(f, id, targets) {
    const rounds = Math.max(1, Spells.casterLevel(f));
    return targets.map(target => {
      const value = extend(target, 'resist', rounds);
      return Spells.result(target, 0, 0, value === false ? 'Resistance cannot affect this fighter.' : 'Fire and cold harm is resisted.');
    });
  }

  function campSlowPoison(hero, target) {
    const caster = heroRecord(hero) || hero;
    if (!caster || !target || Math.floor(num(caster.mem && caster.mem.slowpoison)) <= 0) {
      return no('No copy of that spell is ready.');
    }
    const record = heroRecord(target) || target;
    if (!record || record.dead || target.dead || num(record.hp, 0) <= -10 || num(target.hp, 0) <= -10) {
      return no('Choose a living companion.');
    }
    const delay = 60 * Math.max(1, Spells.level(caster));
    const had = delayPoison(target, delay);
    Spells.useHeroCopy(caster, 'slowpoison');
    const note = had ? 'Venom held back for ' + delay + ' minutes.' : 'No poison to hold back.';
    return { ok: true, on: [Spells.result(target, 0, 0, note)] };
  }

  Object.assign(Spells.TABLE, {
    command: { kind: 'harm', element: 'charm', apply: applyCommand },
    magicstone: { kind: 'harm', element: 'bludgeoning', apply: applyMagicStone },
    slowpoison: { kind: 'cure', poison: true, apply: applySlowPoison },
    silence: { kind: 'harm', element: 'mind', apply: applySilence },
    resist: { kind: 'status', apply: applyResist }
  });

  const camp = Spells.camp;
  if (typeof camp === 'function') {
    Spells.camp = function(hero, id, target) {
      if (id === 'slowpoison') return campSlowPoison(hero, target);
      return camp.call(this, hero, id, target);
    };
  }
}
