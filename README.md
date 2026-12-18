# Hex Sweeper 3D

A first-person 3D hexagonal room-to-room Minesweeper game inspired by the Honeycomb Maze, built with Three.js and Vite.

**Play Live:** https://dannywandesign.github.io/hex-sweeper-3d/

## Features
- **Hexagonal Room Architecture:** Every room has 6 walls and up to 6 door-connected neighbors — no confusing diagonal adjacency.
- **Guaranteed No-Guess Solvable Paths:** Every maze is verified by a reachability-aware logical solver (single-room + pairwise overlap deduction), so you can always deduce a safe route from **Start** to the golden **Exit ★** without guessing.
- **4 Maze Sizes:** Small (37 rooms), Medium (61 rooms), Large (91 rooms), and Honeycomb (127 rooms).
- **Door Flagging & Safety Lock:** Right-click (or press `F`) to lock suspected bomb doors with a red warning so you can't open them by mistake.
- **Interactive 2D Hex Radar & Logical Hints:** Live directional minimap (`M` to expand/hide) plus an optional `H` logical hint system.

## Controls
- `W A S D` — Move (`Shift` to sprint)
- `Mouse` / `←` `→` — Look around
- `Left-Click` / `E` / `Space` — Open targeted door
- `Right-Click` / `F` — Flag / unflag suspected bomb door
- `H` — Logical deduction hint
- `M` — Toggle minimap (Compact / Expanded / Hidden)
- `R` — Generate new maze

## Local Development
```bash
npm install
npm test
npm run dev
```
