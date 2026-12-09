# Test report: driving fix, 9 December 2026

This round covers the report that vehicles cannot be driven backwards or turned, and a play-test of a whole match. Regression, sanity, smoke and functional testing were run on the final code before it was deployed. The load test was not repeated: nothing in this round changes what the server sends or how long a tick takes. Its results from 14 November 2026 are kept below.

## Summary

| Type | What was run | Result |
| --- | --- | --- |
| Regression (unit and rule tests) | `npm test` | 97 of 97 passed |
| Sanity | Static build, then `scripts/check-server.mjs` against the built output: join, match start, inputs acknowledged, 30 snapshots/s, connection hand-over | Passed |
| Smoke | `scripts/browser-smoke.mjs`: two browsers in one private room see each other move; one leaves, the other wins | 6 of 6 passed |
| Functional | `scripts/playthrough.mjs`: every feature played through a real browser, desktop and phone layouts, every on-screen button tapped | 188 of 188 passed |
| Deployment check | `GET /api/ws?selftest=full` on the live site after deploying, plus the page and changed files fetched from it | Recorded at the end of this report |

## The problem reported, and what was found

Report: a vehicle cannot be driven backwards or turned.

A script drove the auto in a real browser, once with the keyboard and once with touch on a 740 by 340 phone screen, and measured where the vehicle went and where the camera pointed.

The vehicle physics were not broken: holding S or pulling the stick back did reverse, and A and D did steer. 68 simulated runs into walls, trees and water never left a vehicle stuck. What made driving feel broken was this:

| What the player saw | Measured before |
| --- | --- |
| The camera did not follow the vehicle. After a turn the player was looking at the side or the front of the auto, so W seemed to drive it sideways or towards the camera, and the controls felt reversed | After 1.2 s of W and A the auto pointed 138 degrees away from the camera. The camera never moved on its own |
| Steering was all or nothing and as sharp at top speed as at low speed, so the auto turned very quickly and was easy to crash | 1.2 s of W and A at full speed turned it 138 degrees; the next test found it stopped against an obstacle at 0.1 m/s |
| On a phone, pushing the stick sideways took the throttle away, so the auto slowed down while turning | Stick straight left: speed fell from 15 to 9.6 m/s in 1.2 s |
| Reversing was slow and nothing showed it was happening | 5 m/s (18 km/h) backwards, and the speed panel showed the same number going forwards and backwards |
| On a phone, a thumb resting low on the screen could only pull the stick a third of the way back | Reverse pedal at one third |
| On a phone the handbrake was the JUMP button, and FIRE, AIM, RELOAD and CROUCH stayed on screen while driving | |

## What was changed

| Change | Why |
| --- | --- |
| The camera swings in behind the vehicle on its own, 0.75 s after the driver stops moving the view (1.6 s for passengers, and never while a passenger is aiming or firing). Getting in puts the camera behind the vehicle straight away | The view and the controls always agree: W goes away from the camera, A and D turn left and right on screen |
| With the keyboard the wheel turns in over about a fifth of a second and returns to centre faster, instead of jumping to full lock | A tap makes a small correction, holding makes a full turn |
| Steering is softer at speed: at top speed a full turn of the wheel is a curve, about a third less sharp than before. It still works while reversing | The auto no longer spins out when turning at speed |
| On a phone the stick works as a wheel and pedals: push it any way except back to drive, sideways to steer, pull it back to brake and then reverse. Full pedal is reached at 60% of the stick's reach | Steering keeps the speed up, and a thumb low on the screen still gets full reverse |
| At the wheel on a phone only the stick, a large BRAKE button and EXIT are shown. Passengers keep FIRE, AIM and the other buttons, because they can shoot | Clear controls for driving, nothing to press by mistake |
| The weapon bar is hidden for the driver on all devices | The driver cannot use weapons |
| Reversing is faster: the auto reverses at 22 km/h (was 18), the lorry at 16 km/h | Backing out of a dead end no longer feels stuck |
| The speed panel shows R and the speed while reversing | You can see you are going backwards |
| The first time a player drives, a short message explains the controls, for keyboard or touch | |
| A quick tap of R, FIRE or JUMP now lasts a fixed number of game ticks instead of a fixed number of milliseconds | Found while testing: on a slow device a quick R tap could end before the game read it, and the reload did not start |

