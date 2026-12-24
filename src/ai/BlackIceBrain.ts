import Phaser from 'phaser';
import { BLACK_ICE, LAYOUT, STRUCTURES } from '../config/balance';
import type { DamageSource } from '../core/types';
import type { BlackIce } from '../entities/BlackIce';
import type { Entity } from '../entities/Entity';

export type BlackIceState = 'ADVANCE' | 'ENGAGE' | 'CHASE' | 'RETREAT' | 'RECOVER' | 'DISABLED';

/** Alive, active and visible (dead/respawning heroes are hidden). */
const valid = (e: Entity | null): e is Entity => !!e && e.targetable() && e.visible;

const towerRange = (e: Entity): number => STRUCTURES[e.kind as 'firewall' | 'base'].range;

/**
 * Cheap finite-state machine driving Black ICE.
 * - ADVANCE: escort the front friendly program; otherwise stage just outside hostile tower range.
 * - ENGAGE: target in range → specials (telegraphed) or basic attack while strafing.
 * - CHASE: target out of range → pursue (bounded by leash, tower safety and a give-up timer).
 * - RETREAT: critically damaged → run to own firewall (or base). RECOVER: regenerate there, then return.
 * - DISABLED: dead/respawning or briefly disrupted.
 * Re-targets at most every 0.25 s; all checks are linear scans of a few dozen entities.
 */
export class BlackIceBrain {
  state: BlackIceState = 'ADVANCE';
  target: Entity | null = null;
  private think = 0;
  private strafe = 1;
  private strafeT = 0;
  private disabledFor = 0;
  private disruptImmuneUntil = 0;
  private chaseT = 0;
  private retreatT = 0;
  private recoverT = 0;
  private ignore: Entity | null = null;
  private ignoreUntil = 0;

  constructor(private bi: BlackIce) {}

  /** Brief stun (e.g. EMP). Cancels any wind-up. */
  disable(seconds: number): void {
    if (!this.bi.alive) return;
    this.bi.cancelCast();
    this.disabledFor = Math.max(this.disabledFor, seconds);
    this.state = 'DISABLED';
  }

  onDamaged(src: DamageSource): void {
    const bi = this.bi;
    if (!bi.alive) return;
    const fleeing = this.state === 'RETREAT' || this.state === 'RECOVER';
    // Retaliate against the player when healthy enough and it is safe to do so.
    if (src.byPlayer && !fleeing && valid(src.source) && this.canEngage(src.source)) {
      if (bi.hp / bi.maxHp > BLACK_ICE.retreatHpFrac) this.target = src.source;
    }
    // Player abilities at close range disrupt the program (interrupts wind-ups). Short immunity avoids stun-lock.
    if (src.kind === 'ability' && src.byPlayer && this.state !== 'DISABLED' && bi.world.time >= this.disruptImmuneUntil) {
      if (Phaser.Math.Distance.Between(src.x, src.y, bi.x, bi.y) < 220) {
        this.disruptImmuneUntil = bi.world.time + BLACK_ICE.disruptImmunity;
        this.disable(BLACK_ICE.disruptStun);
      }
    }
  }

  // ---------- spatial helpers ----------

  private dir(): number {
    return this.bi.team === 'enemy' ? -1 : 1;
  }

  private home(): { x: number; y: number } {
    const w = this.bi.world;
    const fw = this.bi.team === 'enemy' ? w.enemyFirewall : w.allyFirewall;
    const base = this.bi.team === 'enemy' ? LAYOUT.enemyBase : LAYOUT.allyBase;
    const back = -this.dir();
    return fw && fw.alive ? { x: fw.x + back * 140, y: fw.y - 40 } : { x: base.x - back * 90, y: base.y - 60 };
  }

  /** Fallback point just in front of the own base. */
  private deepHome(): { x: number; y: number } {
    const base = this.bi.team === 'enemy' ? LAYOUT.enemyBase : LAYOUT.allyBase;
    return { x: base.x + this.dir() * 90, y: base.y - 60 };
  }

