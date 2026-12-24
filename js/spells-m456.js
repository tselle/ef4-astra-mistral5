'use strict';
{
  const fighters = () => {
    if (typeof Battle === 'undefined' || !Battle || !Battle.b || !Array.isArray(Battle.b.fighters)) return [];
    return Battle.b.fighters;
  };
  const active = f => !!f && !f.dead && !f.left && Number(f.hp) > 0;
  const distance = (a, b) => Math.max(Math.abs(Number(a.x) - Number(b.x)), Math.abs(Number(a.y) - Number(b.y)));

  function applyStoneskin(f, id, targets) {
    const blows = targets.length ? Rules.roll('1d4') + Math.floor(Spells.casterLevel(f) / 2) : 0;
    return targets.map(target => {
      const old = Number(Spells.statusOf(target).stone) || 0;
      const value = Spells.setStatus(target, 'stone', Math.max(old, blows));
      const note = value === false ? 'Stone skin cannot affect this fighter.' : 'Stone skin turns ' + blows + ' blows.';
      return Spells.result(target, 0, 0, note);
    });
  }

  function applyFear(f, id, targets) {
    const rounds = Math.max(1, Spells.casterLevel(f));
    return targets.map(target => {
      if (Spells.immune(target, 'fear')) return Spells.result(target, 0, 0, 'Immune to fear.');
      if (Spells.resisted(target)) return Spells.result(target, 0, 0, 'Magic resistance prevented fear.');
      const rolled = Spells.saveRoll(target, 4);
      if (rolled.saved) return Object.assign(Spells.result(target, 0, 0, 'Saved.'), rolled);
      Spells.setStatus(target, 'fleeing', rounds);
      return Object.assign(Spells.result(target, 0, 0, 'Flees in terror.'), rolled);
    });
  }

  function chainStrike(f, target, dice) {
    if (Spells.immune(target, 'lightning')) return Spells.result(target, 0, 0, 'Immune to lightning.');
    if (Spells.resisted(target)) return Spells.result(target, 0, 0, 'Magic resistance prevented the lightning.');
    const damage = Rules.roll(dice + 'd6');
    Spells.hurt(target, damage);
    return Spells.result(target, damage, 0, 'Lightning strikes.');
  }

  function applyChain(f, id, targets) {
    const out = [];
    for (const first of targets) {
      let current = first, dice = Math.min(12, Math.max(1, Math.floor(Spells.casterLevel(f))));
      const hit = new Set([first]);
      out.push(chainStrike(f, first, dice));
      while (dice > 1) {
        const next = fighters().filter(other => active(other) && other.side !== f.side && !hit.has(other)).sort((a, b) => {
          return distance(current, a) - distance(current, b) || String(a.id).localeCompare(String(b.id));
        })[0];
        if (!next) break;
        dice -= 1;
        hit.add(next);
        out.push(chainStrike(f, next, dice));
        current = next;
      }
    }
    return out;
  }

  function applyFleshstone(f, id, targets) {
    return targets.map(target => {
      if (Spells.immune(target, 'petrify')) return Spells.result(target, 0, 0, 'Immune to petrification.');
      if (Spells.resisted(target)) return Spells.result(target, 0, 0, 'Magic resistance prevented petrification.');
      const rolled = Spells.saveRoll(target, 2);
      if (rolled.saved) return Object.assign(Spells.result(target, 0, 0, 'Saved.'), rolled);
      /* The battle conditions use a permanent hold for the immobile statue. */
      const value = Spells.setStatus(target, 'held', Infinity);
      const note = value === false ? 'Petrification cannot affect this fighter.' : 'Turned to stone.';
      return Object.assign(Spells.result(target, 0, 0, note), rolled);
    });
  }

  function applyDeathspell(f, id, targets) {
    let left = targets.length ? Rules.roll('4d20') : 0;
    const ordered = targets.slice().sort((a, b) => Spells.hitDice(a) - Spells.hitDice(b) || String(a.id).localeCompare(String(b.id)));
    return ordered.map(target => {
      const hd = Spells.hitDice(target);
      if (hd > 8) return Spells.result(target, 0, 0, 'Too many hit dice for death spell.');
      if (Spells.immune(target, 'death')) return Spells.result(target, 0, 0, 'Immune to death magic.');
      if (hd > left) return Spells.result(target, 0, 0, 'Not enough hit dice remain.');
      left -= hd;
      Spells.hurt(target, 100000);
      return Spells.result(target, 0, 0, 'Snuffed out.');
    });
  }

  Object.assign(Spells.TABLE, {
    stoneskin: { kind: 'status', apply: applyStoneskin },
    fear: { kind: 'harm', element: 'fear', apply: applyFear },
    holdmonster: { kind: 'hold', status: 'held', save: false },
    cloudkill: { kind: 'cloud', rounds: 3, damage: '4d6', save: 0, saveIndex: 0, threshold: 20 },
    chain: { kind: 'harm', element: 'lightning', apply: applyChain },
    disintegrate: { kind: 'kill', saveIndex: 0 },
    fleshstone: { kind: 'harm', element: 'petrify', apply: applyFleshstone },
    deathspell: { kind: 'kill', element: 'death', apply: applyDeathspell }
  });
}
