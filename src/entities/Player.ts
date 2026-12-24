import Phaser from 'phaser';
import { glitchGhost, InvulnShell } from '../abilities/AbilityFx';
import { AbilitySystem } from '../abilities/AbilitySystem';
import { ABILITIES, ARENA, LAYOUT, PLAYER, PROGRESSION } from '../config/balance';
import { PALETTE } from '../config/palette';
import { Ev } from '../core/events';
import type { PlayerInput } from '../core/Input';
import type { DamageSource } from '../core/types';
import type { World } from '../core/World';
import { Progression } from '../gameplay/Progression';
import { buildPlayerArt, type EntityArt } from '../visuals/EntityArt';
import { HealthBar } from '../visuals/HealthBar';
import { Entity } from './Entity';

interface Dash {
  vx: number;
  vy: number;
  t: number;
  endX: number;
  endY: number;
}

export class Player extends Entity {
  ram: number = PLAYER.maxRam;
  facing = 0;
  readonly progression = new Progression();
  readonly abilities: AbilitySystem;
  respawnIn = 0;
  /**
   * Match time (world.time) until which the player cannot be damaged.
   * Single source of truth for dash and respawn protection; `invulnerable` is derived from it each tick.
   */
  invulnUntil = 0;
  private controls: PlayerInput;
  private art: EntityArt;
  private moveDir = new Phaser.Math.Vector2(0, 0);
  private dash: Dash | null = null;
  private trailT = 0;
  private shell: InvulnShell;

  constructor(world: World, input: PlayerInput) {
    super(world, LAYOUT.playerSpawn.x, LAYOUT.playerSpawn.y, 'ally', 'player', PLAYER.maxHp, PLAYER.radius);
    this.controls = input;
    this.removeOnDeath = false;
    this.abilities = new AbilitySystem(this);
    this.art = buildPlayerArt(world.scene, this);
    this.healthBar = new HealthBar(world.scene, 56, PALETTE.player, -40, true);
    this.shell = new InvulnShell(world.scene);
    this.setDepth(22);
  }

  get level(): number {
    return this.progression.level;
  }

  get maxRam(): number {
    return PLAYER.maxRam + (this.level - 1) * PROGRESSION.perLevel.maxRam;
  }

  get dashing(): boolean {
    return this.dash !== null;
  }

  private levelMaxHp(): number {
    return PLAYER.maxHp + (this.level - 1) * PROGRESSION.perLevel.maxHp;
  }

  basicDamage(): number {
    return PLAYER.basicDamage + (this.level - 1) * PROGRESSION.perLevel.basicDamage;
  }

  abilityMult(): number {
    return 1 + (this.level - 1) * PROGRESSION.perLevel.abilityDamageMult;
  }

  colorHex(): number {
    return PALETTE.player;
  }

