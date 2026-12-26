# Test reports

## Heroes round, 26 December 2026

The plain block characters were replaced by eight original heroes: skinned, animated meshes with faces, hair and layered clothes, built in code. Players choose a hero, outfit and hat in a new hero picker with a 3D preview. This round checked that the heroes look right in every pose, that they cost little enough to run on phones, that the picker works on desktop and phone screens, and that nothing else in the game changed. Regression, simulation, sanity, smoke, functional and load testing were run on the final code before it was deployed.

### Summary

| Type | What was run | Result |
| --- | --- | --- |
| Regression (unit and rule tests) | `npm test` | 110 of 110 passed (5 new) |
| Simulation | `npm run test:bots`: 380 bot-only matches, Solo 12, Duo 16, Squad 24 and Solo 50 | No problems |
| Sanity | Static build, then `scripts/check-server.mjs` against the built output | Passed |
| Smoke | `scripts/browser-smoke.mjs`: two browsers in one private room | 6 of 6 passed |
| Functional | `scripts/playthrough.mjs`: every feature played through a real browser, now including the hero picker and heroes in a match | 197 of 197 passed (10 new) |
| Visual (new) | Every hero rendered front and back, close up, with each hat, holding each gun, and in every pose: idle, walk, run, crouch, jump, punch, parachute, swim, driving, knocked down, eliminated | Checked by eye; problems fixed (below) |
| Performance (new) | 50 heroes animated and drawn in one scene, compared with the old characters | See below |
| Load | `scripts/loadtest.mjs`: 16 to 100 players on one server | 100 players use 3.8% of the tick budget (heroes are drawn by the browser only, so the server is unchanged) |
| Deployment check | `GET /api/ws?selftest=full` on the live site after deploying, plus new files fetched from it | Recorded at the end of this section |

### Problems found and fixed while building the heroes

| What it looked like | Fix |
| --- | --- |
| Beards, jacket zips and shirt buttons appeared on the back | The angle that places front details was mirrored; corrected |
| A faint line around the jaw, like stubble | The head is now one smooth surface instead of joined shapes |
| Hair and hats showed bald patches at the back of the head | Hair and hats are built on the head's own surface, so they cover it at every angle |
| The helmet rim crossed the mouth; Shade's hair poked through the cap | The rim follows the helmet's edge; caps and short hair were given room |
| Blurry edges where one colour meets another (jacket opening, kurta, shirt) | Those edges are separate pieces of geometry, so they stay sharp |
| Long guns: the stock behind the shoulder and the left hand short of the fore-grip (up to 15 cm) | Long guns rest in the shoulder pocket, the body turns side-on to aim, and the left hand reaches the fore-grip by inverse kinematics. Measured hand error is now 0 cm for all five guns |
| After parachuting, swimming, being knocked down or eliminated, the gun stayed hidden | The gun is shown again whenever the hero is armed and on foot |
| When knocked down, the hero tipped over at the feet with the legs in the air | The crawl pose turns around the hips |
| Bots used only four of the eight heroes in a match | Bots now pick heroes so that any eight bots in a row are eight different heroes |

### Performance

Fifty heroes animated and drawn together, each holding a gun, in a test scene (software rendering, so only the counts and CPU time are meaningful):

| | Old characters | Heroes (medium/high) | Heroes (low) |
| --- | ---: | ---: | ---: |
| Draw calls | 675 | 99 | 99 |
| Animation, CPU time per frame | 0.06 ms | 0.57 ms | 0.31 ms |
| Building the meshes (once, then shared) | 22 ms | 135 ms | 52 ms |

Each hero is one mesh (plus its hat and gun), so the number of draw calls fell to a seventh, which matters most on phones. Triangles went up: about 5,800 per hero close up, 3,500 on the low setting, and about 1,850 in the distance (beyond 28 m, or 18 m on low; a scope brings heroes closer). Most heroes in a match are in the distance.

### New tests

