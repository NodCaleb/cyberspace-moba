import Phaser from 'phaser';
import { ARENA, LAYOUT, MINIONS } from '../config/balance';
import { PALETTE } from '../config/palette';
import type { Team } from '../core/types';
import type { World } from '../core/World';
import { buildMinionArt, type EntityArt } from '../visuals/EntityArt';
import { HealthBar } from '../visuals/HealthBar';
import { Entity } from './Entity';
import { Projectile } from './Projectile';

export type MinionType = 'melee' | 'ranged';

/**
 * Lane program. Same rules for both teams: advance along the lane, engage nearest hostile
 * (programs first, then structures, then heroes), resume advancing when clear.
 */
export class Minion extends Entity {
  readonly type: MinionType;
  readonly damage: number;
  private cfg: (typeof MINIONS)['melee'] | (typeof MINIONS)['ranged'];
  private art: EntityArt;
  private cd = 0;
  private target: Entity | null = null;
  private retargetIn = 0;
  private facing: number;
  private laneOffset: number;

  constructor(world: World, x: number, y: number, team: Team, type: MinionType, scale: number) {
    const cfg = MINIONS[type];
    super(world, x, y, team, type === 'melee' ? 'minion-melee' : 'minion-ranged', Math.round(cfg.maxHp * scale), cfg.radius);
    this.cfg = cfg;
    this.type = type;
    this.damage = cfg.damage * scale;
    this.facing = team === 'ally' ? 0 : Math.PI;
    this.laneOffset = y - ARENA.laneY;
    this.art = buildMinionArt(world.scene, this, team === 'ally', type === 'ranged');
    this.healthBar = new HealthBar(world.scene, 26, this.colorHex(), -cfg.radius - 9, false);
    this.setDepth(12);
  }

  colorHex(): number {
    return this.team === 'ally' ? PALETTE.ally : PALETTE.enemy;
  }

  /** Programs first, then structures, then heroes. Shielded structures and hidden entities are ignored. */
  private score = (e: Entity, d: number): number => {
    if (!e.visible || e.isProtected()) return Infinity;
    return d + (e.isHero ? 140 : e.isStructure ? 60 : 0);
  };

  tick(dt: number): void {
    const w = this.world;
    this.cd -= dt;
    this.retargetIn -= dt;

    if (this.target && !this.target.targetable()) this.target = null;
    if (this.retargetIn <= 0 || !this.target) {
      this.retargetIn = 0.4;
      this.target = w.findTarget(this, this.cfg.aggro, this.score);
    }

    let mx = 0;
    let my = 0;
    const speed = this.cfg.speed * this.speedMult();

    if (this.target) {
      const d = this.distTo(this.target) - this.target.radius - this.radius;
      this.facing = Phaser.Math.Angle.Between(this.x, this.y, this.target.x, this.target.y);
      if (d > this.cfg.range) {
        mx = Math.cos(this.facing);
        my = Math.sin(this.facing);
      } else if (this.cd <= 0) {
        this.attack(this.target);
      }
    } else {
      const goal = this.team === 'ally' ? LAYOUT.enemyBase : LAYOUT.allyBase;
      const gy = ARENA.laneY + this.laneOffset * 0.5;
      const a = Phaser.Math.Angle.Between(this.x, this.y, goal.x, Phaser.Math.Linear(this.y, gy, 0.5));
      mx = Math.cos(a);
      my = Math.sin(a) * 0.6;
      this.facing = Phaser.Math.Angle.RotateTo(this.facing, a, dt * 6);
    }

    // Separation: push apart from every nearby program (both teams) and heroes so units never stack.
    let sx = 0;
    let sy = 0;
    for (const o of w.entities) {
      if (o === this || !o.alive || !(o.isMinion || o.isHero)) continue;
      const dx = this.x - o.x;
      const dy = this.y - o.y;
      const min = o.isMinion ? (o.team === this.team ? MINIONS.separation : this.radius + o.radius + 2) : this.radius + o.radius;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      if (d2 < 0.01) {
        // Exact overlap: deterministic nudge based on lane offset.
        sy += this.laneOffset >= 0 ? min : -min;
        continue;
      }
      const d = Math.sqrt(d2);
      const k = o.isHero ? 0.5 : 1;
      sx += (dx / d) * (min - d) * k;
      sy += (dy / d) * (min - d) * k;
    }
    const sepMax = 60;
    const sl = Math.hypot(sx, sy);
    if (sl > sepMax) {
      sx = (sx / sl) * sepMax;
      sy = (sy / sl) * sepMax;
    }

    this.x += (mx * speed + sx * 4) * dt;
    this.y += (my * speed + sy * 4) * dt;
    this.x = Phaser.Math.Clamp(this.x, ARENA.left + 10, ARENA.right - 10);
    this.y = Phaser.Math.Clamp(this.y, ARENA.top + 10, ARENA.bottom - 10);

    this.art.update(dt, this.facing);
    this.healthBar?.draw(this.x, this.y, this.hp / this.maxHp);
  }

  private attack(t: Entity): void {
    this.cd = this.cfg.interval;
    const w = this.world;
    if (this.type === 'melee') {
      w.damage(t, this.damage, { team: this.team, source: this, kind: 'minion', x: this.x, y: this.y });
      w.fx.impact(Phaser.Math.Linear(this.x, t.x, 0.6), Phaser.Math.Linear(this.y, t.y, 0.6), this.colorHex(), 0.5);
      this.x -= Math.cos(this.facing) * 3;
    } else {
      new Projectile(w, {
        x: this.x,
        y: this.y,
        angle: this.facing,
        speed: MINIONS.ranged.projectileSpeed,
        range: this.cfg.range * 1.6,
        damage: this.damage,
        team: this.team,
        source: this,
        kind: 'minion',
        style: this.team === 'ally' ? 'minion-ally' : 'minion-enemy',
        color: this.colorHex(),
        radius: 5,
        homing: t,
      });
    }
  }

  onDamaged(): void {
    this.art.hit();
  }
}