  /** Works while dead: stats grow immediately, the heal is applied on respawn (full hp). */
  gainXp(amount: number): void {
    if (amount <= 0) return;
    const gained = this.progression.gain(amount);
    this.world.bus.emit(Ev.XP_GAINED, amount);
    if (gained <= 0) return;
    const oldMax = this.maxHp;
    this.maxHp = this.levelMaxHp();
    if (this.alive) {
      // Level-up grants the newly gained integrity and RAM capacity as a heal.
      this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - oldMax));
      this.ram = Math.min(this.maxRam, this.ram + gained * PROGRESSION.perLevel.maxRam);
      this.world.fx.levelUp(this.x, this.y, this.level);
    }
    this.world.bus.emit(Ev.LEVEL_UP, this.level);
    const unlock = ABILITIES.overload.unlockLevel;
    if (this.level >= unlock && this.level - gained < unlock) {
      this.world.bus.emit(Ev.NOTIFY, { text: 'SYSTEM OVERLOAD UNLOCKED — PRESS R', color: '#A855F7', duration: 3 });
    }
  }

  /** Extend invulnerability to at least `seconds` from now. */
  grantInvuln(seconds: number): void {
    this.invulnUntil = Math.max(this.invulnUntil, this.world.time + seconds);
    this.invulnerable = true;
  }

  /** Begin Phase Shift dash. Emits a failure reason and returns false if not possible. */
  startDash(): boolean {
    if (!this.alive || this.dash) return false;
    const cfg = ABILITIES.phase;
    let dir = this.moveDir.clone();
    if (dir.lengthSq() === 0) dir = new Phaser.Math.Vector2(Math.cos(this.facing), Math.sin(this.facing));
    dir.normalize();
    const r = this.radius;
    const endX = Phaser.Math.Clamp(this.x + dir.x * cfg.distance, ARENA.left + r, ARENA.right - r);
    const endY = Phaser.Math.Clamp(this.y + dir.y * cfg.distance, ARENA.top + r, ARENA.bottom - r);
    const dist = Phaser.Math.Distance.Between(this.x, this.y, endX, endY);
    if (dist < cfg.minDistance) {
      this.world.bus.emit(Ev.ABILITY_FAILED, 'PHASE SHIFT BLOCKED — ARENA EDGE');
      return false;
    }
    this.dash = {
      vx: (endX - this.x) / cfg.dashTime,
      vy: (endY - this.y) / cfg.dashTime,
      t: cfg.dashTime,
      endX,
      endY,
    };
    this.grantInvuln(cfg.dashTime + cfg.invulnTime);
    this.world.fx.ring(this.x, this.y, 36, PALETTE.ability, 220);
    glitchGhost(this.world.scene, this.x, this.y, this.facing, PALETTE.ability);
    return true;
  }

  recoil(angle: number): void {
    this.world.fx.trailDot(this.x + Math.cos(angle) * 24, this.y + Math.sin(angle) * 24, PALETTE.player, 1.2);
  }

  tick(dt: number): void {
    const w = this.world;
    this.controls.enabled = this.alive && !w.ended;

    if (!this.alive) {
      this.respawnIn -= dt;
      if (this.respawnIn <= 0) this.respawn();
      this.controls.flush();
      return;
    }

    this.abilities.update(dt);
    this.ram = Math.min(this.maxRam, this.ram + PLAYER.ramRegen * dt);
    if (w.time - this.lastDamagedAt > PLAYER.regenDelay) this.hp = Math.min(this.maxHp, this.hp + PLAYER.hpRegen * dt);
    const up = PLAYER.uplink;
    if (this.distTo(LAYOUT.allyBase) < up.radius) {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * up.hpFracPerSec * dt);
      this.ram = Math.min(this.maxRam, this.ram + up.ramPerSec * dt);
    }

    const aim = this.controls.aim();
    this.facing = Phaser.Math.Angle.Between(this.x, this.y, aim.x, aim.y);
    this.moveDir = this.controls.move();

    if (this.dash) {
      const d = this.dash;
      const step = Math.min(dt, d.t);
      d.t -= dt;
      this.x += d.vx * step;
      this.y += d.vy * step;
      w.fx.afterimage(this.x, this.y, this.facing, PALETTE.ability);
      glitchGhost(w.scene, this.x, this.y, this.facing, PALETTE.player);
      if (d.t <= 0) {
        this.setPosition(d.endX, d.endY);
        this.dash = null;
        w.fx.afterimage(this.x, this.y, this.facing, PALETTE.player);
      }
    } else {
      const sp = PLAYER.speed * this.speedMult();
      this.x += this.moveDir.x * sp * dt;
      this.y += this.moveDir.y * sp * dt;
      if (this.moveDir.lengthSq() > 0) {
        this.trailT -= dt;
        if (this.trailT <= 0) {
          this.trailT = 0.045;
          w.fx.trailDot(this.x - Math.cos(this.facing) * 8, this.y - Math.sin(this.facing) * 8, PALETTE.player, 0.8);
        }
      }
    }
    this.x = Phaser.Math.Clamp(this.x, ARENA.left + this.radius, ARENA.right - this.radius);
    this.y = Phaser.Math.Clamp(this.y, ARENA.top + this.radius, ARENA.bottom - this.radius);
    this.invulnerable = this.dash !== null || w.time < this.invulnUntil;

    this.abilities.handleInput((c) => this.controls.consume(c), aim);
    if (this.controls.firing()) this.abilities.tryBasic(aim);
    this.controls.flush();

    this.art.update(dt, this.facing);
    this.healthBar?.draw(this.x, this.y, this.hp / this.maxHp);
    this.shell.draw(this.invulnerable, this.x, this.y, this.radius, w.time, this.dash ? PALETTE.ability : PALETTE.player);
  }

  onDamaged(amount: number, src: DamageSource): void {
    this.art.hit();
    this.world.fx.hitDirection(this.x, this.y, src.x, src.y, this.radius + 6, PALETTE.enemy);
    if (amount >= 100) this.world.fx.shake(0.006, 140);
  }

  onKilled(src: DamageSource): void {
    super.onKilled(src);
    this.world.stats.playerDeaths++;
    this.respawnIn = PLAYER.respawnTime;
    this.dash = null;
    this.invulnUntil = 0;
    this.invulnerable = false;
    this.setVisible(false);
    this.shell.draw(false, 0, 0, 0, 0, 0);
    this.healthBar?.draw(0, 0, 0, false);
    this.world.fx.shake(0.012, 300);
    this.world.bus.emit(Ev.PLAYER_DIED, PLAYER.respawnTime);
  }

  private respawn(): void {
    this.setPosition(LAYOUT.playerSpawn.x, LAYOUT.playerSpawn.y);
    this.maxHp = this.levelMaxHp();
    this.hp = this.maxHp;
    this.ram = this.maxRam;
    this.alive = true;
    this.slowUntil = 0;
    this.abilities.reset();
    this.setVisible(true);
    this.grantInvuln(PLAYER.respawnInvuln);
    this.world.fx.ring(this.x, this.y, 90, PALETTE.player, 600, 4);
    this.world.bus.emit(Ev.PLAYER_RESPAWNED);
  }

  destroy(fromScene?: boolean): void {
    this.shell?.destroy();
    super.destroy(fromScene);
  }
}
