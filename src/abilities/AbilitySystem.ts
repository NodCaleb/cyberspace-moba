import Phaser from 'phaser';
import { ABILITIES, PLAYER } from '../config/balance';
import { PALETTE } from '../config/palette';
import { Ev } from '../core/events';
import type { AbilityId, AbilityState } from '../core/types';
import { Projectile } from '../entities/Projectile';
import { lanceFlash, muzzleFlash, overloadMark, shockwave } from './AbilityFx';
import type { Player } from '../entities/Player';

interface AbilityDef {
  id: AbilityId;
  key: string;
  code: string;
  name: string;
  cooldown: number;
  ram: number;
  unlockLevel: number;
  cast(p: Player, aim: { x: number; y: number }): boolean;
}

const castDataSpike = (p: Player, aim: { x: number; y: number }): boolean => {
  const cfg = ABILITIES.dataSpike;
  const a = Phaser.Math.Angle.Between(p.x, p.y, aim.x, aim.y);
  new Projectile(p.world, {
    x: p.x + Math.cos(a) * 20,
    y: p.y + Math.sin(a) * 20,
    angle: a,
    speed: cfg.speed,
    range: cfg.range,
    damage: cfg.damage * p.abilityMult(),
    team: p.team,
    source: p,
    kind: 'ability',
    style: 'spike',
    color: PALETTE.player,
    radius: cfg.width / 2,
    pierce: true,
    byPlayer: true,
  });
  lanceFlash(p.world.scene, p.x + Math.cos(a) * 20, p.y + Math.sin(a) * 20, a, cfg.range, cfg.width, PALETTE.player);
  muzzleFlash(p.world.scene, p.x + Math.cos(a) * 22, p.y + Math.sin(a) * 22, a, 0xffffff);
  p.world.fx.ring(p.x, p.y, 40, PALETTE.player, 200);
  p.world.fx.shake(0.004, 90);
  return true;
};

const castEmp = (p: Player): boolean => {
  const cfg = ABILITIES.emp;
  const w = p.world;
  shockwave(w.scene, p.x, p.y, cfg.radius, PALETTE.ability);
  w.fx.ring(p.x, p.y, cfg.radius, PALETTE.ability, 420, 5);
  w.fx.shake(0.005, 140);
  for (const e of w.hostilesInRadius(p.team, p.x, p.y, cfg.radius)) {
    w.damage(e, cfg.damage * p.abilityMult(), { team: p.team, source: p, kind: 'ability', x: p.x, y: p.y, byPlayer: true });
    if (e.alive && !e.isStructure) {
      e.applySlow(cfg.slowDuration, cfg.slowFactor);
      w.fx.lightning(p.x, p.y, e.x, e.y, PALETTE.ability);
    }
  }
  return true;
};

const castPhase = (p: Player): boolean => p.startDash();

const castOverload = (p: Player, aim: { x: number; y: number }): boolean => {
  const cfg = ABILITIES.overload;
  const w = p.world;
  const d = Phaser.Math.Distance.Between(p.x, p.y, aim.x, aim.y);
  const a = Phaser.Math.Angle.Between(p.x, p.y, aim.x, aim.y);
  const r = Math.min(d, cfg.castRange);
  const cx = p.x + Math.cos(a) * r;
  const cy = p.y + Math.sin(a) * r;
  const ticks = 8;
  const perTick = (cfg.damage * p.abilityMult()) / ticks;
  const zone = w.fx.stormZone(cx, cy, cfg.radius, cfg.duration);
  overloadMark(w.scene, cx, cy, cfg.radius, PALETTE.ability);
  w.fx.lightning(p.x, p.y, cx, cy, PALETTE.ability);
  w.fx.shake(0.008, 250);
  w.scene.time.addEvent({
    delay: (cfg.duration * 1000) / ticks,
    repeat: ticks - 1,
    callback: () => {
      if (w.ended) return;
      for (const e of w.hostilesInRadius(p.team, cx, cy, cfg.radius)) {
        w.damage(e, perTick, { team: p.team, source: p, kind: 'ability', x: cx, y: cy, byPlayer: true });
        w.fx.lightning(cx + Phaser.Math.Between(-40, 40), cy - cfg.radius, e.x, e.y, PALETTE.ability);
      }
      zone.pulse();
    },
  });
  return true;
};

