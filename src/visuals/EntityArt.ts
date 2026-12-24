import Phaser from 'phaser';
import { PALETTE } from '../config/palette';

/** Animated procedural art attached to an entity container. */
export interface EntityArt {
  update(dt: number, facing: number): void;
  /** Brief white flash when damaged. */
  hit(): void;
}

type Pt = [number, number];

const glowImg = (scene: Phaser.Scene, color: number, scale: number, alpha = 0.8) =>
  scene.add.image(0, 0, 'glow').setTint(color).setBlendMode('ADD').setScale(scale).setAlpha(alpha);

/** Filled shape with layered neon outline (wide soft stroke + crisp stroke). */
const neonPoly = (g: Phaser.GameObjects.Graphics, pts: Pt[], color: number, fillAlpha = 0.18, line = 2) => {
  const points = pts.map(([x, y]) => new Phaser.Math.Vector2(x, y));
  g.fillStyle(color, fillAlpha);
  g.fillPoints(points, true);
  g.lineStyle(line * 4, color, 0.14);
  g.strokePoints(points, true);
  g.lineStyle(line, color, 1);
  g.strokePoints(points, true);
};

const regular = (sides: number, r: number, rot = 0): Pt[] =>
  Array.from({ length: sides }, (_, i) => {
    const a = rot + (i * Math.PI * 2) / sides;
    return [Math.cos(a) * r, Math.sin(a) * r] as Pt;
  });

const arcSegments = (g: Phaser.GameObjects.Graphics, r: number, n: number, fill: number, color: number, alpha: number, width = 1.5) => {
  g.lineStyle(width, color, alpha);
  const step = (Math.PI * 2) / n;
  for (let i = 0; i < n; i++) {
    g.beginPath();
    g.arc(0, 0, r, i * step, i * step + step * fill);
    g.strokePath();
  }
};

const flasher = (scene: Phaser.Scene, targets: Phaser.GameObjects.Components.AlphaSingle[]) => {
  let tween: Phaser.Tweens.Tween | null = null;
  return () => {
    tween?.stop();
    for (const t of targets) t.setAlpha(1);
    tween = scene.tweens.add({ targets, alpha: { from: 0.3, to: 1 }, duration: 120 });
  };
};

/** Netrunner avatar: cyan arrowhead with energy core, orbiting HUD ring and thruster glow. */
export function buildPlayerArt(scene: Phaser.Scene, c: Phaser.GameObjects.Container): EntityArt {
  const color = PALETTE.player;
  const aura = glowImg(scene, color, 1.5, 0.5);
  const thruster = glowImg(scene, color, 0.55, 0.7);
  const ring = scene.add.graphics();
  arcSegments(ring, 30, 3, 0.38, color, 0.65);
  ring.lineStyle(1, color, 0.18);
  ring.strokeCircle(0, 0, 34);
  const body = scene.add.graphics();
  neonPoly(body, [[26, 0], [-12, -17], [-5, -5], [-5, 5], [-12, 17]], color, 0.22);
  body.lineStyle(1, 0xffffff, 0.55);
  body.lineBetween(-5, 0, 20, 0);
  body.lineStyle(1, color, 0.6);
  body.lineBetween(-8, -10, 8, -5);
  body.lineBetween(-8, 10, 8, 5);
  const coreGlow = glowImg(scene, color, 0.6, 0.9);
  const core = scene.add.image(0, 0, 'core').setTint(0xffffff).setBlendMode('ADD').setScale(0.8);
  c.add([aura, thruster, ring, body, coreGlow, core]);
  let t = 0;
  return {
    update(dt, facing) {
      t += dt;
      body.setRotation(facing);
      thruster.setPosition(-Math.cos(facing) * 14, -Math.sin(facing) * 14).setAlpha(0.45 + Math.random() * 0.3);
      ring.rotation += dt * 1.8;
      const pulse = Math.sin(t * 8);
      core.setScale(0.7 + pulse * 0.12);
      coreGlow.setScale(0.55 + pulse * 0.08);
      aura.setAlpha(0.42 + Math.sin(t * 4) * 0.08);
    },
    hit: flasher(scene, [body, ring]),
  };
}