- **Heroes and skins (5):** eight heroes with unique names, two open from the start, in unlock order; the Signature outfit is last so saved outfit choices keep their meaning; old two-part skins are still accepted and bad hero numbers are dropped; bots get valid heroes, eight different ones in any eight in a row, with some in plain outfits; the last hero unlocks at a level players can reach.
- **Server:** a player's hero choice is passed on to everyone in the match.
- **Functional (10 new checks):** the menu shows the chosen hero; the picker lists eight heroes with face portraits; at level 1 two are open and six locked; outfits (with Signature) and hats are listed with later ones locked; the 3D preview is drawn; a locked hero can be previewed but not chosen; choosing a hero and outfit saves them; closing the picker shows the new hero in the menu; the match uses the chosen hero and outfit; bots are drawn as heroes too. These replace the old check that ten outfits are listed in the profile, which moved to the picker.

### Deployment check

Commits `242354f` and `757354d` were deployed to production on Vercel (deployment `dpl_4MXc4xYoHsRGkCzNeFB5sjjkzUYH`, region bom1), ready about 9 seconds after the build started. It serves https://project-last-stand-pi.vercel.app.

| Check on the live site | Result |
| --- | --- |
| `GET /api/ws?selftest=full`: a WebSocket client joins, a 12-player match starts, inputs are acknowledged, snapshots arrive, a second connection takes over | `ok: true`, 30 snapshots a second, 12 players, 181 loot items, the hand-over reached the same instance |
| `/js/locker.js` | Served: the new hero picker |
| `/shared/cosmetics.js` | The new version: eight heroes, the Signature outfit last, bots spread over the whole roster, hero choices checked by the server |

## Bug hunt round, 26 December 2026
This round set out to find bugs by playing the game, not by reading reports. Bots played 380 whole matches on the real server code. A script checked each one for errors, broken numbers, players falling out of the world, matches that never end, and players stuck in one place. In a real browser, a script played match after match in one page while watching memory and errors. Finally, the full functional run tapped every button and played every feature. Ten bugs were found and fixed. Each fix has a test that fails on the old code. Regression, sanity, smoke, functional and load testing were then run on the final code before it was deployed.

### Summary

| Type | What was run | Result |
| --- | --- | --- |
| Regression (unit and rule tests) | `npm test` | 105 of 105 passed (8 new) |
| Simulation (new) | `npm run test:bots`: 380 bot-only matches, Solo 12, Duo 16, Squad 24 and Solo 50 | No problems (before the fixes: 181 stuck bots) |
| Sanity | Static build, then `scripts/check-server.mjs` against the built output: join, match start, inputs acknowledged, 30 snapshots/s, connection hand-over | Passed |
| Smoke | `scripts/browser-smoke.mjs`: two browsers in one private room see each other move; one leaves, the other wins | 6 of 6 passed |
| Functional | `scripts/playthrough.mjs`: every feature played through a real browser, desktop and phone layouts, every on-screen button tapped | 188 of 188 passed |
| Memory (new, scripted) | Four practice matches in a row in one browser page: shooting, a grenade, driving, then dying and leaving to the menu | No growth after the fix (see below) |
| Load | `scripts/loadtest.mjs`: 16 to 100 players on one server | 100 players use 4.1% of the tick budget |
| Deployment check | `GET /api/ws?selftest=full` on the live site after deploying, plus changed files fetched from it | Recorded at the end of this report |

### Bugs found and fixed

