# Emberfall build report

Open `index.html` directly in a modern browser. No server or network connection is needed. `README.md` is the player guide; `LICENSE` is the MIT license. For a first game, select The Cellars of Thornwick, add all six waiting heroes, and find the Elder’s Longhouse on the northeast side of the green.

## What shipped

The four-adventure Emberwild Saga and five additional campaigns of ten adventures each are playable from the chooser. The latter are built from fixed seeds and authored tables for levels 1–20, not reshuffled on reload. The generated campaigns contain 205 maps, including 105 dungeon floors, 525 set fights, 315 chests and 170 distinct ordinary monster stat blocks. The optional Toll-House sample is a separate import, not part of the 54.

The game includes party creation and management, equipment, spell preparation, town services and commissions, first-person exploration, wilderness travel, tactical combat with manual and Auto controls, 74 spells, scrolls and devices, a journal and bestiary, automatic and numbered saves, and JSON exchange of heroes, campaigns and journeys.

Thornwick plays well as a short introduction: the Elder gives a concrete goal, the key and strongroom follow naturally, and the party can continue directly to the next adventure. Movement, the compass and the explored map agreed in testing. Combat can be dangerous even in the first cellar. Auto helps with groups, though waiting for every fighter’s animation takes time. The illustrated title, shaded figures, textured corridors and parchment map are intentionally stylized in the finished build; the art is not realistic throughout. Landscape is preferable for precise battle targeting on a phone.

## Verification

- `node crew/crew.js status` listed all 58 tasks as done. `node crew/crew.js check` passed, including the step, browser, generation and documentation checks. `node spec/kit/step-check.js` reported 684 passing checks across nine groups, including all four saga stories and the imported Toll-House. `node spec/kit/content-check.js` passed for all five bands, including repeatability, file validity, variety, timing and ID checks.
- I used `crew/look.js` directly and via `crew/checks/see.js`, `story.js` and `visit.js` for Chrome play and screenshots. I used `js:` to position parties near landmarks, set up targeted fights and control dice, then used buttons, keys and board coordinates for decisions. These were not uninterrupted human-speed walks. I inspected the title, chooser, assembly, dialogs, local view, map, wilderness and battle at desktop and emulated phone sizes, including 1280×800, 390×844 and 844×390, and reviewed the six final browser-check pictures.
- I took both Thornwick commissions, descended into the brewery, fought the cooperage kobolds, collected the Brass Cellar Key, reloaded and continued, used the key, beat Skarrik, opened the guarded treasury, returned to the hall, received 150 gold and 800 XP, read the epilogue and traveled to The Hollow Vaults. I repeated the main quest after adding the watch and verified the encounter preview, battle, bestiary and payout. Separately I tried the pit, search, camp, the trapped ring chest, buying a dagger, resting until 07:00, leaving by the gate, walking the road, asking Ott for directions, fighting the wolves and returning home.
- I clicked a reachable tactical square and verified the new coordinates, saw a blocked shot refused, won a staged melee, cast Magic Missile by clicking a target, won on Auto at 390×844, moved a solo fighter to an edge and fled, and lost with a wounded lone mage against ogres. A veteran’s Wand of Fire retained seven charges on Escape and had six after casting. Veteran Aldric showed AC −1 and two attacks; removing his ring changed AC to 0. I dropped a healing potion, walked away and returned to pick it up. I created Pearl, a halfling thief, started with her alone, exported her and imported her into a fresh roster.
- I saved manually in slot 1, reloaded, chose Load and recovered the party one step north of the starting position at 08:01. I exported a hero through the assembly, re-imported the JSON with Keep both and verified seven distinct roster UIDs. I pasted `spec/kit/files/toll-house.campaign.json`, confirmed the import, reloaded and started at Penny Cross. `bad/dwarf-mage.json` was refused with “heroes[0].cls: a Dwarf cannot be a Mage”. The browser suite also tests bad files without state changes, literal display of unusual names, veterans and save round trips.
- I entered the first dungeon of each generated band through its town stairs and checked starting levels 1, 5, 9, 13 and 17, campaign exports and dungeon save validation. `node crew/checks/routes.js` additionally used the kit’s walk-through helpers on all 50 generated main routes, including fights, deeds and hall payouts: **50 passed, 0 failed**. This uses the kit’s strengthened, repeatedly healed party, not a difficulty or balance test. The script also verified campaign export fingerprints and starting save validity.

## Leadership and remaining limits

Every worker was dispatched with `node crew/crew.js run`. No task exhausted retries, needed a failure split or required a leader code takeover. I wrote task descriptions, generator interfaces, extra checks and this report. The worker accounting below is for game lines, not planning and QA.

Several issues were visible only in play or additional tests. The original title was plain, so `title-art` and `title-type` supplied landscape and typography. `07-scale` fixed tiny props and misleading house doors; `07-anatomy` differentiated the creatures. Follow-ups in town, creation, devices and watch improved library and phone controls, connected the wolf’s paws and replaced dice notation in previews with the actual encounter count. `26-legibility` fixed split numbers, wrapped direction labels and dialogs opening at the bottom. `26-atlas` connected roads to sites and softened square terrain boundaries.

