import Phaser from 'phaser';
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

export class Player extends Entity {
  ram: number = PLAYER.maxRam;
  facing = 0;
  readonly progression = new Progression();
  readonly abilities: AbilitySystem;
  respawnIn = 0;
  private controls: PlayerInput;
  private art: EntityArt;
  private moveDir = new Phaser.Math.Vector2(0, 0);
  private dash: { vx: number; vy: number; t: number } | null = null;
  private trailT = 0;

  constructor(world: World, input: PlayerInput) {
    super(world, LAYOUT.playerSpawn.x, LAYOUT.playerSpawn.y, 'ally', 'player', PLAYER.maxHp, PLAYER.radius);
    this.controls = input;
    this.removeOnDeath = false;
    this.abilities = new AbilitySystem(this);
    this.art = buildPlayerArt(world.scene, this);
    this.healthBar = new HealthBar(world.scene, 56, PALETTE.player, -40, true);
    this.setDepth(22);
  }

  get level(): number {
    return this.progression.level;
  }

  get maxRam(): number {
    return PLAYER.maxRam + (this.level - 1) * PROGRESSION.perLevel.maxRam;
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

  gainXp(amount: number): void {
    const gained = this.progression.gain(amount);
    this.world.bus.emit(Ev.XP_GAINED, amount);
    if (gained > 0) {
      const oldMax = this.maxHp;
      this.maxHp = PLAYER.maxHp + (this.level - 1) * PROGRESSION.perLevel.maxHp;
      if (this.alive) this.hp += this.maxHp - oldMax;
      this.world.bus.emit(Ev.LEVEL_UP, this.level);
      if (this.alive) this.world.fx.levelUp(this.x, this.y, this.level);
      if (this.level === ABILITIES.overload.unlockLevel) {
        this.world.bus.emit(Ev.NOTIFY, { text: 'SYSTEM OVERLOAD UNLOCKED — PRESS R', color: '#A855F7', duration: 3 });
      }
    }
  }

  /** Begin Phase Shift dash. Returns false if not possible. */
  startDash(): boolean {
    if (!this.alive || this.dash) return false;
    let dir = this.moveDir.clone();
    if (dir.lengthSq() === 0) dir = new Phaser.Math.Vector2(Math.cos(this.facing), Math.sin(this.facing));
    const dur = 0.12;
    const speed = ABILITIES.phase.distance / dur;
    this.dash = { vx: dir.x * speed, vy: dir.y * speed, t: dur };
    this.invulnerable = true;
    this.world.fx.ring(this.x, this.y, 36, PALETTE.ability, 220);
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
    if (w.time - this.lastDamagedAt > 4) this.hp = Math.min(this.maxHp, this.hp + PLAYER.hpRegen * dt);
    // Gateway uplink: fast regen near the allied base.
    if (this.distTo(LAYOUT.allyBase) < 230) {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.08 * dt);
      this.ram = Math.min(this.maxRam, this.ram + 20 * dt);
    }

    const aim = this.controls.aim();
    this.facing = Phaser.Math.Angle.Between(this.x, this.y, aim.x, aim.y);
    this.moveDir = this.controls.move();

    if (this.dash) {
      this.dash.t -= dt;
      this.x += this.dash.vx * dt;
      this.y += this.dash.vy * dt;
      w.fx.afterimage(this.x, this.y, this.facing, PALETTE.ability);
      if (this.dash.t <= 0) {
        this.dash = null;
        w.scene.time.delayedCall(ABILITIES.phase.invulnTime * 500, () => {
          if (!this.dash) this.invulnerable = false;
        });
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

    this.abilities.handleInput((c) => this.controls.consume(c), aim);
    if (this.controls.firing()) this.abilities.tryBasic(aim);
    this.controls.flush();

    this.art.update(dt, this.facing);
    this.healthBar?.draw(this.x, this.y, this.hp / this.maxHp);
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
    this.invulnerable = false;
    this.setVisible(false);
    this.healthBar?.draw(0, 0, 0, false);
    this.world.fx.shake(0.012, 300);
    this.world.bus.emit(Ev.PLAYER_DIED, PLAYER.respawnTime);
  }

  private respawn(): void {
    this.setPosition(LAYOUT.playerSpawn.x, LAYOUT.playerSpawn.y);
    this.hp = this.maxHp;
    this.ram = this.maxRam;
    this.alive = true;
    this.slowUntil = 0;
    this.abilities.reset();
    this.setVisible(true);
    this.invulnerable = true;
    this.world.scene.time.delayedCall(1500, () => (this.invulnerable = false));
    this.world.fx.ring(this.x, this.y, 90, PALETTE.player, 600, 4);
    this.world.bus.emit(Ev.PLAYER_RESPAWNED);
  }
}
