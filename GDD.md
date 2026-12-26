# IIHF Fantasy League — Game Design Document

## 1. Overview & Holiday Theme
- **Title:** IIHF Fantasy League
- **Genre:** 2D Top-Down 3v3 Arcade Ice Hockey (Mega Man Soccer + Backyard Soccer vibe)
- **Audience:** Kid-friendly, accessible, holiday gift for the IIHF team
- **Holiday Presentation:**
  - **Title Screen:** Bold arcade logo reading **"IIHF FANTASY LEAGUE"** with a festive banner reading **"Merry Christmas & Happy New Year!"**, gentle falling snow particles, twinkling rink lights, and cheerful retro synth jingle.
  - **Visual Style:** Bright cartoon 2D vector art drawn procedurally on HTML5 Canvas (no external image files). Goal celebrations trigger confetti/snow bursts and a goal horn.

## 2. Game Modes
1. **Tutorial Mode (4 Interactive Drills):**
   - Drill 1: *Skate & Glide* — Skate through 3 glowing ice rings to learn momentum and turning.
   - Drill 2: *Combo Passing* — Complete 3 consecutive passes to charge the Combo Meter to 100%.
   - Drill 3: *Super Shot* — Fire and score with your team's elemental Super Shot.
   - Drill 4: *Tactical Power* — Activate Afterburner Dash (Fire) or Frost Barrier (Ice) once.
2. **Quick Match (3v3):**
   - 2 skaters + 1 AI goalie per team.
   - 2 periods × 90 seconds (+ Sudden Death Overtime if tied).
   - Difficulty toggle: **Kid Mode** (forgiving AI, slower opponent reaction) / **Arcade Mode** (balanced challenge).

## 3. Roster & Gender Switch
- On the Team Select screen, include a clean **Men's Teams / Women's Teams** toggle.
- Swaps stylized cartoon player sprites (hairstyles, jersey accents) and fun international fantasy player names (e.g., *Lukas Blaze / Sofia Blaze*, *Mika Frost / Elena Frost*).
- **Strict Fairness Rule:** Hitboxes, speed, and power math are 100% identical across rosters.

## 4. Controls (Desktop + Mobile Touch)
- **Desktop:** Arrow Keys / WASD to skate | `Z` / `J` to Pass (or Switch Skater on defense) | `X` / `K` to Shoot (or Poke Check on defense) | `Space` / `L` for Tactical Power.
- **Mobile / Tablet:** Auto-detected virtual joystick (left) + 3 large arcade buttons: Pass, Shoot, Power (right).

## 5. Technical & Security Architecture
- **Runtime Dependencies:** ZERO (`"dependencies": {}` in `package.json`). Pure TypeScript + HTML5 Canvas 2D + Web Audio API (procedural SFX/music).
- **Dev Dependencies (Minimal & Audited):** `typescript`, `vite`, `vite-plugin-singlefile`, `vitest`.
- **Distribution:** `npm run build` outputs a single self-contained offline `dist/index.html` playable by double-clicking on Windows, macOS, Linux, or mobile browsers.
- **Architecture (Headless Vertical Slices):**
  - `src/core/` — Pure TS fixed-timestep (60 Hz) simulation, math/vectors, typed EventBus. ZERO DOM/Canvas imports.
  - `src/slices/skating-puck/` — Ice friction, player movement, puck pickup, passing, shooting.
  - `src/slices/combos-powers/` — Pass-chain meter, Blaze Slapshot, Glacier Curve, Afterburner Dash, Frost Barrier.
  - `src/slices/match-flow/` — 3v3 AI, goalie AI, faceoffs, scoring, period timer, OT.
  - `src/slices/tutorial/` — Reuses the rink simulation with passive AI and listens to EventBus milestones.
  - `src/slices/rosters/` — Fire Hawks & Ice Penguins data + Men's/Women's toggle.
  - `src/render/` — Thin HTML5 Canvas renderer (reads immutable state snapshot, draws rink, cartoon sprites, snow, VFX).
  - `src/audio/` — Procedural Web Audio synth (skate scrape, pass tap, fire whoosh, ice shatter, goal horn, holiday title chime).