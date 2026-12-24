'use strict';
/* The ten tier-2 tales, in the theme order fixed by Generate.spec. */
Generate.stories[2] = [
  {
    name: 'The Gnawing Oath',
    place: 'Duskwatch Fort',
    dungeon: 'The Gnawed Barracks',
    giver: 'Warden Aveline Quill',
    trainer: 'Sergeant Orin Thatch',
    relic: "The Bellkeeper's Key",
    intro: "Duskwatch Fort has lost its warning bell to a burrowing swarm. Sootmaw the Burrow-Mother " +
      "is eating the garrison's stores to hatch a horde and hold the frontier; clear The Gnawed Barracks " +
      "and recover The Bellkeeper's Key.",
    victory: "Sootmaw the Burrow-Mother is dead, so her plan to eat the garrison's stores and hatch a horde " +
      "to hold the frontier ends. Duskwatch Fort rings its warning bell and returns The Bellkeeper's Key to Warden Quill.",
    lose: "Sootmaw the Burrow-Mother chews through the last stores, and Duskwatch Fort prepares to surrender " +
      "its gate to a burrowing horde.",
    blurb: "A star-crossed frontier fort, a silenced bell, and a burrow that is learning the garrison's heartbeat.",
    rumor: "The watch says Sootmaw the Burrow-Mother is eating the garrison's stores to hatch a horde and hold " +
      "the frontier; follow the chewed tunnels into The Gnawed Barracks.",
    leaders: [
      {
        name: 'Sootmaw the Burrow-Mother',
        lore: "A burrowing vermin matriarch who is eating the garrison's stores to hatch a horde and hold the frontier."
      }
    ],
    fights: [
      'In a collapsed barracks, pincer grubs pour from the walls while a burrowing swarm bites through the bell ropes.',
      'A grain-filled chamber rattles as copper-winged beetles skitter over a nest of pale, many-legged brood.'
    ],
    finds: [
      "Behind a loose barrack tile, The Bellkeeper's Key hangs inside a child's tin whistle.",
      'A dry mess shelf holds garrison tokens, a coil of bell wire, and a purse of coins beneath the flour.'
    ]
  },
  {
    name: 'The Hornmarch Stampede',
    place: 'Hornmarch',
    dungeon: 'The Stampede Stables',
    giver: 'Reeve Tova Merrin',
    trainer: 'Herdkeeper Joss',
    relic: "The Herdcaller's Horn",
    intro: "Hornmarch's border herds are breaking through the palisade. Marrowhorn the Herdbreaker " +
      "is shattering the grazing truce to drive the garrison from Hornmarch; clear The Stampede Stables " +
      "and recover The Herdcaller's Horn.",
    victory: "Marrowhorn the Herdbreaker is dead, so his plan to shatter the grazing truce and drive the garrison " +
      "from Hornmarch ends. The march opens its pens and returns The Herdcaller's Horn to Reeve Merrin.",
    lose: "Marrowhorn the Herdbreaker breaks another fence, and Hornmarch's herds scatter into the dark.",
    blurb: 'A star-crossed frontier march, a broken truce, and a beast-king who remembers every stolen pasture.',
    rumor: "The herders say Marrowhorn the Herdbreaker is shattering the grazing truce to drive the garrison " +
      "from Hornmarch; his trail leads to The Stampede Stables.",
    leaders: [
      {
        name: 'Marrowhorn the Herdbreaker',
        lore: 'A scarred beast-king who is shattering the grazing truce to drive the garrison from Hornmarch and claim its pastures.'
      }
    ],
    fights: [
      'Antlered stampede beasts thunder between the stable stalls while a tusked ram tests the broken gate.',
      'A den of mane-lined hounds circles the feeding trough as a horned bear rises behind the hay bales.'
    ],
    finds: [
      "The Herdcaller's Horn rests in a hollow hay bale, its mouthpiece wrapped in red leather.",
      'A tack room yields brass rings, a bundle of grazing tallies, and coins hidden under a saddle blanket.'
    ]
  },
  {
    name: 'The Menagerie of Aurel',
    place: 'Aurel Keep',
    dungeon: 'The Menagerie Undercroft',
    giver: 'Keeper Lisbet Varo',
    trainer: 'Beastmaster Nym',
    relic: "The Keeper's Menagerie Bell",
    intro: "Aurel Keep's captive beasts are escaping into the frontier march. Zevra the Cagekeeper " +
      "is freeing the captive beasts to tear down Aurel Keep's wards and claim its menagerie; clear " +
      "The Menagerie Undercroft and recover The Keeper's Menagerie Bell.",
    victory: "Zevra the Cagekeeper is dead, so her plan to free the captive beasts, tear down the wards, " +
      "and claim Aurel Keep's menagerie ends. The keep closes its gates and returns The Keeper's Menagerie Bell to Keeper Varo.",
    lose: "Zevra the Cagekeeper opens the last cage, and Aurel Keep's frontier march belongs to loose beasts.",
    blurb: 'A star-crossed frontier keep, seven empty cages, and a keeper who has forgotten the difference between guarding and owning.',
    rumor: "The keepers whisper that Zevra the Cagekeeper is freeing the captive beasts to tear down Aurel Keep's " +
      "wards and claim its menagerie; the Undercroft holds the keys.",
    leaders: [
      {
        name: 'Zevra the Cagekeeper',
        lore: "A beast handler who is freeing the captive beasts to tear down the fort's wards and claim its abandoned menagerie."
      }
    ],
    fights: [
      "A lion's roar rolls through the empty cages as a chained panther springs from the shadows.",
      'Among the feeding vats, a feathered hunter strikes at the lantern light while a horned scavenger blocks the door.'
    ],
    finds: [
      "The Keeper's Menagerie Bell lies beneath a straw mat inside a cage marked with a forgotten name.",
      "A keeper's strongbox holds cage tags, polished silver chains, and a purse of coins behind a false panel."
    ]
  },
  {
    name: 'The Starless Watch',
    place: 'Starfall Fort',
    dungeon: 'The Glass Observatory',
    giver: 'Astronomer Callow',
    trainer: 'Wardwright Eren',
    relic: 'The Starless Astrolabe',
    intro: "Starfall Fort's wards are going dark one star at a time. Maelor Vane " +
      "is extinguishing the star wards to open a road for his dead master's army; clear The Glass Observatory " +
      "and recover The Starless Astrolabe.",
    victory: "Maelor Vane is dead, so his plan to extinguish the star wards and open a road for his dead master's army ends. " +
      'Starfall Fort relights its watch and returns The Starless Astrolabe to Astronomer Callow.',
    lose: "Maelor Vane snuffs the last ward, and a road of cold stars opens beneath Starfall Fort.",
    blurb: 'A star-crossed frontier fort beneath a broken sky, where every warded window holds a different star.',
    rumor: "The astronomers say Maelor Vane is extinguishing the star wards to open a road for his dead master's army; " +
      'The Glass Observatory keeps the spell.',
    leaders: [
      {
        name: 'Maelor Vane',
        lore: "A disgraced frontier wizard who is extinguishing the star wards to open a road for his dead master's army."
      }
    ],
    fights: [
      'Mirror sentinels unfold from the observatory glass while a glyph-warded familiar casts a blade of blue light.',
      'In the star chart room, a robed wraith recites a forbidden name as arcane orbs drift between the shelves.'
    ],
    finds: [
      'The Starless Astrolabe rests inside a brass telescope, its needles pointing toward a star that is no longer there.',
      "A scriptorium drawer holds ward tablets, a vial of silver ink, and coins sewn into an astronomer's cuff."
    ]
  },
  {
    name: 'The Pack at Wolfscar',
    place: 'Wolfscar March',
    dungeon: 'The Moonroot Warren',
    giver: 'Captain Mira Thorne',
    trainer: 'Huntsman Gant',
    relic: "The Packspeaker's Totem",
    intro: "Wolfscar March has lost its watchfires and its shadows. Lythra Quince " +
      "is binding the garrison into a moonlit pack to make her hunting clan immortal; break The Moonroot Warren " +
      "and recover The Packspeaker's Totem.",
    victory: "Lythra Quince is dead, so her plan to bind the garrison into a moonlit pack and make her hunting clan immortal ends. " +
      "Wolfscar March lights its watchfires and returns The Packspeaker's Totem to Captain Thorne.",
    lose: "Lythra Quince calls another name into the moon, and Wolfscar March loses another shadow.",
    blurb: "A star-crossed frontier march with two moons in its well, and a pack that has learned to speak with the garrison's voice.",
    rumor: "The hunters say Lythra Quince is binding the garrison into a moonlit pack to make her hunting clan immortal; " +
      'follow the silver tracks into The Moonroot Warren.',
    leaders: [
      {
        name: 'Krell the Moon-Changed',
        lore: 'A wolf-changed scout who is stealing watchfire embers to wake a pack beneath the march.'
      },
      {
        name: 'Lythra Quince',
        lore: 'A moon-touched march captain who is binding the garrison into a moonlit pack to make her hunting clan immortal.'
      }
    ],
    fights: [
      "Moon-pale wolves slip between the root tunnels while a changed scout circles behind the party's lantern.",
      'In a chamber of silver fur, a howling pack closes its jaws around a ring of standing stones.'
    ],
    finds: [
      "The Packspeaker's Totem hangs inside a hunter's cache, its bone rim darkened by moon smoke.",
      "A root-lined niche holds a hunter's tally sticks, a spool of silver thread, and a purse beneath the floor stones."
    ]
  },
  {
    name: 'The Drowning of Mirefall',
    place: 'Mirefall Fort',
    dungeon: 'The Drowned Causeway',
    giver: 'Reeve Ondine Marr',
    trainer: 'Marshwarden Tull',
    relic: "The Tidewarden's Compass",
    intro: "Mirefall Fort's causeway is sinking beneath black water. Sallow Grist " +
      "is damming the frontier river to drown Mirefall Fort and open a road for her brood; clear The Drowned Causeway " +
      "and recover The Tidewarden's Compass.",
    victory: "Sallow Grist is dead, so her plan to dam the frontier river, drown Mirefall Fort, and open a road for her brood ends. " +
      "The fort raises its causeway and returns The Tidewarden's Compass to Reeve Marr.",
    lose: "Sallow Grist opens the floodgates, and Mirefall Fort disappears beneath a patient, black water.",
    blurb: 'A star-crossed frontier fort above a drowned road, where the reeds repeat the names of those who did not come home.',
    rumor: "The marshwardens say Sallow Grist is damming the frontier river to drown Mirefall Fort and open a road for her brood; " +
      'the Causeway is her floodgate.',
    leaders: [
      {
        name: 'Nissa Silt',
        lore: 'A bog hag who is hanging false lights over the causeway to lure the garrison into the flood tunnels.'
      },
      {
        name: 'Sallow Grist',
        lore: 'A swamp matriarch who is damming the frontier river to drown Mirefall Fort and open a road for her brood.'
      }
    ],
    fights: [
      'Cypress roots split the causeway as silt lurkers rise from the black water and eel-like things coil around the pilings.',
      'In a sunken guardroom, marsh lights drift between the beds while a mud-covered ambusher drags a chain across the floor.'
    ],
    finds: [
      "The Tidewarden's Compass lies in a reed basket above the waterline, its needle pointing toward dry stone.",
      "A sealed locker in the guardroom holds river silver, a bundle of dry bandages, and a child's carved ferry token."
    ]
  },
  {
    name: 'The White Silence',
    place: 'Rimehollow',
    dungeon: 'The Whiteout Barracks',
    giver: 'Warden Senn',
    trainer: 'Tracker Lume',
    relic: 'The Winter Oath',
    intro: "Rimehollow's watchfires are freezing in their brackets. Aldra Wintervein " +
      "is locking the fort's people inside a rime prison to claim the frozen march for herself; break The Whiteout Barracks " +
      'and recover The Winter Oath.',
    victory: "Aldra Wintervein is dead, so her plan to lock the fort's people inside a rime prison and claim the frozen march " +
      'for herself ends. Rimehollow thaws its gates and returns The Winter Oath to Warden Senn.',
    lose: 'Aldra Wintervein seals the last door, and Rimehollow becomes a white silence beneath the snow.',
    blurb: 'A star-crossed frontier fort where the snow remembers footsteps, and an oath has frozen before its ink could dry.',
    rumor: "The trackers say Aldra Wintervein is locking the fort's people inside a rime prison to claim the frozen march; " +
      'The Whiteout Barracks holds her ice.',
    leaders: [
      {
        name: 'Niv Hoarfrost',
        lore: 'A frost wisp who is drinking the watchfire heat to wake a silence beneath the frozen barracks.'
      },
      {
        name: 'Aldra Wintervein',
        lore: "A rime-born sorceress who is locking the fort's people inside a prison to claim the frozen march for herself."
      }
    ],
    fights: [
      'Frost-rimed sentries rise through the barracks while a pale shard of ice folds itself into a hunting shape.',
      'In the frozen kitchen, a white stag of ice breaks through the pantry door as cold breath fills the room.'
    ],
    finds: [
      'The Winter Oath lies inside a frozen boot, its silver letters still legible beneath the frost.',
      'A supply niche holds a coil of warm cord, a tin of tallow, and coins sealed in a snow-glass vial.'
    ]
  },
  {
    name: 'The Oathstone Breakers',
    place: 'Stonecrest Fort',
    dungeon: 'The Oathstone Vault',
    giver: 'Steward Bera Flint',
    trainer: 'Captain Drov',
    relic: 'The Stonecrest Oathstone',
    intro: "Stonecrest Fort's oathstone is cracking under the mountain. Karg Oathbreaker " +
      'is breaking the oathstone to topple the pass and claim the march for his giant clan; clear The Oathstone Vault ' +
      'and recover The Stonecrest Oathstone.',
    victory: 'Karg Oathbreaker is dead, so his plan to break the oathstone, topple the pass, ' +
      'and claim the march for his giant clan ends. Stonecrest Fort resets its boundary stones and returns ' +
      'The Stonecrest Oathstone to Steward Flint.',
    lose: "Karg Oathbreaker splits the oathstone, and Stonecrest Fort's pass begins to fall into the dark.",
    blurb: "A star-crossed frontier fort built on a sworn stone, where the mountain is learning to answer to a giant's voice.",
    rumor: "The stewards say Karg Oathbreaker is breaking the oathstone to topple the pass and claim Stonecrest's march " +
      "for his giant clan; the Vault is his workshop.",
    leaders: [
      {
        name: 'Gorm Stonehand',
        lore: 'A hill giant who is stealing the gate chains to build a siege ladder against Stonecrest Fort.'
      },
      {
        name: 'Hessa Rift',
        lore: 'A cave giant who is luring the garrison into the vault to feed her warband before the pass falls.'
      },
      {
        name: 'Karg Oathbreaker',
        lore: 'A mountain giant who is breaking the oathstone to topple the pass and claim the march for his giant clan.'
      }
    ],
    fights: [
      'Gate chains snap in the giant hall as stone-handed raiders haul a siege ladder over the broken doors.',
      'In the vault antechamber, a rift-giant splits the floor while her warband hurls boulders through the smoke.'
    ],
    finds: [
      "The Stonecrest Oathstone rests in a giant's tool bag, its carved edge wrapped in leather strips.",
      "A miner's cache holds iron wedges, a coil of gate chain, and a strongbox of coins beneath the rubble."
    ]
  },
  {
    name: 'The Pyre Gate Pact',
    place: 'Pyrewatch',
    dungeon: 'The Pyre Gate',
    giver: 'Inquisitor Nera Vail',
    trainer: 'Pyre Warden Kest',
    relic: 'The Pyre Sigil',
    intro: "Pyrewatch's boundary fires burn without smoke. Azgoth the Gate-Maker " +
      "is opening the Pyre Gate to let his demon host devour the frontier's oaths; clear The Pyre Gate " +
      'and recover The Pyre Sigil.',
    victory: "Azgoth the Gate-Maker is dead, so his plan to open the Pyre Gate and let his demon host devour the frontier's oaths ends. " +
      'Pyrewatch quenches its boundary fires and returns The Pyre Sigil to Inquisitor Vail.',
    lose: "Azgoth the Gate-Maker opens another arch, and Pyrewatch's frontier oaths begin to burn.",
    blurb: 'A star-crossed frontier fort ringed by silent fires, where a pact written in ash is trying to become a door.',
    rumor: "The inquisitors say Azgoth the Gate-Maker is opening the Pyre Gate to let his demon host devour the frontier's oaths; " +
      'the sigil is hidden beyond the gate.',
    leaders: [
      {
        name: 'Vhal Cinder-Sworn',
        lore: "A chained demon who is binding the fort's oaths into iron links to feed the Pyre Gate."
      },
      {
        name: 'Nerith the Branded',
        lore: "A hellish cultist who is stealing the garrison names to write a road for Azgoth's host."
      },
      {
        name: 'Azgoth the Gate-Maker',
        lore: 'A demon archon who is opening the Pyre Gate to let his host devour the frontier oaths.'
      }
    ],
    fights: [
      'Cinder-sworn imps pour from the boundary braziers while a branded cultist reads names from a burning ledger.',
      'Beyond the gate arch, a horned demon raises a black blade as a procession of ash-wrapped soldiers closes in.'
    ],
    finds: [
      'The Pyre Sigil lies inside a cold brazier, stamped into a disc of blackened iron.',
      'A burned record room holds oath tablets, a box of red sealing wax, and coins beneath a fallen beam.'
    ]
  },
  {
    name: 'The Last Scale of Wyrmreach',
    place: 'Wyrmreach',
    dungeon: 'The Star-Iron Roost',
    giver: 'Warden Tessa Brant',
    trainer: 'Scalewarden Ilex',
    relic: 'The Star-Iron Scale',
    intro: "Wyrmreach's frontier fires are turning to glass. Vashar the Star-Eater " +
      "is melting the fort's star-iron to crown himself ruler of the frontier march; clear The Star-Iron Roost " +
      'and recover The Star-Iron Scale.',
    victory: "Vashar the Star-Eater is dead, so his plan to melt the fort's star-iron and crown himself " +
      'ruler of the frontier march ends. Wyrmreach cools its fires and returns The Star-Iron Scale to Warden Brant.',
    lose: "Vashar the Star-Eater drinks the last star-iron, and Wyrmreach's frontier fires crown a new tyrant.",
    blurb: 'A star-crossed frontier march beneath a wounded sky, where four watches guard a hoard that has learned to want a crown.',
    rumor: "The scalewardens say Vashar the Star-Eater is melting the fort's star-iron to crown himself ruler of the frontier march; " +
      'his roost holds the last scale.',
    leaders: [
      {
        name: 'Rhax the Wyrm-Warden',
        lore: "A wyrm-touched jailer who is stealing the fort's ward-keys to open the lower scale vault."
      },
      {
        name: 'Seyra the Scale-Binder',
        lore: 'A dragon cultist who is binding the garrison oaths into a chain for the coming siege.'
      },
      {
        name: 'Orrix the Ash-Wing',
        lore: 'A young dragon who is burning the border watchtowers to clear a flight path for Vashar.'
      },
      {
        name: 'Vashar the Star-Eater',
        lore: "An ancient dragon who is melting the fort's star-iron to crown himself ruler of the frontier march."
      }
    ],
    fights: [
      "A wyrm-warden's keys chime in the dark as scaled sentries guard the lower vault and ash-wing hatchlings circle the stairs.",
      'In the star-iron roost, a chained dragon unfolds its wings while cultists bind the garrison oaths into a burning chain.'
    ],
    finds: [
      "The Star-Iron Scale rests in a jailer's strongbox, cold enough to frost the keyhole.",
      'Behind a collapsed roost wall lie a crown of blackened metal, a bundle of oath cords, and a purse of hoarded coins.'
    ]
  }
];
