# Hex Sweeper 3D

A bird's-eye 3D point-and-click & touch hexagonal Minesweeper game inspired by the Honeycomb Maze, built with Three.js, Vite, and PeerJS — works in **one unified app** on both **Desktop Web (PC/Mac)** and **iPhone / Mobile (installable full-screen PWA)** with full cross-play multiplayer.

- **Play Live (Desktop & iPhone / Mobile):** https://dannywandesign.github.io/hex-sweeper-3d/

## Install on iPhone (Full-Screen App — Free, No App Store Needed)
1. Open **https://dannywandesign.github.io/hex-sweeper-3d/** in **Safari** on your iPhone.
2. Tap the **Share** button (`↑`) at the bottom of Safari.
3. Scroll down and tap **Add to Home Screen** → **Add**.
4. Launch **Hex Sweeper** directly from your iPhone Home Screen in full-screen standalone mode! The UI automatically adapts to mobile touch controls on iPhone and desktop controls on PC.

## Start Menu & Modes
When you open the game, the 3D honeycomb rotates slowly at a **45° angle** behind the Start menu. From there you can set your **Username** (up to 12 characters, synced with **Profile**) and jump straight into any mode:
- **Solo:** Play solo across 5 solvable maze sizes with instant **New** maze generation.
- **Multiplayer:** Opens the dedicated Multiplayer popup (**Local**, **Host**, and **Join**) for 2–6 player live matches across PC and iPhone.
- **VS AI:** Opens the dedicated **VS AI** popup to pick a maze size and race 1v1 against an **Easy**, **Medium**, or **Hard** AI opponent.

Use the **Menu** button in the top-right toolbar at any time to return to the Start menu.

## How It Works
- **Point & Click Room-to-Room Jumping:** Start at the green-outlined **START** chamber and click any explored room or adjacent `?` chamber to jump your 3D character over the solid hexagonal walls toward **EXIT**.
- **6 Walls = 6 Neighbors:** Each revealed room displays how many of its 6 directly adjacent hexagonal rooms contain a bomb (blank rooms have `0` adjacent bombs and cascade open automatically).
- **Guaranteed No-Guess Solvable Paths:** Every generated board is verified by a reachability-aware logical solver (single-room + pairwise overlap deduction), guaranteeing a logically deducible safe route from **START** to **EXIT** that always requires opening at least one `?` room with zero forced guesses.
- **Bomb Explosions:** Landing on a bomb in **Solo** mode shatters your character immediately; in **Multiplayer** or **VS AI** mode, it triggers a **6-second penalty** before restarting you back at **START** (and auto-flags that bomb room).
- **Always-Readable Room Numbers & Endpoints:** When your large 3D character stands on a numbered room, that room's clue floats clearly **above your character's head**, and **START** / **EXIT** float cleanly beside their outer hex rims so they are never hidden behind your piece.

## Difficulties
| Difficulty | Rooms |
| --- | --- |
| **Easy** | 37 |
| **Medium** | 61 |
| **Hard** | 91 |
| **Expert** | 127 |
| **Master** | 169 |

## Player Profile, 3D Animals & Themed Bombs
Click **Profile** in the top-right toolbar to customize and save:
- **Display Name & Profile Icon** (12-character limit with live counter, synced with the Start menu, plus 10 selectable icons shown in Multiplayer Waiting Rooms, the top race bar, and opponent hover tooltips)
- **3D Character Colors** (8 jacket/accent colors, 4 skin tones, 5 hair colors — synced live to other players in multiplayer)
- **6 Matching Board, Character & Bomb Styles:** Switching Background Style transforms the 3D environment, the honeycomb board's walls/floors/lids, your 3D character, and every 3D bomb on the board:
  - **Default:** Clean dark slate board, hatless human explorer with layered swept hairstyle, and classic spiked crimson-steel naval mines
  - **Deep Space:** Starry cosmos backdrop, **Cosmic Cat** (glowing ears, whiskers, astro-collar, star-tip tail), and violet plasma singularity bombs
  - **Cyber Grid:** Stepped neon canyon backdrop, **Neon Night Owl** (glowing cyan eyes, golden beak, neon-trimmed wings), and magenta wireframe glitch-cube bombs
  - **Emerald Aurora:** Bioluminescent aurora landscape, **Enchanted Forest Stag** (branching glowing emerald antlers), and toxic spore-pod bombs
  - **Volcanic Dusk:** Molten volcanic terrain, **Magma Dragon** (wingless obsidian-horned dragon with fiery dorsal spikes and spade tail), and cracked obsidian magma-boulder bombs
  - **Arctic Frost:** Snowy glacial peaks, **Polar Bear** (snowy fur, round ears, button nose, cozy accent scarf), and 6-pointed crystalline frost-star bombs

## Multiplayer (Local, Host & Join)
Choose **Multiplayer** from the Start menu to play with 2–6 players across **Local**, **Host**, or **Join** tabs (full PC ↔ iPhone cross-play from the same URL!):
- **Two Multiplayer Game Modes (Host Controlled in Waiting Room):**
  - **Classic Race:** All players race on the exact same maze from **START** to **EXIT** with separate fog of war. Opponents remain hidden from your 3D board while the top bar tracks everyone's live distance to **EXIT**.
  - **Crossfire Duel (2–6 Players, Hard / Expert / Master Boards):** Players spawn on opposite corners of the hexagon (2P West ↔ East, 3P opposite + 3rd corner, 4–6P paired across all 3 opposite axes) so your opponent's **START** is your **EXIT**. Easy and Medium boards are disabled so there's plenty of room to duel. Every player gets their own **unique guaranteed-solvable maze**, **distinct signature color**, and a **floating overhead identity tag** (`YOU` on yourself, colored name/icon pills on opponents) so it is always obvious who's who. Landing on the same non-Start/non-Exit tile triggers a **2-way to 6-way Hex Clash** battle (`Strike`, `Shield`, `Surge` with Sudden Death tiebreaker) where the winner stays alive with a **3-second shield** and everyone else explodes back to **START**.
- **Open Rooms Browser (Local & Online):** Open rooms appear in a stable, non-flickering list showing host info, mode, difficulty, and player count. Rooms automatically re-open for new players as soon as a match finishes.
- **Host Controls & Unanimous Rematch Voting:** Inside the Waiting Room, the Host chooses Game Mode and Maze Difficulty, can transfer Host (**Make Host**), or **Kick** players. After a match ends, everyone can click **Vote Rematch** to automatically launch a brand-new maze together once all players vote.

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
