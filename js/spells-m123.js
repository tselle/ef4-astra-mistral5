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
    if (typeof Game !== 'undefined' && Game && typeof Game.hero === 'function') return Game.hero(f.hero);
    return null;
  };
  const fighterFor = hero => {
    if (!hero || typeof Battle === 'undefined' || !Battle || !Battle.b || !Array.isArray(Battle.b.fighters)) return null;
    return Battle.b.fighters.find(f => f.hero === hero || hero.id && f.hero === hero.id || f.hero && f.hero.id === hero.id) || null;
  };
  const strengthDice = hero => {
    const cls = hero && hero.cls;
    const group = cls && typeof CORE !== 'undefined' && CORE.CLASSES[cls] ? CORE.CLASSES[cls].group : '';
    if (group === 'war') return '1d8';
    if (cls === 'M') return '1d4';
    return '1d6';
  };
  const addedStrength = (hero, amount) => {
    const score = Math.max(3, Math.min(25, Math.floor(num(hero.str, 10))));
    const extra = Math.max(0, Math.min(100, Math.floor(num(hero.strx))));
    const cls = hero && hero.cls;
    const group = cls && typeof CORE !== 'undefined' && CORE.CLASSES[cls] ? CORE.CLASSES[cls].group : '';
    if (group === 'war' && score === 18) return { str: 18, strx: Math.min(100, (extra || 0) + amount) };
    if (group === 'war' && score < 18) {
      const total = score + amount;
      if (total <= 18) return { str: total, strx: 0 };
      return { str: 18, strx: Math.min(100, total - 18) };
    }
    return { str: Math.min(25, score + amount), strx: 0 };
  };
  const strengthActive = (hero, fx) => {
    if (!hero || !fx || typeof fx !== 'object') return false;
    if (fx.battle) {
      const fighter = fighterFor(hero);
      return !!fighter && !!Spells.statusOf(fighter).strong;
    }
    if (typeof G === 'undefined' || !G) return true;
    return num(G.time) < num(fx.until, Infinity);
  };
  const clearBattleStrength = () => {
    if (typeof G === 'undefined' || !G || !Array.isArray(G.roster)) return;
    for (const hero of G.roster) {
      if (hero.fx && hero.fx.strength && hero.fx.strength.battle) delete hero.fx.strength;
    }
  };
  const refreshFighter = f => {
    if (!f || f.side !== 'party') return;
    const hero = heroRecord(f);
    if (!hero) return;
    const fx = hero.fx && hero.fx.strength;
    if (!fx && !f.strengthBoost) return;
    const sheet = Rules.sheet(hero);
    f.hit = sheet.hit;
    f.dmg = sheet.dmg;
    f.dice = sheet.dice.slice();
    if (f.missile && sheet.missile) {
      f.missile.hit = sheet.missile.hit;
      f.missile.dmg = sheet.missile.dmg;
      f.missile.dice = sheet.missile.dice.slice();
    }
    f.strengthBoost = !!(hero.fx && hero.fx.strength);
  };
  const refreshParty = () => {
    if (typeof Battle === 'undefined' || !Battle || !Battle.b || !Array.isArray(Battle.b.fighters)) return;
    for (const fighter of Battle.b.fighters) refreshFighter(fighter);
  };
  const makeStrength = (hero, amount, level, battle) => {
    if (!hero.fx || typeof hero.fx !== 'object') hero.fx = {};
    const boosted = addedStrength(hero, amount);
    hero.fx.strength = {
      base: { str: num(hero.str, 10), strx: num(hero.strx) },
      str: boosted.str,
      strx: boosted.strx,
      battle: !!battle,
      until: battle || typeof G === 'undefined' || !G ? null : num(G.time) + 60 * Math.max(1, Math.floor(level))
    };
    return hero.fx.strength;
  };

  /* Strength is a temporary sheet modifier, so resting and expiry never leave a permanent statistic. */
  if (typeof Rules !== 'undefined' && Rules && typeof Rules.sheet === 'function') {
    const sheet = Rules.sheet;
    Rules.sheet = function(hero) {
      const fx = hero && hero.fx && hero.fx.strength;
      if (!fx || typeof fx !== 'object') return sheet(hero);
      if (!strengthActive(hero, fx)) {
        delete hero.fx.strength;
        return sheet(hero);
      }
      const oldStr = hero.str, oldStrx = hero.strx;
      hero.str = num(fx.str, oldStr);
      hero.strx = num(fx.strx, oldStrx);
      try {
        return sheet(hero);
      } finally {
        hero.str = oldStr;
        hero.strx = oldStrx;
      }
    };
  }

  /* Keep cached combat statistics in step with the temporary strength modifier. */
  if (typeof Battle !== 'undefined' && Battle) {
    const begin = Battle.begin, finish = Battle.finish, next = Battle.next, now = Battle.now;
    const auto = Battle.auto, attack = Battle.attack;
    if (typeof begin === 'function') {
      Battle.begin = function(groups, options) {
        clearBattleStrength();
        const answer = begin.call(this, groups, options);
        refreshParty();
        return answer;
      };
    }
    if (typeof finish === 'function') {
      Battle.finish = function() {
        const answer = finish.call(this);
        clearBattleStrength();
        return answer;
      };
    }
    if (typeof next === 'function') {
      Battle.next = function() {
        const answer = next.call(this);
        refreshParty();
        return answer;
      };
    }
    if (typeof now === 'function') {
      Battle.now = function() {
        const answer = now.call(this);
        refreshParty();
        return answer;
      };
    }
    if (typeof auto === 'function') {
      Battle.auto = function(f) {
        refreshFighter(f);
        return auto.call(this, f);
      };
    }
    if (typeof attack === 'function') {
      Battle.attack = function(f, target) {
        refreshFighter(f);
        refreshFighter(target);
        return attack.call(this, f, target);
      };
    }
  }

  function applyColorspray(f, id, targets) {
    const limit = targets.length ? Rules.roll('1d6') : 0;
    const chosen = new Set(targets.slice(0, limit));
    return targets.map(target => {
      if (!chosen.has(target)) return Spells.result(target, 0, 0, 'Outside the color spray.');
      if (Spells.hitDice(target) > Spells.casterLevel(f) && Spells.save(target, 4)) {
        return Spells.result(target, 0, 0, 'Saved against the color spray.');
      }
      const roll = Rules.d(6), blind = roll <= 2 || roll >= 5, stunned = roll >= 3;
      if (blind) Spells.setStatus(target, 'blind', 1);
      if (stunned) Spells.setStatus(target, 'stunned', 1);
      return Spells.result(target, 0, 0, blind && stunned ? 'Blinded and stunned.' : blind ? 'Blinded.' : 'Stunned.');
    });
  }

  function applySpook(f, id, targets) {
    return targets.map(target => {
      if (Spells.immune(target, 'fear')) return Spells.result(target, 0, 0, 'Immune to fear.');
      if (Spells.resisted(target)) return Spells.result(target, 0, 0, 'Magic resistance prevented fear.');
      if (Spells.save(target, 4)) return Spells.result(target, 0, 0, 'Saved.');
      Spells.setStatus(target, 'fleeing', 4);
      return Spells.result(target, 0, 0, 'Flees in terror.');
    });
  }

  function applyStrength(f, id, targets) {
    const level = Spells.casterLevel(f);
    return targets.map(target => {
      const hero = heroRecord(target);
      if (!hero) {
        Spells.setStatus(target, 'strong', 60 * Math.max(1, level));
        return Spells.result(target, 0, 0, 'Strength enhanced.');
      }
      const amount = Rules.roll(strengthDice(hero));
      makeStrength(hero, amount, level, true);
      Spells.setStatus(target, 'strong', 60 * Math.max(1, level));
      refreshFighter(target);
      return Spells.result(target, 0, 0, 'Strength increased by ' + amount + '.');
    });
  }

  function applyInvisibility(f, id, targets) {
    const rounds = Math.max(1, Spells.casterLevel(f));
    return targets.map(target => {
      const value = Spells.setStatus(target, 'invisible', rounds);
      return Spells.result(target, 0, 0, value === false ? 'Invisibility cannot affect this fighter.' : 'Invisible.');
    });
  }

  function applyBlindness(f, id, targets) {
    const rounds = Math.max(1, Spells.casterLevel(f));
    return targets.map(target => {
      if (Spells.immune(target, 'blind')) return Spells.result(target, 0, 0, 'Immune to blindness.');
      if (Spells.resisted(target)) return Spells.result(target, 0, 0, 'Magic resistance prevented blindness.');
      const rolled = Spells.saveRoll(target, 4);
      if (rolled.saved) return Object.assign(Spells.result(target, 0, 0, 'Saved.'), rolled);
      Spells.setStatus(target, 'blind', rounds);
      return Object.assign(Spells.result(target, 0, 0, 'Blinded.'), rolled);
    });
  }

  function applyScare(f, id, targets) {
    const rounds = Math.max(1, Spells.casterLevel(f));
    return targets.map(target => {
      if (Spells.hitDice(target) >= 6) return Spells.result(target, 0, 0, 'Too many hit dice to scare.');
      if (Spells.immune(target, 'fear')) return Spells.result(target, 0, 0, 'Immune to fear.');
      if (Spells.resisted(target)) return Spells.result(target, 0, 0, 'Magic resistance prevented fear.');
      if (Spells.save(target, 4)) return Spells.result(target, 0, 0, 'Saved.');
      Spells.setStatus(target, 'fleeing', rounds);
      return Spells.result(target, 0, 0, 'Flees in terror.');
    });
  }

  function applySlow(f, id, targets) {
    const rounds = Math.max(1, Spells.casterLevel(f));
    return targets.map(target => {
      const value = Spells.setStatus(target, 'slow', rounds);
      if (value && typeof Battle !== 'undefined' && Battle && typeof Battle.turnConditions === 'function') {
        Battle.turnConditions(target);
      }
      return Spells.result(target, 0, 0, value === false ? 'Free action prevents slow.' : 'Slowed.');
    });
  }

  function applyDispel(f, id, targets, effect, context) {
    const answer = Spells.applyDispel(targets, context, effect);
    refreshParty();
    return answer;
  }

  function applyVampiric(f, id, targets) {
    const dice = Math.min(6, Math.max(1, Math.floor(Spells.casterLevel(f) / 2))) + 'd6';
    return targets.map(target => {
      const raw = Rules.roll(dice), before = num(target.hp);
      Spells.hurt(target, raw);
      const drained = Math.max(0, before - num(target.hp));
      const healed = Spells.heal(f, drained, true);
      return Spells.result(target, drained, healed, 'The caster recovers ' + healed + ' hit points.');
    });
  }

  function campStrength(hero, target) {
    if (!hero || !target || Math.floor(num(hero.mem && hero.mem.strength)) <= 0) {
      return no('No copy of that spell is ready.');
    }
    const record = heroRecord(target) || target;
    if (!record || record.dead || num(record.hp, 0) <= -10) return no('Choose a living companion.');
    const amount = Rules.roll(strengthDice(record)), level = Spells.level(hero);
    makeStrength(record, amount, level, false);
    Spells.useHeroCopy(hero, 'strength');
    return { ok: true, on: [Spells.result(target, 0, 0, 'Strength increased by ' + amount + '.')] };
  }

  const camp = Spells.camp;
  if (typeof camp === 'function') {
    Spells.camp = function(hero, id, target) {
      if (id === 'strength') return campStrength(hero, target);
      return camp.call(this, hero, id, target);
    };
  }

  Object.assign(Spells.TABLE, {
    colorspray: { kind: 'harm', element: 'mind', apply: applyColorspray },
    spook: { kind: 'harm', element: 'fear', apply: applySpook },
    stinking: { kind: 'cloud', rounds: 3 },
    mirror: { kind: 'status', status: 'mirror', rounds: '2d4' },
    strength: { kind: 'status', apply: applyStrength },
    knock: { kind: 'knock' },
    web: { kind: 'cloud' },
    invisibility: { kind: 'status', apply: applyInvisibility },
    blindness: { kind: 'harm', element: 'blind', apply: applyBlindness },
    scare: { kind: 'harm', element: 'fear', apply: applyScare },
    slow: { kind: 'harm', element: 'mind', apply: applySlow },
    dispel: { kind: 'dispel', apply: applyDispel },
    vampiric: { kind: 'harm', element: 'necrotic', apply: applyVampiric }
  });
}