## Measured after the fix

Same script, same spot on the map:

| Test | Before | After |
| --- | --- | --- |
| Keyboard: W and A for 1.2 s at full speed | Turned 138 degrees, camera 138 degrees off | Turned 81 degrees, camera 10 degrees off, then 0 degrees 0.8 s later |
| Keyboard: S and D while reversing, 1.5 s | Turned, camera did not follow | Turned 135 degrees, camera 18 degrees off and catching up |
| Keyboard: S from a standstill, 1.5 s | 5.8 m back at 5 m/s | 6.8 m back at 6 m/s |
| Phone: stick straight left for 1.2 s | Slowed to 9.6 m/s while turning, camera did not follow | Kept 15 m/s, turned 86 degrees, camera 12 degrees off |
| Phone: BRAKE held for 1.5 s from 15 m/s | No BRAKE button | Stopped |
| Phone: speed panel while reversing | 18 | R 22 |
| Phone: thumb 20 px from the bottom edge pulled down | One third reverse pedal | Full reverse |

Before, keyboard: after turning left the camera still looks down the road while the auto points off to the side.

![Before, keyboard](screenshots/driving-before.png)

After, same turn: the camera has swung round behind the auto, and the weapon bar is hidden for the driver.

![After, keyboard](screenshots/driving.png)

Before, phone: the driver sees JUMP, FIRE, AIM, RELOAD and CROUCH and the weapon bar.

![Before, phone](screenshots/phone-driving-before.png)

After, phone, at 54 km/h in the middle of a left turn: only the stick, BRAKE and EXIT, and the camera behind the auto.

![After, phone](screenshots/phone-driving.png)

## Play-test of a whole match

A full solo match was played in a desktop browser by a script that steers the parachute to a town, looks for weapons, fights and keeps to the safe zone. It landed after 10 s, saw the first opponent within 75 m after 7 s, found its first weapon (a sniper rifle) after 37 s and was eliminated after 52 s, placing 5th of 12 with one elimination. There were no errors in the browser console. Bots also played through several matches on their own. What was learnt from this is listed as suggestions in the hand-over, not as faults.

## Functional coverage

188 checks, each a concrete action and its expected result. New in this round:

- **Driving with the keyboard (7):** the camera starts behind the vehicle; the driver does not see the weapon bar; S from a standstill reverses; the speed panel shows R while reversing; S while driving forward brakes and then reverses; steering works while reversing; after the turn the camera has swung round behind the vehicle. The existing "D steers" check now asks for a turn of at least 20 degrees, up from 9.
- **Driving on a phone (7):** at the wheel only BRAKE and EXIT are shown on the right; pulling the stick back from a standstill reverses; the stick pushed straight left turns left and keeps the speed; the camera follows the vehicle round the turn; BRAKE stops the vehicle; a short pull back from low on the screen still reverses; on a 740 by 304 screen, holding BRAKE stops the auto before getting out.

The first two full runs each stopped on a check that depended on test timing rather than on the game, and three checks were changed. "Shift sprints faster than walking" now compares the walking and sprinting speed read while the key is held, instead of the distance covered in 1.2 s of wall-clock time, which varies with the frame rate. "D steers" now starts from a fixed spot on the road (a debug-only server command puts the vehicle there), instead of from wherever the reversing test before it left the auto; in that run it had backed into the trees. In the phone button test the auto now reaches full speed, because the stick gives full pedal sooner, and the test tapped EXIT while the auto was still rolling at about 22 km/h, so the auto rolled out of reach of the next step. The test now holds BRAKE before getting out, as a player would, and checks that BRAKE stops the auto. The final run, below, was a single uninterrupted run of every section on the final code.