  /** Hostile living structure whose range covers the point. */
  private towerAt(x: number, y: number, margin = 0): Entity | null {
    for (const e of this.bi.world.entities) {
      if (!e.isStructure || e.team === this.bi.team || !e.alive) continue;
      if (Phaser.Math.Distance.Between(x, y, e.x, e.y) < towerRange(e) + margin) return e;
    }
    return null;
  }

  /** Friendly programs inside the tower's range draw its fire (towers prioritize programs). */
  private covered(tower: Entity): boolean {
    const r = towerRange(tower) - 10;
    for (const e of this.bi.world.entities) {
      if (e.team === this.bi.team && e.isMinion && e.alive && tower.distTo(e) < r) return true;
    }
    return false;
  }

  private safeAt(x: number, y: number, margin = 0): boolean {
    const t = this.towerAt(x, y, margin);
    return !t || this.covered(t);
  }

  /** Whether fighting this entity is sensible right now (no unprotected tower dives, no shielded sieges). */
  private canEngage(e: Entity): boolean {
    if (!valid(e)) return false;
    if (e === this.ignore && this.bi.world.time < this.ignoreUntil) return false;
    if (e.isStructure) return !e.isProtected() && this.covered(e);
    const tower = this.towerAt(e.x, e.y);
    if (tower && !this.covered(tower)) return e.hp / e.maxHp <= BLACK_ICE.diveHpFrac;
    return true;
  }

  private pickTarget(range: number): Entity | null {
    const bi = this.bi;
    return bi.world.findTarget(bi, range, (e, d) => {
      if (!this.canEngage(e)) return Infinity;
      if (e.isStructure) return d + 260; // siege only when nothing better is around
      const hpFrac = e.hp / e.maxHp;
      let s = d + hpFrac * 220; // prefer vulnerable targets
      if (e.kind === 'player') s -= hpFrac < 0.4 ? 260 : 80;
      return s;
    });
  }

  private dropTarget(ignoreFor = 0): void {
    if (ignoreFor > 0 && this.target) {
      this.ignore = this.target;
      this.ignoreUntil = this.bi.world.time + ignoreFor;
    }
    this.target = null;
    this.chaseT = 0;
  }

  /** Opportunistic shot (used while retreating/recovering). Never at structures. */
  private potshot(): void {
    const bi = this.bi;
    if (!bi.canAttack()) return;
    const t = bi.world.findTarget(bi, BLACK_ICE.range, (e, d) => (e.isStructure || !e.visible ? Infinity : d));
    if (t) bi.basicAttack(t);
  }

  // ---------- main loop ----------