export const ABILITY_DEFS: AbilityDef[] = [
  { id: 'dataSpike', key: 'Q', code: 'KeyQ', name: 'DATA SPIKE', cooldown: ABILITIES.dataSpike.cooldown, ram: ABILITIES.dataSpike.ram, unlockLevel: 1, cast: castDataSpike },
  { id: 'emp', key: 'E', code: 'KeyE', name: 'EMP PULSE', cooldown: ABILITIES.emp.cooldown, ram: ABILITIES.emp.ram, unlockLevel: 1, cast: castEmp },
  { id: 'phase', key: 'SPACE', code: 'Space', name: 'PHASE SHIFT', cooldown: ABILITIES.phase.cooldown, ram: ABILITIES.phase.ram, unlockLevel: 1, cast: castPhase },
  { id: 'overload', key: 'R', code: 'KeyR', name: 'SYSTEM OVERLOAD', cooldown: ABILITIES.overload.cooldown, ram: ABILITIES.overload.ram, unlockLevel: ABILITIES.overload.unlockLevel, cast: castOverload },
];

/** Cooldowns, RAM spending and casting of the player's abilities. */
export class AbilitySystem {
  private remaining: Record<AbilityId, number> = { dataSpike: 0, emp: 0, phase: 0, overload: 0 };
  private basicCd = 0;

  constructor(private player: Player) {}

  update(dt: number): void {
    for (const k of Object.keys(this.remaining) as AbilityId[]) {
      this.remaining[k] = Math.max(0, this.remaining[k] - dt);
    }
    this.basicCd = Math.max(0, this.basicCd - dt);
  }

  /** Handle key presses; called by Player each frame. */
  handleInput(consume: (code: string) => boolean, aim: { x: number; y: number }): void {
    for (const def of ABILITY_DEFS) {
      if (consume(def.code)) this.tryCast(def, aim);
    }
  }

  tryBasic(aim: { x: number; y: number }): void {
    if (this.basicCd > 0) return;
    const p = this.player;
    this.basicCd = PLAYER.basicInterval;
    const a = Phaser.Math.Angle.Between(p.x, p.y, aim.x, aim.y);
    new Projectile(p.world, {
      x: p.x + Math.cos(a) * 22,
      y: p.y + Math.sin(a) * 22,
      angle: a,
      speed: PLAYER.basicSpeed,
      range: PLAYER.basicRange,
      damage: p.basicDamage(),
      team: p.team,
      source: p,
      kind: 'basic',
      style: 'packet',
      color: PALETTE.player,
      radius: 7,
      byPlayer: true,
    });
    muzzleFlash(p.world.scene, p.x + Math.cos(a) * 24, p.y + Math.sin(a) * 24, a, PALETTE.player);
    p.recoil(a);
  }

  private tryCast(def: AbilityDef, aim: { x: number; y: number }): void {
    const p = this.player;
    const w = p.world;
    if (p.level < def.unlockLevel) {
      w.bus.emit(Ev.ABILITY_FAILED, `${def.name} LOCKED — REACH LEVEL ${def.unlockLevel}`);
      return;
    }
    if (this.remaining[def.id] > 0) {
      w.bus.emit(Ev.ABILITY_FAILED, `${def.name} RECOMPILING`);
      return;
    }
    if (p.ram < def.ram) {
      w.bus.emit(Ev.ABILITY_FAILED, 'INSUFFICIENT RAM');
      return;
    }
    if (!def.cast(p, aim)) return;
    p.ram -= def.ram;
    this.remaining[def.id] = def.cooldown;
    w.bus.emit(Ev.ABILITY_CAST, def.id);
  }

  reset(): void {
    for (const k of Object.keys(this.remaining) as AbilityId[]) this.remaining[k] = 0;
  }

  states(): AbilityState[] {
    const p = this.player;
    return ABILITY_DEFS.map((d) => ({
      id: d.id,
      key: d.key,
      name: d.name,
      cooldown: d.cooldown,
      remaining: this.remaining[d.id],
      ramCost: d.ram,
      locked: p.level < d.unlockLevel,
      affordable: p.ram >= d.ram,
    }));
  }
}
