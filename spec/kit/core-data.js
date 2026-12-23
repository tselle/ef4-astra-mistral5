'use strict';
/* Emberfall kit: core data. The shared vocabulary of the exchange format (see EXCHANGE.md) with its pinned numbers.
   Plain data, no page access. Works as a classic browser script (global CORE) and in Node (module.exports). */
const CORE = {};

CORE.ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
CORE.SLOTS = ['melee', 'missile', 'armor', 'shield', 'ring1', 'ring2', 'cloak', 'boots', 'gloves', 'belt', 'neck', 'charm'];
CORE.ALIGNMENTS = { LG: 'Lawful Good', NG: 'Neutral Good', CG: 'Chaotic Good', LN: 'Lawful Neutral', TN: 'True Neutral', CN: 'Chaotic Neutral', LE: 'Lawful Evil', NE: 'Neutral Evil', CE: 'Chaotic Evil' };

/* adj: racial adjustment. cls: legal classes. lim: lowest and highest score before the adjustment. */
CORE.RACES = {
  human: { name: 'Human', mv: 12, adj: {}, cls: 'FPRMCT', lim: {} },
  dwarf: { name: 'Dwarf', mv: 10, adj: { con: 1, cha: -1 }, cls: 'FCT', lim: { str: [8, 18], dex: [3, 17], con: [11, 18], cha: [3, 17] } },
  elf: { name: 'Elf', mv: 12, adj: { dex: 1, con: -1 }, cls: 'FRMCT', lim: { dex: [6, 18], con: [7, 18], int: [8, 18], cha: [8, 18] } },
  gnome: { name: 'Gnome', mv: 10, adj: { int: 1, wis: -1 }, cls: 'FCT', lim: { str: [6, 18], con: [8, 18], int: [6, 18] } },
  halfelf: { name: 'Half-Elf', mv: 12, adj: {}, cls: 'FRMCT', lim: { dex: [6, 18], con: [6, 18], int: [4, 18] } },
  halfling: { name: 'Halfling', mv: 10, adj: { dex: 1, str: -1 }, cls: 'FCT', lim: { str: [7, 18], dex: [7, 18], con: [10, 18], int: [6, 18], wis: [3, 17] } }
};

/* group: which to-hit, save and hit-point column to use. */
CORE.CLASSES = {
  F: { name: 'Fighter', group: 'war', hd: 10, min: { str: 9 }, prime: ['str'], gold: '5d4', align: ['LG', 'NG', 'CG', 'LN', 'TN', 'CN', 'LE', 'NE', 'CE'] },
  P: { name: 'Paladin', group: 'war', hd: 10, min: { str: 12, con: 9, wis: 13, cha: 17 }, prime: ['str', 'cha'], gold: '5d4', align: ['LG'] },
  R: { name: 'Ranger', group: 'war', hd: 10, min: { str: 13, dex: 13, con: 14, wis: 14 }, prime: ['str', 'dex', 'wis'], gold: '5d4', align: ['LG', 'NG', 'CG'] },
  M: { name: 'Mage', group: 'wiz', hd: 4, min: { int: 9 }, prime: ['int'], gold: '1d4+1', align: ['LG', 'NG', 'CG', 'LN', 'TN', 'CN', 'LE', 'NE', 'CE'] },
  C: { name: 'Cleric', group: 'pri', hd: 8, min: { wis: 9 }, prime: ['wis'], gold: '3d6', align: ['LG', 'NG', 'CG', 'LN', 'TN', 'CN', 'LE', 'NE', 'CE'] },
  T: { name: 'Thief', group: 'rog', hd: 6, min: { dex: 9 }, prime: ['dex'], gold: '2d6', align: ['NG', 'CG', 'LN', 'TN', 'CN', 'LE', 'NE', 'CE'] }
};