I planned the generator as separate layout, town, region, population, campaign assembly, monster and story tasks, finishing the first band before expanding. The kit’s content check passed even when an additional walk-through failed on `adv2_9`, `adv4_6` and `adv4_9`. In `adv2_9` a shortest path crossed a down stair before reaching the leader. I also found too few open room interiors. I added a 105-floor geometry check and dispatched `33-rooms` to put stairs on single-access spurs and carve actual rooms. Both the geometry and route checks then passed. Neither the kit nor its test criteria were changed.

I did not manually finish all 54 adventures, all optional commissions, or every spell and item combination. Generated adventures reuse structure, some prose patterns and visual motifs; the first rooms can look similar. High-level balance, long-term save compatibility across future builds, real device touch accuracy, native file pickers/downloads, OS clipboard behavior and non-Chromium browsers were not exhaustively tested. The last review caught premature victory text at Ott’s Farm and a redundant “Levels 17–17” label. Workers fixed both (`34-rumor`, `34-levels`); I checked Ott’s text before and after winning the Wolf Den battle and confirmed “Level 17” in the chooser. I found no remaining blocker to the tested routes.

## Crew accounting

| Task | State | Attempts | Failed | Minutes | Last by |
|---|---|---|---|---|---|
| 01-page | done | 1 | 0 | 7 | worker |
| 02-rules | done | 1 | 0 | 5 | worker |
| 03-game | done | 1 | 0 | 1 | worker |
| 04-world | done | 1 | 0 | 9 | worker |
| title-art | done | 1 | 0 | 24 | worker |
| title-type | done | 1 | 0 | 11 | worker |
| 05-screens | done | 1 | 0 | 26 | worker |
| 12-battle | done | 1 | 0 | 23 | worker |
| 09-adventure | done | 1 | 0 | 22 | worker |
| 14-spells | done | 1 | 0 | 10 | worker |
| 06-library | done | 1 | 0 | 13 | worker |
| 17-wild | done | 1 | 0 | 4 | worker |
| 07-view | done | 1 | 0 | 16 | worker |
| 21-conditions | done | 1 | 0 | 25 | worker |
| 08-play | done | 1 | 0 | 23 | worker |
| 22-spells-m123 | done | 1 | 0 | 5 | worker |
| 22-spells-c12 | done | 1 | 0 | 4 | worker |
| 22-spells-m456 | done | 1 | 0 | 3 | worker |
| 22-spells-c34 | done | 1 | 0 | 2 | worker |
| 22-spells-m789 | done | 1 | 0 | 2 | worker |
| 10-events | done | 1 | 0 | 16 | worker |
| 22-spells-c567 | done | 1 | 0 | 5 | worker |
| 07-scale | done | 1 | 0 | 14 | worker |
| 11-town | done | 1 | 0 | 12 | worker |
| 07-anatomy | done | 1 | 0 | 13 | worker |
| 13-battle-view | done | 1 | 0 | 28 | worker |
| 14-cast-button | done | 1 | 0 | 8 | worker |
| 15-fights | done | 1 | 0 | 22 | worker |
| 18-wild-view | done | 1 | 0 | 12 | worker |
| 16-sheet | done | 1 | 0 | 19 | worker |
| 19-heroes-and-saves | done | 1 | 0 | 23 | worker |
| 23-scrolls-and-devices | done | 1 | 0 | 13 | worker |
| 24-watch | done | 1 | 0 | 9 | worker |
| 25-records | done | 1 | 0 | 6 | worker |
| 26-handbook | done | 1 | 0 | 1 | worker |
| 26-legibility | done | 1 | 0 | 10 | worker |
| 26-atlas | done | 1 | 0 | 16 | worker |
| 27-base | done | 1 | 0 | 1 | worker |
| 27-floor | done | 1 | 0 | 9 | worker |
| 28-beasts1 | done | 1 | 0 | 6 | worker |
| 27-wild | done | 1 | 0 | 5 | worker |
| 28-tales1 | done | 1 | 0 | 2 | worker |
| 27-town | done | 1 | 0 | 3 | worker |
| 29-populate | done | 1 | 0 | 3 | worker |
| 30-band | done | 1 | 0 | 2 | worker |
| 31-install | done | 1 | 0 | 1 | worker |
| 32-beasts2 | done | 1 | 0 | 4 | worker |
| 32-tales2 | done | 1 | 0 | 3 | worker |
| 32-beasts3 | done | 1 | 0 | 4 | worker |
| 32-tales3 | done | 1 | 0 | 4 | worker |
| 32-beasts4 | done | 1 | 0 | 5 | worker |
| 32-tales4 | done | 1 | 0 | 6 | worker |
| 32-beasts5 | done | 1 | 0 | 5 | worker |
| 32-tales5 | done | 1 | 0 | 4 | worker |
| 33-rooms | done | 1 | 0 | 5 | worker |
| 33-guide | done | 1 | 0 | 4 | worker |
| 34-rumor | done | 1 | 0 | 2 | worker |
| 34-levels | done | 1 | 0 | 1 | worker |

Lines in the game now: 22098. Workers 22098 (100%), orchestrator 0 (0%).
Worker: pi -p --no-session --no-extensions --no-mcp --model onyx-basalt/mistral-5-nano
