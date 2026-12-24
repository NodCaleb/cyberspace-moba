import Phaser from 'phaser';
import { VIEW } from '../config/balance';
import { CSS, FONT, PALETTE } from '../config/palette';
import { Ev } from '../core/events';
import { Hud } from '../ui/Hud';
import type { GameScene } from './GameScene';

/** Overlay scene: HUD + pause handling (runs while GameScene is paused). */
export class HudScene extends Phaser.Scene {
  private hud!: Hud;
  private game_!: GameScene;
  private pauseLayer!: Phaser.GameObjects.Container;

  constructor() {
    super('Hud');
  }

  create(): void {
    this.game_ = this.scene.get('Game') as GameScene;
    this.hud = new Hud(this, this.game_.world, this.game_.spawner);

    const shade = this.add.rectangle(VIEW.width / 2, VIEW.height / 2, VIEW.width, VIEW.height, PALETTE.bg, 0.75);
    const title = this.add
      .text(VIEW.width / 2, VIEW.height / 2 - 120, 'SESSION SUSPENDED', { fontFamily: FONT, fontSize: '64px', color: CSS.player, fontStyle: 'bold' })
      .setOrigin(0.5);
    const resume = this.button(VIEW.width / 2, VIEW.height / 2 + 10, 'RESUME  [ESC]', () => this.togglePause());
    const abort = this.button(VIEW.width / 2, VIEW.height / 2 + 100, 'ABORT TO MENU', () => {
      this.scene.stop('Game');
      this.scene.start('Menu');
    });
    this.pauseLayer = this.add.container(0, 0, [shade, title, ...resume, ...abort]).setDepth(100).setVisible(false);

    // DOM listener: Phaser ignores key events whose default was already prevented by the host page.
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) this.togglePause();
    };
    window.addEventListener('keydown', onKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener('keydown', onKey));
  }

  private button(x: number, y: number, label: string, cb: () => void): Phaser.GameObjects.GameObject[] {
    const bg = this.add.rectangle(x, y, 380, 64, PALETTE.bg2, 1).setStrokeStyle(2, PALETTE.player).setInteractive({ useHandCursor: true });
    const t = this.add.text(x, y, label, { fontFamily: FONT, fontSize: '24px', color: CSS.text }).setOrigin(0.5);
    bg.on('pointerover', () => bg.setFillStyle(0x10305a));
    bg.on('pointerout', () => bg.setFillStyle(PALETTE.bg2));
    bg.on('pointerdown', cb);
    return [bg, t];
  }

  private togglePause(): void {
    const w = this.game_.world;
    if (w.ended || !this.scene.isActive()) return;
    if (this.scene.isPaused('Game')) {
      this.scene.resume('Game');
      this.pauseLayer.setVisible(false);
      w.bus.emit(Ev.PAUSE_CHANGED, false);
    } else {
      this.scene.pause('Game');
      this.pauseLayer.setVisible(true);
      w.bus.emit(Ev.PAUSE_CHANGED, true);
    }
  }

  update(): void {
    this.hud.update();
  }
}
