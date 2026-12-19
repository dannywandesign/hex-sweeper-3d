# Hex Sweeper 3D

A bird's-eye 3D point-and-click hexagonal Minesweeper game inspired by the Honeycomb Maze, built with Three.js, Vite, and PeerJS.

**Play Live:** https://dannywandesign.github.io/hex-sweeper-3d/

## How It Works
- **Point & Click Room-to-Room Jumping:** Start at the green-outlined **START** chamber and click any explored room or adjacent `?` chamber to jump your customizable 3D human explorer over the solid hexagonal walls toward **EXIT**.
- **6 Walls = 6 Neighbors:** Each revealed room displays how many of its 6 directly adjacent hexagonal rooms contain a bomb (blank rooms have `0` adjacent bombs and cascade open automatically).
- **Guaranteed No-Guess Solvable Paths:** Every generated board is verified by a reachability-aware logical solver (single-room + pairwise overlap deduction), guaranteeing a logically deducible safe route from **START** to **EXIT** that always requires opening at least one `?` room with zero forced guesses.
- **Bomb Explosions:** Landing on a bomb in **Solo** mode shatters your explorer immediately; in **Race / VS AI** mode, it triggers a **5-second penalty** before restarting you back at **START** (and auto-flags that bomb room).
- **Toggleable Character Transparency:** Characters start solid (opaque) — press `T` anytime to turn transparency on or off for all characters so you can read room numbers underneath.

## Difficulties
| Difficulty | Rooms | Maze ID Prefix |
| --- | --- | --- |
| **Easy** | 37 | `S-` |
| **Medium** | 61 | `M-` |
| **Hard** | 91 | `L-` |
| **Expert** | 127 | `H-` |
| **Master** | 169 | `X-` |

## Player Profile & Style
Click **Profile** in the top-right corner to customize and save:
- **Multiplayer Display Name & Profile Icon** (10 selectable icons shown in Multiplayer Waiting Rooms and the live Race bar)
- **3D Character Colors** (8 jacket/accent colors, 4 skin tones, 5 hair colors — synced live to your opponent in multiplayer)
- **6 Matching Board & Background Styles** (`Default` clean minimal view + 5 full-360° rough low-poly 3D environments: `Deep Space`, `Cyber Grid`, `Emerald Aurora`, `Volcanic Dusk`, and `Arctic Frost` — each theming both the 3D world and the honeycomb board's walls, floors, lids, and rims)

## Competitive Maze IDs
Click the collapsible **MAZE ID ▾** dropdown in the top-left panel to view, copy, or enter a deterministic Maze ID (for example `M-4K9Z2B`), or share the `?maze=M-4K9Z2B` URL directly so friends can compete on the exact same board.

## Multiplayer & VS AI Race Mode
Click **Race Mode** in the top-right corner to race head-to-head (2–6 players in Local/Private rooms, or 1v1 vs AI) on the exact same maze with separate fog of war:
- **Local Room:** First person in automatically becomes **Host** and enters the Waiting Room; additional players on the same Wi-Fi/device join automatically. The Host can edit maze difficulty, click **Make Host** to transfer Host control to any other player anytime, and click **Start Race** when ready.
- **Host / Join (Private Room):** Create a private `HEX-XXXX` Room Code or `?race=...` Invite Link for online peer-to-peer WebRTC play in the same Host-controlled Waiting Room.
- **VS AI (`Easy` / `Medium` / `Hard`):** Race a Minesweeper-deducing AI opponent with its own fog of war across any difficulty.
- **Hidden Opponent Boards:** Opponents (both online players and AI) stay hidden from your 3D honeycomb so nobody can copy routes, while the top-center race bar tracks room progress live in real time.
- **Live Multiplayer Troll Button (`😈 Troll`):** During active multiplayer races, click **😈 Troll** in the top bar to pick from 6 temporary, non-game-breaking pranks (`Camera Spin`, `Upside Down`, `Mystery Fog`, `Pop-Up Spam`, `Disco Quake`, `Slow-Mo Jumps`). With 2 players it hits the other player immediately; with 3+ players you can pick exactly which opponent gets trolled!

## Controls
- **Left-Click** — Jump to an explored room or open an adjacent sealed `?` room
- **Right-Click** or `A` — Place or remove a red 3D bomb flag on the hovered `?` room
- `T` — Toggle character transparency (applies to you, rivals, and AI)
- **Left-Drag** — Tilt / orbit 3D camera
- **Right-Drag** / **Middle-Drag** / `Shift` + **Left-Drag** — Pan camera
- **Scroll Wheel** / `+` / `-` — Zoom in & out
- `C` — Reset to bird's-eye overhead view
- `Q` / `E` or `←` `→` — Rotate view left / right
- `R` — Generate a new solvable maze (Solo mode)
- `K` or `?` — Expand or collapse the bottom **Keybinds & Help** drawer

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
