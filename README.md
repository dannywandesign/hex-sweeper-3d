# Hex Sweeper 3D

A bird's-eye 3D point-and-click hexagonal Minesweeper game inspired by the Honeycomb Maze, built with Three.js, Vite, and PeerJS.

**Play Live:** https://dannywandesign.github.io/hex-sweeper-3d/

## How It Works
- **Point & Click Room-to-Room Jumping:** Start at the green-outlined **START** chamber and click any explored room or adjacent `?` chamber to jump your customizable 3D human explorer over the solid hexagonal walls toward **EXIT**.
- **6 Walls = 6 Neighbors:** Each revealed room displays how many of its 6 directly adjacent hexagonal rooms contain a bomb (blank rooms have `0` adjacent bombs and cascade open automatically).
- **Guaranteed No-Guess Solvable Paths:** Every generated board is verified by a reachability-aware logical solver (single-room + pairwise overlap deduction), guaranteeing a logically deducible safe route from **START** to **EXIT** that always requires opening at least one `?` room with zero forced guesses.
- **Bomb Explosions:** Landing on a bomb in **Solo** mode shatters your explorer immediately; in **Race / VS AI** mode, it triggers a **6-second penalty** before restarting you back at **START** (and auto-flags that bomb room).
- **Always-Readable Room Numbers:** When your solid 3D explorer stands on a numbered room, that room's clue shifts cleanly to the side inside the hexagon so it is never hidden behind your character.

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
- **Multiplayer Display Name & Profile Icon** (10 selectable icons shown in Multiplayer Waiting Rooms and the live Race bar)
- **3D Character Colors** (8 jacket/accent colors, 4 skin tones, 5 hair colors — synced live to your opponent in multiplayer)
- **6 Matching Board & Background Styles** (`Default` clean minimal view + 5 full-360° rough low-poly 3D environments: `Deep Space`, `Cyber Grid`, `Emerald Aurora`, `Volcanic Dusk`, and `Arctic Frost` — each theming both the 3D world and the honeycomb board's walls, floors, lids, and rims)

## Multiplayer & VS AI Race Mode
Click **Race Mode** in the top-right corner to race head-to-head (2–6 players in Local/Private rooms, or 1v1 vs AI) on the exact same maze with separate fog of war:
- **Open Rooms Browser (Local & Online):** When anyone creates a **Local** or **Host** room, other players can see it live in the **Open Rooms** list (showing the host's icon & name, difficulty, and player count) and click **Join** directly — or join by Room Code / Invite Link. Rooms automatically re-open for new players as soon as a match finishes.
- **Host Controls & Unanimous Rematch Voting:** The Host can edit difficulty, transfer Host (**Make Host**), or **Kick** players in the Waiting Room. Once a multiplayer race ends, every player (whether 2 or 3+ players) can click **Vote Rematch** — once everyone votes, all players automatically start a brand-new maze together!
- **Hidden Opponent Boards & Live Distance to EXIT:** Opponents (both online players and AI) stay hidden from your 3D honeycomb so nobody can copy routes, while the top-center race bar and Troll target picker show **how far each player is from EXIT** live in real time.
- **Live Multiplayer Troll Button (`😈 Troll`):** During active multiplayer races, click **😈 Troll** in the top bar (15-second cooldown per use) to pick from 6 temporary, non-game-breaking pranks (`Camera Spin`, `Upside Down`, `Mystery Fog`, `Pop-Up Spam`, `Disco Quake`, `Slow-Mo Jumps`). With 2 players it hits the other player immediately; with 3+ players you can pick exactly which opponent gets trolled!

## Controls
- **Left-Click** — Jump to an explored room or open an adjacent sealed `?` room
- **Right-Click** or `A` — Place or remove a red 3D bomb flag on the hovered `?` room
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
