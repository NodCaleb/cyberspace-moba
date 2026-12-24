import Phaser from 'phaser';
import { VIEW } from '../config/balance';
import { CSS, FONT, PALETTE } from '../config/palette';

/** Animated digital backdrop shared by menu and end screens. */
export function digitalBackdrop(scene: Phaser.Scene): void {
  scene.cameras.main.setBackgroundColor(PALETTE.bg);
  if (!scene.textures.exists('gridtile')) {
    const g = scene.make.graphics({}, false);
    g.lineStyle(1, PALETTE.grid, 0.9);
    g.strokeRect(0, 0, 48, 48);
    g.fillStyle(PALETTE.grid, 1);
    g.fillRect(0, 0, 2, 2);
    g.generateTexture('gridtile', 48, 48);
    g.destroy();
  }
  const grid = scene.add.tileSprite(VIEW.width / 2, VIEW.height / 2, VIEW.width, VIEW.height, 'gridtile').setAlpha(0.6);
  scene.tweens.add({ targets: grid, tilePositionY: 480, duration: 20000, repeat: -1 });

  const glyphs = '01アイウエオカキ#$%<>/\\{}[]=+';
  for (let i = 0; i < 40; i++) {
    const x = Phaser.Math.Between(0, VIEW.width);
    const col = scene.add
      .text(x, Phaser.Math.Between(-VIEW.height, 0), Array.from({ length: 14 }, () => glyphs[Phaser.Math.Between(0, glyphs.length - 1)]).join('\n'), {
        fontFamily: FONT,
        fontSize: '16px',
        color: i % 5 === 0 ? CSS.ability : CSS.player,
      })
      .setAlpha(0.12 + Math.random() * 0.15);
    scene.tweens.add({
      targets: col,
      y: VIEW.height + 50,
      duration: Phaser.Math.Between(7000, 16000),
      repeat: -1,
      delay: Phaser.Math.Between(0, 6000),
    });
  }
  const vignette = scene.add.graphics();
  vignette.fillGradientStyle(PALETTE.bg, PALETTE.bg, PALETTE.bg, PALETTE.bg, 0.9, 0.9, 0, 0);
  vignette.fillRect(0, 0, VIEW.width, 200);
  vignette.fillGradientStyle(PALETTE.bg, PALETTE.bg, PALETTE.bg, PALETTE.bg, 0, 0, 0.9, 0.9);
  vignette.fillRect(0, VIEW.height - 200, VIEW.width, 200);
}

/** Neon button; returns the hit area. */
export function neonButton(scene: Phaser.Scene, x: number, y: number, label: string, cb: () => void, w = 440, color: number = PALETTE.player): Phaser.GameObjects.Rectangle {
  const glow = scene.add.rectangle(x, y, w + 16, 86, color, 0.12);
  const bg = scene.add.rectangle(x, y, w, 72, PALETTE.bg2, 0.95).setStrokeStyle(2, color).setInteractive({ useHandCursor: true });
  const t = scene.add.text(x, y, label, { fontFamily: FONT, fontSize: '30px', color: CSS.text, fontStyle: 'bold' }).setOrigin(0.5);
  scene.tweens.add({ targets: glow, alpha: { from: 0.3, to: 1 }, duration: 900, yoyo: true, repeat: -1 });
  bg.on('pointerover', () => {
    bg.setFillStyle(0x10305a);
    t.setColor(CSS.player);
  });
  bg.on('pointerout', () => {
    bg.setFillStyle(PALETTE.bg2);
    t.setColor(CSS.text);
  });
  bg.on('pointerdown', cb);
  return bg;
}

/** Glitch-in title text. */
export function glitchTitle(scene: Phaser.Scene, x: number, y: number, text: string, size: number, color: string): Phaser.GameObjects.Text {
  const shadowA = scene.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color: CSS.blackIce, fontStyle: 'bold' }).setOrigin(0.5).setAlpha(0.6);
  const shadowB = scene.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color: CSS.player, fontStyle: 'bold' }).setOrigin(0.5).setAlpha(0.6);
  const main = scene.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold' }).setOrigin(0.5);
  main.setShadow(0, 0, color, 24, true, true);
  scene.time.addEvent({
    delay: 90,
    loop: true,
    callback: () => {
      const glitch = Math.random() < 0.12;
      shadowA.setPosition(x + (glitch ? Phaser.Math.Between(-10, 10) : -3), y + (glitch ? Phaser.Math.Between(-4, 4) : 0));
      shadowB.setPosition(x + (glitch ? Phaser.Math.Between(-10, 10) : 3), y);
    },
  });
  return main;
}
