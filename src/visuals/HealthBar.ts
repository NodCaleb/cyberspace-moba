import Phaser from 'phaser';
import { FONT } from '../config/palette';

/** World-space integrity bar that follows an entity. */
export class HealthBar {
  private g: Phaser.GameObjects.Graphics;
  private width: number;
  private color: number;
  private alwaysShow: boolean;
  private offsetY: number;
  private shield = false;
  private label?: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, width: number, color: number, offsetY: number, alwaysShow = true, label?: string) {
    this.g = scene.add.graphics().setDepth(40);
    this.width = width;
    this.color = color;
    this.offsetY = offsetY;
    this.alwaysShow = alwaysShow;
    if (label) {
      this.label = scene.add
        .text(0, 0, label, { fontFamily: FONT, fontSize: '11px', color: '#E0F7FF' })
        .setOrigin(0.5, 1)
        .setDepth(40)
        .setAlpha(0.75);
    }
  }

  setShield(on: boolean): void {
    this.shield = on;
  }

  draw(x: number, y: number, frac: number, visible = true): void {
    const g = this.g;
    g.clear();
    const show = visible && (this.alwaysShow || frac < 0.999);
    this.label?.setVisible(show);
    if (!show) return;
    const w = this.width;
    const h = this.width > 60 ? 7 : 4;
    const bx = Math.round(x - w / 2);
    const by = Math.round(y + this.offsetY);
    g.fillStyle(0x02040c, 0.85);
    g.fillRect(bx - 1, by - 1, w + 2, h + 2);
    g.fillStyle(this.color, 0.25);
    g.fillRect(bx, by, w, h);
    g.fillStyle(this.color, 1);
    g.fillRect(bx, by, Math.max(0, w * Phaser.Math.Clamp(frac, 0, 1)), h);
    if (w > 60) {
      g.lineStyle(1, 0x02040c, 0.8);
      const seg = w / 10;
      for (let i = 1; i < 10; i++) g.lineBetween(bx + i * seg, by, bx + i * seg, by + h);
    }
    if (this.shield) {
      g.lineStyle(1.5, 0xffb800, 0.9);
      g.strokeRect(bx - 3, by - 3, w + 6, h + 6);
    }
    this.label?.setPosition(x, by - 3);
  }

  destroy(): void {
    this.g.destroy();
    this.label?.destroy();
  }
}