/* XP[cls][lvl - 1] is the experience needed to be that level. */
CORE.XP = {
  F: [0, 2000, 4000, 8000, 16000, 32000, 64000, 125000, 250000, 500000, 750000, 1000000, 1250000, 1500000, 1750000, 2000000, 2250000, 2500000, 2750000, 3000000],
  P: [0, 2250, 4500, 9000, 18000, 36000, 75000, 150000, 300000, 600000, 900000, 1200000, 1500000, 1800000, 2100000, 2400000, 2700000, 3000000, 3300000, 3600000],
  R: [0, 2250, 4500, 9000, 18000, 36000, 75000, 150000, 300000, 600000, 900000, 1200000, 1500000, 1800000, 2100000, 2400000, 2700000, 3000000, 3300000, 3600000],
  M: [0, 2500, 5000, 10000, 20000, 40000, 60000, 90000, 135000, 250000, 375000, 750000, 1125000, 1500000, 1875000, 2250000, 2625000, 3000000, 3375000, 3750000],
  C: [0, 1500, 3000, 6000, 13000, 27500, 55000, 110000, 225000, 450000, 675000, 900000, 1125000, 1350000, 1575000, 1800000, 2025000, 2250000, 2475000, 2700000],
  T: [0, 1250, 2500, 5000, 10000, 20000, 40000, 70000, 110000, 160000, 220000, 440000, 660000, 880000, 1100000, 1320000, 1540000, 1760000, 1980000, 2200000]
};

/* Spell slots: one string per character level, one digit per spell level. Paladins begin at level 9. */
CORE.SLOTS_M = ['1', '2', '21', '32', '421', '422', '4321', '4332', '43321', '44322', '44433', '444441', '555442', '5554421', '5555521', '55555321', '55555332', '555553321', '555553331', '555554332'];
CORE.SLOTS_C = ['1', '2', '21', '32', '331', '332', '3321', '3332', '44321', '44332', '544321', '655322', '666422', '6665321', '6666421', '7776431', '7777532', '8888642', '9988642', '9998752'];
CORE.SLOTS_P = ['', '', '', '', '', '', '', '', '1', '2', '21', '22', '221', '321', '3211', '3321', '3331', '3331', '3332', '3333'];

/* Saving throws: [highest level this row covers, [paralysis/poison/death, rod/staff/wand, petrify/polymorph, breath, spell]] */
CORE.SAVES = {
  war: [[0, [16, 18, 17, 20, 19]], [2, [14, 16, 15, 17, 17]], [4, [13, 15, 14, 16, 16]], [6, [11, 13, 12, 13, 14]], [8, [10, 12, 11, 12, 13]], [10, [8, 10, 9, 9, 11]], [12, [7, 9, 8, 8, 10]], [14, [5, 7, 6, 5, 8]], [16, [4, 6, 5, 4, 7]], [99, [3, 5, 4, 4, 6]]],
  pri: [[3, [10, 14, 13, 16, 15]], [6, [9, 13, 12, 15, 14]], [9, [7, 11, 10, 13, 12]], [12, [6, 10, 9, 12, 11]], [15, [5, 9, 8, 11, 10]], [18, [4, 8, 7, 10, 9]], [99, [2, 6, 5, 8, 7]]],
  rog: [[4, [13, 14, 12, 16, 15]], [8, [12, 12, 11, 15, 13]], [12, [11, 10, 10, 14, 11]], [16, [10, 8, 9, 13, 9]], [99, [9, 6, 8, 12, 7]]],
  wiz: [[5, [14, 11, 13, 15, 12]], [10, [13, 9, 11, 13, 10]], [15, [11, 7, 9, 11, 8]], [99, [10, 5, 7, 9, 6]]]
};

