'use strict';
const Generate = (() => {
  const FLOORS = [1, 1, 1, 1, 2, 2, 2, 3, 3, 5];
  const SIZES = { 1: 1, 2: 2, 3: 3, 5: 4 };
  const THEMES = [
    ['vermin', 'fungus', 'beasts', 'bandits', 'goblinoid', 'swamp', 'lycanthrope', 'undead', 'goblinoid', 'undead'],
    ['vermin', 'beasts', 'menagerie', 'wizard', 'lycanthrope', 'swamp', 'frozen', 'giants', 'demons', 'dragon'],
    ['beasts', 'swamp', 'elemental', 'menagerie', 'underdark', 'devils', 'giants', 'undead', 'dragon', 'demons'],
    ['beasts', 'elemental', 'menagerie', 'frozen', 'wizard', 'underdark', 'demons', 'giants', 'devils', 'dragon'],
    ['giants', 'underdark', 'dragon', 'wizard', 'demons', 'devils', 'undead', 'giants', 'dragon', 'undead']
  ];

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a += 0x6D2B79F5;
      let t = a;
      t = Math.imul(t ^ t >>> 15, t | 1);
      t ^= t + Math.imul(t ^ t >>> 7, t | 61);
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function spec(t, i) {
    const theme = THEMES[t - 1][i - 1];
    const floors = FLOORS[i - 1];
    const id = `adv${t}_${i}`;
    const code = `T${t}-${String(i).padStart(2, '0')}`;
    const seed = 7919 * t + 104729 * i + 31 * theme.length;
    return { t, i, id, code, theme, level: 4 * t - 3, size: SIZES[floors], floors, seed };
  }

  function bands() {
    const files = [];
    for (let t = 1; t <= 5; t++) {
      if (!Generate.stories || !Generate.beasts || !Generate.pools) continue;
      if (!Generate.stories[t] || !Generate.beasts[t] || !Generate.pools[t]) continue;
      if (typeof Generate.band !== 'function') continue;
      files.push(Generate.band(t));
    }
    return files;
  }

  return { rng, spec, bands, beasts: {}, pools: {}, stories: {} };
})();
