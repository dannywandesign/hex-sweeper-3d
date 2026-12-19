# Hex Sweeper 3D

An overhead third-person point-and-click 3D hexagonal Minesweeper game inspired by the Honeycomb Maze, built with Three.js and Vite.

**Play Live:** https://dannywandesign.github.io/hex-sweeper-3d/

## Features
- **Overhead 3D Honeycomb View:** Look down into open-topped glowing hexagonal chambers and guide your 3D explorer piece room to room through sliding doors.
- **Point & Click Gameplay:** Click any explored room or adjacent `?` chamber to smoothly walk your piece there — no WASD movement needed.
- **Guaranteed No-Guess Solvable Paths:** Every maze is verified by a reachability-aware logical solver (single-room + pairwise overlap deduction), so you can always deduce a safe route from **Start** to the golden **Exit ★** without guessing.
- **4 Maze Sizes:** Small (37 rooms), Medium (61 rooms), Large (91 rooms), and Honeycomb (127 rooms).
- **3D Bomb Flags & Expandable Controls Drawer:** Right-click (or toggle `F` Flag Mode) to place glowing 3D red flags on suspected bomb chambers, and expand the bottom **Keybinds & Help** drawer anytime.

## Controls
- **Left-Click** — Move explorer to room / open sealed `?` room
- **Right-Click** — Place or remove red bomb flag
- **Left-Drag** — Rotate / orbit 3D camera
- **Right / Middle-Drag** — Pan camera
- **Scroll Wheel** — Zoom in & out
- `F` — Toggle Click-to-Flag mode
- `H` — Logical deduction hint
- `C` — Reset / recenter overhead camera
- `Q` / `E` or `←` `→` — Rotate view left / right
- `M` — Toggle 2D Radar overlay
- `K` / `?` — Expand or collapse bottom keybinds drawer
- `R` — Generate new maze

## Local Development
```bash
npm install
npm test
npm run dev
```