/** Black ICE: angular crimson hunter, counter-rotating armour blades, segmented halo and pulsing core. */
export function buildBlackIceArt(scene: Phaser.Scene, c: Phaser.GameObjects.Container): EntityArt {
  const color = PALETTE.blackIce;
  const aura = glowImg(scene, color, 1.9, 0.55);
  const halo = scene.add.graphics();
  arcSegments(halo, 44, 12, 0.55, color, 0.55, 2);
  const armor = scene.add.graphics();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const p = (r: number, off: number): Pt => [Math.cos(a + off) * r, Math.sin(a + off) * r];
    neonPoly(armor, [p(38, 0), p(26, 0.32), p(19, 0), p(26, -0.32)], PALETTE.enemy, 0.3);
  }
  const body = scene.add.graphics();
  neonPoly(body, [[28, 0], [8, -12], [2, -20], [-16, -12], [-9, 0], [-16, 12], [2, 20], [8, 12]], color, 0.3);
  body.lineStyle(1, 0xffffff, 0.5);
  body.lineBetween(-9, 0, 22, 0);
  const coreGlow = glowImg(scene, color, 0.9, 1);
  const core = scene.add.image(0, 0, 'core').setTint(0xff9cc4).setBlendMode('ADD').setScale(1.1);
  c.add([aura, halo, armor, body, coreGlow, core]);
  let t = 0;
  return {
    update(dt, facing) {
      t += dt;
      armor.rotation -= dt * 1.4;
      halo.rotation += dt * 0.7;
      body.setRotation(facing);
      const beat = Math.pow(Math.max(0, Math.sin(t * 5)), 3);
      core.setScale(0.95 + beat * 0.4);
      coreGlow.setScale(0.8 + beat * 0.35);
      aura.setAlpha(0.45 + beat * 0.2);
    },
    hit: flasher(scene, [body, armor, halo]),
  };
}

/** Allied Daemons (green, rounded hex chevrons) vs enemy ICE Sentinels (red, blocky spiked). */
export function buildMinionArt(scene: Phaser.Scene, c: Phaser.GameObjects.Container, ally: boolean, ranged: boolean): EntityArt {
  const color = ally ? PALETTE.ally : PALETTE.enemy;
  const aura = glowImg(scene, color, ranged ? 0.7 : 0.8, 0.35);
  const body = scene.add.graphics();
  let spinner: Phaser.GameObjects.Graphics | null = null;
  if (ally && ranged) {
    // Daemon caster: diamond with emitter nose.
    neonPoly(body, [[14, 0], [0, -10], [-10, 0], [0, 10]], color, 0.25);
    body.fillStyle(0xffffff, 0.9);
    body.fillCircle(7, 0, 2.5);
  } else if (ally) {
    // Daemon: hexagonal chevron with eye slit.
    neonPoly(body, [[14, 0], [6, -11], [-8, -11], [-4, 0], [-8, 11], [6, 11]], color, 0.25);
    body.lineStyle(2, 0xffffff, 0.8);
    body.lineBetween(4, -4, 4, 4);
  } else if (ranged) {
    // Sentinel turret: triangle with rotating inner square.
    neonPoly(body, [[15, 0], [-10, -12], [-10, 12]], color, 0.25);
    spinner = scene.add.graphics();
    spinner.lineStyle(1.5, 0xffffff, 0.8);
    spinner.strokeRect(-3.5, -3.5, 7, 7);
  } else {
    // Sentinel block: armoured square with forward spikes.
    neonPoly(body, [[12, -12], [-11, -12], [-11, 12], [12, 12]], color, 0.25);
    body.fillStyle(color, 1);
    body.fillTriangle(12, -10, 19, -6, 12, -2);
    body.fillTriangle(12, 2, 19, 6, 12, 10);
    body.lineStyle(1, 0xffffff, 0.6);
    body.strokeRect(-5, -5, 10, 10);
  }
  c.add(spinner ? [aura, body, spinner] : [aura, body]);
  let t = Math.random() * 10;
  return {
    update(dt, facing) {
      t += dt;
      body.setRotation(facing);
      if (spinner) spinner.rotation += dt * 4;
      aura.setAlpha(0.28 + Math.sin(t * 5) * 0.08);
    },
    hit: flasher(scene, [body]),
  };
}

