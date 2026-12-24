import Phaser from 'phaser';
import { ARENA, BLACK_ICE, LAYOUT, STRUCTURES } from '../config/balance';
import { PALETTE } from '../config/palette';
import { Ev } from '../core/events';
import type { DamageSource } from '../core/types';
import type { World } from '../core/World';
import { BlackIceBrain } from '../ai/BlackIceBrain';
import { buildBlackIceArt, type EntityArt } from '../visuals/EntityArt';
import type { Telegraph } from '../visuals/Effects';
import { HealthBar } from '../visuals/HealthBar';
import { Entity } from './Entity';
import { Projectile } from './Projectile';

/** Enemy hero. Decisions live in BlackIceBrain; this class provides the actions. */
export class BlackIce extends Entity {
  facing = Math.PI;
  respawnIn = 0;
  readonly brain: BlackIceBrain;
  private art: EntityArt;
  private attackCd = 0;
  lanceCd: number = BLACK_ICE.lance.cooldown * 0.5;
  novaCd: number = BLACK_ICE.nova.cooldown * 0.5;
  /** Seconds remaining of a committed wind-up (cannot move). */
  casting = 0;
  private telegraph: Telegraph | null = null;
  private stateLabel: Phaser.GameObjects.Text;

  constructor(world: World) {
    super(world, LAYOUT.blackIceSpawn.x, LAYOUT.blackIceSpawn.y, 'enemy', 'blackice', BLACK_ICE.maxHp, BLACK_ICE.radius);
    this.removeOnDeath = false;
    this.art = buildBlackIceArt(world.scene, this);
    this.healthBar = new HealthBar(world.scene, 64, PALETTE.blackIce, -46, true, 'BLACK ICE');
    this.brain = new BlackIceBrain(this);
    this.stateLabel = world.scene.add
      .text(0, 0, '', { fontFamily: 'Consolas, monospace', fontSize: '10px', color: '#FF6FA8' })
      .setOrigin(0.5, 0)
      .setDepth(40)
      .setAlpha(0.7);
    this.setDepth(21);
  }

  colorHex(): number {
    return PALETTE.blackIce;
  }

  tick(dt: number): void {
    this.attackCd -= dt;
    this.lanceCd -= dt;
    this.novaCd -= dt;
    this.brain.update(dt);
    if (this.alive) {
      this.x = Phaser.Math.Clamp(this.x, ARENA.left + this.radius, ARENA.right - this.radius);
      this.y = Phaser.Math.Clamp(this.y, ARENA.top + this.radius, ARENA.bottom - this.radius);
      this.art.update(dt, this.facing);
    }
    this.healthBar?.draw(this.x, this.y, this.hp / this.maxHp, this.alive);
    this.stateLabel.setVisible(this.alive).setPosition(this.x, this.y + 30).setText(this.brain.state);
  }

  moveToward(x: number, y: number, dt: number, speedScale = 1): void {
    if (this.casting > 0) return;
    const a = Phaser.Math.Angle.Between(this.x, this.y, x, y);
    const d = Phaser.Math.Distance.Between(this.x, this.y, x, y);
    const step = Math.min(d, BLACK_ICE.speed * speedScale * this.speedMult() * dt);
    this.x += Math.cos(a) * step;
    this.y += Math.sin(a) * step;
    if (d > 4) this.facing = Phaser.Math.Angle.RotateTo(this.facing, a, dt * 8);
  }

  /** True when the point lies inside a living hostile structure's attack range. */
  inHostileTowerRange(x: number, y: number, margin = 0): boolean {
    for (const e of this.world.entities) {
      if (!e.isStructure || e.team === this.team || !e.alive) continue;
      const r = STRUCTURES[e.kind as 'firewall' | 'base'].range + margin;
      if (Phaser.Math.Distance.Between(x, y, e.x, e.y) < r) return true;
    }
    return false;
  }

  canAttack(): boolean {
    return this.attackCd <= 0 && this.casting <= 0;
  }

  basicAttack(t: Entity): void {
    this.attackCd = BLACK_ICE.interval;
    this.facing = Phaser.Math.Angle.Between(this.x, this.y, t.x, t.y);
    new Projectile(this.world, {
      x: this.x + Math.cos(this.facing) * 24,
      y: this.y + Math.sin(this.facing) * 24,
      angle: this.facing,
      speed: BLACK_ICE.projectileSpeed,
      range: BLACK_ICE.range + 60,
      damage: BLACK_ICE.damage * (t.isStructure ? BLACK_ICE.structureDamageMult : t.isMinion ? BLACK_ICE.programDamageMult : 1),
      team: this.team,
      source: this,
      kind: 'hero',
      style: 'blackice',
      color: PALETTE.blackIce,
      radius: 8,
    });
  }

