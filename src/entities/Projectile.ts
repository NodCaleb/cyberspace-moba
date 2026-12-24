import Phaser from 'phaser';
import type { World } from '../core/World';
import type { DamageKind, Team } from '../core/types';
import type { Entity } from './Entity';

export type ProjectileStyle = 'packet' | 'spike' | 'enemy' | 'blackice' | 'tower-ally' | 'tower-enemy' | 'minion-ally' | 'minion-enemy';

export interface ProjectileOpts {
  x: number;
  y: number;
  angle: number;
  speed: number;
  range: number;
  damage: number;
  team: Team;
  source: Entity | null;
  kind: DamageKind;
  style: ProjectileStyle;
  color: number;
  radius?: number;
  byPlayer?: boolean;
  /** Hit every hostile along the path once instead of stopping at the first. */
  pierce?: boolean;
  /** Track this entity (guaranteed hit unless it dies). */
  homing?: Entity | null;
  onHit?: (target: Entity) => void;
}

const distToSegmentSq = (px: number, py: number, ax: number, ay: number, bx: number, by: number): number => {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  let t = len > 0 ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
  t = Phaser.Math.Clamp(t, 0, 1);
  const cx = ax + t * dx - px;
  const cy = ay + t * dy - py;
  return cx * cx + cy * cy;
};

/** Lightweight projectile; not an Entity (cannot be damaged). */
export class Projectile {
  alive = true;
  readonly world: World;
  readonly opts: ProjectileOpts;
  x: number;
  y: number;
  vx: number;
  vy: number;
  travelled = 0;
  private hit = new Set<Entity>();
  private visual: { update(x: number, y: number, angle: number): void; destroy(): void };

  constructor(world: World, opts: ProjectileOpts) {
    this.world = world;
    this.opts = opts;
    this.x = opts.x;
    this.y = opts.y;
    this.vx = Math.cos(opts.angle) * opts.speed;
    this.vy = Math.sin(opts.angle) * opts.speed;
    this.visual = world.fx.projectileVisual(opts.style, opts.color, opts.x, opts.y, opts.angle);
    world.addProjectile(this);
  }

  update(dt: number): void {
    const o = this.opts;
    if (o.homing) {
      if (!o.homing.targetable()) {
        o.homing = null;
      } else {
        const a = Phaser.Math.Angle.Between(this.x, this.y, o.homing.x, o.homing.y);
        this.vx = Math.cos(a) * o.speed;
        this.vy = Math.sin(a) * o.speed;
      }
    }
    const ax = this.x;
    const ay = this.y;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.travelled += o.speed * dt;
    const r = o.radius ?? 8;

    for (const e of this.world.entities) {
      if (e.team === o.team || !e.targetable() || this.hit.has(e)) continue;
      if (o.homing && e !== o.homing && !o.pierce) continue;
      const rr = r + e.radius;
      if (distToSegmentSq(e.x, e.y, ax, ay, this.x, this.y) <= rr * rr) {
        this.hit.add(e);
        this.world.damage(e, o.damage, {
          team: o.team,
          source: o.source,
          kind: o.kind,
          x: ax,
          y: ay,
          byPlayer: o.byPlayer,
        });
        o.onHit?.(e);
        this.world.fx.impact(this.x, this.y, o.color, o.style === 'spike' ? 1.4 : 0.8);
        if (!o.pierce) {
          this.destroy();
          return;
        }
      }
    }

    if (this.travelled >= o.range && !o.homing) {
      this.world.fx.impact(this.x, this.y, o.color, 0.4);
      this.destroy();
      return;
    }
    this.visual.update(this.x, this.y, Math.atan2(this.vy, this.vx));
  }

  destroy(): void {
    if (!this.alive) return;
    this.alive = false;
    this.visual.destroy();
  }
}
