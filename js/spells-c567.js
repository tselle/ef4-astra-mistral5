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
    if (!f.side && (f.mem || f.maxhp !== undefined || f.cls)) return f;
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.heroRecord === 'function') {
      const h = Battle.heroRecord(f);
      if (h) return h;
    }
    if (f.hero && typeof Game !== 'undefined' && Game && typeof Game.hero === 'function') return Game.hero(f.hero);
    return null;
  };

  const traitsOf = f => {
    if (f && f.traits && typeof f.traits === 'object') return f.traits;
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.traits === 'function') return Battle.traits(f) || {};
    if (f && f.monster && typeof WORLD !== 'undefined' && WORLD && WORLD.monsters) {
      const def = WORLD.monsters[f.monster];
      return def && def.traits ? def.traits : {};
    }
    return {};
  };

  const tagsOf = f => {
    if (!f) return [];
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.tags === 'function') {
      const listed = Battle.tags(f);
      if (Array.isArray(listed)) return listed;
    }
    if (Array.isArray(f.tags)) return f.tags;
    if (f.monster && typeof WORLD !== 'undefined' && WORLD && WORLD.monsters) {
      const def = WORLD.monsters[f.monster];
      return def && Array.isArray(def.tags) ? def.tags : [];
    }
    return [];
  };

  const isUndead = f => {
    const tags = tagsOf(f);
    return tags.includes('undead') || num(traitsOf(f).undead) > 0;
  };

  const isEvil = f => {
    const tags = tagsOf(f), traits = traitsOf(f), record = heroRecord(f);
    const align = record && record.align || f && f.align;
    return tags.includes('evil') || !!traits.evil || typeof align === 'string' && /E$/.test(align);
  };

  const isDispelTarget = f => {
    const tags = tagsOf(f);
    return isUndead(f) || ['fiend', 'spirit', 'walking corpse', 'corpse', 'zombie'].some(tag => tags.includes(tag));
  };

  /* Cause critical wounds is a touch attack with no saving throw. */
  function touchHarm(f, id, targets, effect) {
    const damage = targets.length ? Rules.roll(effect.damage) : 0;
    return targets.map(target => {
      if (Spells.immune(target, effect.element)) return Spells.result(target, 0, 0, 'Immune to that harm.');
      if (Spells.resisted(target)) return Spells.result(target, 0, 0, 'Magic resistance prevented the harm.');
      Spells.hurt(target, damage);
      return Spells.result(target, damage, 0, 'The touch tears.');
    });
  }

  /* Harm leaves the target with the rolled number of hit points, not that much damage. */
  function harmTouch(f, id, targets) {
    const left = targets.length ? Rules.roll('1d4') : 0;
    return targets.map(target => {
      if (Spells.immune(target, 'necrotic')) return Spells.result(target, 0, 0, 'Immune to that harm.');
      if (Spells.resisted(target)) return Spells.result(target, 0, 0, 'Magic resistance prevented the harm.');
      const damage = Math.max(0, num(target.hp) - left);
      Spells.hurt(target, damage);
      return Spells.result(target, damage, 0, 'Left with ' + num(target.hp) + ' hit points.');
    });
  }

  /* Dispel evil banishes its special targets rather than killing them. */
  function dispelEvil(f, id, targets) {
    return targets.map(target => {
      if (!isDispelTarget(target)) return Spells.result(target, 0, 0, 'Not a fiend, spirit or walking corpse.');
      const rolled = Spells.saveRoll(target, 4);
      if (rolled.saved) return Object.assign(Spells.result(target, 0, 0, 'Saved.'), rolled);
      target.left = true;
      target.steps = target.swings = target.shots = 0;
      if (typeof Battle !== 'undefined' && Battle && typeof Battle.checkEnd === 'function') Battle.checkEnd();
      return Object.assign(Spells.result(target, 0, 0, 'Banished.'), rolled);
    });
  }

  /* Heal leaves 1d4 of the existing damage unhealed and cures its named conditions. */
  function healOne(target, left) {
    const old = num(target.hp), maximum = num(target.maxhp, old);
    const room = Math.max(0, maximum - old);
    const healed = Spells.heal(target, Math.max(0, room - left), true);
    const ended = typeof Spells.healCures === 'function' ? Spells.healCures(target) : Spells.endStatus(target, ['blind', 'sick']);
    return { healed, ended };
  }

  function applyHeal(f, id, targets) {
    const left = targets.length ? Rules.roll('1d4') : 0;
    return targets.map(target => {
      const answer = healOne(target, left);
      const note = answer.ended.length ? 'Blindness, poison and disease end.' : '';
      return Spells.result(target, 0, answer.healed, note);
    });
  }

  function killTarget(target) {
    if (typeof Battle !== 'undefined' && Battle && typeof Battle.kill === 'function') Battle.kill(target);
    else Spells.hurt(target, 100000);
  }

  /* Holy word uses hit dice: 1-4 slain, 5-9 held, 10-14 stunned, 15+ deafened. */
  function holyWord(f, id, targets) {
    return targets.map(target => {
      if (!isEvil(target)) return Spells.result(target, 0, 0, 'Not an evil creature.');
      const hd = Spells.hitDice(target);
      if (hd <= 4) {
        killTarget(target);
        return Spells.result(target, 0, 0, 'Slain.');
      }
      if (hd <= 9) {
        if (Spells.immune(target, 'hold')) return Spells.result(target, 0, 0, 'Immune to hold.');
        const value = Spells.setStatus(target, 'held', 1);
        return Spells.result(target, 0, 0, value === false ? 'Free action prevents the hold.' : 'Held.');
      }
      if (hd <= 14) {
        const value = Spells.setStatus(target, 'stunned', 1);
        return Spells.result(target, 0, 0, value === false ? 'The word has no effect.' : 'Stunned.');
      }
      const value = Spells.setStatus(target, 'silenced', 1);
      return Spells.result(target, 0, 0, value === false ? 'The word has no effect.' : 'Deafened.');
    });
  }

  function campHeal(hero, target) {
    const caster = heroRecord(hero) || hero, record = heroRecord(target) || target;
    if (!caster || !record || Math.floor(num(caster.mem && caster.mem.heal)) <= 0) {
      return no('No copy of that spell is ready.');
    }
    const hp = target && target.hp !== undefined ? num(target.hp) : num(record.hp);
    if (target.dead || record.dead || hp <= -10 || target === record && num(record.hp) <= -10) {
      return no('Choose a living companion.');
    }
    const left = Rules.roll('1d4'), answer = healOne(record, left);
    if (target !== record) {
      target.hp = record.hp;
      target.dead = record.dead;
      target.stable = record.stable;
      Spells.healCures(target);
    }
    Spells.useHeroCopy(caster, 'heal');
    const note = answer.ended.length ? 'Blindness, poison and disease end.' : '';
    return { ok: true, on: [Spells.result(target, 0, answer.healed, note)] };
  }

  Object.assign(Spells.TABLE, {
    causecritical: { kind: 'harm', element: 'bludgeoning', save: false, damage: '3d8+3', apply: touchHarm },
    slayliving: { kind: 'kill', saveIndex: 0, saveDamage: '2d6+9' },
    dispelevil: { kind: 'harm', element: 'evil', apply: dispelEvil },
    heal: { kind: 'heal', dice: '1d4', cap: true, apply: applyHeal },
    bladebarrier: { kind: 'cloud', rounds: Infinity, damage: '8d8', save: true, saveIndex: 4 },
    harm: { kind: 'harm', element: 'necrotic', save: false, apply: harmTouch },
    holyword: { kind: 'harm', element: 'holy', save: false, apply: holyWord },
    destruction: { kind: 'kill', saveIndex: 0, saveDamage: '8d6' },
    resurrection: { kind: 'resurrect', campOnly: true }
  });

  const previousCamp = Spells.camp;
  if (typeof previousCamp === 'function') {
    Spells.camp = function(hero, id, target) {
      if (id === 'heal') return campHeal(hero, target);
      return previousCamp.call(this, hero, id, target);
    };
  }
}
