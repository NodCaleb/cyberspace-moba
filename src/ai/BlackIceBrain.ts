import Phaser from 'phaser';
import { BLACK_ICE, LAYOUT } from '../config/balance';
import type { DamageSource } from '../core/types';
import type { BlackIce } from '../entities/BlackIce';
import type { Entity } from '../entities/Entity';

export type BlackIceState = 'ADVANCE' | 'ENGAGE' | 'CHASE' | 'RETREAT' | 'RECOVER' | 'DISABLED';

/** Cheap finite-state machine driving Black ICE. */
export class BlackIceBrain {
  state: BlackIceState = 'ADVANCE';
  private target: Entity | null = null;
  private think = 0;
  private strafe = 1;
  private strafeT = 0;
  private disabledFor = 0;

  constructor(private bi: BlackIce) {}

  /** Brief stun (e.g. EMP). */
  disable(seconds: number): void {
    if (!this.bi.alive) return;
    this.bi.cancelCast();
    this.disabledFor = Math.max(this.disabledFor, seconds);
    this.state = 'DISABLED';
  }

  onDamaged(src: DamageSource): void {
    // Retaliate against the player when hit by them and healthy enough.
    if (src.byPlayer && src.source && this.state !== 'RETREAT' && this.state !== 'RECOVER') {
      if (this.bi.hp / this.bi.maxHp > BLACK_ICE.retreatHpFrac) this.target = src.source;
    }
    if (src.kind === 'ability' && src.byPlayer && this.state !== 'DISABLED') {
      // EMP and spike briefly disrupt the program.
      if (src.source && Phaser.Math.Distance.Between(src.x, src.y, this.bi.x, this.bi.y) < 200) this.disable(0.35);
    }
  }

  private home(): { x: number; y: number } {
    const fw = this.bi.world.enemyFirewall;
    return fw && fw.alive ? { x: fw.x + 60, y: fw.y - 50 } : { x: LAYOUT.enemyBase.x - 80, y: LAYOUT.enemyBase.y - 60 };
  }

  private pickTarget(range: number): Entity | null {
    const bi = this.bi;
    const w = bi.world;
    return w.findTarget(bi, range, (e, d) => {
      if (e.isStructure) {
        // Only siege structures when friendly programs tank, or nothing else around.
        return d + 600;
      }
      const hpFrac = e.hp / e.maxHp;
      let s = d + hpFrac * 220;
      if (e.kind === 'player') s -= hpFrac < 0.5 ? 180 : 60;
      // Avoid diving under hostile towers unless the target is nearly dead.
      if (bi.inHostileTowerRange(e.x, e.y) && hpFrac > 0.25) s += 500;
      return s;
    });
  }