/* Strength: score: [to hit, damage, force a door on d20 or less]. STRENGTH_18 is for warriors with 18 and strx above 0. */
CORE.STRENGTH = { 3: [-3, -1, 2], 4: [-2, -1, 3], 5: [-2, -1, 3], 6: [-1, 0, 4], 7: [-1, 0, 4], 8: [0, 0, 5], 9: [0, 0, 5], 10: [0, 0, 6], 11: [0, 0, 6], 12: [0, 0, 7], 13: [0, 0, 7], 14: [0, 0, 8], 15: [0, 0, 8], 16: [0, 1, 9], 17: [1, 1, 10], 18: [1, 2, 11], 19: [3, 7, 16], 20: [3, 8, 17], 21: [4, 9, 17], 22: [4, 10, 18], 23: [5, 11, 18], 24: [6, 12, 19], 25: [7, 14, 19] };
CORE.STRENGTH_18 = [[50, [1, 3, 12]], [75, [2, 3, 13]], [90, [2, 4, 14]], [99, [2, 5, 15]], [100, [3, 6, 16]]];
/* Dexterity: score: [missile to hit, armor class]. Constitution: score: hit points a level; only warriors gain more than +2. */
CORE.DEXTERITY = { 3: [-3, 4], 4: [-2, 3], 5: [-1, 2], 6: [0, 1], 7: [0, 0], 8: [0, 0], 9: [0, 0], 10: [0, 0], 11: [0, 0], 12: [0, 0], 13: [0, 0], 14: [0, 0], 15: [0, -1], 16: [1, -2], 17: [2, -3], 18: [2, -4], 19: [3, -4] };
CORE.CONSTITUTION = { 3: -2, 4: -1, 5: -1, 6: -1, 7: 0, 8: 0, 9: 0, 10: 0, 11: 0, 12: 0, 13: 0, 14: 0, 15: 1, 16: 2, 17: 3, 18: 4, 19: 5 };
/* Thief skills at level 1, gain per level, and racial change: open locks, find traps, move silently, hide in shadows, hear noise */
CORE.THIEF = { base: { ol: 25, ft: 22, ms: 24, hs: 18, hn: 18 }, per: { ol: 6, ft: 6, ms: 6, hs: 5.5, hn: 4 },
  race: { human: {}, dwarf: { ol: 10, ft: 15 }, elf: { ol: -5, ms: 5, hs: 10, hn: 5 }, gnome: { ol: 5, ft: 10, ms: 5, hs: 5, hn: 10 }, halfelf: { hs: 5 }, halfling: { ol: 5, ft: 5, ms: 10, hs: 15, hn: 5 } } };
/* Turning undead: TURN[column][rank - 1]. A number is the d20 roll needed, T turns without a roll, D destroys, - is hopeless.
   Column: cleric level 1 to 9 is 0 to 8, 10 and 11 are 9, 12 and 13 are 10, 14 and up are 11. A paladin counts as level - 2. */
CORE.TURN = ['10 13 16 19 20 - - - - - - - -', '7 10 13 16 19 20 - - - - - - -', '4 7 10 13 16 19 20 - - - - - -', 'T 4 7 10 13 16 19 20 - - - - -', 'T T 4 7 10 13 16 19 20 - - - -', 'D T T 4 7 10 13 16 19 20 - - -', 'D D T T 4 7 10 13 16 19 20 - -', 'D D D T T 4 7 10 13 16 19 20 -', 'D D D D T T 4 7 10 13 16 19 20', 'D D D D D T T 4 7 10 13 16 19', 'D D D D D D T T 4 7 10 13 16', 'D D D D D D D T T 4 7 10 13'].map(r => r.split(' '));

/* What each class may use, by item `base`. A missing entry means no limit. */
CORE.CLASS_GEAR = {
  M: { weapons: ['dagger', 'staff', 'dart', 'sling'], armor: [], shield: false },
  C: { weapons: ['mace', 'flail', 'morningstar', 'warhammer', 'club', 'staff', 'sling'], shield: true },
  T: { weapons: ['dagger', 'shortsword', 'longsword', 'broadsword', 'club', 'dart', 'sling', 'shortbow', 'handxbow'], armor: ['leather', 'padded', 'studded', 'elvenchain'], shield: false }
};

