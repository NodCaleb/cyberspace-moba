# NEURAL BREACH — Requirements

- **Brief:** user kickoff prompt (2026-12-24). 2D top-down single-player cyberpunk MOBA arena, desktop browser, English.
- **Duration:** 120 min, started 17:50 local. No submission action is required from the agent.
- **Stack constraints:** Phaser 3 (not 4), TypeScript, Vite, HTML/CSS. No backend, no paid or external runtime services, minimal dependencies.
- **Demo journey:** Start screen → START BREACH → push the lane with minion waves → kill the enemy firewall → destroy the mainframe → ACCESS GRANTED → restart.

| ID | Requirement | Priority | Observable pass condition |
|---|---|---|---|
| R1 | `npm run dev` / `npm run build` / typecheck | P0 | Commands exit 0; `dist/` produced |
| R2 | Cyberpunk visual identity (palette, grid, glow) | P0 | Screenshot shows the neon arena |
| R3 | WASD movement (normalized) + mouse aim, independent | P0 | Player moves while aiming elsewhere |
| R4 | Basic ranged attack (hold LMB) | P0 | Cyan projectiles hit enemies; damage numbers |
| R5 | ≥2 abilities (Q Data Spike, E EMP) + Space Phase Shift | P0/P1 | Cooldown and RAM shown in the HUD |
| R6 | Black ICE AI hero with an FSM (ADVANCE/ENGAGE/CHASE/RETREAT/RECOVER/DISABLED) | P0 | State label is visible; it retreats when low |
| R7 | Allied and enemy minion waves (2 melee + 1 ranged every 12 s) | P0 | Waves meet in the lane and fight |
| R8 | Two bases + firewall per team; base shielded while its firewall stands | P0/P1 | Shield ring and [SHIELDED] in the HUD |
| R9 | XP + levels 1–5 with stat growth and a level-up animation | P0 | LEVEL n banner |
| R10 | HUD: top bases/timer/objective, bottom player/abilities/stats | P0 | Visible during a match |
| R11 | Victory/defeat screens with stats + restart | P0 | ACCESS GRANTED / CONNECTION LOST |
| R12 | Player death → CONNECTION TERMINATED, 5 s respawn; Black ICE respawns | P1 | Overlay with countdown |
| R13 | R ultimate (System Overload, unlocks at LVL 3) | P2 | Storm area damages enemies |
| R14 | Match 3–5 min, no stalemate | P0 | Overtime structure decay after 5:30 |

## Scope decisions
- **Assumptions (reversible):**
  - Partial XP is shared when allies kill near the player.
  - The player regenerates quickly near the gateway ("uplink").
  - Overtime decay ends matches that stall.
  - Black ICE has two telegraphed specials (Ice Lance line, Frost Nova circle).
- **Cut order if late:**
  1. R ultimate polish.
  2. Advanced glitch FX.
  3. Black ICE Frost Nova.
  4. Firewall nodes (base then unshielded).
- **Excluded:** multiplayer, backend, inventory/shop, multiple maps/heroes, pathfinding, persistence.
- **Simulations:** none. All graphics are procedural, with no external assets.
