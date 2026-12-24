import { STRUCTURES } from '../config/balance';
import { PALETTE } from '../config/palette';
import type { DamageSource, Team } from '../core/types';
import type { World } from '../core/World';
import { buildStructureArt } from '../visuals/EntityArt';
import { HealthBar } from '../visuals/HealthBar';
import { Entity } from './Entity';
import { Projectile } from './Projectile';

type StructureType = 'firewall' | 'base';

/** Firewall node or base (gateway/mainframe). Auto-attacks; prioritizes programs over heroes. */
export class Structure extends Entity {
  readonly type: StructureType;
  /** Firewall that must fall before this base can be damaged. */
  guardian: Entity | null = null;
  private cd = 0.5;
  private art: ReturnType<typeof buildStructureArt>;
  private rangeRing: Phaser.GameObjects.Graphics;
  private target: Entity | null = null;

  constructor(world: World, x: number, y: number, team: Team, type: StructureType) {
    const cfg = STRUCTURES[type];
    super(world, x, y, team, type, cfg.maxHp, cfg.radius);
    this.type = type;
    this.art = buildStructureArt(world.scene, this, team === 'ally', type, cfg.radius);
    const label = type === 'base' ? (team === 'ally' ? 'ACCESS GATEWAY' : 'CORPORATE MAINFRAME') : 'FIREWALL NODE';
    this.healthBar = new HealthBar(world.scene, type === 'base' ? 120 : 90, this.colorHex(), -cfg.radius - 22, true, label);
    this.rangeRing = world.scene.add.graphics().setDepth(5);
    this.rangeRing.lineStyle(1, this.colorHex(), 0.22);
    this.rangeRing.strokeCircle(x, y, cfg.range);
    this.rangeRing.fillStyle(this.colorHex(), 0.025);
    this.rangeRing.fillCircle(x, y, cfg.range);
    this.setDepth(15);
  }

  colorHex(): number {
    return this.team === 'ally' ? PALETTE.ally : PALETTE.enemy;
  }

  isProtected(): boolean {
    return !!this.guardian && this.guardian.alive;
  }

  tick(dt: number): void {
    const cfg = STRUCTURES[this.type];
    const shielded = this.isProtected();
    this.art.setShield(shielded);
    this.healthBar?.setShield(shielded);
    this.art.update(dt, 0);
    this.healthBar?.draw(this.x, this.y, this.hp / this.maxHp);

    this.cd -= dt;
    if (this.target && (!this.target.targetable() || this.distTo(this.target) - this.target.radius > cfg.range)) {
      this.target = null;
    }
    // Retarget each shot so programs are always preferred over heroes.
    if (this.cd > 0) return;
    this.target = this.world.findTarget(this, cfg.range, (e, d) => (!e.visible ? Infinity : d + (e.isHero ? 10000 : 0)));
    if (!this.target) return;
    this.cd = cfg.interval;
    new Projectile(this.world, {
      x: this.x,
      y: this.y - 6,
      angle: Math.atan2(this.target.y - this.y, this.target.x - this.x),
      speed: cfg.projectileSpeed,
      range: cfg.range * 1.5,
      damage: cfg.damage,
      team: this.team,
      source: this,
      kind: 'structure',
      style: this.team === 'ally' ? 'tower-ally' : 'tower-enemy',
      color: this.colorHex(),
      radius: 9,
      homing: this.target,
    });
    this.world.fx.lightning(this.x, this.y, this.x + (this.target.x - this.x) * 0.15, this.y + (this.target.y - this.y) * 0.15, this.colorHex());
  }

  onDamaged(): void {
    this.art.hit();
  }

  onKilled(src: DamageSource): void {
    super.onKilled(src);
    this.world.fx.fragment(this.x, this.y, 0xffffff, this.radius * 1.5);
    this.world.fx.flash(this.colorHex(), 200);
    this.rangeRing.destroy();
  }

  destroy(fromScene?: boolean): void {
    this.rangeRing?.destroy();
    super.destroy(fromScene);
  }
}