/** Firewall nodes (hex pylons with barrier bars) and bases (gateway / spiked mainframe with orbiting satellites). */
export function buildStructureArt(
  scene: Phaser.Scene,
  c: Phaser.GameObjects.Container,
  ally: boolean,
  type: 'firewall' | 'base',
  radius: number,
): EntityArt & { setShield(on: boolean): void } {
  const color = ally ? PALETTE.ally : PALETTE.enemy;
  const isBase = type === 'base';
  const sides = isBase ? 8 : 6;
  const aura = glowImg(scene, color, radius / 17, 0.42);

  const outer = scene.add.graphics();
  neonPoly(outer, regular(sides, radius), color, 0.12);
  arcSegments(outer, radius * 0.78, sides * 2, 0.6, color, 0.45, 1);
  if (isBase && !ally) {
    // Mainframe: aggressive outward spikes.
    for (const [x, y] of regular(8, radius, Math.PI / 8)) {
      const a = Math.atan2(y, x);
      const s = 0.12;
      outer.fillStyle(color, 0.9);
      outer.fillTriangle(
        Math.cos(a - s) * radius * 0.95, Math.sin(a - s) * radius * 0.95,
        Math.cos(a) * (radius + 14), Math.sin(a) * (radius + 14),
        Math.cos(a + s) * radius * 0.95, Math.sin(a + s) * radius * 0.95,
      );
    }
  }

  const inner = scene.add.graphics();
  neonPoly(inner, regular(sides, radius * 0.5, Math.PI / sides), color, 0.3);

  const detail = scene.add.graphics();
  if (isBase) {
    // Server-rack lines inside the core housing.
    detail.lineStyle(1, color, 0.55);
    for (let i = -2; i <= 2; i++) detail.lineBetween(-radius * 0.28, i * 6, radius * 0.28, i * 6);
  } else {
    // Firewall barrier bars.
    detail.lineStyle(2, color, 0.7);
    for (const x of [-radius * 0.62, radius * 0.62]) detail.lineBetween(x, -radius * 0.45, x, radius * 0.45);
    detail.lineStyle(1, color, 0.4);
    for (const x of [-radius * 0.75, radius * 0.75]) detail.lineBetween(x, -radius * 0.3, x, radius * 0.3);
  }

  const sats: Phaser.GameObjects.Image[] = [];
  if (isBase) {
    for (let i = 0; i < 3; i++) sats.push(scene.add.image(0, 0, 'dot').setTint(color).setBlendMode('ADD').setScale(0.9));
  }

  const coreGlow = glowImg(scene, color, isBase ? 1.4 : 1, 0.9);
  const core = scene.add.image(0, 0, 'core').setTint(0xffffff).setBlendMode('ADD').setScale(isBase ? 2.2 : 1.6);

  const shield = scene.add.graphics();
  const sr = radius + (isBase && !ally ? 22 : 14);
  shield.lineStyle(12, PALETTE.warning, 0.1);
  shield.strokeCircle(0, 0, sr);
  arcSegments(shield, sr, 12, 0.8, PALETTE.warning, 0.85, 3);
  shield.setVisible(false);

  c.add([aura, outer, inner, detail, ...sats, coreGlow, core, shield]);
  let t = Math.random() * 5;
  return {
    update(dt) {
      t += dt;
      outer.rotation += dt * 0.25;
      inner.rotation -= dt * 0.8;
      const pulse = Math.sin(t * 3);
      core.setScale((isBase ? 2.0 : 1.4) + pulse * 0.22);
      coreGlow.setAlpha(0.75 + pulse * 0.2);
      for (let i = 0; i < sats.length; i++) {
        const a = t * 1.2 + (i * Math.PI * 2) / sats.length;
        sats[i].setPosition(Math.cos(a) * (radius + 8), Math.sin(a) * (radius + 8) * 0.55);
      }
      if (shield.visible) {
        shield.rotation += dt * 0.4;
        shield.setAlpha(0.6 + Math.sin(t * 4) * 0.3);
      }
    },
    hit: flasher(scene, [outer, inner, detail]),
    setShield(on) {
      shield.setVisible(on);
    },
  };
}