| # | What a player would see | Cause | Fix |
| ---: | --- | --- | --- |
| 1 | Bots standing against the inside of a house wall, running on the spot until the zone killed them. This was the most common fault: most of the stuck bots before the fixes | A bot pressed against a wall planned its route from the nearest open cell of the map, which was often the cell on the other side of the wall | Routes start from a cell the bot can walk to in a straight line, with room for its body |
| 2 | Bots that parachuted onto a flat roof stayed up there all match | The bots' map only knows the ground, so from a roof every route started below them | Bots aim for open ground when they parachute, and a bot that finds itself on a roof or platform walks off the nearest edge first |
| 3 | One house could not be entered by anyone, so its loot was out of reach | In buildings 10 m or wider, the inner wall ran straight through the middle of a door in the north or south wall and split it into two gaps too narrow to walk through. On this map that sealed the house at x 82 to 92, z 70 to 78 | The door is placed beside the inner wall. Nothing else on the map moves |
| 4 | Bots at the edge of the safe zone turning back and forth on the spot | When the zone was about to close, a bot on its edge switched every half second between "go into the zone" and "fetch that item", which lay outside the next zone | A bot heading into the zone keeps going until it is well inside it, and ignores loot that is outside the next zone |
| 5 | In Duo and Squad, a bot team-mate landing in another town, too far away to revive you | Each bot picked its own landing spot, and bots were pushed at least 40 m apart from each other. A team-mate only came to revive from 45 m away, and a downed player lasts 35 s | Bot team-mates follow the team's leader down (the human if there is one) and land beside them. They come to revive from up to 90 m |
| 6 | Bots that landed in the sea next to the pier swam against it for the rest of the match | The pier deck is 3.2 m above a swimmer, too high to climb, but it was the nearest walkable place. Also the parachute only steered to within 2 m of its target, which on a 4 m wide pier can mean the water | A swimmer looks up to 30 m around for a shore it can reach, and parachutes steer to within 0.6 m |
| 7 | The game getting slower and slower over a long session, worst on phones | Every match left all its 3D models in graphics memory when the player went back to the menu. After four matches 315 geometries were held instead of 33 | Leaving a match frees all of its models, materials and textures |
| 8 | Vehicles driving straight through each other | Vehicles were solid to people but not to other vehicles | Vehicles are solid to each other. A hard crash into another vehicle damages the vehicle that crashed, as a crash into a wall does |
| 9 | Getting out of a moving vehicle (or being shot out of it) left it rolling on, sometimes out of reach | A vehicle without a driver coasted to a stop | A vehicle without a driver brakes to a stop |
| 10 | Your own character filling the screen when you stand with your back to a wall | The camera is pulled in when a wall is behind you, and ended up inside the character's head | Your own character is hidden while the camera is that close (as it already was when using a scope) |

### Bot matches before and after

The same 380 matches (same seeds) on the code before and after the fixes. A bot counts as stuck if it was trying to go somewhere but stayed within 2.5 m of the same spot for 30 s while on its feet and not healing or reviving.

| Mode | Matches | Stuck bots before | Stuck bots after | Match length before | Match length after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Solo, 12 players | 200 | 85 | 0 | 143 s | 95 s |
| Duo, 16 players | 100 | 36 | 0 | 141 s | 104 s |
| Squad, 24 players | 60 | 40 | 0 | 146 s | 121 s |
| Solo, 50 players | 20 | 20 | 0 | 160 s | 124 s |

In both versions there were no errors, no broken numbers, nobody fell out of the world and every match ended with a winner. Matches are shorter now because stuck bots no longer drag them out to the last circle.

A separate Duo test knocks the human player down as soon as both team-mates have landed. On the old code, in 60 such matches the bot team-mate revived them 58 times; in the other two it had landed about 100 m away. On the new code it revived them in 100 matches out of 100.

### Memory over several matches

Four practice matches were played in a row in one page, with shooting, a grenade and driving in each, then dying and leaving to the menu. Counted after each return to the menu:

| | Menu at start | After match 1 | After match 2 | After match 3 | After match 4 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Geometries held, before the fix | 33 | 117 | 211 | 263 | 315 |
| Geometries held, after the fix | 33 | 33 | 33 | 33 | 33 |
| Textures held, before / after | 2 / 2 | 3 / 2 | 4 / 2 | 5 / 2 | 6 / 2 |

Screenshots from the first and third match look the same, so nothing that the next match needs is lost. There were no errors in the browser console.

### New tests

- **Vehicles (2):** a vehicle driven at a parked one stops against it, and the crash is reported; a vehicle left by its driver at speed stops within a second, still within reach.
- **Bots and navigation (6):** every loot spot on the ground can be walked to by bots; a bot pressed against the inside of any wall starts its route on its own side; from every flat roof there is a way down to open ground; a bot in the sea beside the pier swims for the shore, not for the deck; bot team-mates land beside their human and revive them (including the two matches that failed before); 16 whole bot matches with no bot stuck.
- **Simulation script:** `npm run test:bots` plays the 380 matches above in under a minute.

### Functional coverage

