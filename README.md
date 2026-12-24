# NEURAL BREACH

A 2D top-down single-player cyberpunk MOBA arena for desktop browsers, built with **Phaser 3**, **TypeScript** and **Vite**.

You are a netrunner with an unauthorized connection to a corporate network. Breach the enemy **firewall node**, then crash the **corporate mainframe** before the defensive ICE programs, led by the rogue AI **Black ICE**, destroy your **access gateway**.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build into dist/
npm run preview    # serve dist/ at http://localhost:4173 (works offline after install/build)
```

Requirements: Node 20.19+ or 22.12+ (required by Vite 7; verified on Node 24.16 / npm 11.13) and a modern Chromium-based browser.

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
| Esc (or P) | Pause / resume |
| Enter (or click the button) | Start / restart |
| Left / Right (menu) | Threat level: Script Kiddie / Netrunner / Blackout |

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

## 60-second demo scenario

1. **0:00** Run `npm run preview` (or `npm run dev`) and open `http://localhost:4173/?qa=1` (`?qa=1` enables the console shortcuts used in steps 7-8). Point out the animated grid, the narrative and the controls panel. Click **START BREACH**.
2. **0:05** Walk through the HUD: gateway and mainframe integrity with `SHIELDED` tags, timer, objective, the integrity/RAM/XP panel, ability bar and stats.
3. **0:10** Move with WASD while aiming with the mouse, and hold LMB to stream cyan packets. Meet the first wave in the lane as Daemons and ICE Sentinels clash.
4. **0:20** Use **Q** Data Spike through a line of Sentinels, then **E** EMP Pulse on a cluster. Point out the damage numbers and fragmentation.
5. **0:30** Black ICE engages. Show its telegraphed Ice Lance warning and dodge it with **Space** Phase Shift. Its state flips to RETREAT when it is low.
6. **0:40** Press **Esc** to show the pause overlay, then resume.
7. **0:45** Push the enemy firewall with your wave. The firewall prioritizes minions, so tank behind them. (For a fast demo, run `__NB_QA__.xp(600)` in the console to reach level 4 and unlock **R**, then cast System Overload on the firewall.)
8. **0:55** Show the end state: `__NB_QA__.win()` gives ACCESS GRANTED with stats. Press **Enter** to restart cleanly.

## Feature status

Implemented:
- P0: everything listed in docs/REQUIREMENTS.md, including movement and aim, basic attack, abilities, AI hero, waves, bases, progression, HUD, victory/defeat and restart.
- P1: third ability, firewall nodes with base shields, hero respawning, animated UI, particles, damage numbers, retreat AI, match stats, melee and ranged minion types.
- P2: difficulty selection (threat level scales damage dealt/taken: easy x0.7 incoming / x1.15 outgoing, hard x1.3 / x0.9), System Overload ultimate (level 3), Black ICE Frost Nova special, glitch effects, animated background, anti-stalemate overtime decay.

Deferred or not implemented: audio, multiple maps or heroes (out of scope by design).

## Known limitations

- Balance was tuned with a headless simulation (passive player loses around 4:30) and an in-browser scripted bot with perfect aim (natural victory at 2:13, 0 deaths) plus short manual sessions, not extensive human playtesting.
- Frame rate was measured at about 60 FPS in one Chromium browser at 1920x1080. Other machines are untested.
- No audio.
- The production bundle is about 1.3 MB because Phaser is bundled. It loads instantly offline from `dist/`.
- Keyboard focus: click the game canvas if keys do not respond (for example, after switching windows).
