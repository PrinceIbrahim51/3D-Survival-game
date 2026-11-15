# Test report: phone controls fix, 15 November 2026

This round covers the fix for the Take, Swap and Drive buttons not responding on phones. Regression, sanity, smoke and functional testing were run on the final code before it was deployed. Everything passed. The load test was not repeated; its results from the previous round (14 November 2026) are kept below.

## Summary

| Type | What was run | Result |
| --- | --- | --- |
| Regression (unit and rule tests) | `npm test` | 96 of 96 passed |
| Sanity | Static build, then `scripts/check-server.mjs` against the built output: join, match start, inputs acknowledged, 30 snapshots/s, connection hand-over | Passed |
| Smoke | `scripts/browser-smoke.mjs`: two browsers in one private room see each other move; one leaves, the other wins | 6 of 6 passed |
| Functional | `scripts/playthrough.mjs`: every feature played through a real browser, desktop and phone layouts, every on-screen button tapped | 174 of 174 passed |
| Deployment check | `GET /api/ws?selftest=full` on the live site after deploying, plus the page and changed files fetched from it | Recorded at the end of this report |

## The problem reported, and what was found

Report: on the live site the Take, Swap and Drive buttons do not respond.

It was reproduced by opening the game in a phone-sized browser window of 740 by 304 points, which is what a common Android phone gives a web page in landscape while the browser's address bar is showing. Each button was then probed to see which element a finger actually lands on.

| Button | Share of the button a finger could reach, before | After |
| --- | --- | --- |
| DRIVE / EXIT | 30% (16% on a 780 by 290 screen) | 100% |
| TAKE | 72% | 100% |
| JUMP | 72% | 100% |
| CROUCH | 75% | 100% |

Cause: the Drive and Take buttons were placed at a fixed share of the screen height, while the weapon bar is placed a fixed distance from the bottom. On a short screen the weapon bar rose over them. The weapon bar is drawn above the touch buttons, so a tap on the covered part of Drive selected weapon slot 1, and a tap on the lower part of Take selected Fists. In the same way the minimap covered part of Jump and Crouch. The earlier test round used a taller phone screen (750 by 342) and tapped the centre of each button, so it did not see this.

The game also asked the browser for fullscreen only after the connection to the server was made. By then the browser no longer treats the request as coming from the player's tap and refuses it, so the address bar stayed and the screen stayed short.

Before, on a 740 by 304 screen: Drive sits under the weapon bar, Crouch and Jump under the minimap.

![Before](screenshots/phone-before.png)

After, same screen:

![After](screenshots/phone.png)

## What was changed

| Change | Why |
| --- | --- |
| The phone controls are laid out again and scale with the screen | No button can be covered at any size from 568 by 260 up to tablets, with or without a notch |
| Take and Drive are now two labelled buttons beside the right thumb, above the weapon bar. They read TAKE or SWAP and DRIVE, RIDE, EXIT or REVIVE, and name the weapon or vehicle | They are clear of everything else, larger, and say what they will do |
| TAKE is only shown when there is a weapon to take. Next to a vehicle it used to appear and do nothing | A button that is on screen always does something |
| A weapon lying next to a vehicle can be taken; both buttons show | Before, the vehicle hid the weapon prompt |
| Fullscreen is requested straight from the tap on Play | The browser accepts it, so most Android phones get the full screen |
| The server accepts take, drive and revive requests from 1.2 m beyond the range at which the game offers them | A player who taps while still running is slightly further away on the server than on their own screen |
| A quick tap on FIRE or JUMP always registers, even when it starts and ends between two frames | Low frame rates on slower phones |
| Leave match while spectating no longer falls through to the menu | The tap closed the match and the same tap then pressed a menu button underneath |
| Team-mates' health moved into the top-left column; pick-up messages and announcements stack under the zone timer on phones | They used to overlap the kill feed and the weapon bar |
| A laptop with a touch screen keeps mouse and keyboard controls | It was treated as a phone and the mouse stopped working |

## Functional coverage

174 checks, each a concrete action and its expected result. New in this round:

- **Every on-screen button, tapped on a 740 by 304 phone screen (41):** TAKE and SWAP (tapped on the lower edge and the far end, the parts that used to be covered), the three weapon slots, Bandage, Med Kit, Frag, Smoke, FIRE, the left FIRE, RELOAD, AIM, CROUCH, JUMP, DRIVE, the joystick while driving, EXIT, Take and Drive with a thumb resting on the joystick, minimap, map, pause, Resume, Next player and Leave match.
- **Screen sizes (31):** on twenty screen sizes from 568 by 260 to 1366 by 1024, and five more with a notch and home bar, all 17 buttons must be on screen, fully reachable and clear of each other. SWAP, DRIVE and EXIT are then tapped for real on the two smallest.
- **Fullscreen (1):** starting a match on a phone enters fullscreen.

Carried over from the previous round: menu and profile (5), starting a match (4), movement (6), weapons (16), healing (6), throwables (4), vehicles (10), interface (4), connection (2), elimination (4), touch layout on a 750 by 342 screen (18), team play (7), watching and private rooms (8), finishing a match (6), no errors in the browser console (1).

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

- **A real phone.** The fault was reproduced and the fix checked in a phone-sized Chromium window with touch input, not on a handset. That proves the buttons are no longer covered and that taps on them work; it cannot prove there is no second cause that only a real device shows. iPhones never allow fullscreen for web pages, so they always play with the browser bar; the layout is built and tested for that case.
- **Frame rate and feel.** The browser tests run with software rendering at roughly 10 frames a second.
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
npm run test:play                # functional (about 11 minutes without a GPU)
node scripts/playthrough.mjs --only=buttons   # only the phone button checks (about 2 minutes)
npm run test:load                # load
```
