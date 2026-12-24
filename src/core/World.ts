import Phaser from 'phaser';
import { DIFFICULTY, PROGRESSION, STRUCTURES } from '../config/balance';
import type { Entity } from '../entities/Entity';
import type { Player } from '../entities/Player';
import type { Projectile } from '../entities/Projectile';
import { Effects } from '../visuals/Effects';
import { Ev, type DamageEvent, type DeathEvent } from './events';
import type { DamageSource, MatchResult, Team } from './types';

/**
 * Per-match simulation container. Owns entities, projectiles, effects, the event bus and stats.
 * Created in GameScene.create() and disposed on scene shutdown.
 */
export class World {
  readonly scene: Phaser.Scene;
  readonly bus = new Phaser.Events.EventEmitter();
  readonly fx: Effects;
  entities: Entity[] = [];
  projectiles: Projectile[] = [];
  /** Match time in seconds (pauses with the scene). */
  time = 0;
  ended = false;
  player!: Player;
  allyBase!: Entity;
  enemyBase!: Entity;
  allyFirewall!: Entity;
  enemyFirewall!: Entity;
  stats = { programsDestroyed: 0, blackIceKills: 0, playerDeaths: 0 };
  difficulty: { enemyDamage: number; allyDamage: number } = DIFFICULTY.normal;
  private overtimeAnnounced = false;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.fx = new Effects(scene);
  }

  add<T extends Entity>(e: T): T {
    this.entities.push(e);
    return e;
  }

  addProjectile(p: Projectile): void {
    this.projectiles.push(p);
  }

  update(dt: number): void {
    if (this.ended) return;
    this.time += dt;

    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (e.active) e.tick(dt);
    }
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (p.alive) p.update(dt);
    }

    this.entities = this.entities.filter((e) => e.active);
    this.projectiles = this.projectiles.filter((p) => p.alive);

    this.updateOvertime(dt);
    this.fx.update(dt);
    this.checkEnd();
  }

  private updateOvertime(dt: number): void {
    if (this.time < STRUCTURES.overtimeStart) return;
    if (!this.overtimeAnnounced) {
      this.overtimeAnnounced = true;
      this.bus.emit(Ev.NOTIFY, { text: 'SYSTEM COLLAPSE — ALL STRUCTURES DECAYING', color: '#FFB800', duration: 4 });
    }
    for (const e of this.entities) {
      if (!e.isStructure || !e.alive) continue;
      // Shielded bases still decay so the match always ends.
      const amount = e.maxHp * STRUCTURES.overtimeDecayPerSec * dt;
      e.hp -= amount;
      if (e.hp <= 0) this.kill(e, { team: e.team === 'ally' ? 'enemy' : 'ally', source: null, kind: 'decay', x: e.x, y: e.y });
    }
  }

  private checkEnd(): void {
    if (this.ended) return;
    // Simultaneous collapse (overtime tie) counts as defeat: the corporation holds.
    const victory = !this.enemyBase.alive && this.allyBase.alive;
    const defeat = !this.allyBase.alive;
    if (!victory && !defeat) return;
    this.ended = true;
    const result: MatchResult = {
      victory,
      duration: this.time,
      programsDestroyed: this.stats.programsDestroyed,
      blackIceKills: this.stats.blackIceKills,
      playerDeaths: this.stats.playerDeaths,
      finalLevel: this.player.level,
    };
    this.bus.emit(Ev.MATCH_END, result);
  }

  /** All living, targetable entities hostile to `team`. */
  hostilesOf(team: Team): Entity[] {
    return this.entities.filter((e) => e.team !== team && e.targetable());
  }

  /** Living targetable hostiles within radius of a point. */
  hostilesInRadius(team: Team, x: number, y: number, radius: number): Entity[] {
    const out: Entity[] = [];
    for (const e of this.entities) {
      if (e.team === team || !e.targetable()) continue;
      const d = Phaser.Math.Distance.Between(x, y, e.x, e.y) - e.radius;
      if (d <= radius) out.push(e);
    }
    return out;
  }

  /**
   * Best hostile target within range. Lower score wins; score defaults to distance.
   */
  findTarget(
    from: Entity,
    range: number,
    score?: (e: Entity, dist: number) => number,
  ): Entity | null {
    let best: Entity | null = null;
    let bestScore = Infinity;
    for (const e of this.entities) {
      if (e.team === from.team || !e.targetable()) continue;
      const d = from.distTo(e) - e.radius;
      if (d > range) continue;
      const s = score ? score(e, d) : d;
      if (s < bestScore) {
        bestScore = s;
        best = e;
      }
    }
    return best;
  }

  /**
   * The single entry point for damage. Returns damage actually applied.
   */
  damage(target: Entity, amount: number, src: DamageSource): number {
    if (this.ended || !target.targetable() || target.team === src.team) return 0;
    if (target.invulnerable) return 0;
    if (target.isProtected()) {
      this.fx.shieldHit(target.x, target.y, target.radius, src.x, src.y);
      return 0;
    }
    const mult = src.kind === 'decay' ? 1 : src.team === 'enemy' ? this.difficulty.enemyDamage : this.difficulty.allyDamage;
    const applied = Math.min(target.hp, Math.max(0, Math.round(amount * mult)));
    if (applied <= 0) return 0;
    target.hp -= applied;
    target.lastDamagedAt = this.time;
    target.onDamaged(applied, src);

    const ev: DamageEvent = {
      target,
      amount: applied,
      x: target.x,
      y: target.y,
      fromX: src.x,
      fromY: src.y,
      sourceTeam: src.team,
      byPlayer: !!src.byPlayer,
      big: applied >= 100,
    };
    this.bus.emit(Ev.DAMAGE, ev);

    if (target.hp <= 0) this.kill(target, src);
    return applied;
  }

  private kill(target: Entity, src: DamageSource): void {
    if (!target.alive) return;
    target.hp = 0;
    target.alive = false;

    if (target.team === 'enemy') {
      if (target.isMinion) this.stats.programsDestroyed++;
      if (target.kind === 'blackice') this.stats.blackIceKills++;
      this.awardXp(target, src);
    }

    const ev: DeathEvent = { entity: target, killer: src.source, byPlayer: !!src.byPlayer };
    this.bus.emit(Ev.DEATH, ev);
    if (target.isStructure) {
      this.bus.emit(Ev.STRUCTURE_DESTROYED, target);
      this.fx.shake(0.012, 450);
    }

    target.onKilled(src);
    if (target.removeOnDeath) target.destroy();
  }

  private awardXp(target: Entity, src: DamageSource): void {
    const r = PROGRESSION.rewards;
    const base =
      target.kind === 'blackice' ? r.blackIce : target.kind === 'firewall' ? r.firewall : target.isMinion ? r.minion : r.base;
    if (base <= 0 || !this.player) return;
    if (src.byPlayer) {
      this.player.gainXp(base);
    } else if (this.player.alive && this.player.distTo(target) <= PROGRESSION.shareRadius) {
      this.player.gainXp(Math.round(base * PROGRESSION.shareFraction));
    }
  }

  /** QA helper: destroy a team's firewall and base immediately (enabled only with ?qa=1). */
  qaFinish(victory: boolean): void {
    const fw = victory ? this.enemyFirewall : this.allyFirewall;
    const base = victory ? this.enemyBase : this.allyBase;
    const src: DamageSource = { team: victory ? 'ally' : 'enemy', source: null, kind: 'decay', x: base.x, y: base.y, byPlayer: false };
    this.kill(fw, src);
    this.kill(base, src);
  }

  dispose(): void {
    this.bus.removeAllListeners();
    for (const p of this.projectiles) p.destroy();
    this.projectiles = [];
    this.entities = [];
    this.fx.dispose();
  }
}
