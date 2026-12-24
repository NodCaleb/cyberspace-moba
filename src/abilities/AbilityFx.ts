import Phaser from 'phaser';

/**
 * Local, visual-only effects for player combat (owned by gameplay / Dev A).
 * Every object is scene-owned and self-destroys at the end of its tween; nothing here touches game state.
 */

const DEPTH = 56;

/** Short bright flash + spark lines at the barrel when a packet is fired. */
export function muzzleFlash(scene: Phaser.Scene, x: number, y: number, angle: number, color: number): void {
  const g = scene.add.graphics({ x, y }).setDepth(DEPTH).setBlendMode('ADD').setRotation(angle);
  g.fillStyle(color, 0.35);
  g.fillCircle(0, 0, 13);
  g.fillStyle(0xffffff, 0.95);
  g.fillCircle(0, 0, 5);
  g.lineStyle(2, color, 1);
  g.lineBetween(2, 0, 20, 0);
  g.lineBetween(2, -2, 13, -8);
  g.lineBetween(2, 2, 13, 8);
  scene.tweens.add({ targets: g, alpha: 0, scaleX: 1.5, scaleY: 0.6, duration: 90, onComplete: () => g.destroy() });
}

/** Bright cyan lance flash along the Data Spike path, collapsing to a thin core. */
export function lanceFlash(scene: Phaser.Scene, x: number, y: number, angle: number, length: number, width: number, color: number): void {
  const g = scene.add.graphics({ x, y }).setDepth(DEPTH).setBlendMode('ADD').setRotation(angle);
  g.fillStyle(color, 0.18);
  g.fillRect(0, -width * 0.9, length, width * 1.8);
  g.fillStyle(color, 0.55);
  g.fillRect(0, -width * 0.35, length, width * 0.7);
  g.fillStyle(0xffffff, 0.95);
  g.fillRect(0, -2, length, 4);
  // Tapered tip.
  g.fillStyle(color, 0.8);
  g.fillTriangle(length, -width * 0.6, length, width * 0.6, length + 26, 0);
  scene.tweens.add({ targets: g, alpha: 0, scaleY: 0.15, duration: 220, ease: 'Cubic.easeIn', onComplete: () => g.destroy() });
}

/** Expanding filled shockwave with a hard leading edge and glitch slices (EMP Pulse). */
export function shockwave(scene: Phaser.Scene, x: number, y: number, radius: number, color: number): void {
  const g = scene.add.graphics().setDepth(DEPTH).setBlendMode('ADD');
  const s = { t: 0 };
  scene.tweens.add({
    targets: s,
    t: 1,
    duration: 380,
    ease: 'Cubic.easeOut',
    onUpdate: () => {
      const r = radius * (0.15 + 0.85 * s.t);
      const a = 1 - s.t;
      g.clear();
      g.fillStyle(color, 0.22 * a);
      g.fillCircle(x, y, r);
      g.lineStyle(10, color, 0.35 * a);
      g.strokeCircle(x, y, r);
      g.lineStyle(3, 0xffffff, 0.9 * a);
      g.strokeCircle(x, y, r);
      // Glitch slices on the edge.
      g.lineStyle(2, color, a);
      for (let i = 0; i < 6; i++) {
        const ang = Math.random() * Math.PI * 2;
        const len = 0.25 + Math.random() * 0.3;
        g.beginPath();
        g.arc(x, y, r + Phaser.Math.Between(-8, 8), ang, ang + len);
        g.strokePath();
      }
    },
    onComplete: () => g.destroy(),
  });
}

/** RGB-split glitch ghost of the player hull at a position (Phase Shift trail). */
export function glitchGhost(scene: Phaser.Scene, x: number, y: number, rotation: number, color: number): void {
  const g = scene.add.graphics({ x, y }).setDepth(19).setBlendMode('ADD').setRotation(rotation);
  const off = Phaser.Math.Between(3, 6);
  g.lineStyle(2, 0xff2055, 0.5);
  g.strokeTriangle(20, -off, -14, -13 - off, -14, 13 - off);
  g.lineStyle(2, color, 0.9);
  g.fillStyle(color, 0.18);
  g.fillTriangle(20, 0, -14, -13, -14, 13);
  g.strokeTriangle(20, 0, -14, -13, -14, 13);
  g.lineStyle(1, 0xffffff, 0.6);
  g.lineBetween(-16, Phaser.Math.Between(-10, 10), 18, Phaser.Math.Between(-4, 4));
  scene.tweens.add({ targets: g, alpha: 0, duration: 360, ease: 'Quad.easeIn', onComplete: () => g.destroy() });
}

/** Pulsing shell shown while the player is invulnerable. Caller destroys/updates it. */
export class InvulnShell {
  private g: Phaser.GameObjects.Graphics;
  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(23).setBlendMode('ADD').setVisible(false);
  }
  draw(on: boolean, x: number, y: number, r: number, t: number, color: number): void {
    this.g.setVisible(on);
    if (!on) return;
    this.g.clear();
    this.g.lineStyle(2, color, 0.45 + Math.sin(t * 30) * 0.25);
    this.g.strokeCircle(x, y, r + 4 + Math.sin(t * 18) * 2);
  }
  destroy(): void {
    this.g.destroy();
  }
}

/** Telegraph ring + crosshair at the System Overload target point. */
export function overloadMark(scene: Phaser.Scene, x: number, y: number, radius: number, color: number): void {
  const g = scene.add.graphics({ x, y }).setDepth(DEPTH).setBlendMode('ADD');
  g.lineStyle(3, color, 0.9);
  g.strokeCircle(0, 0, radius);
  g.lineStyle(2, 0xffffff, 0.7);
  g.lineBetween(-22, 0, 22, 0);
  g.lineBetween(0, -22, 0, 22);
  g.setScale(1.35);
  scene.tweens.add({ targets: g, scale: 1, alpha: 0, duration: 450, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
}