188 checks, each a concrete action and its expected result. They cover menu and profile (5), starting a match (4), movement (6), weapons (16), healing (6), throwables (4), vehicles (10), driving with the keyboard (7), driving on a phone (7), interface (4), connection (2), elimination (4), touch layout (18), every on-screen button on a 740 by 304 phone screen (41), screen sizes (31), fullscreen (1), team play (7), watching and private rooms (8), finishing a match (6) and no errors in the browser console (1).

The first full run on the fixed code stopped on two checks, and both were looked into:

- **Phone driving: reversing from a standstill.** The auto starts facing wherever the player looks, so it started at a slight angle and reversed into a lorry parked 5 m behind it. Before this round it would have driven through the lorry. The game was right; the check now starts the auto square on the road, as the keyboard driving checks already did.
- **Team play: the bot team-mate revives the player.** In that run the bot team-mate had landed far from the player. This was bug 5 above, which was already there before this round. It is fixed, and the second full run, below, passed every check.

### Load test

One server process, real WebSocket clients sending 60 inputs a second each. The simulation budget is 33.3 ms per tick.

| Players | Humans / bots | Tick average | Tick worst | Budget used | Data per client | Without compression |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 16 | 16 / 0 | 0.54 ms | 2.5 ms | 1.6% | 5.6 KB/s | 18.8 KB/s |
| 16 | 4 / 12 | 0.40 ms | 2.4 ms | 1.2% | 5.5 KB/s | 19.6 KB/s |
| 32 | 32 / 0 | 0.55 ms | 1.0 ms | 1.7% | 9.6 KB/s | 33.8 KB/s |
| 32 | 8 / 24 | 0.57 ms | 4.3 ms | 1.7% | 8.7 KB/s | 32.4 KB/s |
| 50 | 50 / 0 | 0.75 ms | 2.0 ms | 2.3% | 13.3 KB/s | 49.1 KB/s |
| 50 | 13 / 37 | 0.63 ms | 2.0 ms | 1.9% | 12.7 KB/s | 48.2 KB/s |
| 100 | 100 / 0 | 1.38 ms | 3.4 ms | 4.1% | 24.5 KB/s | 90.5 KB/s |
| 100 | 25 / 75 | 0.87 ms | 4.8 ms | 2.6% | 25.1 KB/s | 92.5 KB/s |

The new bot and vehicle code costs nothing noticeable: the figures are in line with the previous load test (14 November 2026), and the worst tick at 100 players is 4.8 ms of the 33.3 ms available.

### What this round could not cover

- **A real phone.** Phone layouts were tested in a phone-sized Chromium window with touch input, not on a handset. iPhones never allow fullscreen for web pages, so they always play with the browser bar; the layout is built and tested for that case.
- **Frame rate and feel.** The browser tests run with software rendering at roughly 10 frames a second. How the game feels at 60 frames a second has to be judged by playing.
- **Sound.** Effects are generated in code and were not listened to.
- **The live site in a real browser.** This test environment cannot reach the deployed address directly, so the deployment is verified through its self-test endpoint and by fetching its files, not by playing on it.
- **Many server instances.** On Vercel, matches live in one function instance.

### Running the round again

```bash
npm test                         # regression
npm run test:bots                # simulation: 380 bot matches, under a minute
npm run build && STATIC_DIR=public npm start &
npm run check -- http://localhost:3000   # sanity
npm install --no-save playwright && npx playwright install chromium
npm run test:browser             # smoke
npm run test:play                # functional (about 12 minutes without a GPU)
node scripts/playthrough.mjs --only=buttons   # only the phone button checks (about 2 minutes)
npm run test:load                # load
```

### Deployment check

Commit `c642c65` was deployed to production on Vercel (deployment `dpl_J5A6msUJ1ekpGNRNqCM3x9QJdEgA`, region bom1) and was ready about 10 seconds after the build started. It serves https://project-last-stand-pi.vercel.app.

| Check on the live site | Result |
| --- | --- |
| `GET /api/ws?selftest=full`: a WebSocket client joins, a 12-player match starts, inputs are acknowledged, snapshots arrive, a second connection takes over | `ok: true`, 30 snapshots a second, 12 players, 175 loot items, the hand-over reached the same instance |
| `/shared/vehicle.js` | The new version: `stepVehicle` takes the other vehicles as obstacles |
| `/shared/world.js` | The new version: a north or south door goes beside the inner wall of a wide building |
