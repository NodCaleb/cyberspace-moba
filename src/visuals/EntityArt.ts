import Phaser from 'phaser';
import { PALETTE } from '../config/palette';

/** Animated procedural art attached to an entity container. */
export interface EntityArt {
  update(dt: number, facing: number): void;
  /** Brief white flash when damaged. */
  hit(): void;
}

const glowImg = (scene: Phaser.Scene, color: number, scale: number, alpha = 0.8) =>
  scene.add.image(0, 0, 'glow').setTint(color).setBlendMode('ADD').setScale(scale).setAlpha(alpha);

const neonPoly = (g: Phaser.GameObjects.Graphics, pts: number[][], color: number, fillAlpha = 0.18) => {
  const points = pts.map(([x, y]) => new Phaser.Math.Vector2(x, y));
  g.fillStyle(color, fillAlpha);
  g.fillPoints(points, true);
  g.lineStyle(6, color, 0.18);
  g.strokePoints(points, true);
  g.lineStyle(2, color, 1);
  g.strokePoints(points, true);
};

const flasher = (scene: Phaser.Scene, targets: Phaser.GameObjects.Components.AlphaSingle[]) => {
  let tween: Phaser.Tweens.Tween | null = null;
  return () => {
    tween?.stop();
    for (const t of targets) t.setAlpha(1);
    tween = scene.tweens.add({ targets, alpha: { from: 0.35, to: 1 }, duration: 120 });
  };
};

export function buildPlayerArt(scene: Phaser.Scene, c: Phaser.GameObjects.Container): EntityArt {
  const color = PALETTE.player;
  const aura = glowImg(scene, color, 1.4, 0.55);
  const body = scene.add.graphics();
  neonPoly(body, [[24, 0], [-12, -15], [-5, 0], [-12, 15]], color, 0.22);
  body.lineStyle(1, color, 0.7);
  body.lineBetween(-5, 0, 18, 0);
  const core = scene.add.image(0, 0, 'core').setTint(0xffffff).setBlendMode('ADD').setScale(0.9);
  const ring = scene.add.graphics();
  ring.lineStyle(1.5, color, 0.6);
  for (let i = 0; i < 3; i++) {
    ring.beginPath();
    ring.arc(0, 0, 28, (i * Math.PI * 2) / 3, (i * Math.PI * 2) / 3 + 1.2);
    ring.strokePath();
  }
  c.add([aura, ring, body, core]);
  let t = 0;
  return {
    update(dt, facing) {
      t += dt;
      body.setRotation(facing);
      ring.rotation += dt * 1.8;
      core.setScale(0.75 + Math.sin(t * 8) * 0.15);
      aura.setAlpha(0.45 + Math.sin(t * 4) * 0.1);
    },
    hit: flasher(scene, [body]),
  };
}

export function buildBlackIceArt(scene: Phaser.Scene, c: Phaser.GameObjects.Container): EntityArt {
  const color = PALETTE.blackIce;
  const aura = glowImg(scene, color, 1.8, 0.6);
  const armor = scene.add.graphics();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    const p = (r: number, off: number) => [Math.cos(a + off) * r, Math.sin(a + off) * r];
    neonPoly(armor, [p(36, 0), p(24, 0.35), p(18, 0), p(24, -0.35)], PALETTE.enemy, 0.25);
  }
  const body = scene.add.graphics();
  neonPoly(body, [[26, 0], [4, -18], [-16, -12], [-8, 0], [-16, 12], [4, 18]], color, 0.3);
  const core = scene.add.image(0, 0, 'core').setTint(0xff6fa8).setBlendMode('ADD').setScale(1.2);
  c.add([aura, armor, body, core]);
  let t = 0;
  return {
    update(dt, facing) {
      t += dt;
      armor.rotation -= dt * 1.4;
      body.setRotation(facing);
      core.setScale(1 + Math.sin(t * 6) * 0.3);
      aura.setAlpha(0.5 + Math.sin(t * 6) * 0.15);
    },
    hit: flasher(scene, [body, armor]),
  };
}

export function buildMinionArt(scene: Phaser.Scene, c: Phaser.GameObjects.Container, ally: boolean, ranged: boolean): EntityArt {
  const color = ally ? PALETTE.ally : PALETTE.enemy;
  const aura = glowImg(scene, color, ranged ? 0.7 : 0.8, 0.4);
  const body = scene.add.graphics();
  if (ranged) {
    // Diamond with emitter nose.
    neonPoly(body, [[13, 0], [0, -10], [-10, 0], [0, 10]], color, 0.25);
    body.fillStyle(color, 1);
    body.fillCircle(6, 0, 2.5);
  } else if (ally) {
    // Daemon: hexagonal chevron.
    neonPoly(body, [[14, 0], [6, -11], [-8, -11], [-13, 0], [-8, 11], [6, 11]], color, 0.25);
  } else {
    // ICE Sentinel: square block with spikes.
    neonPoly(body, [[14, 0], [7, -12], [-11, -12], [-11, 12], [7, 12]], color, 0.25);
  }
  c.add([aura, body]);
  let t = Math.random() * 10;
  return {
    update(dt, facing) {
      t += dt;
      body.setRotation(facing);
      aura.setAlpha(0.3 + Math.sin(t * 5) * 0.1);
    },
    hit: flasher(scene, [body]),
  };
}

export function buildStructureArt(
  scene: Phaser.Scene,
  c: Phaser.GameObjects.Container,
  ally: boolean,
  type: 'firewall' | 'base',
  radius: number,
): EntityArt & { setShield(on: boolean): void } {
  const color = ally ? PALETTE.ally : PALETTE.enemy;
  const aura = glowImg(scene, color, radius / 18, 0.45);
  const outer = scene.add.graphics();
  const inner = scene.add.graphics();
  const sides = type === 'base' ? 8 : 6;
  const poly = (r: number, rot = 0) =>
    Array.from({ length: sides }, (_, i) => {
      const a = rot + (i * Math.PI * 2) / sides;
      return [Math.cos(a) * r, Math.sin(a) * r];
    });
  neonPoly(outer, poly(radius), color, 0.12);
  outer.lineStyle(1, color, 0.5);
  outer.strokeCircle(0, 0, radius * 0.72);
  neonPoly(inner, poly(radius * 0.5, Math.PI / sides), color, 0.3);
  const core = scene.add.image(0, 0, 'core').setTint(0xffffff).setBlendMode('ADD').setScale(type === 'base' ? 2.2 : 1.6);
  const shield = scene.add.graphics();
  shield.lineStyle(3, PALETTE.warning, 0.7);
  shield.strokeCircle(0, 0, radius + 12);
  shield.lineStyle(10, PALETTE.warning, 0.12);
  shield.strokeCircle(0, 0, radius + 12);
  shield.setVisible(false);
  c.add([aura, outer, inner, core, shield]);
  let t = 0;
  return {
    update(dt) {
      t += dt;
      outer.rotation += dt * 0.25;
      inner.rotation -= dt * 0.8;
      core.setScale((type === 'base' ? 2.0 : 1.4) + Math.sin(t * 3) * 0.25);
      if (shield.visible) shield.setAlpha(0.6 + Math.sin(t * 4) * 0.3);
    },
    hit: flasher(scene, [outer, inner]),
    setShield(on) {
      shield.setVisible(on);
    },
  };
}
