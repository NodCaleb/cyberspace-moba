# NEURAL BREACH

A 2D top-down single-player cyberpunk MOBA arena for desktop browsers, built with **Phaser 3**, **TypeScript** and **Vite**.

You are a netrunner with an unauthorized connection to a corporate network. Breach the enemy **firewall node**, then crash the **corporate mainframe** before the defensive ICE programs, led by the rogue AI **Black ICE**, destroy your **access gateway**.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build into dist/
npm run preview    # serve dist/ locally (works offline after install/build)
```

Requirements: Node 18+ (verified on Node 24.16 / npm 11.13) and a modern Chromium-based browser.

## Controls

| Input | Action |
|---|---|
| W A S D (or arrows) | Move (diagonals normalized) |
| Mouse | Aim (independent of movement) |
| Left mouse (hold) | Packet Injection, the basic ranged attack |
| Q | Data Spike: piercing energy lance |
| E | EMP Pulse: area damage + slow |
| Space | Phase Shift: dash with brief invulnerability |
| R | System Overload: ultimate storm at the cursor (unlocks at level 3) |
| Esc | Pause / resume |
| Enter | Start / restart |

## How to play

- Both bases spawn a wave of programs every 12 s (2 melee + 1 ranged). Your **Daemons** (green) march right; enemy **ICE Sentinels** (red) march left.
- Each base is **shielded** (amber ring, `[SHIELDED]` in the HUD) while its firewall node stands. Destroy the enemy firewall first, then the mainframe.
- Destroying enemies grants extracted data (XP): Sentinel 20, Black ICE 100, Firewall 150. You also get a share of XP when allies make kills near you. Max level is 5. Each level raises integrity, basic damage, ability damage and RAM.
- Abilities cost RAM, which regenerates at 10/s. Stand near your gateway to regenerate integrity and RAM quickly.
- If you die you see CONNECTION TERMINATED, then reconnect at your gateway after 5 s and keep your progression. Black ICE respawns after a delay too.
- **Victory:** destroy the mainframe (ACCESS GRANTED). **Defeat:** your gateway is destroyed (CONNECTION LOST).
- Anti-stalemate: after 5:30 every structure decays, so every match ends.

## Project structure

```
src/
  main.ts            Phaser game config (1920x1080 logical, Scale.FIT)
  config/            balance.ts (all tuning numbers), palette.ts
  core/              World (entities, damage, XP, stats, event bus), events, types, Input
  entities/          Entity base, Player, BlackIce, Minion, Structure, Projectile
  abilities/         AbilitySystem (basic attack, Q/E/Space/R)
  ai/                BlackIceBrain finite-state machine
  gameplay/          Progression, WaveSpawner
  world/             Arena backdrop
  visuals/           Procedural textures, entity art, effects, health bars
  ui/                HUD, menu/end screen widgets
  scenes/            Boot, Menu, Game, Hud (overlay + pause), End
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for contracts, [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) for scope, and [docs/TASKS.md](docs/TASKS.md) for status and verification evidence.

## QA hooks

- `window.__NB__` holds the Phaser.Game instance, for read-only inspection.
- Open with `?qa=1` to expose `window.__NB_QA__.win()`, `.lose()`, `.killPlayer()` and `.xp(n)` for testing end states quickly. These hooks are inactive without the query parameter.
