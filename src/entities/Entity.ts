import Phaser from 'phaser';
import type { World } from '../core/World';
import type { DamageSource, EntityKind, Team } from '../core/types';
import { HealthBar } from '../visuals/HealthBar';

/**
 * Base for every damageable thing in the arena. Movement and logic run in tick(dt) with dt in seconds.
 * Damage must always go through World.damage(), never by mutating hp directly.
 */
export abstract class Entity extends Phaser.GameObjects.Container {
  readonly world: World;
  readonly team: Team;
  readonly kind: EntityKind;
  hp: number;
  maxHp: number;
  radius: number;
  alive = true;
  invulnerable = false;
  /** Seconds (match time) until which the entity is slowed. */
  slowUntil = 0;
  slowFactor = 1;
  /** World removes the entity after death when true (minions/structures); heroes respawn instead. */
  removeOnDeath = true;
  healthBar: HealthBar | null = null;
  /** Match-time of last received damage. */
  lastDamagedAt = -999;

  constructor(world: World, x: number, y: number, team: Team, kind: EntityKind, maxHp: number, radius: number) {
    super(world.scene, x, y);
    this.world = world;
    this.team = team;
    this.kind = kind;
    this.maxHp = maxHp;
    this.hp = maxHp;
    this.radius = radius;
    world.scene.add.existing(this);
  }

  get isStructure(): boolean {
    return this.kind === 'firewall' || this.kind === 'base';
  }

  get isHero(): boolean {
    return this.kind === 'player' || this.kind === 'blackice';
  }

  get isMinion(): boolean {
    return this.kind === 'minion-melee' || this.kind === 'minion-ranged';
  }

  /** Effective speed multiplier from slows. */
  speedMult(): number {
    return this.world.time < this.slowUntil ? this.slowFactor : 1;
  }

  applySlow(duration: number, factor: number): void {
    if (this.isStructure) return;
    this.slowUntil = Math.max(this.slowUntil, this.world.time + duration);
    this.slowFactor = factor;
  }

  /** Can be targeted and damaged right now. */
  targetable(): boolean {
    return this.alive && this.active;
  }

  /** Hook for structural protection (e.g. base shielded while firewall stands). */
  isProtected(): boolean {
    return false;
  }

  abstract tick(dt: number): void;

  /** Visual reaction to damage. Called by World after hp is reduced. */
  onDamaged(_amount: number, _src: DamageSource): void {}

  /** Called once by World when hp reaches 0. Default: destroy after fragmentation. */
  onKilled(_src: DamageSource): void {
    this.world.fx.fragment(this.x, this.y, this.colorHex(), this.radius);
  }

  /** Primary color of the entity for effects. */
  abstract colorHex(): number;

  distTo(o: { x: number; y: number }): number {
    return Phaser.Math.Distance.Between(this.x, this.y, o.x, o.y);
  }

  destroy(fromScene?: boolean): void {
    this.healthBar?.destroy();
    this.healthBar = null;
    super.destroy(fromScene);
  }
}
