# Brawl Racer demo

An original kart combat racer that runs in the browser. Built with three.js (no build step), Blender scripts for the models, and code for every animation, effect and sound.

## Play

Double-click `play.bat` (needs Node.js). It starts a small local server and opens http://localhost:8765/.

Or from this folder:

```powershell
node tools/serve.mjs 8765
```

## Controls

| Keys | Action |
|---|---|
| W / Up | Gas |
| S / Down | Brake, then reverse |
| A D / Left Right | Steer |
| Space (or Shift) | Hop. Keep holding while steering to drift. Press in the air for a trick |
| J (or X, F) | Side swipe. During a drift with Heat: Ram |
| K (or C, E) | Use item |
| R | Reset to the track |
| Esc / P | Pause |
| M | Mute |

Controller (Xbox-style layout): plug it in and press any button so the browser sees it. Stick or D-pad steer, RT or A gas, LT or B brake, RB drift, X bump, LB or Y item, Start pause, Back reset. It rumbles on hits where the browser supports that. In the menus the stick or D-pad moves the highlight, A selects and B goes back. The title screen says how many controllers are connected.

### Two players on one screen

Pick **2 players** on the title screen. Each player sets up a driver and kart with their own tab, then the race splits the screen (player 1 left, player 2 right) against 4 rivals.

| | Player 1 | Player 2 |
|---|---|---|
| Drive | W A S D | Arrow keys |
| Hop and drift | Space (or Left Shift) | Right Shift (or Right Ctrl) |
| Bump or ram | F (or J) | / |
| Item | E (or K) | . |
| Reset to the track | R | Backspace |

Controllers in a two-player race: with one controller it is player 1 and the whole keyboard (the one-player keys) is player 2. With two controllers each player gets one. The track screen shows who has what, with a Swap button to flip it.

### Online (up to 4 players)

Pick **Online** on the title screen, set up your driver and kart, then:

- **Host a race** gives you a four-letter room code. Share it. You pick the track and press Start race.
- Friends open the same page, pick Online, type the code and press Join.

Everyone uses the one-player keys. Computer rivals fill the grid up to six karts. If a guest leaves mid-race the computer drives their kart; if the host leaves, the race ends for everyone.

Public game link, the one to send to friends: **https://rootsglasssupplyco.github.io/brawl-racer/**

Online only works from a normal web address (that link, or `play.bat` on your own PC for testing). The private Claude artifact link blocks outside connections.

The public link is this folder on GitHub Pages (repository `rootsglasssupplyco/brawl-racer`, branch `main`). To update it after a change: `git add -A`, `git commit`, `git push` from this folder; the page refreshes in about a minute. The `design/` notes are left out of the public copy.

## What is in the demo

- 3 tracks: Highway Dusk, Concrete Canal, Snow Town. 3 laps, 6 karts.
- 3 drivers (Remi, Dax, Zero). Remi and Zero are the real 3D models made from the concept art; Dax is still a stand-in.
- Character screen: the driver stands on a turntable (drag to turn), with 10 outfit colours for the jacket, tee or tracksuit.
- Kart builder: 4 bumpers, 3 wheel sets, 12 paints. Parts change the stats.
- 1 player, 2 players on one split screen, or up to 4 online with a room code.
- Drift → Heat meter with three tiers → boost on release, or Ram on Bump.
- Side swipes, bumper pips, spin-outs, boost pads, ramps with air tricks.
- 4 items: nitro, cones, paint bomb, neon pulse.
- 5 AI rivals that use the same inputs as the player.
- Synth engine, effects and a music loop (WebAudio).

## Useful URLs

- `?track=canal` (or `highway`, `snow`) starts a race right away.
- `?auto` lets the AI drive your kart. `?laps=1` shortens the race.
- `?debug` shows fps, draw calls and kart state.
- `?garage` opens the kart builder, `?garage=driver` the character screen.
- Two browser windows on `http://localhost:8765/` can host and join each other, which is how online play is tested on one PC.
- `?p2` turns on two players (with `?track=...` it starts a split-screen race right away).

## Tests

```powershell
node tools/sim_test.mjs all
```

`node tools/net_test.mjs` runs a host and a guest copy of one race with a fake network delay (0, 67 and 200 ms each way) and fails if the guest's own kart drifts from where the host puts it or the two end with different results.

`sim_test` runs a full 6-kart race on every track with no graphics and fails on a crash, a NaN or a kart that never finishes. `node tools/mech_test.mjs` checks drift, Heat, Ram and the ramp trick for one kart.

## Layout

- `js/sim/` game rules, fixed 60 Hz step, no rendering, runs in Node.
- `js/view/` three.js scene, kart animation, effects, camera.
- `js/ui.js`, `index.html` menus and HUD in the monochrome UI style.
- `js/net.js` online rooms: browser-to-browser links through PeerJS (`vendor/peerjs.min.js`, MIT) and its free public matchmaking server. No game server.
- `js/sim/netsync.js` online race sync: the host's copy is the real race and sends a snapshot 20 times a second; each guest sends its controls, guesses ahead on its own copy, and replays the steps the host has not seen yet.
- `tools/build_kart.py`, `tools/build_drivers.py` Blender scripts that write `assets/models/*.glb` (kart and stand-in drivers).
- `tools/build_real_drivers.py` Blender script that turns the finished character models in `../3d/characters/` into game drivers: about 18,000 triangles, a fresh 2048 texture baked from the full model, and a skeleton with the same joint names as the stand-ins. Run `blender -b --python tools/build_real_drivers.py` (about 25 seconds). The old stand-ins for Remi and Zero are kept in `assets/models/proxy/`.
- `tools/art_prompts.py` the style formula and prompts for the generated textures.
- `design/PLAN.md`, `design/assets.csv` plan and asset list with every prompt.

## Art credits used

5 Higgsfield images on Nano Banana 3 at 0.75 credits each = 3.75 credits: three horizon backdrops, a billboard sheet and a canal mural. Menu portraits and track cards are crops of the approved picks (no credits).

## Honest limits

- Remi and Zero are real models, but their joints are placed by measuring the body, not by hand. Elbows, knees and the seat fold are rough up close, and the hands are stiff apart from one finger curl.
- Dax is still a blocky stand-in.
- Outfit colours repaint whatever is green in the texture. Remi's jacket and Zero's tracksuit change; nothing else on them can be recoloured yet.
- Online play is tested between two windows on one PC and by the headless delay test. It has not been played across two real networks yet. Some strict networks may block browser-to-browser links.
- Online: no joining a race that has started, no chat, and effects for things your screen guessed wrong (a hit it did not expect) can be missing.
- No touch controls, so it is not playable on a phone.
- No save data beyond each player's last driver, outfit and kart, and the track.
- One race mode. No time trial, no unlocks.
- Draw calls run 300 to 370 in busy views, above the 300 target. It held 70+ fps on this PC.
- Sound is all synthesized, so it is simple.
- Tested by headless races and by driving the page through scripted input and screenshots. Nobody has played a full race by hand yet, so the feel (drift arc, rival speed, camera) still needs your thumbs.
- three.js r172 is vendored in `vendor/` (copied from an `npm install three`).