  update(dt: number): void {
    const bi = this.bi;
    bi.updateCasting(dt);

    if (!bi.alive) {
      this.state = 'DISABLED';
      bi.respawnIn -= dt;
      if (bi.respawnIn <= 0) {
        bi.respawn();
        this.state = 'ADVANCE';
        this.disabledFor = 0;
        this.dropTarget();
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
      this.retreatT = 0;
      bi.cancelCast();
      this.dropTarget();
    }

    if (this.state === 'RETREAT') {
      const h = this.home();
      bi.moveToward(h.x, h.y, dt, 1.1);
      this.potshot();
      this.retreatT += dt;
      if (Phaser.Math.Distance.Between(bi.x, bi.y, h.x, h.y) < 24 || this.retreatT > BLACK_ICE.retreatTimeout) {
        this.state = 'RECOVER';
        this.recoverT = 0;
      }
      return;
    }

    if (this.state === 'RECOVER') {
      const frac0 = bi.hp / bi.maxHp;
      const harassed = bi.world.time - bi.lastDamagedAt < 1.5;
      // Harassed while weak: fall back to the base (deeper under cover); otherwise hold at home.
      const h = harassed && frac0 < BLACK_ICE.recoverFightFrac ? this.deepHome() : this.home();
      if (Phaser.Math.Distance.Between(bi.x, bi.y, h.x, h.y) > 30) bi.moveToward(h.x, h.y, dt, 0.9);
      bi.hp = Math.min(bi.maxHp, bi.hp + BLACK_ICE.recoverRegen * dt);
      this.potshot();
      const frac = bi.hp / bi.maxHp;
      // Being sniped while recovering: fight back once healthy enough instead of soaking damage forever.
      this.recoverT += dt;
      const timedOut = this.recoverT > BLACK_ICE.recoverTimeout && frac > BLACK_ICE.retreatHpFrac + 0.1;
      if (frac >= BLACK_ICE.recoverHpFrac || (harassed && frac >= BLACK_ICE.recoverFightFrac) || timedOut) this.state = 'ADVANCE';
      return;
    }

    // Committed wind-up: stand still, keep the label meaningful.
    if (bi.isCasting) {
      this.state = 'ENGAGE';
      return;
    }

    this.selectTarget(dt);
    const t = this.target;
    if (!t) {
      this.state = 'ADVANCE';
      this.advance(dt);
      return;
    }

    const d = bi.distTo(t) - t.radius;
    if (d > BLACK_ICE.range) {
      this.chaseT += dt;
      if (this.chaseT > BLACK_ICE.chaseGiveUp) {
        this.dropTarget(2);
        this.state = 'ADVANCE';
        this.advance(dt);
        return;
      }
      // Step toward the target but never into an uncovered tower (unless finishing a weak target).
      const a = Phaser.Math.Angle.Between(bi.x, bi.y, t.x, t.y);
      const nx = bi.x + Math.cos(a) * 30;
      const ny = bi.y + Math.sin(a) * 30;
      if (!this.safeAt(nx, ny) && t.hp / t.maxHp > BLACK_ICE.diveHpFrac && !t.isStructure) {
        this.dropTarget(1.5);
        this.state = 'ADVANCE';
        this.advance(dt);
        return;
      }
      this.state = 'CHASE';
      bi.moveToward(t.x, t.y, dt);
      return;
    }

    this.chaseT = 0;
    this.state = 'ENGAGE';
    bi.facing = Phaser.Math.Angle.Between(bi.x, bi.y, t.x, t.y);
    if (this.trySpecial(t, d)) return;
    if (bi.canAttack()) bi.basicAttack(t);
    this.strafeAround(t, d, dt);
  }

  private selectTarget(dt: number): void {
    const bi = this.bi;
    if (this.target && !this.canEngage(this.target)) this.dropTarget();
    this.think -= dt;
    if (this.think > 0 && this.target) return;
    this.think = 0.25;
    const cand = this.pickTarget(BLACK_ICE.aggroRange);
    const cur = this.target;
    // Sticky on the player while within leash; otherwise take the best candidate.
    if (cur && cur.kind === 'player' && bi.distTo(cur) < BLACK_ICE.leashRange) return;
    if (cand) {
      if (cand !== cur) this.chaseT = 0;
      this.target = cand;
    } else if (cur && bi.distTo(cur) > BLACK_ICE.leashRange) {
      this.dropTarget();
    }
  }

  private trySpecial(t: Entity, d: number): boolean {
    const bi = this.bi;
    const close = bi.world.hostilesInRadius(bi.team, bi.x, bi.y, BLACK_ICE.nova.radius * 0.85).filter((e) => !e.isStructure && valid(e));
    const playerClose = close.some((e) => e.kind === 'player' && !e.invulnerable);
    if (bi.novaCd <= 0 && (playerClose || close.length >= 3)) {
      bi.castNova();
      return true;
    }
    const lanceable = (t.kind === 'player' && !t.invulnerable) || (t.isMinion && this.lineCount(t) >= 2);
    if (bi.lanceCd <= 0 && lanceable && d < BLACK_ICE.lance.range * 0.85) {
      bi.castLance(t);
      return true;
    }
    return false;
  }

  /** Hostile programs/heroes that a lance aimed at t would hit. */
  private lineCount(t: Entity): number {
    const bi = this.bi;
    const cfg = BLACK_ICE.lance;
    const a = Phaser.Math.Angle.Between(bi.x, bi.y, t.x, t.y);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    let n = 0;
    for (const e of bi.world.entities) {
      if (e.team === bi.team || e.isStructure || !valid(e)) continue;
      const dx = e.x - bi.x;
      const dy = e.y - bi.y;
      const along = dx * ca + dy * sa;
      if (along < 0 || along > cfg.range) continue;
      if (Math.abs(-dx * sa + dy * ca) <= cfg.width / 2 + e.radius) n++;
    }
    return n;
  }

  /** Orbit at a comfortable distance; never step into an uncovered tower. */
  private strafeAround(t: Entity, d: number, dt: number): void {
    const bi = this.bi;
    this.strafeT -= dt;
    if (this.strafeT <= 0) {
      this.strafeT = Phaser.Math.FloatBetween(0.6, 1.4);
      this.strafe = -this.strafe;
    }
    const a = Phaser.Math.Angle.Between(t.x, t.y, bi.x, bi.y) + this.strafe * 0.6;
    const keep = Phaser.Math.Clamp(d, 160, BLACK_ICE.range * 0.8);
    const tx = t.x + Math.cos(a) * keep;
    const ty = t.y + Math.sin(a) * keep;
    if (this.safeAt(tx, ty) || t.isStructure) bi.moveToward(tx, ty, dt, 0.55);
    else if (!this.safeAt(bi.x, bi.y)) this.stepOutOfTowers(dt);
  }

  private stepOutOfTowers(dt: number): void {
    const bi = this.bi;
    const tw = this.towerAt(bi.x, bi.y, 30);
    if (!tw) return;
    const a = Phaser.Math.Angle.Between(tw.x, tw.y, bi.x, bi.y);
    bi.moveToward(tw.x + Math.cos(a) * (towerRange(tw) + 60), tw.y + Math.sin(a) * (towerRange(tw) + 60), dt);
  }

  private advance(dt: number): void {
    const bi = this.bi;
    const dir = this.dir();
    // Escort the most advanced friendly program.
    let front: Entity | null = null;
    for (const e of bi.world.entities) {
      if (e.team !== bi.team || !e.isMinion || !e.alive) continue;
      if (!front || e.x * dir > front.x * dir) front = e;
    }
    let gx: number;
    let gy: number;
    if (front && (front.x - bi.x) * dir > -250) {
      gx = front.x - dir * 70;
      gy = front.y - 40;
    } else if (front) {
      // Fresh wave still far behind: hold position (no walking back) and let it catch up.
      gx = bi.x;
      gy = bi.y;
    } else {
      // No escort at all: stage at the edge of the nearest hostile tower range.
      gx = this.stagingX();
      gy = LAYOUT.allyBase.y - 40;
    }
    if (!this.safeAt(gx, gy, 20)) {
      const tw = this.towerAt(gx, gy, 20)!;
      gx = tw.x - dir * (towerRange(tw) + 50);
    }
    if (!this.safeAt(bi.x, bi.y, 10)) {
      this.stepOutOfTowers(dt);
      return;
    }
    if (Phaser.Math.Distance.Between(bi.x, bi.y, gx, gy) > 8) bi.moveToward(gx, gy, dt, 0.85);
  }

  private stagingX(): number {
    const bi = this.bi;
    const dir = this.dir();
    let best: number | null = null;
    for (const e of bi.world.entities) {
      if (!e.isStructure || e.team === bi.team || !e.alive) continue;
      const edge = e.x - dir * (towerRange(e) + 70);
      if (best === null || edge * dir < best * dir) best = edge;
    }
    return best ?? (dir < 0 ? LAYOUT.allyBase.x + 200 : LAYOUT.enemyBase.x - 200);
  }
}
