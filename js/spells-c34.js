'use strict';
{
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };
  const extend = (target, name, rounds) => {
    const current = Number(Spells.statusOf(target)[name]) || 0;
    return Spells.setStatus(target, name, Math.max(current, rounds));
  };

  /* Remove paralysis affects no more than four members of the company. */
  function applyRemovePara(f, id, targets) {
    const chosen = targets.slice(0, 4);
    return targets.map(target => {
      if (!chosen.includes(target)) return Spells.result(target, 0, 0, 'Outside the four companions.');
      const ended = Spells.removePara(target);
      return Spells.result(target, 0, 0, ended.length ? 'Paralysis ends.' : 'No paralysis to remove.');
    });
  }

  /* The robe gives AC 5, improving after each three levels above fifth. */
  function applyVestment(f, id, targets) {
    const level = Math.max(1, Spells.casterLevel(f));
    const ac = 5 - Math.floor(Math.max(0, level - 5) / 3);
    return targets.map(target => {
      target.ac = ac;
      return Spells.result(target, 0, 0, 'Armor class ' + ac + '.');
    });
  }

  function applyCauseBlind(f, id, targets) {
    return targets.map(target => {
      if (Spells.immune(target, 'blind')) return Spells.result(target, 0, 0, 'Immune to blindness.');
      if (Spells.resisted(target)) return Spells.result(target, 0, 0, 'Magic resistance prevented blindness.');
      const rolled = Spells.saveRoll(target, 4);
      if (rolled.saved) return Object.assign(Spells.result(target, 0, 0, 'Saved.'), rolled);
      const value = Spells.setStatus(target, 'blind', 1);
      const note = value === false ? 'Blindness cannot affect this fighter.' : 'Blinded for a round.';
      return Object.assign(Spells.result(target, 0, 0, note), rolled);
    });
  }

  function applyCauseSerious(f, id, targets, effect) {
    const damage = targets.length ? Rules.roll(effect.damage || '2d8+1') : 0;
    return targets.map(target => {
      if (Spells.immune(target, effect.element)) return Spells.result(target, 0, 0, 'Immune to that harm.');
      if (Spells.resisted(target)) return Spells.result(target, 0, 0, 'Magic resistance prevented the harm.');
      Spells.hurt(target, damage);
      return Spells.result(target, damage, 0, 'The touch tears.');
    });
  }

  function applyFreeAction(f, id, targets) {
    const rounds = Math.max(1, Spells.casterLevel(f));
    return targets.map(target => {
      const value = extend(target, 'free', rounds);
      return Spells.result(target, 0, 0, value === false ? 'Free action cannot affect this fighter.' : 'Free from holds, webs and slow');
    });
  }

  function applyProtection10(f, id, targets) {
    return targets.map(target => {
      const value = extend(target, 'warded', 20);
      return Spells.result(target, 0, 0, value === false ? 'Protection cannot affect this fighter.' : 'Protected against evil');
    });
  }

  Object.assign(Spells.TABLE, {
    dispelc: { kind: 'dispel' },
    removepara: { kind: 'cure', apply: applyRemovePara },
    vestment: { kind: 'status', apply: applyVestment },
    causeblind: { kind: 'harm', element: 'blind', apply: applyCauseBlind },
    cureblind: { kind: 'cure', end: 'blind' },
    causeserious: { kind: 'harm', element: 'bludgeoning', damage: '2d8+1', save: false, apply: applyCauseSerious },
    freeaction: { kind: 'status', apply: applyFreeAction },
    protevil10: { kind: 'status', apply: applyProtection10 }
  });
}