Carried over from the previous round: menu and profile (5), starting a match (4), movement (6), weapons (16), healing (6), throwables (4), vehicles (10), interface (4), connection (2), elimination (4), touch layout (18), every on-screen button on a 740 by 304 phone screen (41), screen sizes (31), fullscreen (1), team play (7), watching and private rooms (8), finishing a match (6), no errors in the browser console (1).

## Load test (previous round, not repeated)

One server process, real WebSocket clients sending 60 inputs a second each. The simulation budget is 33.3 ms per tick. Nothing in this round changes what the server sends or how long a tick takes.

| Players | Humans / bots | Tick average | Tick worst | Budget used | Data per client | Without compression |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 16 | 16 / 0 | 0.40 ms | 2.8 ms | 1.2% | 5.6 KB/s | 19.6 KB/s |
| 16 | 4 / 12 | 0.32 ms | 3.2 ms | 1.0% | 4.6 KB/s | 17.6 KB/s |
| 32 | 32 / 0 | 0.39 ms | 2.8 ms | 1.2% | 9.3 KB/s | 33.1 KB/s |
| 32 | 8 / 24 | 0.43 ms | 4.4 ms | 1.3% | 8.3 KB/s | 32.8 KB/s |
| 50 | 50 / 0 | 0.56 ms | 1.5 ms | 1.7% | 12.3 KB/s | 45.2 KB/s |
| 50 | 13 / 37 | 0.47 ms | 4.2 ms | 1.4% | 11.8 KB/s | 48.4 KB/s |
| 100 | 100 / 0 | 1.07 ms | 5.0 ms | 3.2% | 25.4 KB/s | 92.5 KB/s |
| 100 | 25 / 75 | 0.80 ms | 6.2 ms | 2.4% | 23.0 KB/s | 90.1 KB/s |

## What this round could not cover

- **A real phone.** Driving was measured in a phone-sized Chromium window with touch input, not on a handset. iPhones never allow fullscreen for web pages, so they always play with the browser bar; the layout is built and tested for that case.
- **Frame rate and feel.** The browser tests run with software rendering at roughly 10 frames a second. How the new steering and camera feel at 60 frames a second, with a real thumb on a real stick, has to be judged by playing.
- **Sound.** Effects are generated in code and were not listened to.
- **The live site in a real browser.** This test environment cannot reach the deployed address directly, so the deployment is verified through its self-test endpoint and by fetching its files, not by playing on it.
- **Many server instances.** On Vercel, matches live in one function instance.

## Running the round again

```bash
npm test                         # regression
npm run build && STATIC_DIR=public npm start &
npm run check -- http://localhost:3000   # sanity
npm install --no-save playwright && npx playwright install chromium
npm run test:browser             # smoke
npm run test:play                # functional (about 12 minutes without a GPU)
node scripts/playthrough.mjs --only=buttons   # only the phone button checks (about 2 minutes)
npm run test:load                # load
```

## Deployment check

Commit `eb92482` was deployed to production on Vercel (deployment `dpl_53C7mudxtKUgaTFxerovR2WyE55F`, region bom1) and was ready about 10 seconds after the build started. It serves https://project-last-stand-pi.vercel.app.

| Check on the live site | Result |
| --- | --- |
| `GET /api/ws?selftest=full`: a WebSocket client joins, a 12-player match starts, inputs are acknowledged, snapshots arrive, a second connection takes over | `ok: true`, 30 snapshots a second, 12 players, 183 loot items, the hand-over reached the same instance |
| `/shared/vehicle.js` | The new version: auto reverse 6 m/s, lorry 4.5 m/s, steering eases at top speed |
| `/js/hud.js` | The new version: `setDriving` (BRAKE label) and R in the speed panel when reversing |
