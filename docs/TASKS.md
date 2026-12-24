# Delivery board

Phase PARALLEL DEV · Start 17:50 · Last verified build: vertical slice 18:01 (typecheck ok, dev server, no console errors)

| ID | Requirement | Owner | Writable paths | Depends on | Acceptance check | State |
|---|---|---|---|---|---|---|
| T0 | R1–R14 slice | orchestrator | all (scaffold) | — | Menu→match→death→respawn plays | Done |
| T1 | R3 R4 R5 R9 R13 | Dev A | Player.ts, abilities/, Progression.ts, Input.ts, balance PLAYER/ABILITIES/PROGRESSION | T0 | Responsive combat, all abilities clear | Planned |
| T2 | R6 R7 R8 R14 | Dev B | ai/, BlackIce.ts, Minion.ts, Structure.ts, WaveSpawner.ts, balance BLACK_ICE/MINIONS/STRUCTURES | T0 | Fair but threatening AI; 3–5 min match | Planned |
| T3 | R2 R10 R11 | Dev C | visuals/, ui/, world/, MenuScene.ts, EndScene.ts | T0 | Polished HUD/FX/screens, 60 FPS | Planned |
| T4 | integration | orchestrator | scenes, core, config | T1–T3 | typecheck + build + playthrough | Planned |
| T5 | QA / review / delivery | qa, reviewer, delivery | none / README | T4 | Report | Planned |

## Checkpoints
| Target time | Outcome | Evidence or cut |
|---|---|---|
| 18:10 | Runnable skeleton | Done 18:01 |
| 18:50 | Main journey complete | |
| 19:15 | Integrated MVP | |
| 19:30 | FROZEN | |
| 19:45 | Demo rehearsal | |

## Verification
| Requirement | Result | Command or steps | Observed result |
|---|---|---|---|
| R1 | partial pass | `npx tsc --noEmit`; `vite` | exit 0; served at :5173 |
| R3–R7, R12 | pass (slice) | Playwright: Enter, WASD, LMB, Q/E/Space; wait 20 s | Waves spawned, BI ENGAGE, player died → overlay countdown, no page errors, ~60 FPS |
