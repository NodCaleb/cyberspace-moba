# Delivery board

Phase STABILIZATION · Start 17:50 · Last verified build: 18:37 `npm run build` exit 0 (see Verification)

| ID | Requirement | Owner | Writable paths | Depends on | Acceptance check | State |
|---|---|---|---|---|---|---|
| T0 | R1–R14 slice | orchestrator | all (scaffold) | — | Menu→match→death→respawn plays | Done 18:01 |
| T1 | R3 R4 R5 R9 R13 | Dev A | Player.ts, abilities/, Progression.ts, Input.ts, balance PLAYER/ABILITIES/PROGRESSION | T0 | Responsive combat, all abilities clear | Done 18:14 |
| T2 | R6 R7 R8 R14 | Dev B | ai/, BlackIce.ts, Minion.ts, Structure.ts, WaveSpawner.ts, balance BLACK_ICE/MINIONS/STRUCTURES | T0 | Fair but threatening AI; 3–5 min match | Done 18:14 |
| T3 | R2 R10 R11 | Dev C | visuals/, ui/, world/, MenuScene.ts, EndScene.ts | T0 | Polished HUD/FX/screens, 60 FPS | Done 18:14 |
| T4 | integration | orchestrator | scenes, core, config | T1–T3 | typecheck + build + playthrough | Done 18:16 |
| T5 | QA / review / delivery | qa, reviewer, delivery | none / README | T4 | Report | Done 18:40; fixes applied |

## Checkpoints
| Target time | Outcome | Evidence or cut |
|---|---|---|
| 18:10 | Runnable skeleton | Done 18:01 |
| 18:50 | Main journey complete | Done 18:16 (integrated) |
| 19:15 | Integrated MVP | Done 18:32 (QA 10/10 pass) |
| 19:30 | FROZEN | |
| 19:45 | Demo rehearsal | |

## Verification
| Requirement | Result | Command or steps | Observed result |
|---|---|---|---|
| R1 | pass | `npm ci`, `npx tsc --noEmit`, `npm run build` in fresh clone (Delivery agent) | all exit 0; dist 1.29 MB JS; `vite preview` serves 200, relative asset paths, no external requests |
| R2–R13 | pass | QA agent, Playwright with real keyboard/mouse on `?qa=1` | 10/10 criteria pass: diagonal speed 254 px/s normalized, Q/E/Space/R costs and cooldowns, waves every 12 s (2+1), Black ICE cycles ADVANCE→ENGAGE→CHASE→RETREAT→RECOVER, firewall shield blocks base damage, death overlay + 5.06 s respawn, both end screens, ESC/P pause |
| Restart | pass | QA: 3 restart cycles | identical entity/display/listener counts each cycle; 0 console errors |
| Natural victory | pass | Scripted aggressive bot in browser (no QA hooks) | ACCESS GRANTED at 2:13 after balance tune (was 1:49), 0 deaths, level 5 |
| Natural defeat | pass (partial run) | Passive player | allied firewall falls ~80 s, gateway damaged by ~105 s (QA); headless sim loss 4:27 (Dev B, pre-tune) |
| Performance | pass | Frame timing hooks (prestep→postrender), Intel Iris Xe | render 12.9 ms → 5.7 ms after baking static arena; ~9 ms/frame total mid-fight. Page was hidden so rAF capped at 30 in tool browser |
| Review | fixed | Reviewer agent | lance hit behind caster → fixed; overtime tie gave victory → now defeat; QA hook cleanup; Overload uses wall-clock timers (accepted, only matters < 20 FPS) |
