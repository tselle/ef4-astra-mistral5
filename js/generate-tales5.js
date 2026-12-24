'use strict';
/* The ten tier-5 tales, in the theme order fixed by Generate.spec. */
Generate.stories[5] = [
  {
    name: "The Mountain's Last Moot",
    place: 'Highmoot',
    dungeon: 'The Riven Moot Hall',
    giver: 'Steward Aven',
    trainer: 'Pass-Warden Hask',
    relic: 'The Ninepass Mootstone',
    intro: "Highmoot's last moot is splitting beneath the mountain. Torvak the Oath-Breaker " +
      'is cracking The Ninepass Mootstone to bring down the pass, forcing the valley lords ' +
      'to restore his giant clan after their ancestors broke the treaty; clear The Riven Moot Hall ' +
      'and recover The Ninepass Mootstone before the age is buried.',
    victory: 'Torvak the Oath-Breaker is dead, so his plan to collapse the pass and force the valley ' +
      'to restore his giant clan ends. Highmoot resets its boundary stones and returns The Ninepass ' +
      'Mootstone to Steward Aven, allowing the broken treaty to be rebuilt.',
    lose: "Torvak the Oath-Breaker splits the last mootstone, and Highmoot's pass falls into the dark " +
      'with every valley road.',
    blurb: 'A mountain moot, a broken treaty, and a giant who would bury the valley rather than be forgotten.',
    rumor: 'The pass wardens say Torvak the Oath-Breaker is cracking The Ninepass Mootstone to bring ' +
      'down the pass and force the valley to restore his giant clan; follow the giant footprints ' +
      'into The Riven Moot Hall.',
    leaders: [
      {
        name: 'Torvak the Oath-Breaker',
        lore: 'A mountain giant who is cracking The Ninepass Mootstone to collapse the pass, ' +
          'because the valley lords broke the treaty and he means to make them restore his clan.'
      }
    ],
    fights: [
      'In the chain-hauling hall, stone-handed giants drag a fallen gatepost while rift giants hurl boulders through the smoke.',
      'In the shattered gatehouse, a hill giant charges the stair as his warband seals the doors with hammer blows.'
    ],
    finds: [
      "Behind a loose boundary carving, The Ninepass Mootstone rests in a giant's tool bag wrapped in gate chain.",
      "In a miner's supply niche lie three iron wedges, a coil of pass chain, and coins beneath a giant's drinking horn."
    ]
  },
  {
    name: 'The Drowned Deepwell',
    place: 'Veyndrop',
    dungeon: 'The Sunless Cistern',
    giver: 'Delver Soren',
    trainer: 'Tunnel-Warden Bex',
    relic: 'The Deepwell Key',
    intro: "Veyndrop's last deepwell is turning black. Sarn the Deep-Widow is damming the reservoir " +
      'to drown the surface city, demanding that the miners restore her brood tunnels after their ' +
      "poisoned picks drove her people underground; clear The Sunless Cistern and recover The Deepwell Key.",
    victory: 'Sarn the Deep-Widow is dead, so her plan to dam the reservoir and drown Veyndrop ' +
      'unless the miners restore her brood tunnels ends. Veyndrop opens its pumps and returns The Deepwell ' +
      'Key to Delver Soren.',
    lose: 'Sarn the Deep-Widow seals the deepwell, and Veyndrop begins to drown beneath a black, patient water.',
    blurb: 'A sunless mining city, a poisoned brood, and a deep-widow who would drown the surface rather than be forgotten.',
    rumor: "The tunnel wardens say Sarn the Deep-Widow is damming Veyndrop's reservoir to drown the surface " +
      'city unless the miners restore her brood tunnels; The Deepwell Key lies in The Sunless Cistern.',
    leaders: [
      {
        name: 'Sarn the Deep-Widow',
        lore: 'A root-bound underqueen who is damming the reservoir to drown Veyndrop ' +
          'unless the miners restore her brood tunnels after they poisoned her people.'
      }
    ],
    fights: [
      'In a root-choked gallery, cave spiders descend through crystal stars while a stone-born lurker unfolds from the wall.',
      'Beyond the crystal cistern, pale broodlings swarm the dry stair as a mireclaw raider drags a carved survey slab downstairs.'
    ],
    finds: [
      "Inside a root-wrapped survey box, The Deepwell Key lies beside a slab carved with the city's buried sun.",
      "In a flooded delver's locker beneath the sunless stair lie black crystal shards, silver survey tokens, " +
        'and coins wrapped in oilcloth.'
    ]
  },
  {
    name: 'The Winter of Wings',
    place: 'Aeralith',
    dungeon: 'The Last Sun Roost',
    giver: 'Warden Lior',
    trainer: 'Scalewarden Vey',
    relic: 'The Dawnscale Diadem',
    intro: "Aeralith's dawn fire is fading beneath a sky of ash. Vharos the Last Flame is melting " +
      "The Dawnscale Diadem to extinguish that fire and force the crown to restore his stolen clutch, " +
      'because the royal wardens broke their pact; clear The Last Sun Roost and recover the diadem.',
    victory: "Vharos the Last Flame is dead, so his plan to extinguish Aeralith's dawn fire and force the crown " +
      'to restore his stolen clutch ends. Aeralith relights its dawn fire and returns The Dawnscale Diadem ' +
      'to Warden Lior.',
    lose: "Vharos the Last Flame drinks the last dawn fire, and Aeralith's winter begins to cover the whole realm.",
    blurb: 'A dragon-warmed city, a stolen clutch, and a last flame that would freeze the age to make the crown listen.',
    rumor: "The scale wardens say Vharos the Last Flame is melting The Dawnscale Diadem to extinguish Aeralith's " +
      'dawn fire unless the crown restores his stolen clutch; follow the heat into The Last Sun Roost.',
    leaders: [
      {
        name: 'Vharos the Last Flame',
        lore: 'An ancient dragon who is melting The Dawnscale Diadem to extinguish the dawn fire ' +
          'and force the crown to restore his stolen clutch after the wardens broke their pact.'
      }
    ],
    fights: [
      'In the ash-wing roost, a young dragon unfolds its wings while scaled sentries guard the last sun ladder.',
      'Within the scale vault, a chained wyrm rises through a crown of gold as dragon cultists bind the dawn oaths.'
    ],
    finds: [
      "In a jailer's strongbox, The Dawnscale Diadem lies cold enough to frost the star-chart lock.",
      'In a collapsed roost wall beside the dawn ladder lie a crown mold, a bundle of oath cords, ' +
        'and a purse of hoarded coins.'
    ]
  },
  {
    name: 'The City Without Wards',
    place: 'Luminara',
    dungeon: 'The Unwritten Spire',
    giver: 'Spellkeeper Marek',
    trainer: 'Rune-Warden Tovan',
    relic: 'The Last Spell Atlas',
    intro: "Luminara's protective wards are unraveling. Oryn the Eraser is rewriting The Last Spell Atlas " +
      "to erase the royal banishment of his family, even if it unmakes every ward around the city; " +
      'clear The Unwritten Spire and recover the atlas before the last ward fails.',
    victory: "Oryn the Eraser is dead, so his plan to erase his family's banishment and unmake Luminara's wards " +
      'ends. Luminara relights its wardstones and returns The Last Spell Atlas to Spellkeeper Marek.',
    lose: "Oryn the Eraser completes the last erasure, and Luminara's wards vanish with his family's name.",
    blurb: 'A city of wardstones, a forbidden atlas, and a wizard who would erase the world to bring his family home.',
    rumor: "The spellkeepers say Oryn the Eraser is rewriting The Last Spell Atlas to erase his family's " +
      "banishment and unmake Luminara's wards; the atlas is hidden in The Unwritten Spire.",
    leaders: [
      {
        name: 'Oryn the Eraser',
        lore: "A disgraced archmage who is rewriting The Last Spell Atlas to erase his family's " +
          "royal banishment, even if it unmakes every ward protecting Luminara."
      }
    ],
    fights: [
      'Among the moving script-stars, ink-black scribes crawl over a wall that rewrites itself ' +
        'while glyph sentinels guard the last blank page.',
      'In the unwarded stair, a robed archmage raises a blade of blue light as mirror sentinels unfold from the observatory glass.'
    ],
    finds: [
      'Inside a brass astrolabe behind a loose covenant page, The Last Spell Atlas rests beside a tray of silver ink.',
      "In an apprentice's drawer beneath the star charts lie ward tablets, a bundle of erased names, and coins sewn into a cuff."
    ]
  },
  {
    name: 'The Last Promise',
    place: 'Grimhollow',
    dungeon: 'The Ash Oath Gate',
    giver: 'Inquisitor Edrin',
    trainer: 'Pyre Warden Fenn',
    relic: 'The Cinder Covenant',
    intro: "Grimhollow's boundary fires are burning without smoke. Vhalor the Oath-Eater is opening " +
      "The Ash Oath Gate to devour every mortal promise, demanding that the crown return his slain brood " +
      'after the inquisitors burned their temple; clear both watches and recover The Cinder Covenant.',
    victory: 'Vhalor the Oath-Eater is dead, so his plan to open The Ash Oath Gate and devour every mortal ' +
      "promise unless the crown returns his slain brood ends. Grimhollow quenches its boundary fires and " +
      'returns The Cinder Covenant to Inquisitor Edrin.',
    lose: "Vhalor the Oath-Eater opens the ash gate, and every oath sworn in Grimhollow begins to burn.",
    blurb: 'A town of silent boundary fires, a burned temple, and a demon who would make the whole realm break its word.',
    rumor: 'The inquisitors say Vhalor the Oath-Eater is opening The Ash Oath Gate to devour every mortal promise ' +
      'unless the crown returns his slain brood; The Cinder Covenant waits beyond the gate.',
    leaders: [
      {
        name: 'Keth the Chain-Binder',
        lore: "A chained demon who is stealing oath-links to feed Vhalor's gate and force the crown " +
          'to answer for the temple burned beneath Grimhollow.'
      },
      {
        name: 'Vhalor the Oath-Eater',
        lore: 'A demon gate-maker who is opening The Ash Oath Gate to devour every mortal promise, ' +
          'because the inquisitors burned his brood temple and he demands restitution.'
      }
    ],
    fights: [
      "At the boundary braziers, cinder-sworn imps pour through a snapping oath chain while a " +
        "chain-binder reads the town's names from a burning ledger.",
      'In the ash-choked gatehouse, a horned demon raises a black blade as ash-wrapped soldiers seal the covenant behind him.'
    ],
    finds: [
      'Within a cold brazier beside the gate arch, The Cinder Covenant lies stamped into a disc of blackened iron.',
      "Behind a fallen archive shelf in the burned record room lie oath tablets, red sealing wax, and coins sewn into a demon's cuff."
    ]
  },
  {
    name: 'The Iron Indenture',
    place: 'Oathmere',
    dungeon: 'The Debt Chancery',
    giver: 'Notary Cassian',
    trainer: 'Chain-Warden Gale',
    relic: 'The Brass Sovereign Seal',
    intro: "Oathmere's contracts are turning to iron. Malrec the Debt-King is rewriting The Iron Indenture " +
      "to claim every citizen's labor, demanding that the town restore the devil names sold from its registry " +
      'after it broke their protection pact; clear The Debt Chancery and recover The Brass Sovereign Seal.',
    victory: "Malrec the Debt-King is dead, so his plan to rewrite The Iron Indenture and claim every citizen's " +
      'labor unless the town restores the sold devil names ends. Oathmere burns the indenture and returns ' +
      'The Brass Sovereign Seal to Notary Cassian.',
    lose: "Malrec the Debt-King signs the final clause, and Oathmere's citizens become eternal debt servants.",
    blurb: 'A town of iron contracts, a sold registry, and a debt-king who would own an age to make it pay.',
    rumor: "The notaries say Malrec the Debt-King is rewriting The Iron Indenture to claim every citizen's labor " +
      'unless the town restores the sold devil names; The Brass Sovereign Seal waits beyond the brass clauses in The Debt Chancery.',
    leaders: [
      {
        name: 'Zarath the Debt-Scribe',
        lore: "A contract-born devil who is copying Oathmere's citizen names into Malrec's indenture " +
          "to force the town to restore the sold devil names to Malrec's court."
      },
      {
        name: 'Malrec the Debt-King',
        lore: "A brass-skinned debt devil who is rewriting The Iron Indenture to claim every citizen's " +
          "labor, because the town sold his people's names and broke their protection pact."
      }
    ],
    fights: [
      'In the iron registry hall, chain-sworn devils pin a burning treaty beneath a brass desk while a horned impling guards the ink.',
      'Beyond the signature vault, a brass-skinned devil rises from a pool of black ink as ash-wrapped soldiers close the contract doors.'
    ],
    finds: [
      'Within a sealed letter beneath the registry desk, The Brass Sovereign Seal bears the names of every bound citizen.',
      "Behind a fallen notary shelf in the clause archive lie red sealing wax, iron contract tablets, and coins hidden in a devil's cuff."
    ]
  },
  {
    name: 'The Hollow Bell',
    place: 'Hollowmere',
    dungeon: 'The Last Cathedral',
    giver: 'Sexton Joren',
    trainer: 'Gravewarden Sorn',
    relic: 'The Dawn Requiem',
    intro: "Hollowmere's cathedral bell rings beneath the graveyard. Saros the Grave-Scribe is stealing " +
      "the last grave-light to bind every dead citizen into a funeral host, demanding that the town restore " +
      "his family's burial names after the sextons erased them; clear The Last Cathedral and recover The Dawn Requiem.",
    victory: 'Saros the Grave-Scribe is dead, so his plan to bind every dead citizen into a funeral host ' +
      "unless the town restores his family's burial names ends. Hollowmere rings its morning bell and returns " +
      'The Dawn Requiem to Sexton Joren.',
    lose: "Saros the Grave-Scribe rings the hollow bell, and Hollowmere's dead begin marching toward dawn.",
    blurb: 'A graveyard cathedral, an erased burial roll, and a grave-scribe who would wake an age to make the town remember.',
    rumor: 'The grave-tenders say Saros the Grave-Scribe is stealing the last grave-light to bind every dead ' +
      "citizen into a funeral host unless the town restores his family's burial names; The Dawn Requiem lies " +
      'in The Last Cathedral.',
    leaders: [
      {
        name: 'Falk the Bell-Thief',
        lore: "A bell-thief corpse who is stealing grave-light for Saros, because the sextons erased " +
          "his family's names from the burial roll."
      },
      {
        name: 'Saros the Grave-Scribe',
        lore: 'An undead parish clerk who is stealing the last grave-light to bind every dead citizen ' +
          "into a funeral host unless the town restores his family's burial names."
      }
    ],
    fights: [
      'Among the cathedral shelves, bone clerks rise from marble desks while grave lanterns drift through the flooded nave.',
      'In the burial chancel, a pale sentinel lifts a rusted halberd as hollow legionaries march through the black water.'
    ],
    finds: [
      "Inside a sexton's dry cupboard beneath the cathedral altar, The Dawn Requiem rests on a velvet cap furred with salt.",
      "Behind a loose burial slab in the name vault lie legion tallies, silver burial plates, " +
        "and coins wrapped in a drowned citizen's shroud."
    ]
  },
  {
    name: 'The Pass That Would Fall',
    place: 'Stonefast',
    dungeon: 'The Riftbound Vault',
    giver: 'Steward Alder',
    trainer: 'Pass-Warden Corin',
    relic: "The Passkeeper's Oathstone",
    intro: "Stonefast's only pass is cracking beneath giant footsteps. Durn the Mountain's Debt is breaking " +
      "The Passkeeper's Oathstone to collapse that pass and force the valley to return his clan's stolen " +
      'homelands after the lords broke their moot; clear three depths of The Riftbound Vault and recover the oathstone.',
    victory: "Durn the Mountain's Debt is dead, so his plan to collapse Stonefast's pass and force the valley " +
      "to return his clan's stolen homelands ends. Stonefast resets its boundary stones and returns The Passkeeper's " +
      'Oathstone to Steward Alder.',
    lose: "Durn the Mountain's Debt splits the oathstone, and Stonefast's only pass begins to fall into the dark.",
    blurb: "A mountain pass, three giant watches, and a debt-keeper who would seal the valley to recover his clan's homelands.",
    rumor: "The pass wardens say Durn the Mountain's Debt is breaking The Passkeeper's Oathstone to collapse " +
      "Stonefast's pass unless the valley returns his clan's stolen homelands; follow the giant footprints " +
      'into The Riftbound Vault.',
    leaders: [
      {
        name: 'Baldric Gatechain',
        lore: "A hill giant who is stealing Stonefast's gate chains to build a siege stair for Durn " +
          "and recover the clan's stolen homelands."
      },
      {
        name: 'Hesk the Rift-Sworn',
        lore: "A rift giant who is luring the garrison into the vault to feed Durn's warband, " +
          "because the valley lords broke their moot and he wants the clan's stolen homelands returned."
      },
      {
        name: "Durn the Mountain's Debt",
        lore: "A mountain giant who is breaking The Passkeeper's Oathstone to collapse Stonefast's pass " +
          "and force the valley to return his clan's stolen homelands after the moot was broken."
      }
    ],
    fights: [
      'In the chain-hauling hall, giant raiders haul a broken gatepost while a rift-giant hurls boulders through the floodwater.',
      'In the deepest oath vault, a stone titan stamps the floor and his warband splits the columns with giant hammers.'
    ],
    finds: [
      "Inside a giant's tool bag wrapped around a shard of blue stone, The Passkeeper's Oathstone waits beneath the vault roof.",
      "In a giant's supply recess behind the deepest stair lie three iron wedges, a coil of pass chain, " +
        'and coins beneath a carved moot map.'
    ]
  },
  {
    name: 'The Sky of Scales',
    place: 'Drakemere',
    dungeon: 'The Wyrm Vault',
    giver: 'Scale-Scribe Hale',
    trainer: 'Roost-Warden Kell',
    relic: 'The Coiled Zenith',
    intro: "Drakemere's sky-road is failing, and the realm will freeze if it goes dark. Tyrrax the Last Scale " +
      'is melting The Coiled Zenith to make himself immortal and claim the sky for his brood, demanding that ' +
      'the scalewardens restore his stolen eggs after they broke their pact; clear three depths of The Wyrm Vault ' +
      'and recover the zenith.',
    victory: 'Tyrrax the Last Scale is dead, so his plan to make himself immortal and claim the sky for his brood ' +
      "unless the scalewardens restore his stolen eggs ends. Drakemere relights its sky-road and returns The Coiled " +
      'Zenith to Scale-Scribe Hale.',
    lose: "Tyrrax the Last Scale drinks the last zenith, and Drakemere's sky-road goes dark beneath an endless winter.",
    blurb: 'A dragon-warmed sky-road, three coiled watches, and a last dragon who would freeze the realm to recover his clutch.',
    rumor: 'The scale scribes say Tyrrax the Last Scale is melting The Coiled Zenith to make himself immortal ' +
      "and claim Drakemere's sky for his brood unless the scalewardens restore his stolen eggs; follow the heat " +
      'into The Wyrm Vault.',
    leaders: [
      {
        name: 'Skeld the Key-Thief',
        lore: "A scale-touched jailer who is stealing ward keys to open Tyrrax's lower vault so he can " +
          'recover the dragon clutch the scalewardens stole.'
      },
      {
        name: 'Vael the Scale-Binder',
        lore: "A dragon cultist who is binding mortal oaths into a chain for Tyrrax's coming siege " +
          'to force the scalewardens to restore the stolen eggs.'
      },
      {
        name: 'Tyrrax the Last Scale',
        lore: 'An ancient dragon who is melting The Coiled Zenith to make himself immortal and claim ' +
          "Drakemere's sky for his brood unless the scalewardens restore his stolen eggs after breaking their pact."
      }
    ],
    fights: [
      "In the key vault, a jailer's ring chimes among scaled sentries while ash-wing hatchlings circle the stair.",
      'In the coiled wyrm vault, an ancient dragon unfolds its wings as cultists wind the mortal oaths into a burning chain.'
    ],
    finds: [
      "In a jailer's strongbox beneath the key vault, The Coiled Zenith rests cold enough to frost the star-chart lock.",
      'Behind a collapsed roost wall in the deepest vault lie a crown mold, a bundle of oath cords, and a purse of hoarded coins.'
    ]
  },
  {
    name: 'The Last Funeral Host',
    place: 'Lastlight',
    dungeon: 'The Ninefold Barrow',
    giver: 'Abbess Neral',
    trainer: 'Cryptkeeper Tovin',
    relic: 'The Sunrise Reliquary',
    intro: "Lastlight's grave-lights are going out one by one. Harrow the Last Sexton is stealing their final " +
      "flame to raise every dead in the realm as a funeral host, demanding that the town restore his family's " +
      'names after the town denied his family burial; clear four watches of The Ninefold Barrow and recover The Sunrise ' +
      'Reliquary before dawn.',
    victory: 'Harrow the Last Sexton is dead, so his plan to raise every dead in the realm as a funeral host ' +
      "unless the town restores his family's burial names ends. Lastlight rings its sunrise bell and returns The Sunrise " +
      'Reliquary to Abbess Neral.',
    lose: "Harrow the Last Sexton takes the final grave-light, and Lastlight's funeral host begins to march at dawn.",
    blurb: 'A town of dying grave-lights, nine burial watches, and a sexton who would wake the realm to make it remember his family.',
    rumor: 'The grave-tenders say Harrow the Last Sexton is stealing the final grave-light to raise every dead ' +
      "in the realm as a funeral host unless the town restores his family's burial names; The Sunrise Reliquary waits " +
      'in The Ninefold Barrow.',
    leaders: [
      {
        name: 'Leth the Pale Sentinel',
        lore: "A hollow sentinel who is stealing burial rings to complete Harrow's funeral host " +
          "and force the town to restore his family's names."
      },
      {
        name: 'Corvus the Grave-Scribe',
        lore: "A grave-scribe who is copying Lastlight's citizen names into Harrow's funeral host " +
          'after the town denied his family burial.'
      },
      {
        name: 'Nihil the Last Cantor',
        lore: 'A hollow cantor who is teaching the dead to sing the living names so Harrow can raise ' +
          "a funeral host and demand restitution for his family."
      },
      {
        name: 'Harrow the Last Sexton',
        lore: 'An ancient sexton who is stealing the final grave-light to raise every dead in the realm ' +
          "as a funeral host unless the town restores his family's burial names."
      }
    ],
    fights: [
      'In the collapsed burial arch, grave lanterns gather around a bell-thief while their cold lights move between the ossuary shelves.',
      'Beyond the ninefold chancel, a mourner leads hollow barrow knights down the aisle as a cantor names the living one by one.'
    ],
    finds: [
      "Inside a grave-tender's strongbox beneath the ninth burial watch, The Sunrise Reliquary rests on a disc of blackened silver.",
      'Behind a loose burial slab in the name vault lie wedding rings, a wax tablet of names, and a purse of grave goods.'
    ]
  }
];
