'use strict';
const Adventure = (() => {
  const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
  const yes = () => ({ ok: true });
  const no = why => ({ ok: false, why });
  const num = (value, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  };

  function module() {
    return G && own(WORLD.modules, G.module) ? WORLD.modules[G.module] : null;
  }

  function living() {
    return Game.party().filter(hero => !hero.dead);
  }

  function currentMap() {
    return G ? World.map() : null;
  }

  function event(letter) {
    const m = currentMap();
    return m && m.ev && typeof letter === 'string' && own(m.ev, letter) ? m.ev[letter] : null;
  }

  function doneFlag(key) {
    return !!(G && G.flags && G.flags[key]);
  }

  function setFlag(key) {
    if (!G.flags) G.flags = {};
    G.flags[key] = true;
  }

  function collect(letter) {
    const m = currentMap(), e = event(letter);
    if (!G || !m || !e) return { gold: 0, items: [] };
    const key = G.map + ':' + letter;
    if (doneFlag(key)) return { gold: 0, items: [] };
    setFlag(key);
    const gold = num(e.gold);
    G.gold = num(G.gold) + gold;
    const items = [];
    for (const ref of e.items || []) {
      const definition = item(ref), to = Game.give(ref);
      items.push({ name: definition ? definition.name : ref, to });
    }
    if (e.quest) setFlag('q:' + e.quest);
    return { gold, items };
  }

  function harm(hero, n) {
    if (!hero) return 0;
    const amount = Math.max(0, num(n));
    hero.hp = Math.max(-10, num(hero.hp) - amount);
    if (hero.hp <= -10) hero.dead = true;
    return amount;
  }

  function spring(trap) {
    const m = currentMap(), able = Game.able();
    if (!m || !able.length) return [];
    const all = trap === 'stones' || trap === 'rune' || trap === 'gas';
    let targets;
    if (all) targets = able;
    else if (trap === 'pit' || trap === 'spear') targets = able.slice(0, 1);
    else if (trap === 'dart' || trap === 'blade') targets = [able[Rules.d(able.length) - 1]];
    else return [];
    const level = num(m.lvl, 1) || 1, dice = Math.max(1, Math.round(level / (all ? 3 : 2)));
    const hurt = [];
    for (const hero of targets) {
      let n = Rules.roll(dice + 'd6');
      if (all) {
        const saves = Rules.sheet(hero).saves, save = saves[trap === 'gas' ? 0 : 3];
        if (Rules.d(20) >= save) n = Math.floor(n / 2);
      }
      harm(hero, n);
      hurt.push({ name: hero.name, n });
    }
    return hurt;
  }

  function shareXp(total) {
    const heroes = living();
    if (!heroes.length) return 0;
    const each = Math.max(0, Math.floor(num(total) / heroes.length));
    for (const hero of heroes) Rules.award(hero, each);
    return each;
  }

  function open(letter) {
    const m = currentMap(), e = event(letter);
    if (!G || !m || !e || e.t !== 'chest') return no('There is no chest there.');
    const key = G.map + ':' + letter;
    if (doneFlag(key)) return no('That chest is already open.');
    if (e.guard !== undefined && !doneFlag(G.map + ':' + e.guard)) {
      return { ok: false, why: 'Its guard is still standing.', guard: e.guard };
    }
    const hurt = e.trap ? spring(e.trap) : [], got = collect(letter);
    shareXp(got.gold);
    return { ok: true, text: e.text, hurt, gold: got.gold, items: got.items };
  }

  function won(letter, slain) {
    if (!G) return { xp: 0, gold: 0, items: [] };
    let xp = 0, monsterGold = 0;
    if (!G.bestiary) G.bestiary = {};
    for (const id of slain || []) {
      if (!own(WORLD.monsters, id)) continue;
      const monster = WORLD.monsters[id];
      xp += num(monster.xp);
      monsterGold += num(Rules.roll(monster.gold === undefined ? 0 : monster.gold));
      const old = own(G.bestiary, id) ? G.bestiary[id] : {};
      G.bestiary[id] = {
        seen: old.seen || 0,
        fought: old.fought || 0,
        slain: num(old.slain) + 1
      };
    }
    G.gold = num(G.gold) + monsterGold;
    const got = letter === null ? { gold: 0, items: [] } : collect(letter);
    const gold = monsterGold + got.gold;
    shareXp(xp + gold);
    return { xp, gold, items: got.items };
  }

  function state(id) {
    if (!G) return 'offer';
    if (G.quests && G.quests[id] === 'paid') return 'paid';
    const quest = own(WORLD.quests, id) ? WORLD.quests[id] : null;
    const deed = quest && quest.needItem ? Game.has(quest.needItem) : doneFlag('q:' + id);
    if (deed) return 'ready';
    return G.quests && G.quests[id] === 'taken' ? 'taken' : 'offer';
  }

  function take(ref) {
    for (const hero of Game.party()) {
      if (!Array.isArray(hero.inv)) continue;
      const at = hero.inv.indexOf(ref);
      if (at >= 0) {
        hero.inv.splice(at, 1);
        return true;
      }
    }
    return false;
  }

  function pay(id) {
    const quest = WORLD.quests[id];
    if (quest.needItem) take(quest.needItem);
    G.gold = num(G.gold) + num(quest.gold);
    const amount = Math.max(5, 5 * Math.round(num(quest.xp) * 0.25 / 5));
    for (const hero of living()) Rules.award(hero, amount);
    if (!G.quests) G.quests = {};
    G.quests[id] = 'paid';
    Game.note(quest.name + ': ' + quest.done);
  }

  function offer(id, offered) {
    const quest = WORLD.quests[id];
    if (!G.quests) G.quests = {};
    G.quests[id] = 'taken';
    offered.push(id);
    Game.note((quest ? quest.name + ': ' + quest.offer : id));
  }

  function hall() {
    const m = module(), result = { paid: [], offered: [], finished: false };
    if (!G || !m) return result;
    if (!G.quests) G.quests = {};
    const main = Array.isArray(m.quests) ? m.quests : [], side = Array.isArray(m.side) ? m.side : [];
    const payReady = id => {
      if (state(id) !== 'ready') return;
      pay(id);
      result.paid.push(id);
      if (id === m.final) result.finished = true;
    };
    for (let i = 0; i < main.length; i++) {
      const beforePaid = main.slice(0, i).every(id => G.quests[id] === 'paid');
      if (beforePaid) payReady(main[i]);
    }
    for (const id of side) payReady(id);
    const next = main.find(id => G.quests[id] !== 'paid');
    if (next && (!G.quests[next] || G.quests[next] === 'offer')) offer(next, result.offered);
    for (const id of side) {
      if (G.quests[id] !== 'paid' && G.quests[id] !== 'taken') offer(id, result.offered);
    }
    if (result.finished) {
      G.won = true;
      if (!Array.isArray(G.done)) G.done = [];
      if (!G.done.includes(G.module)) G.done.push(G.module);
    }
    return result;
  }

  function rest(hero, amount) {
    hero.hp = Math.min(hero.maxhp, hero.hp + amount);
    Rules.fillPrep(hero);
    Rules.ready(hero);
  }

  function inn() {
    const party = Game.party();
    if (!party.length) return no('There is nobody to stay at the inn.');
    const cost = party.length;
    if (num(G.gold) < cost) return no('There is not enough gold for a bed.');
    G.gold = num(G.gold) - cost;
    G.time = (Math.floor(num(G.time) / 1440) + 1) * 1440 + 420;
    G.march = 0;
    for (const hero of living()) rest(hero, 3);
    return yes();
  }

  function weighted(table) {
    if (!Array.isArray(table) || !table.length) return null;
    const total = table.reduce((sum, entry) => sum + Math.max(0, num(entry.w)), 0);
    if (total <= 0) return null;
    let roll = Rules.random() * total;
    for (const entry of table) {
      roll -= Math.max(0, num(entry.w));
      if (roll < 0) return entry.mons || null;
    }
    return table[table.length - 1].mons || null;
  }

  function camp() {
    const m = currentMap();
    if (!G || !m) return no('There is nowhere to camp.');
    if (m.safe) return no('It is not safe to camp here.');
    G.time = num(G.time) + 480;
    if (m.wander && Rules.d(100) <= 35) {
      return { ok: false, why: 'Something attacks the camp.', mons: weighted(m.wander.table) };
    }
    for (const hero of living()) rest(hero, 1);
    G.march = 0;
    return yes();
  }

  function wander() {
    const m = currentMap();
    if (!G || !m || !m.wander || Rules.random() >= num(m.wander.p)) return null;
    return weighted(m.wander.table);
  }

  function train(hero) {
    if (!G || !hero || !Rules.canTrain(hero)) return no('This hero cannot train yet.');
    const cost = 100 * num(hero.lvl);
    if (num(G.gold) < cost) return no('There is not enough gold for training.');
    const gain = Rules.raise(hero);
    G.gold = num(G.gold) - cost;
    return { ok: true, gain };
  }

  function stock(service) {
    const m = module();
    if (!m) return [];
    if (m.shops && Array.isArray(m.shops[service])) return m.shops[service].slice();
    const limit = service === 'armory' ? 200 : service === 'store' ? 100 : null;
    const kinds = service === 'armory' ? ['w', 'r', 'a', 's'] : service === 'apothecary' ? ['p'] :
      service === 'store' ? ['w', 'r', 'a', 's', 'p'] : [];
    return Object.keys(CORE.ITEMS).filter(id => {
      const definition = CORE.ITEMS[id];
      return kinds.includes(definition.t) && (limit === null || num(definition.price) <= limit);
    });
  }

  function buy(hero, id) {
    const definition = item(id);
    if (!G || !hero || !definition) return no('That item is not available.');
    if (!Array.isArray(hero.inv)) hero.inv = [];
    const price = num(definition.price);
    if (num(G.gold) < price) return no('There is not enough gold.');
    G.gold = num(G.gold) - price;
    hero.inv.push(id);
    return yes();
  }

  function sell(hero, index) {
    if (!G || !hero || !Array.isArray(hero.inv)) return no('That hero has no pack.');
    const at = Number(index);
    if (!Number.isInteger(at) || at < 0 || at >= hero.inv.length) return no('Choose an item from the pack.');
    const ref = hero.inv[at], definition = item(ref);
    if (!definition) return no('That item is not available.');
    if (definition.t === 'q') return no('Quest items cannot be sold.');
    const price = definition.t === 'v' ? num(definition.price) : Math.floor(num(definition.price) / 2);
    hero.inv.splice(at, 1);
    G.gold = num(G.gold) + price;
    return { ok: true, price };
  }

  function travel(moduleId) {
    if (!G || !own(WORLD.modules, moduleId)) return no('That adventure is not available.');
    const next = WORLD.modules[moduleId], hub = WORLD.maps[next.hub], start = hub && hub.start;
    if (!hub || !start) return no('That adventure has no starting place.');
    G.module = moduleId;
    G.time = (Math.floor(num(G.time) / 1440) + 14) * 1440 + 480;
    G.march = 0;
    for (const hero of G.roster || []) if (!hero.dead) Game.prepare(hero);
    World.go(next.hub, start.x, start.y, start.dir);
    return yes();
  }

  return { module, living, collect, open, spring, harm, shareXp, won, state, hall, inn, camp, wander, train, stock, buy, sell, travel };
})();