/* The core items. Everything else a file uses travels inside that file. */
CORE.ITEMS = {
  longsword: { name: 'Long Sword', t: 'w', price: 15, base: 'longsword', dmg: '1d8', dmgL: '1d12', speed: 5 },
  broadsword: { name: 'Broad Sword', t: 'w', price: 10, base: 'broadsword', dmg: '2d4', dmgL: '1d6+1', speed: 5 },
  shortsword: { name: 'Short Sword', t: 'w', price: 10, base: 'shortsword', dmg: '1d6', dmgL: '1d8', speed: 3 },
  bastardsword: { name: 'Bastard Sword', t: 'w', price: 25, base: 'bastardsword', dmg: '2d4', dmgL: '2d8', speed: 8, two: true },
  twohander: { name: 'Two-Handed Sword', t: 'w', price: 50, base: 'twohander', dmg: '1d10', dmgL: '3d6', speed: 10, two: true, large: true },
  scimitar: { name: 'Scimitar', t: 'w', price: 15, base: 'scimitar', dmg: '1d8', dmgL: '1d8', speed: 5 },
  dagger: { name: 'Dagger', t: 'w', price: 2, base: 'dagger', dmg: '1d4', dmgL: '1d3', speed: 2 },
  handaxe: { name: 'Hand Axe', t: 'w', price: 1, base: 'handaxe', dmg: '1d6', dmgL: '1d4', speed: 4 },
  battleaxe: { name: 'Battle Axe', t: 'w', price: 5, base: 'battleaxe', dmg: '1d8', dmgL: '1d8', speed: 7 },
  mace: { name: 'Mace', t: 'w', price: 8, base: 'mace', dmg: '1d6+1', dmgL: '1d6', speed: 7, blunt: true },
  morningstar: { name: 'Morning Star', t: 'w', price: 10, base: 'morningstar', dmg: '2d4', dmgL: '1d6+1', speed: 7, blunt: true },
  warhammer: { name: 'War Hammer', t: 'w', price: 2, base: 'warhammer', dmg: '1d4+1', dmgL: '1d4', speed: 4, blunt: true },
  flail: { name: 'Flail', t: 'w', price: 15, base: 'flail', dmg: '1d6+1', dmgL: '2d4', speed: 7, blunt: true },
  spear: { name: 'Spear', t: 'w', price: 1, base: 'spear', dmg: '1d6', dmgL: '1d8', speed: 6 },
  halberd: { name: 'Halberd', t: 'w', price: 10, base: 'halberd', dmg: '1d10', dmgL: '2d6', speed: 9, two: true, large: true },
  club: { name: 'Club', t: 'w', price: 1, base: 'club', dmg: '1d6', dmgL: '1d3', speed: 4, blunt: true },
  staff: { name: 'Quarterstaff', t: 'w', price: 1, base: 'staff', dmg: '1d6', dmgL: '1d6', speed: 4, two: true, blunt: true },
  dart: { name: 'Darts', t: 'r', price: 5, base: 'dart', dmg: '1d3', dmgL: '1d2', speed: 2, rof: 3, range: [1,2,4], thrown: true },
  sling: { name: 'Sling', t: 'r', price: 1, base: 'sling', dmg: '1d4+1', dmgL: '1d6+1', speed: 6, rof: 1, range: [4,8,16], blunt: true },
  shortbow: { name: 'Short Bow', t: 'r', price: 30, base: 'shortbow', dmg: '1d6', dmgL: '1d6', speed: 7, rof: 2, range: [5,10,15], two: true },
  longbow: { name: 'Long Bow', t: 'r', price: 75, base: 'longbow', dmg: '1d8', dmgL: '1d8', speed: 8, rof: 2, range: [7,14,21], two: true, large: true },
  lightxbow: { name: 'Light Crossbow', t: 'r', price: 35, base: 'lightxbow', dmg: '1d6+1', dmgL: '1d8+1', speed: 7, rof: 1, range: [6,12,18], two: true },
  heavyxbow: { name: 'Heavy Crossbow', t: 'r', price: 50, base: 'heavyxbow', dmg: '1d8+1', dmgL: '1d10+1', speed: 10, rof: 1, range: [8,16,24], two: true, large: true },
  handxbow: { name: 'Hand Crossbow', t: 'r', price: 300, base: 'handxbow', dmg: '1d3', dmgL: '1d2', speed: 5, rof: 2, range: [2,4,6] },
  javelin: { name: 'Javelins', t: 'r', price: 3, base: 'javelin', dmg: '1d6', dmgL: '1d6', speed: 4, rof: 1, range: [2,4,6], thrown: true },
  throwaxe: { name: 'Throwing Axes', t: 'r', price: 5, base: 'throwaxe', dmg: '1d6', dmgL: '1d4', speed: 4, rof: 1, range: [1,2,3], thrown: true },
  throwdagger: { name: 'Throwing Knives', t: 'r', price: 5, base: 'throwdagger', dmg: '1d4', dmgL: '1d3', speed: 2, rof: 2, range: [1,2,3], thrown: true },
  silver_longsword: { name: 'Silvered Long Sword', t: 'w', price: 90, base: 'longsword', dmg: '1d8', dmgL: '1d12', speed: 5, silver: true },
  silver_shortsword: { name: 'Silvered Short Sword', t: 'w', price: 70, base: 'shortsword', dmg: '1d6', dmgL: '1d8', speed: 3, silver: true },
  silver_dagger: { name: 'Silver Dagger', t: 'w', price: 25, base: 'dagger', dmg: '1d4', dmgL: '1d3', speed: 2, silver: true },
  silver_mace: { name: 'Silver-Headed Mace', t: 'w', price: 85, base: 'mace', dmg: '1d6+1', dmgL: '1d6', speed: 7, blunt: true, silver: true },
  silver_spear: { name: 'Silver-Tipped Spear', t: 'w', price: 40, base: 'spear', dmg: '1d6', dmgL: '1d8', speed: 6, silver: true },
  silver_warhammer: { name: 'Silvered War Hammer', t: 'w', price: 60, base: 'warhammer', dmg: '1d4+1', dmgL: '1d4', speed: 4, blunt: true, silver: true },
  silver_dart: { name: 'Silver Darts', t: 'r', price: 40, base: 'dart', dmg: '1d3', dmgL: '1d2', speed: 2, rof: 3, range: [1,2,4], thrown: true, silver: true },
  silver_longbow: { name: 'Long Bow with Silver Shafts', t: 'r', price: 180, base: 'longbow', dmg: '1d8', dmgL: '1d8', speed: 8, rof: 2, range: [7,14,21], two: true, large: true, silver: true },
  padded: { name: 'Padded Armor', t: 'a', price: 4, base: 'padded', ac: 8, light: true },
  leather: { name: 'Leather Armor', t: 'a', price: 5, base: 'leather', ac: 8, light: true },
  studded: { name: 'Studded Leather', t: 'a', price: 20, base: 'studded', ac: 7, light: true },
  ring: { name: 'Ring Mail', t: 'a', price: 100, base: 'ring', ac: 7 },
  hide: { name: 'Hide Armor', t: 'a', price: 15, base: 'hide', ac: 6 },
  scale: { name: 'Scale Mail', t: 'a', price: 120, base: 'scale', ac: 6 },
  brigandine: { name: 'Brigandine', t: 'a', price: 110, base: 'brigandine', ac: 6 },
  chain: { name: 'Chain Mail', t: 'a', price: 75, base: 'chain', ac: 5 },
  splint: { name: 'Splint Mail', t: 'a', price: 80, base: 'splint', ac: 4, mv: 2 },
  banded: { name: 'Banded Mail', t: 'a', price: 200, base: 'banded', ac: 4, mv: 2 },
  bronzeplate: { name: 'Bronze Plate Mail', t: 'a', price: 400, base: 'bronzeplate', ac: 4, mv: 2 },
  plate: { name: 'Plate Mail', t: 'a', price: 600, base: 'plate', ac: 3, mv: 2 },
  field: { name: 'Field Plate', t: 'a', price: 2000, base: 'field', ac: 2, mv: 3 },
  full: { name: 'Full Plate', t: 'a', price: 5000, base: 'full', ac: 1, mv: 3 },
  shield: { name: 'Shield', t: 's', price: 7, base: 'shield' },
  p_heal: { name: 'Potion of Healing', t: 'p', price: 50, use: {k: 'heal', dice: '2d4+2'}, desc: 'Restores 2d4+2 hit points.' },
  p_extraheal: { name: 'Potion of Extra Healing', t: 'p', price: 200, use: {k: 'heal', dice: '3d8+3'}, desc: 'Restores 3d8+3 hit points.' },
  p_antivenom: { name: 'Antivenom', t: 'p', price: 60, use: {k: 'antidote'}, desc: 'Ends any poison working in the blood.' }
};

