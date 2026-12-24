import { LAYOUT, MINIONS } from '../config/balance';
import { Ev } from '../core/events';
import type { Team } from '../core/types';
import type { World } from '../core/World';
import { Minion, type MinionType } from '../entities/Minion';

/** Spawns symmetric waves for both teams on a fixed interval (match time). */
export class WaveSpawner {
  wave = 0;
  private nextAt: number = MINIONS.firstWaveDelay;

  constructor(private world: World) {}

  update(): void {
    if (this.world.time < this.nextAt) return;
    this.nextAt += MINIONS.waveInterval;
    this.spawnWave();
  }

  timeToNext(): number {
    return Math.max(0, this.nextAt - this.world.time);
  }

  private spawnWave(): void {
    const scale = 1 + this.wave * MINIONS.waveScaling;
    this.wave++;
    this.spawnTeam('ally', scale);
    this.spawnTeam('enemy', scale);
    this.world.bus.emit(Ev.WAVE_SPAWNED, this.wave);
  }

  private spawnTeam(team: Team, scale: number): void {
    const base = team === 'ally' ? LAYOUT.allyBase : LAYOUT.enemyBase;
    const dir = team === 'ally' ? 1 : -1;
    const slots: { type: MinionType; dx: number; dy: number }[] = [
      { type: 'melee', dx: 70, dy: -24 },
      { type: 'melee', dx: 70, dy: 24 },
      { type: 'ranged', dx: 40, dy: 0 },
    ];
    for (const s of slots) {
      const m = new Minion(this.world, base.x + s.dx * dir, base.y + s.dy, team, s.type, scale);
      this.world.add(m);
      this.world.fx.ring(m.x, m.y, 26, m.colorHex(), 300);
    }
  }
}
