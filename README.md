# Hex Sweeper 3D

A 3D hexagonal Minesweeper maze game inspired by the Honeycomb Maze, built with Three.js, Vite, and PeerJS. Everything runs in **one unified app** that automatically adapts between **Desktop Web (PC/Mac)** and **iPhone / Mobile (installable full-screen PWA)** with full PC ↔ Mobile cross-play.

- **Play Live (Desktop & iPhone / Mobile):** https://dannywandesign.github.io/hex-sweeper-3d/

---

## Install on iPhone (Full-Screen App — Free, No App Store Needed)
1. Open **https://dannywandesign.github.io/hex-sweeper-3d/** in **Safari** on your iPhone.
2. Tap the **Share** button (`↑`) at the bottom of Safari.
3. Scroll down and tap **Add to Home Screen** → **Add**.
4. Launch **Hex Sweeper** directly from your Home Screen in full-screen standalone mode. The interface automatically switches to touch controls and the compact mobile layout on phones, and desktop controls on PC.

## Start Menu & Game Modes
When you open the game, the 3D honeycomb rotates slowly at a **45° angle** in the background behind the Start menu. From there you can edit your **Username** (up to 12 characters, synced automatically with **Profile**) and launch straight into any mode:
- **Solo:** Navigate from **START** to **EXIT** across 5 solvable board sizes with instant **New** maze generation.
- **Multiplayer:** Opens the dedicated **Multiplayer** popup (**Local**, **Host**, and **Join**) for 2–6 player live matches across PC and iPhone.
- **VS AI:** Opens the dedicated **VS AI** popup to choose a maze size and race 1v1 against an **Easy**, **Medium**, or **Hard** AI rival.

Tap or click **Menu** in the top-right toolbar at any time to return to the Start menu.

## How It Works
- **Point-and-Click / Tap Jumping:** Start at the green-outlined **START** chamber and click or tap any explored room or adjacent `?` chamber to jump your 3D character over the solid hexagonal walls toward **EXIT**.
- **6 Walls = 6 Neighbors:** Each revealed room shows how many of its 6 directly adjacent hexagonal rooms contain a bomb. Blank (`0`) rooms cascade open automatically.
- **Guaranteed No-Guess Solvable Mazes:** Every generated board is verified by a reachability-aware logical solver (single-room + pairwise overlap deduction), ensuring a logically deducible safe path from **START** to **EXIT** that always requires opening at least one `?` room with zero forced guesses.
- **Always-Readable Numbers & Endpoints:** When your 3D character stands on a numbered room, that room's clue floats clearly **above your character's head** so it is never covered. **START** (green) and **EXIT** (gold) float cleanly beside their outer hex rims, and gameplay stays clutter-free with no room-hover text boxes or reveal popups.
- **Bomb Explosions:** Landing on a bomb in **Solo** mode shatters your character immediately; in **Multiplayer** or **VS AI** mode, it triggers a **6-second penalty** before restarting you back at **START** (and auto-flags that bomb room).

## Difficulties
| Difficulty | Rooms | Solo / Classic / VS AI | Crossfire Duel |
| --- | --- | :---: | :---: |
| **Easy** | 37 | Yes | — |
| **Medium** | 61 | Yes | — |
| **Hard** | 91 | Yes | Yes |
| **Expert** | 127 | Yes | Yes |
| **Master** | 169 | Yes | Yes |

## Player Profile, 3D Animals & Themed Bombs
Click or tap **Profile** in the top-right toolbar to customize and save:
- **Display Name & Profile Icon:** 12-character limit with live counter (synced with the Start menu) plus 10 selectable icons shown in Waiting Rooms, the live race bar, and Crossfire Duel tags.
- **3D Character Colors:** 8 jacket/accent colors, 4 skin tones, and 5 hair colors (synced live to other players in multiplayer).
- **6 Matching Board, Character & Bomb Styles:** Switching Background Style transforms the 360° 3D environment, honeycomb walls/floors/lids, your 3D character, and every 3D bomb on the board:
  - **Default:** Clean dark slate board, hatless human explorer with layered swept hairstyle, and spiked crimson-steel naval mines.
  - **Deep Space:** Starry cosmos backdrop, **Cosmic Cat** (glowing ears, whiskers, astro-collar, star-tip tail), and violet plasma singularity bombs.
  - **Cyber Grid:** Stepped neon canyon backdrop, **Neon Night Owl** (glowing cyan eyes, golden beak, neon-trimmed wings), and magenta wireframe glitch-cube bombs.
  - **Emerald Aurora:** Bioluminescent aurora landscape, **Enchanted Forest Stag** (branching glowing emerald antlers), and toxic spore-pod bombs.
  - **Volcanic Dusk:** Molten volcanic terrain, wingless **Magma Dragon** (obsidian horns, clawed forelimbs, fiery dorsal spikes, spade tail), and cracked obsidian magma-boulder bombs.
  - **Arctic Frost:** Snowy glacial peaks, **Polar Bear** (snowy fur, round ears, button nose, cozy accent scarf), and 6-pointed crystalline frost-star bombs.