CORE.SPELLS = {
  // Wizard level 1
  magicmissile: { name: "Magic Missile", c: 'M', l: 1 },
  sleep: { name: "Sleep", c: 'M', l: 1 },
  burninghands: { name: "Burning Hands", c: 'M', l: 1 },
  armor: { name: "Armor", c: 'M', l: 1 },
  shield: { name: "Shield", c: 'M', l: 1 },
  colorspray: { name: "Color Spray", c: 'M', l: 1 },
  spook: { name: "Spook", c: 'M', l: 1 },
  // Wizard level 2
  stinking: { name: "Stinking Cloud", c: 'M', l: 2 },
  mirror: { name: "Mirror Image", c: 'M', l: 2 },
  strength: { name: "Strength", c: 'M', l: 2 },
  knock: { name: "Knock", c: 'M', l: 2 },
  web: { name: "Web", c: 'M', l: 2 },
  acidarrow: { name: "Acid Arrow", c: 'M', l: 2 },
  invisibility: { name: "Invisibility", c: 'M', l: 2 },
  blindness: { name: "Blindness", c: 'M', l: 2 },
  scare: { name: "Scare", c: 'M', l: 2 },
  // Wizard level 3
  fireball: { name: "Fireball", c: 'M', l: 3 },
  lightning: { name: "Lightning Bolt", c: 'M', l: 3 },
  haste: { name: "Haste", c: 'M', l: 3 },
  holdperson: { name: "Hold Person", c: 'M', l: 3 },
  slow: { name: "Slow", c: 'M', l: 3 },
  dispel: { name: "Dispel Magic", c: 'M', l: 3 },
  vampiric: { name: "Vampiric Touch", c: 'M', l: 3 },
  // Wizard level 4
  icestorm: { name: "Ice Storm", c: 'M', l: 4 },
  stoneskin: { name: "Stoneskin", c: 'M', l: 4 },
  fear: { name: "Fear", c: 'M', l: 4 },
  // Wizard level 5
  conecold: { name: "Cone of Cold", c: 'M', l: 5 },
  holdmonster: { name: "Hold Monster", c: 'M', l: 5 },
  cloudkill: { name: "Cloudkill", c: 'M', l: 5 },
  // Wizard level 6
  chain: { name: "Chain Lightning", c: 'M', l: 6 },
  disintegrate: { name: "Disintegrate", c: 'M', l: 6 },
  fleshstone: { name: "Flesh to Stone", c: 'M', l: 6 },
  deathspell: { name: "Death Spell", c: 'M', l: 6 },
  // Wizard level 7
  delayed: { name: "Delayed Blast Fireball", c: 'M', l: 7 },
  finger: { name: "Finger of Death", c: 'M', l: 7 },
  pwstun: { name: "Power Word Stun", c: 'M', l: 7 },
  // Wizard level 8
  incendiary: { name: "Incendiary Cloud", c: 'M', l: 8 },
  pwblind: { name: "Power Word Blind", c: 'M', l: 8 },
  // Wizard level 9
  meteor: { name: "Meteor Swarm", c: 'M', l: 9 },
  pwkill: { name: "Power Word Kill", c: 'M', l: 9 },
  // Priest level 1
  curelight: { name: "Cure Light Wounds", c: 'C', l: 1 },
  bless: { name: "Bless", c: 'C', l: 1 },
  protevil: { name: "Protection From Evil", c: 'C', l: 1 },
  command: { name: "Command", c: 'C', l: 1 },
  causelight: { name: "Cause Light Wounds", c: 'C', l: 1 },
  magicstone: { name: "Magical Stone", c: 'C', l: 1 },
  // Priest level 2
  holdpersonc: { name: "Hold Person", c: 'C', l: 2 },
  aid: { name: "Aid", c: 'C', l: 2 },
  slowpoison: { name: "Slow Poison", c: 'C', l: 2 },
  silence: { name: "Silence 15′ Radius", c: 'C', l: 2 },
  resist: { name: "Resist Fire/Cold", c: 'C', l: 2 },
  // Priest level 3
  prayer: { name: "Prayer", c: 'C', l: 3 },
  dispelc: { name: "Dispel Magic", c: 'C', l: 3 },
  removepara: { name: "Remove Paralysis", c: 'C', l: 3 },
  vestment: { name: "Magical Vestment", c: 'C', l: 3 },
  causeblind: { name: "Cause Blindness", c: 'C', l: 3 },
  cureblind: { name: "Cure Blindness", c: 'C', l: 3 },
  // Priest level 4
  cureserious: { name: "Cure Serious Wounds", c: 'C', l: 4 },
  neutralize: { name: "Neutralize Poison", c: 'C', l: 4 },
  causeserious: { name: "Cause Serious Wounds", c: 'C', l: 4 },
  freeaction: { name: "Free Action", c: 'C', l: 4 },
  protevil10: { name: "Protection From Evil 10′ Radius", c: 'C', l: 4 },
  // Priest level 5
  curecritical: { name: "Cure Critical Wounds", c: 'C', l: 5 },
  flamestrike: { name: "Flame Strike", c: 'C', l: 5 },
  causecritical: { name: "Cause Critical Wounds", c: 'C', l: 5 },
  slayliving: { name: "Slay Living", c: 'C', l: 5 },
  dispelevil: { name: "Dispel Evil", c: 'C', l: 5 },
  raisedead: { name: "Raise Dead", c: 'C', l: 5 },
  // Priest level 6
  heal: { name: "Heal", c: 'C', l: 6 },
  bladebarrier: { name: "Blade Barrier", c: 'C', l: 6 },
  harm: { name: "Harm", c: 'C', l: 6 },
  // Priest level 7
  holyword: { name: "Holy Word", c: 'C', l: 7 },
  destruction: { name: "Destruction", c: 'C', l: 7 },
  resurrection: { name: "Resurrection", c: 'C', l: 7 }
};
CORE.PALADIN_SPELLS = ['curelight', 'bless', 'protevil', 'magicstone', 'slowpoison', 'resist', 'aid', 'prayer', 'removepara', 'vestment', 'cureblind', 'cureserious', 'neutralize', 'freeaction', 'protevil10'];

