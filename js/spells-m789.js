'use strict';
{
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };

  /* Roll the fire damage before making any of the area's saving throws. */
  function fireHarm(targets, dice, spheres) {
    let raw = 0;
    if (targets.length) {
      for (let i = 0; i < spheres; i++) raw += Rules.roll(dice);
    }
    return targets.map(target => {
      if (Spells.immune(target, 'fire')) return Spells.result(target, 0, 0, 'Immune to that harm.');
      if (Spells.resisted(target)) return Spells.result(target, 0, 0, 'Magic resistance prevented the harm.');
      let damage = raw;
      const resistant = !!Spells.statusOf(target).resist;
      if (resistant) damage = Math.floor(damage / 2);
      const rolled = Spells.saveRoll(target, 4, resistant ? 3 : 0);
      let note = '';
      if (rolled.saved) {
        damage = Math.floor(damage / 2);
        note = 'Saved for half harm.';
      }
      Spells.hurt(target, damage);
      return Object.assign(Spells.result(target, damage, 0, note), rolled);
    });
  }

  function applyDelayed(f, id, targets) {
    const level = Math.max(1, Math.floor(Spells.casterLevel(f)));
    const diceCount = Math.min(10, level);
    return fireHarm(targets, diceCount + 'd6+' + diceCount, 1);
  }

  function applyMeteor(f, id, targets) {
    /* Four spheres are rolled separately, then one save halves the total. */
    return fireHarm(targets, '10d4', 4);
  }

  /* Power word blind spends a pool of 100 current hit points, weakest first. */
  function applyPwblind(f, id, targets, effect) {
    const ordered = Spells.byHp(targets, Infinity);
    const chosen = new Set();
    let left = num(effect.maxHp, 100);
    for (const target of ordered) {
      const hp = Math.max(0, Spells.hitPoints(target));
      if (hp <= 0 || hp > left) continue;
      chosen.add(target);
      left -= hp;
    }
    return targets.map(target => {
      if (!chosen.has(target)) return Spells.result(target, 0, 0, 'Outside the power word.');
      const value = Spells.setStatus(target, 'blind', num(effect.rounds, 1));
      const note = value === false ? 'Blindness cannot affect this fighter.' : 'Blinded.';
      return Spells.result(target, 0, 0, note);
    });
  }

  Object.assign(Spells.TABLE, {
    delayed: { kind: 'harm', element: 'fire', save: true, apply: applyDelayed },
    finger: { kind: 'kill', saveIndex: 0, saveDamage: '2d8+1' },
    pwstun: { kind: 'power', maxHp: 90, status: 'stunned', rounds: 1, note: 'Stunned.' },
    incendiary: { kind: 'cloud', rounds: 3, save: false },
    pwblind: { kind: 'power', maxHp: 100, status: 'blind', rounds: 1, apply: applyPwblind },
    meteor: { kind: 'harm', element: 'fire', save: true, apply: applyMeteor },
    pwkill: { kind: 'power', maxHp: 60, kill: true, note: 'Slain.' }
  });
}