## Multiplayer (Local, Host & Join)
Choose **Multiplayer** from the Start menu to play with **2–6 players** across **Local**, **Host**, or **Join** tabs (full PC ↔ iPhone cross-play from the same URL):
- **Classic Race:** All players race on the exact same maze from **START** to **EXIT** with separate fog of war. Opponents stay hidden from your 3D board while the top race bar tracks everyone's live distance to **EXIT**.
- **Crossfire Duel (2–6 Players, Hard / Expert / Master Boards):** Players spawn on opposite corners of the hexagon (2P West ↔ East, 3P opposite + 3rd corner, 4–6P paired across all 3 opposite axes) so your opponent's **START** is your **EXIT**. Every player gets their own **unique guaranteed-solvable maze**, a **distinct high-contrast signature color**, and a **floating overhead identity tag** (`YOU` on yourself, color-coded icon + name pills on opponents). Landing on the same non-Start/non-Exit tile triggers a **2-way to 6-way Hex Clash** battle (`Strike`, `Shield`, `Surge` with Sudden Death tiebreaker) where the winner stays alive with a **3-second shield** and everyone else explodes back to **START**.
- **Open Rooms & Host Controls:** Browse open local and online rooms in a stable list with manual **Refresh**. Inside the Waiting Room, the Host chooses Game Mode and Difficulty, can transfer Host (**Make Host**), or **Kick** players. After a match ends, everyone can click **Vote Rematch** to launch a new maze together once all players vote.

## Controls

### Desktop (Mouse & Keyboard)
- **Left-Click** — Jump to an explored room or open an adjacent sealed `?` room
- **Right-Click** or `A` — Place or remove a red 3D bomb flag on the hovered `?` room
- **Left-Drag** — Tilt / orbit 3D camera
- **Right-Drag** / **Middle-Drag** / `Shift` + **Left-Drag** — Pan camera
- **Scroll Wheel** / `+` / `-` — Zoom in & out
- `C` — Reset to bird's-eye overhead view
- `Q` / `E` or `←` `→` — Rotate view left / right
- `R` — Generate a new solvable maze (Solo mode)
- `1` / `2` / `3` — Pick **Strike** / **Shield** / **Surge** during a **Hex Clash** battle
- `K` or `?` — Expand or collapse the bottom **Controls** drawer

### iPhone & Mobile (Touch)
- **Tap Room** — Jump to an explored room or open an adjacent `?` room
- **Long-Press `?` Room** or toggle **`⚑ Flag`** — Place or remove a red 3D bomb flag
- **1-Finger Drag** — Orbit & tilt the 3D camera freely around the honeycomb
- **2-Finger Pinch & Drag** — Zoom in/out and pan across the 3D board
- **`Reset`** — Snap the camera back to bird's-eye overhead view anytime
- **`Help`** — Expand or collapse the touch controls & iPhone install guide

## Project Structure
- `src/hex.js` — Axial hex coordinates, neighbor normals, shortest explored path, and distance-to-exit math
- `src/solver.js` — Reachability-aware logical solver and guaranteed no-guess maze generator
- `src/scene.js` — Three.js 3D honeycomb board, 6 themed environments, 3D human & animal models, themed bombs, floating clues/markers, and camera controller
- `src/gameModes.js` — Classic Race & Crossfire Duel corner assignment, Hard+ difficulty guardrails, distinct player colors, 2–6 player Hex Clash resolution, and rematch consensus
- `src/multiplayer.js` — PeerJS room hosting, joining, local/open room discovery, and host transfer/kick sync
- `src/aiRival.js` — Easy, Medium, and Hard AI racers
- `src/main.js` — Game state, desktop & mobile touch input handling, HUD/modals, and PWA registration
- `public/` — PWA `manifest.webmanifest`, `sw.js` service worker, and iPhone/PWA app icons
- `tests/solver.test.js` — Automated Node test suite (15 unit tests covering geometry, solver guarantees, AI, Crossfire Duel, battles, and rematch voting)

## Local Development
```bash
npm install
npm test
npm run dev
```

Build for production:
```bash
npm run build
```

Pushes to `main` automatically run `npm test`, build with Vite, and deploy to GitHub Pages via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).