  update(dt: number): void {
    const bi = this.bi;
    const w = bi.world;
    bi.updateCasting(dt);

    if (!bi.alive) {
      this.state = 'DISABLED';
      bi.respawnIn -= dt;
      if (bi.respawnIn <= 0) {
        bi.respawn();
        this.state = 'ADVANCE';
        this.target = null;
      }
      return;
    }

    if (this.state === 'DISABLED') {
      this.disabledFor -= dt;
      if (this.disabledFor <= 0) this.state = 'ADVANCE';
      return;
    }

    const hpFrac = bi.hp / bi.maxHp;
    if (hpFrac < BLACK_ICE.retreatHpFrac && this.state !== 'RETREAT' && this.state !== 'RECOVER') {
      this.state = 'RETREAT';
      bi.cancelCast();
      this.target = null;
    }

    if (this.state === 'RETREAT') {
      const h = this.home();
      bi.moveToward(h.x, h.y, dt, 1.1);
      if (bi.canAttack()) {
        const t = w.findTarget(bi, BLACK_ICE.range);
        if (t && !t.isStructure) bi.basicAttack(t);
      }
      if (Phaser.Math.Distance.Between(bi.x, bi.y, h.x, h.y) < 20) this.state = 'RECOVER';
      return;
    }

    if (this.state === 'RECOVER') {
      bi.hp = Math.min(bi.maxHp, bi.hp + BLACK_ICE.recoverRegen * dt);
      if (bi.canAttack()) {
        const t = w.findTarget(bi, BLACK_ICE.range);
        if (t) bi.basicAttack(t);
      }
      if (bi.hp / bi.maxHp >= BLACK_ICE.recoverHpFrac) this.state = 'ADVANCE';
      return;
    }

    this.think -= dt;
    if (this.think <= 0 || !this.target || !this.target.targetable()) {
      this.think = 0.3;
      const t = this.pickTarget(BLACK_ICE.aggroRange);
      if (t && !(this.target && this.target.targetable() && this.target.kind === 'player' && bi.distTo(this.target) < BLACK_ICE.leashRange)) {
        this.target = t;
      } else if (!t && this.target && (!this.target.targetable() || bi.distTo(this.target) > BLACK_ICE.leashRange)) {
        this.target = null;
      }
      if (this.target && !this.target.targetable()) this.target = null;
    }

    const t = this.target;
    if (!t) {
      this.state = 'ADVANCE';
      this.advance(dt);
      return;
    }

    const d = bi.distTo(t) - t.radius;
    if (d > BLACK_ICE.range) {
      // Do not chase into a hostile tower unless the target is weak.
      if (bi.inHostileTowerRange(t.x, t.y) && t.hp / t.maxHp > 0.25 && !t.isStructure) {
        this.target = null;
        this.state = 'ADVANCE';
        this.advance(dt);
        return;
      }
      this.state = 'CHASE';
      bi.moveToward(t.x, t.y, dt);
      return;
    }

    this.state = 'ENGAGE';
    // Specials: lance at heroes/clusters, nova when enemies are close.
    if (bi.casting <= 0) {
      const close = w.hostilesInRadius(bi.team, bi.x, bi.y, BLACK_ICE.nova.radius * 0.9).filter((e) => !e.isStructure);
      if (bi.novaCd <= 0 && (close.length >= 3 || close.some((e) => e.kind === 'player'))) {
        bi.castNova();
        return;
      }
      if (bi.lanceCd <= 0 && (t.kind === 'player' || t.isMinion) && d < BLACK_ICE.lance.range * 0.85) {
        bi.castLance(t);
        return;
      }
    }
    if (bi.canAttack()) bi.basicAttack(t);
    // Strafe around the target to look alive and dodge.
    this.strafeT -= dt;
    if (this.strafeT <= 0) {
      this.strafeT = Phaser.Math.FloatBetween(0.6, 1.4);
      this.strafe = -this.strafe;
    }
    const a = Phaser.Math.Angle.Between(t.x, t.y, bi.x, bi.y) + this.strafe * 0.6;
    const keep = Math.min(BLACK_ICE.range * 0.8, Math.max(140, d));
    const tx = t.x + Math.cos(a) * keep;
    const ty = t.y + Math.sin(a) * keep;
    if (!bi.inHostileTowerRange(tx, ty) || t.isStructure) bi.moveToward(tx, ty, dt, 0.55);
    bi.facing = Phaser.Math.Angle.Between(bi.x, bi.y, t.x, t.y);
  }

  private advance(dt: number): void {
    const bi = this.bi;
    const w = bi.world;
    // Follow the most advanced friendly program; otherwise hold near home.
    let front: Entity | null = null;
    for (const e of w.entities) {
      if (e.team !== bi.team || !e.isMinion || !e.alive) continue;
      if (!front || e.x < front.x) front = e;
    }
    let gx: number;
    let gy: number;
    if (front) {
      gx = front.x + 70;
      gy = front.y - 40;
    } else {
      const h = this.home();
      gx = h.x - 120;
      gy = h.y + 20;
    }
    if (bi.inHostileTowerRange(gx, gy, 20) && !(front && bi.inHostileTowerRange(front.x, front.y))) {
      // Hold position outside hostile tower range.
      return;
    }
    bi.moveToward(gx, gy, dt, 0.8);
  }
}