/* The six ready-made heroes, as hero records of the exchange format. They have no uid: each new game gives its own copies fresh ones. */
CORE.HEROES = [
  {name: "Aldric Thorne", race: "human", cls: "F", align: "NG", color: "#3f6fb5", str: 17, strx: 0, dex: 13, con: 16, int: 10, wis: 11, cha: 13, spec: "longsword", lvl: 1, xp: 0, maxhp: 12, eq: {melee: "longsword", armor: "chain", shield: "shield"}, inv: ["dagger"], book: [], prep: {}},
  {name: "Seraphine Vale", race: "human", cls: "P", align: "LG", color: "#b8433a", str: 16, strx: 0, dex: 11, con: 14, int: 10, wis: 14, cha: 17, lvl: 1, xp: 0, maxhp: 10, eq: {melee: "broadsword", armor: "chain", shield: "shield"}, inv: ["dagger"], book: [], prep: {}},
  {name: "Borin Stonehand", race: "dwarf", cls: "C", align: "LG", color: "#c08a2e", str: 15, strx: 0, dex: 10, con: 17, int: 10, wis: 17, cha: 10, lvl: 1, xp: 0, maxhp: 10, eq: {melee: "mace", missile: "sling", armor: "chain", shield: "shield"}, inv: ["p_heal"], book: [], prep: {}},
  {name: "Lyra Windwhisper", race: "halfelf", cls: "R", align: "CG", color: "#3e8a4e", str: 16, strx: 0, dex: 16, con: 14, int: 12, wis: 14, cha: 13, foe: "goblin", lvl: 1, xp: 0, maxhp: 10, eq: {melee: "longsword", missile: "longbow", armor: "studded"}, inv: ["dagger"], book: [], prep: {}},
  {name: "Pip Quickfinger", race: "halfling", cls: "T", align: "CN", color: "#8a5a3a", str: 12, strx: 0, dex: 18, con: 14, int: 13, wis: 10, cha: 14, lvl: 1, xp: 0, maxhp: 6, eq: {melee: "shortsword", missile: "sling", armor: "leather"}, inv: ["dagger"], book: [], prep: {}},
  {name: "Elowen Starfall", race: "elf", cls: "M", align: "NG", color: "#7a4fa8", str: 9, strx: 0, dex: 17, con: 13, int: 18, wis: 12, cha: 14, lvl: 1, xp: 0, maxhp: 4, eq: {melee: "staff", missile: "dart"}, inv: ["scroll:magicmissile"], book: ["magicmissile","sleep","armor","burninghands","shield"], prep: {}}
];

if (typeof module !== 'undefined' && module.exports) module.exports = CORE;
