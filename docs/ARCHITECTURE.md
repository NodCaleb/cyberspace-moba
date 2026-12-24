# NEURAL BREACH — Architecture

- **Stack:**
  - phaser 3.90.0 (latest 3.x)
  - typescript 5.9.3
  - vite 7.3.8
  - Node 24 / npm 11
- **Riskiest dependency:** none external. All art is procedural (Graphics + generated textures).
- **Resolution:** logical 1920×1080 with `Scale.FIT`, which letterboxes and preserves the aspect ratio. The camera is fixed and shows the whole arena.

## Module map
| Path | Owner | Purpose |
|---|---|---|
| `src/main.ts`, `src/scenes/{Boot,Game,Hud}Scene.ts` | Orchestrator | Lifecycle, wiring, pause |
| `src/core/{World,events,types}.ts`, `src/config/*` | Orchestrator | Shared contracts, balance |
| `src/entities/Entity.ts`, `Projectile.ts` | Orchestrator | Base entity, projectiles |
| `src/entities/Player.ts`, `src/abilities/*`, `src/gameplay/Progression.ts`, `src/core/Input.ts` | Dev A (gameplay) | Movement, combat, abilities, XP |
| `src/ai/*`, `src/entities/{BlackIce,Minion,Structure}.ts`, `src/gameplay/WaveSpawner.ts` | Dev B (AI) | FSM, minions, waves, towers |
| `src/visuals/*`, `src/ui/*`, `src/world/*`, `src/scenes/{Menu,End}Scene.ts` | Dev C (visuals) | Art, FX, HUD, arena, screens |

## Shared contracts
| Boundary | Signature | Rule |
|---|---|---|
| Damage | `world.damage(target, amount, src: DamageSource): number` | The **only** way to deal damage. It handles invulnerability, base protection, the difficulty multiplier (`world.difficulty`, from the `difficulty` registry key set in the Menu), events, kills, XP and stats |
| Entity | `abstract class Entity extends Container { team, kind, hp, maxHp, radius, alive; tick(dt) }` | `dt` is in seconds. Heroes set `removeOnDeath=false` and respawn themselves |
| Targeting | `world.findTarget(from, range, score?)`, `world.hostilesInRadius(team,x,y,r)` | Same rules for both teams |
| Projectile | `new Projectile(world, ProjectileOpts)` | Self-registers. `pierce`/`homing` options |
| Events | `world.bus.emit(Ev.X, payload)` (see `core/events.ts`) | HUD subscribes; the bus is cleared in `World.dispose()` |
| FX | `world.fx.*` (`visuals/Effects.ts`) | Visual only. Never changes gameplay state |
| Balance | `config/balance.ts` | All numbers live here. Dev A edits PLAYER/ABILITIES/PROGRESSION; Dev B edits BLACK_ICE/MINIONS/STRUCTURES |

## Data flow
1. `GameScene.update` → `World.update(dt)` → `entity.tick(dt)` → projectiles → prune → overtime → end check.
2. Input is polled by `PlayerInput`.
3. The HUD reads world state each frame and listens on the bus for discrete events.
4. Restart calls `scene.start('Game')`. The shutdown hook disposes the World (bus listeners) and input, and the scene clock and tweens are destroyed with the scene.

## Reproduction
| Step | Working directory | Command | Observed outcome |
|---|---|---|---|
| Install | repo root | `npm install` | 0 vulnerabilities |
| Run | repo root | `npm run dev` → http://localhost:5173 | Menu renders; match runs at 60 FPS (18:00) |
| Typecheck | repo root | `npm run typecheck` | exit 0 |
| Build | repo root | `npm run build` | see TASKS verification |
| Release | repo root | `npm run preview` (serves `dist/`) | |

QA hook: `window.__NB__` exposes the Phaser.Game instance for read-only state inspection.