  /** Telegraphed line attack: locks direction, then strikes everything along it. */
  castLance(t: Entity): void {
    const cfg = BLACK_ICE.lance;
    this.lanceCd = cfg.cooldown;
    const angle = Phaser.Math.Angle.Between(this.x, this.y, t.x, t.y);
    this.facing = angle;
    this.beginCast(cfg.windup, this.world.fx.telegraphLine(this.x, this.y, angle, cfg.range, cfg.width, PALETTE.warning, cfg.windup), () => {
      const w = this.world;
      const ex = this.x + Math.cos(angle) * cfg.range;
      const ey = this.y + Math.sin(angle) * cfg.range;
      const line = new Phaser.Geom.Line(this.x, this.y, ex, ey);
      for (const e of w.hostilesOf(this.team)) {
        const p = Phaser.Geom.Line.GetNearestPoint(line, new Phaser.Geom.Point(e.x, e.y));
        const onSeg = Phaser.Math.Distance.Between(this.x, this.y, p.x, p.y) <= cfg.range;
        if (onSeg && Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) <= cfg.width / 2 + e.radius) {
          w.damage(e, cfg.damage, { team: this.team, source: this, kind: 'hero', x: this.x, y: this.y });
        }
      }
      w.fx.lightning(this.x, this.y, ex, ey, PALETTE.blackIce);
      w.fx.lightning(this.x, this.y, ex, ey, PALETTE.enemy);
      w.fx.impact(ex, ey, PALETTE.blackIce, 1.5);
      w.fx.shake(0.006, 160);
    });
  }

  /** Telegraphed circle around itself: damage + slow. */
  castNova(): void {
    const cfg = BLACK_ICE.nova;
    this.novaCd = cfg.cooldown;
    const x = this.x;
    const y = this.y;
    this.beginCast(cfg.windup, this.world.fx.telegraphCircle(x, y, cfg.radius, PALETTE.warning, cfg.windup), () => {
      const w = this.world;
      for (const e of w.hostilesInRadius(this.team, x, y, cfg.radius)) {
        w.damage(e, cfg.damage, { team: this.team, source: this, kind: 'hero', x, y });
        e.applySlow(1.5, 0.5);
      }
      w.fx.ring(x, y, cfg.radius, PALETTE.blackIce, 400, 5);
      w.fx.shake(0.007, 180);
    });
  }

  private castFire: (() => void) | null = null;

  /** Commit to a wind-up. Resolution is driven by tick time (pauses with the match), not the scene clock. */
  private beginCast(windup: number, tele: Telegraph, fire: () => void): void {
    this.cancelCast();
    this.casting = windup;
    this.telegraph = tele;
    this.castFire = fire;
  }

  cancelCast(): void {
    this.telegraph?.destroy();
    this.telegraph = null;
    this.castFire = null;
    this.casting = 0;
  }

  get isCasting(): boolean {
    return this.casting > 0;
  }

  updateCasting(dt: number): void {
    if (this.casting <= 0) return;
    this.casting = Math.max(0, this.casting - dt);
    if (this.casting > 0) return;
    const fire = this.castFire;
    this.telegraph?.destroy();
    this.telegraph = null;
    this.castFire = null;
    if (fire && this.alive && !this.world.ended) fire();
  }

  onDamaged(_amount: number, src: DamageSource): void {
    this.art.hit();
    this.brain.onDamaged(src);
  }

  onKilled(src: DamageSource): void {
    super.onKilled(src);
    this.cancelCast();
    this.world.fx.shake(0.01, 250);
    this.respawnIn = BLACK_ICE.respawnTime;
    this.setVisible(false);
    this.world.bus.emit(Ev.BLACKICE_DIED, BLACK_ICE.respawnTime);
    this.world.bus.emit(Ev.NOTIFY, { text: 'BLACK ICE PURGED', color: '#00F5FF', duration: 2 });
  }

  respawn(): void {
    this.setPosition(LAYOUT.blackIceSpawn.x, LAYOUT.blackIceSpawn.y);
    this.hp = this.maxHp;
    this.alive = true;
    this.slowUntil = 0;
    this.setVisible(true);
    this.world.fx.ring(this.x, this.y, 90, PALETTE.blackIce, 600, 4);
    this.world.bus.emit(Ev.BLACKICE_RESPAWNED);
    this.world.bus.emit(Ev.NOTIFY, { text: 'BLACK ICE RECOMPILED', color: '#FF006E', duration: 2 });
  }

  destroy(fromScene?: boolean): void {
    this.stateLabel?.destroy();
    super.destroy(fromScene);
  }
}
