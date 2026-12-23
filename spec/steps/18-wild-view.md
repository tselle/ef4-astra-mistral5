# Step 18: the wilderness on screen

**Create:** `js/wild-view.js` (script tag after `js/view3d.js`)
**Change:** `js/play.js`

`WildView.draw()` paints `#overCanvas`: a painted map, not letters. Squares of 44 px around the party in the middle. Grass with grain, forests of small trees, rounded hills, mountains with snow, reeds, a river and roads that join up between neighboring squares, bridges, and a small building for each place by its `icon` (`village town fort` houses, `camp den cave lookout` lairs, `shrine menhir stones cairn` stones, `tower keep ruin` towers; anything else a signpost). The party is a small figure with a flag. Dark at night. Unexplored squares are parchment. Squares seen before but not in sight now are dimmer.

`Play.refresh()` shows this canvas on overland maps and `#view3d` on local ones.

Keys on overland maps: W A S D and arrows go north, west, south, east; Q E Z C go diagonally. A click takes one step toward that point. Enter visits the place again.

`Play.happen` learns:

- `gate`: leaving a town now works.
- `site`: show `name` and `text` and offer what the place has: enter; Fight or Leave for `fight` (show its `scout` text first), then `Play.fight`, `Adventure.won(null, …)` and `Wild.collect`; take the `cache`; `holy`: a blessing with `xp` once, and camping here is safe; `heal`: heals everyone and ends poison, once in 7 days; `hamlet` and `bed`: an inn, a rumor, save; `reveal`: mark that place as seen. Afterward show `after` instead of `text`.
- `road`: offer the other adventures of this campaign and `Adventure.travel`. Also offer travel in the menu while in a safe town.
- `meet`: describe the group. Offer Fight, Evade (chance `50 + 6 × (own slowest move − their slowest)`, +10 in forest or hills, +10 with a ranger, between 5 and 95; costs 30 minutes), and with `toll` Pay. With `pass` they are friendly: a line of talk and no fight.
- Camping outside takes 8 hours, with the chance of a meeting unless the place is `holy`.

The HUD shows place, terrain, time, and "weary" from 600 minutes of marching. The minimap shows the explored part of the region.

## Check

`node spec/kit/play-check.js .` By hand: leave Thornwick by the south gate, walk the road, visit Ott's Farm, fight at the Wolf Den, go home. Then import `spec/kit/files/toll-house.campaign.json` and look at its map.
