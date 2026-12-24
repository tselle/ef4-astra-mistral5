'use strict';
/* The ten tier-1 tales, in the theme order fixed by Generate.spec. */
Generate.stories[1] = [
  {
    name: 'The Weevil Tithe',
    place: 'Barleycross',
    dungeon: 'The Sere Granary',
    giver: 'Mara Pell',
    trainer: 'Watchman Odo',
    relic: "The Miller's Brass Seal",
    intro: 'Barleycross has lost its tithe. Kruk the Crownshell eats the sacks ' +
      "to feed a buried brood; clear his granary and reclaim The Miller's Brass Seal.",
    victory: 'Kruk the Crownshell is dead, so he can no longer eat the tithe to feed his buried brood. ' +
      "Barleycross rings the threshing bell and returns The Miller's Brass Seal to the mill.",
    lose: 'The granary doors close on a darker tithe, and Kruk the Crownshell ' +
      'begins feeding the winter brood with Barleycross itself.',
    blurb: 'A grain village, a blackened mill, and a crowned appetite beneath the floor.',
    rumor: 'Mara says Kruk the Crownshell is eating the tithe to feed a buried brood; ' +
      'follow the chewed sackcloth to The Sere Granary.',
    leaders: [
      { name: 'Kruk the Crownshell', lore: 'A crowned grain weevil who has eaten the village tithe to raise a buried brood.' }
    ],
    fights: [
      'In a flooded grain bin, mossback rats boil from the chaff while needle centipedes stitch the floor with their bite.',
      'A beetle-scented chamber opens around a silk spinner; its web pulls shut the only door as emberback legs click in the dark.'
    ],
    finds: [
      "Behind a loose sackcloth partition, The Miller's Brass Seal lies in a child's wooden grain measure.",
      'A dry store room holds waxed ledgers, a coil of mill cord, and a little purse of silver hidden under the flour.'
    ]
  },
  {
    name: 'The Violet Harvest',
    place: 'Sporewick',
    dungeon: 'The Bruised Cellar',
    giver: 'Sister Fen',
    trainer: 'Gardener Bram',
    relic: 'The Purple Spore Vial',
    intro: "Sporewick's dye vats are turning purple. Morrow Cap-Keeper is growing a violet forest " +
      'to preserve the voices of the dead; burn his spores and find The Purple Spore Vial.',
    victory: 'Morrow Cap-Keeper is undone, so his plan to preserve the dead voices in a violet forest ends. ' +
      'Sporewick opens its dye vats and returns The Purple Spore Vial to the drying shed.',
    lose: 'The vats fill with violet spores, and Morrow Cap-Keeper begins preserving ' +
      'the voices of the living in the Bruised Cellar.',
    blurb: 'Dye vats, drying racks, and a mushroom farmer who is keeping the dead close.',
    rumor: 'The dyers whisper that Morrow Cap-Keeper is growing a violet forest to preserve the voices ' +
      'of the dead; the Bruised Cellar is where the spores gather.',
    leaders: [
      {
        name: 'Morrow Cap-Keeper',
        lore: 'A soft-spoken mushroom farmer who is growing a violet forest ' +
          'to preserve the voices of the dead in its spores.'
      }
    ],
    fights: [
      'Among the dye vats, plum sporecaps split open as mildew blobs creep over the copper rims.',
      'In the drying racks, a spore jelly drifts between hanging caps and a mycelial stalker roots through the floor.'
    ],
    finds: [
      'An apothecary drawer holds The Purple Spore Vial beside a label written in a careful, shaking hand.',
      'The drying shed yields copper dye tallies, a bundle of violet thread, and a purse of coins under a cap.'
    ]
  },
  {
    name: 'The Redmuzzle Hunt',
    place: 'Bellwether',
    dungeon: "The Stag's Fold",
    giver: 'Tamsin Rook',
    trainer: 'Kennelmaster Jory',
    relic: 'The Houndwhistle Bone',
    intro: "Bellwether's pasture is filling with frightened herds. Ruska Redmuzzle is driving them " +
      "into the village to avenge her slain mate; clear The Stag's Fold and find The Houndwhistle Bone.",
    victory: 'Ruska Redmuzzle is dead, so her plan to avenge her slain mate by driving herds into Bellwether ends. ' +
      'Bellwether opens its gates and returns The Houndwhistle Bone to the kennels.',
    lose: 'Ruska Redmuzzle leads another herd through Bellwether gates, and the hunters ' +
      'find only empty pens and broken fences.',
    blurb: 'A pasture, a hunting wood, and a scarred boar with a long memory.',
    rumor: 'The hunters say Ruska Redmuzzle is driving herds into Bellwether to avenge her slain mate; ' +
      "the Stag's Fold is her den.",
    leaders: [
      {
        name: 'Ruska Redmuzzle',
        lore: 'A scarred boar who has driven the herds into Bellwether pasture ' +
          'to avenge her slain mate and empty the hunting wood.'
      }
    ],
    fights: [
      'Brush foxes dart between briar posts, stealing the shine from lanterns while a dusk hound circles the pens.',
      'A rockback boar charges down the folding yard as dusk hounds slip through the gaps between the gates.'
    ],
    finds: [
      "The Houndwhistle Bone is wrapped in oiled leather inside a hunter's empty snare bag.",
      "A poacher's cache holds bent traps, a strip of red cloth, and silver coins hidden beneath the straw."
    ]
  },
  {
    name: 'The Tallow Toll',
    place: 'Tallow Bridge',
    dungeon: 'The Cutpurse Court',
    giver: 'Reeve Aline Voss',
    trainer: 'Sergeant Pike',
    relic: "The Tollkeeper's Ledger",
    intro: 'Tallow Bridge has no tolls and no carts. Vell Rook is strangling the river trade ' +
      "to starve the towns into paying his price; clear The Cutpurse Court and recover The Tollkeeper's Ledger.",
    victory: 'Vell Rook is dead, and his scheme to starve the river towns into paying has ended. ' +
      "Tallow Bridge reopens its tollhouse and returns The Tollkeeper's Ledger to Reeve Voss.",
    lose: 'Vell Rook raises a new toll on every cart, and Tallow Bridge pays in silence.',
    blurb: 'A river crossing, a missing cargo, and a captain who has made a trade of fear.',
    rumor: 'A ferryman says Vell Rook is strangling the river trade to starve the towns into paying his price; ' +
      'his court lies beyond the old tollhouse.',
    leaders: [
      { name: 'Vell Rook', lore: 'A bridge captain who is strangling the river tolls to starve the river towns into paying his price.' }
    ],
    fights: [
      'Cutpurses spill from the tollhouse stairs, knives flashing over a fallen coin box.',
      'Road cutthroats and a crossbow brigand cover the warehouse doors while a bridge bruiser blocks the cart track.'
    ],
    finds: [
      "The Tollkeeper's Ledger lies open beneath a tollhouse desk, its last page marked with Vell Rook's seal.",
      'A warehouse strongbox contains river silver, salted hides, and a coil of rope cut with a careful knife.'
    ]
  },
  {
    name: "The Thistle King's Debts",
    place: 'Reedmoss',
    dungeon: 'The Thistledown Burrows',
    giver: 'Elder Noll',
    trainer: 'Marshal Tern',
    relic: 'The Reedwick Charm',
    intro: "Reedmoss's millrace is running low. Skarn Reedjaw wants to dam it and force the village " +
      'to trade grain for safe passages; break his warren and find The Reedwick Charm.',
    victory: 'Skarn Reedjaw is dead, so his plan to dam the millrace and force grain trades ends. ' +
      'Reedmoss opens its grain stores and returns The Reedwick Charm to the ferry keeper.',
    lose: 'Skarn Reedjaw closes the millrace gate, and Reedmoss begins trading grain for safe passage.',
    blurb: 'A mill village, a marsh of tripwires, and a goblin debt collector with a crown of reeds.',
    rumor: 'A reed cutter says Skarn Reedjaw wants to dam the millrace and force Reedmoss to trade grain ' +
      'for safe passages; follow the snares into The Thistledown Burrows.',
    leaders: [
      { name: 'Nix Snare', lore: 'A wiry goblin trapper who is stealing tools and stories from travelers to build a warmer warren.' },
      { name: 'Skarn Reedjaw', lore: 'A goblin raider who wants to dam the millrace and force Reedmoss to trade grain for safe passages.' }
    ],
    fights: [
      'Reed goblins crouch in the marsh tunnels, slings clicking as snare goblins test the tripwires.',
      'A bracken orc and mireclaw raiders hold the warren camp, bowstring and halberd raised against the light.'
    ],
    finds: [
      'The Reedwick Charm hangs inside a bundle of dry reeds, tied with a knot made for a small, clever hand.',
      "A hidden warren cache holds stolen mill tokens, smoked fish, and a child's carved wooden whistle."
    ]
  },
  {
    name: 'The Eel-Bell of Sedgefen',
    place: 'Sedgefen',
    dungeon: 'The Drowned Kiln',
    giver: 'Ferryman Lio',
    trainer: 'Bogwarden Sella',
    relic: 'The Fen Eel Key',
    intro: "Sedgefen's peat road is disappearing under black water. Vesk Brinejaw wants to flood " +
      'the peat cuttings and drown the last dry road to his nesting marsh; clear The Drowned Kiln and find The Fen Eel Key.',
    victory: 'Vesk Brinejaw is dead, so his plan to flood the peat cuttings and drown the dry road ends. ' +
      'Sedgefen relights its kiln and returns The Fen Eel Key to Ferryman Lio.',
    lose: 'Vesk Brinejaw opens the floodgates, and the peat road vanishes beneath a black, patient water.',
    blurb: 'A peat-cutting village, a sunken kiln, and a bell that rings under the water.',
    rumor: 'The peat cutters say Vesk Brinejaw wants to flood the peat cuttings and drown the last dry road ' +
      'to his nesting marsh; listen for the bell in The Drowned Kiln.',
    leaders: [
      { name: 'Mudwife Orra', lore: 'A bog hag who is hanging drowned reeds over the ferry path to lure peat cutters into the kiln.' },
      {
        name: 'Vesk Brinejaw',
        lore: 'A blackwater crocodile who wants to flood the peat cuttings ' +
          'and drown the last dry road to his nesting marsh.'
      }
    ],
    fights: [
      'Bog newts surface among the mire toads while the shallows bulge around their bellies.',
      'A reed serpent coils through the drowned kiln as a blackwater crocodile rises behind the fallen brick arch.'
    ],
    finds: [
      'The Fen Eel Key hangs from a reed basket, green with silt but still sharp at the teeth.',
      "A dry shelf above the water holds peat cutters' tally sticks, a clay pipe, and a wrapped purse of coins."
    ]
  },
  {
    name: 'The Red Moon Tithe',
    place: "Hart's Moon",
    dungeon: 'The Briar Den',
    giver: 'Healer Iven',
    trainer: 'Hunter Carrow',
    relic: 'The Red Moon Necklace',
    intro: "Hart's Moon has lost its sheep and its shadows. Veyr Redcap is stealing villagers' names " +
      'to bind them into a moonlit pack; break The Briar Den and recover The Red Moon Necklace.',
    victory: "Veyr Redcap is dead, so his plan to steal villagers' names for a moonlit pack ends. " +
      "Hart's Moon lights its watchfires and returns The Red Moon Necklace to Healer Iven.",
    lose: "Veyr Redcap calls another name into the red moon, and Hart's Moon loses another shadow.",
    blurb: 'A hill farm, a briar den, and a red moon that knows every name but its own.',
    rumor: "The hunters say Veyr Redcap is stealing villagers' names to bind them into a moonlit pack; " +
      'The Briar Den is where the red moon rises.',
    leaders: [
      { name: 'Fenmaw Grey', lore: 'A wolf-changed trapper who is calling packs to his den and marking travelers with briar thorns.' },
      { name: 'Veyr Redcap', lore: "A changeling who is stealing villagers' names to bind them into a moonlit pack." }
    ],
    fights: [
      'Fen wolves and briar wolves circle the thorn pens, their howls answering from behind the party.',
      "A duskmaw guards the den mouth while a redcap changer steps out wearing a hunter's face."
    ],
    finds: [
      "The Red Moon Necklace lies in a hunter's cache, its silver chain darkened by years of smoke.",
      'A den of stolen collars and red ribbons hides a small purse and a bundle of village names carved on wood.'
    ]
  },
  {
    name: 'The Bells of Bellgrave',
    place: 'Bellgrave',
    dungeon: "The Sexton's Barrow",
    giver: 'Sexton Ansel',
    trainer: 'Gravewarden Rill',
    relic: 'The Barrow Bell',
    intro: "Bellgrave's chapel bell rings below ground. Sexton Vey is ringing the barrow bell " +
      'to bind every dead parishioner into one funeral; break his three watches and recover The Barrow Bell.',
    victory: 'Sexton Vey is dead, so his plan to bind the dead parishioners into one funeral ends. ' +
      'Bellgrave buries its dead with their own names and returns The Barrow Bell to Sexton Ansel.',
    lose: 'Sexton Vey adds another bell to the procession, and Bellgrave has no one left to bury.',
    blurb: 'A graveyard town, a buried chapel, and a funeral that refuses to end.',
    rumor: 'The gravediggers say Sexton Vey is ringing the barrow bell to bind every dead parishioner ' +
      "into one funeral; The Sexton's Barrow keeps the answer.",
    leaders: [
      { name: 'Pell Ashbone', lore: 'A grave-robber corpse who keeps digging because he refuses to be buried without his promised stone.' },
      { name: 'Mourner Sable', lore: 'A hollow mourner who is stealing the names of the dead to make an endless funeral procession.' },
      { name: 'Sexton Vey', lore: 'A buried parish clerk who is ringing the barrow bell to bind every dead parishioner into one funeral.' }
    ],
    fights: [
      'Ashbone and grave lanterns rise through the ossuary shelves, their cold lights moving between the bones.',
      'A mourner leads hollow barrow knights down the chancel aisle, each one mourning a different name.'
    ],
    finds: [
      "The Barrow Bell lies wrapped in grave cloth inside a sexton's dry cupboard.",
      'A burial niche holds silver name plates, a funeral wreath, and coins left for a ferryman who never came.'
    ]
  },
  {
    name: "The Cinder Goblins' Claim",
    place: 'Coppercleft',
    dungeon: 'The Ember Warren',
    giver: 'Smith Oren',
    trainer: 'Watch Sergeant Dace',
    relic: 'The Ember Goblin Crown',
    intro: "Coppercleft's forges are going cold. Vessa Cinder wants to burn the charcoal stacks " +
      'and claim the whole valley as her warren; break her three strongholds and find The Ember Goblin Crown.',
    victory: 'Vessa Cinder is dead, so her plan to burn the charcoal stacks and claim the valley ends. ' +
      'Coppercleft relights its forges and returns The Ember Goblin Crown to Smith Oren.',
    lose: 'Vessa Cinder lights the charcoal stacks, and Coppercleft watches its forges go dark.',
    blurb: 'A mining village, a cold forge, and a goblin claim staked in fire.',
    rumor: 'The miners say Vessa Cinder wants to burn the charcoal stacks and claim the whole valley ' +
      'as her warren; follow the forge smoke into The Ember Warren.',
    leaders: [
      { name: 'Nib Kettlepaw', lore: 'A goblin tinker who is stealing forge parts to build a war machine beneath the mine.' },
      { name: 'Rask Iron-Ear', lore: 'A goblin raider who is cutting off the mining village water and taxing every bucket.' },
      { name: 'Vessa Cinder', lore: 'A goblin queen who wants to burn the charcoal stacks and claim the whole valley as her warren.' }
    ],
    fights: [
      'Reed goblins and snare goblins pour from the mine shafts, slings and darts aimed at the lantern light.',
      'A bracken orc drills mireclaw raiders beside the cold forge, where a kettle of black oil waits.'
    ],
    finds: [
      "The Ember Goblin Crown sits in a miner's lunch pail, its black points heated but not yet red.",
      'A tool room holds stolen hammers, copper wire, and a strongbox of minted mining tokens.'
    ]
  },
  {
    name: 'The Last Gravecandle',
    place: 'Gallowglass',
    dungeon: 'The Last Ossuary',
    giver: 'Abbess Yara',
    trainer: 'Cryptkeeper Dain',
    relic: 'The Last Grave Token',
    intro: "Gallowglass's grave-lights are going out. Otho the Gravecandle is stealing their last light " +
      'to feed an endless funeral; break his four watches and recover The Last Grave Token.',
    victory: 'Otho the Gravecandle is dead, so his plan to steal grave-light for an endless funeral ends. ' +
      'Gallowglass rings a morning bell and returns The Last Grave Token to Abbess Yara.',
    lose: 'The last grave-candle gutters, and Otho the Gravecandle adds another name to his endless funeral.',
    blurb: 'A hill town of grave-tenders, a barrow full of bells, and a corpse who means to keep the dead awake forever.',
    rumor: 'The grave-tenders say Otho the Gravecandle is stealing the last light from every grave ' +
      'to feed an endless funeral; The Last Ossuary is where the flame is kept.',
    leaders: [
      {
        name: 'Garrick the Wickless',
        lore: 'An undead watchman who is gathering grave goods ' +
          'to light a funeral pyre that will never go out.'
      },
      { name: 'Elen Marrow', lore: 'A ghost bride who is stealing wedding rings to make her procession complete.' },
      { name: 'Cantor Nox', lore: 'A hollow cantor who is teaching the dead to sing the names of the living.' },
      {
        name: 'Otho the Gravecandle',
        lore: 'An ancient corpse who is stealing the last light from every grave ' +
          'to feed an endless funeral.'
      }
    ],
    fights: [
      "Ashbone and grave lanterns gather around a collapsed burial arch, their cold lights reflected in the party's armor.",
      "A mourner and hollow barrow knights wait beyond the ossuary doors, while a cantor's voice names the living one by one."
    ],
    finds: [
      "The Last Grave Token rests in a grave-tender's strongbox, a small disc of blackened silver.",
      'Behind a loose burial slab lie wedding rings, a wax tablet of names, and a purse of grave goods.'
    ]
  }
];
