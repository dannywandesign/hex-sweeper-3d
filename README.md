# Hex Sweeper 3D

A bird's-eye 3D point-and-click hexagonal Minesweeper game inspired by the Honeycomb Maze, built with Three.js, Vite, and PeerJS.

- **Play Live (Web Browser):** https://dannywandesign.github.io/hex-sweeper-3d/
- **Play on iPhone / Mobile (Installable PWA App — Cross-Play Compatible!):** https://dannywandesign.github.io/hex-sweeper-3d-mobile/

## How It Works
- **Point & Click Room-to-Room Jumping:** Start at the green-outlined **START** chamber and click any explored room or adjacent `?` chamber to jump your customizable 3D human explorer over the solid hexagonal walls toward **EXIT**.
- **6 Walls = 6 Neighbors:** Each revealed room displays how many of its 6 directly adjacent hexagonal rooms contain a bomb (blank rooms have `0` adjacent bombs and cascade open automatically).
- **Guaranteed No-Guess Solvable Paths:** Every generated board is verified by a reachability-aware logical solver (single-room + pairwise overlap deduction), guaranteeing a logically deducible safe route from **START** to **EXIT** that always requires opening at least one `?` room with zero forced guesses.
- **Bomb Explosions:** Landing on a bomb in **Solo** mode shatters your explorer immediately; in **Multiplayer / VS AI** mode, it triggers a **6-second penalty** before restarting you back at **START** (and auto-flags that bomb room).
- **Always-Readable Room Numbers:** When your 3D explorer stands on a numbered room, that room's clue shifts cleanly to the side inside the hexagon so it is never hidden behind your character.

## Difficulties
| Difficulty | Rooms |
| --- | --- |
| **Easy** | 37 |
| **Medium** | 61 |
| **Hard** | 91 |
| **Expert** | 127 |
| **Master** | 169 |

## Player Profile & Style
Click **Profile** in the top-right corner to customize and save:
- **Multiplayer Display Name & Profile Icon** (12-character limit with live counter and 10 selectable icons shown in Multiplayer Waiting Rooms, the top race bar, and opponent hover tooltips)
- **3D Character Colors** (8 jacket/accent colors, 4 skin tones, 5 hair colors — synced live to other players in multiplayer)
- **6 Matching Board & Background Styles** (`Default` clean minimal view + 5 full-360° rough low-poly 3D environments: `Deep Space`, `Cyber Grid`, `Emerald Aurora`, `Volcanic Dusk`, and `Arctic Frost` — each theming both the 3D world and the honeycomb board's walls, floors, and lids)

## Multiplayer & VS AI Race Mode
Click the top-center **⚔️ Race Mode** button to play with 2–6 players (Local or Online rooms, plus cross-play with the [iPhone / Mobile PWA](https://dannywandesign.github.io/hex-sweeper-3d-mobile/)) or 1v1 against Easy, Medium, or Hard AI:
- **Two Multiplayer Game Modes (Host Controlled in Waiting Room):**
  - **🏁 Classic Race:** All players race on the exact same maze from **START** to **EXIT** with separate fog of war. Opponents remain hidden from your 3D board while the top bar tracks everyone's live distance to **EXIT**.
  - **⚔️ Crossfire Duel (2–6 Players):** Players spawn on opposite corners of the hexagon (2P West ↔ East, 3P opposite + 3rd corner, 4–6P paired across all 3 opposite axes) so your opponent's **START** is your **EXIT**. Every player gets their own **unique guaranteed-solvable maze**, all players' 3D jumps are **visible live** across the honeycomb (hover over any opponent to see their name), and landing on the same non-Start/non-Exit tile triggers a **2-way to 6-way Hex Clash** battle (`⚔️ Strike`, `🛡️ Shield`, `⚡ Surge` with Sudden Death tiebreaker). Only the winner stays alive (receiving a **3-second post-battle shield**), while everyone else explodes and returns to their **START**!
- **Open Rooms Browser (Local & Online):** Open rooms appear in a stable, non-flickering list showing host info, mode, difficulty, and player count. Rooms automatically re-open for new players as soon as a match finishes.
- **Host Controls & Unanimous Rematch Voting:** Inside the Waiting Room, the Host chooses Game Mode and Maze Difficulty, can transfer Host (**Make Host**), or **Kick** players. After a match ends, everyone can click **Vote Rematch** to automatically launch a brand-new maze together once all players vote.

## Controls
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
