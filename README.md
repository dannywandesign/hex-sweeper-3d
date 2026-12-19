# Hex Sweeper 3D

A bird's-eye 3D point-and-click hexagonal Minesweeper game inspired by the Honeycomb Maze, built with Three.js, Vite, and PeerJS.

**Play Live:** https://dannywandesign.github.io/hex-sweeper-3d/

## How It Works
- **Point & Click Room-to-Room Jumping:** Start at the green-outlined **START** chamber and click any explored room or adjacent `?` chamber to jump your stylized 3D human explorer over the solid hexagonal walls toward **EXIT**.
- **6 Walls = 6 Neighbors:** Each revealed room displays how many of its 6 directly adjacent hexagonal rooms contain a bomb (blank rooms have `0` adjacent bombs and cascade open automatically).
- **Guaranteed No-Guess Solvable Paths:** Every generated board is verified by a reachability-aware logical solver (single-room + pairwise overlap deduction), guaranteeing a logically deducible safe route from **START** to **EXIT** with zero forced guesses.
- **Bomb Explosions:** Landing on a bomb in **Solo** mode shatters your explorer immediately; in **Race / VS AI** mode, it triggers a **5-second penalty** before restarting you back at **START** (and auto-flags that bomb room).
- **Toggleable Character Transparency:** Characters start semi-transparent so room numbers stay readable right underneath them from bird's-eye view — press `T` anytime to toggle transparency on or off for all characters.

## Difficulties
| Difficulty | Rooms | Maze ID Prefix |
| --- | --- | --- |
| **Small** | 37 | `S-` |
| **Medium** | 61 | `M-` |
| **Large** | 91 | `L-` |
| **Extra Large** | 127 | `H-` |
| **Extreme** | 169 | `X-` |

## Competitive Maze IDs
Every maze has a deterministic **Maze ID** (for example `M-4K9Z2B`) that encodes both board size and seed. Copy and share a Maze ID — or share the `?maze=M-4K9Z2B` URL directly — so friends can play the exact same maze and compare completion times.

## Multiplayer & VS AI Race Mode
Click **Race Mode** in the top-right corner to race head-to-head on the exact same maze with separate fog of war:
- **Host Race / Join Race (Local Wi-Fi & Online):**
  - Use 1-click **Wi-Fi Room 1 / 2 / 3** quick rooms (plus automatic local room detection) for easy same-Wi-Fi play, or create a private `HEX-XXXX` Room Code / `?race=...` Invite Link for online peer-to-peer WebRTC play.
  - Both players meet in a **Waiting Room** where the Host can edit the maze difficulty live and click **Start Race** when ready (`3 – 2 – 1 – GO!`).
- **VS AI (`Easy` / `Medium` / `Hard`):**
  - Race a real Minesweeper-deducing AI opponent with its own fog of war across any difficulty:
    - **Easy:** Relaxed pace, occasional wandering and bomb mistakes.
    - **Medium:** Steady logical deduction with rare missteps.
    - **Hard:** Fast, pure logical deduction that never hits a bomb.
- **Anti-Copy Periodic Teleport:** Every **5–10 seconds**, your opponent (coral jacket) teleports to their current location with a pulse ring so you can track their progress without copying their route step-by-step.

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
